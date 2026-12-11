ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_status TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'print_orders_refund_status_check'
      AND conrelid = 'public.print_orders'::regclass
  ) THEN
    ALTER TABLE public.print_orders
      ADD CONSTRAINT print_orders_refund_status_check
      CHECK (refund_status IS NULL OR refund_status IN ('eligible', 'requested', 'approved', 'processing', 'succeeded', 'rejected'));
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_print_orders_cancelled_user
  ON public.print_orders (user_id, cancelled_at DESC)
  WHERE order_status = 'Cancelled';

CREATE OR REPLACE FUNCTION public.cancel_expired_unprinted_orders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cancelled_count INTEGER;
BEGIN
  UPDATE public.print_orders
  SET
    order_status = 'Cancelled',
    cancelled_at = NOW(),
    refund_status = CASE
      WHEN LOWER(TRIM(payment_status)) = 'paid'
        AND LOWER(TRIM(payment_method)) IN (
          'payu',
          'payu online',
          'razorpay',
          'razorpay online',
          'razorpay_online',
          'online payment',
          'online payment / payu'
        )
      THEN 'eligible'
      ELSE NULL
    END
  WHERE LOWER(TRIM(order_status)) = 'queued'
    AND created_at <= NOW() - INTERVAL '8 hours';

  GET DIAGNOSTICS cancelled_count = ROW_COUNT;
  RETURN cancelled_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_expired_unprinted_orders() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'cancel-expired-unprinted-orders';

SELECT cron.schedule(
  'cancel-expired-unprinted-orders',
  '* * * * *',
  'SELECT public.cancel_expired_unprinted_orders();'
);
