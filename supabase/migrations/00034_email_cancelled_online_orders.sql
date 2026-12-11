ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS customer_email TEXT;

CREATE TABLE IF NOT EXISTS public.cancelled_order_email_outbox (
  order_id TEXT PRIMARY KEY REFERENCES public.print_orders(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  order_details JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cancelled_order_email_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cancelled_order_email_outbox FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_cancelled_online_order_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient TEXT;
BEGIN
  IF LOWER(TRIM(NEW.payment_status)) <> 'paid'
    OR LOWER(TRIM(NEW.payment_method)) NOT IN (
      'payu',
      'payu online',
      'razorpay',
      'razorpay online',
      'razorpay_online',
      'online payment',
      'online payment / payu'
    )
  THEN
    RETURN NEW;
  END IF;

  recipient := NULLIF(TRIM(NEW.customer_email), '');
  IF recipient IS NULL THEN
    SELECT NULLIF(TRIM(profile.email), '')
    INTO recipient
    FROM public.user_profiles AS profile
    WHERE profile.id = NEW.user_id
    LIMIT 1;
  END IF;

  IF recipient IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.cancelled_order_email_outbox (
    order_id,
    recipient_email,
    order_details
  )
  VALUES (
    NEW.id,
    recipient,
    JSONB_BUILD_OBJECT(
      'order_number', NEW.order_number,
      'shop_name', NEW.shop_name,
      'token_number', NEW.token_number,
      'document_name', NEW.document_name,
      'service_mode', NEW.service_mode,
      'payment_method', NEW.payment_method,
      'grand_total', NEW.grand_total,
      'cancelled_at', NEW.cancelled_at,
      'refund_status', NEW.refund_status
    )
  )
  ON CONFLICT (order_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS print_orders_enqueue_cancelled_email ON public.print_orders;
CREATE TRIGGER print_orders_enqueue_cancelled_email
AFTER UPDATE OF order_status ON public.print_orders
FOR EACH ROW
WHEN (
  LOWER(TRIM(NEW.order_status)) = 'cancelled'
  AND LOWER(TRIM(OLD.order_status)) IS DISTINCT FROM LOWER(TRIM(NEW.order_status))
)
EXECUTE FUNCTION public.enqueue_cancelled_online_order_email();

CREATE OR REPLACE FUNCTION public.claim_cancelled_order_emails(batch_size INTEGER DEFAULT 20)
RETURNS TABLE (
  order_id TEXT,
  recipient_email TEXT,
  order_details JSONB,
  attempts INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH candidates AS (
    SELECT outbox.order_id
    FROM public.cancelled_order_email_outbox AS outbox
    WHERE (
      outbox.status = 'queued'
      AND outbox.next_attempt_at <= NOW()
    ) OR (
      outbox.status = 'sending'
      AND outbox.locked_at <= NOW() - INTERVAL '10 minutes'
    )
    ORDER BY outbox.created_at
    LIMIT GREATEST(1, LEAST(COALESCE(batch_size, 20), 50))
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.cancelled_order_email_outbox AS outbox
    SET
      status = 'sending',
      attempts = outbox.attempts + 1,
      locked_at = NOW()
    FROM candidates
    WHERE outbox.order_id = candidates.order_id
    RETURNING outbox.order_id, outbox.recipient_email, outbox.order_details, outbox.attempts
  )
  SELECT claimed.order_id, claimed.recipient_email, claimed.order_details, claimed.attempts
  FROM claimed;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_cancelled_order_email(target_order_id TEXT)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.cancelled_order_email_outbox
  SET status = 'sent', sent_at = NOW(), locked_at = NULL, last_error = NULL
  WHERE order_id = target_order_id AND status = 'sending';
$$;

CREATE OR REPLACE FUNCTION public.fail_cancelled_order_email(target_order_id TEXT, failure_message TEXT)
RETURNS VOID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.cancelled_order_email_outbox
  SET
    status = CASE WHEN attempts >= 8 THEN 'failed' ELSE 'queued' END,
    next_attempt_at = NOW() + MAKE_INTERVAL(secs => LEAST(3600, 60 * POWER(2, GREATEST(attempts - 1, 0))::INTEGER)),
    locked_at = NULL,
    last_error = LEFT(failure_message, 1000)
  WHERE order_id = target_order_id AND status = 'sending';
$$;

REVOKE ALL ON FUNCTION public.enqueue_cancelled_online_order_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_cancelled_order_emails(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_cancelled_order_email(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_cancelled_order_email(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_cancelled_order_emails(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_cancelled_order_email(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_cancelled_order_email(TEXT, TEXT) TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.dispatch_cancelled_order_email_worker()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net
AS $$
DECLARE
  project_url TEXT;
  service_role_key TEXT;
  request_id BIGINT;
BEGIN
  SELECT secret.decrypted_secret
  INTO project_url
  FROM vault.decrypted_secrets AS secret
  WHERE secret.name = 'project_url'
  LIMIT 1;

  SELECT secret.decrypted_secret
  INTO service_role_key
  FROM vault.decrypted_secrets AS secret
  WHERE secret.name = 'service_role_key'
  LIMIT 1;

  IF NULLIF(TRIM(project_url), '') IS NULL OR NULLIF(TRIM(service_role_key), '') IS NULL THEN
    RAISE NOTICE 'Cancelled-order email worker is not configured; add project_url and service_role_key to Supabase Vault.';
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := RTRIM(project_url, '/') || '/functions/v1/send-cancelled-order-email',
    headers := JSONB_BUILD_OBJECT(
      'Content-Type', 'application/json',
      'apikey', service_role_key,
      'Authorization', 'Bearer ' || service_role_key
    ),
    body := JSONB_BUILD_OBJECT('source', 'scheduled-worker')
  )
  INTO request_id;

  RETURN request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_cancelled_order_email_worker() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'send-cancelled-order-email';

SELECT cron.schedule(
  'send-cancelled-order-email',
  '* * * * *',
  'SELECT public.dispatch_cancelled_order_email_worker();'
);
