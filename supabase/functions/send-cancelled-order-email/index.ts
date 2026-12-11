// @ts-ignore Deno resolves this remote module URL at runtime.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const deno = (globalThis as typeof globalThis & {
  Deno: {
    env: { get(name: string): string | undefined };
    serve(handler: (req: Request) => Response | Promise<Response>): void;
  };
}).Deno;

const SUPABASE_URL = deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const RESEND_API_KEY = deno.env.get('RESEND_API_KEY') || '';
const RESEND_FROM_EMAIL = 'PrintOn24 <account@printon24.in>';
const PRINTON24_LOGO_URL = 'https://miaoda-edit-image.s3cdn.medo.dev/epyrkfdiozk1/IMG-ewtql3b6vf28.png';

interface CancelledOrderEmail {
  order_id: string;
  recipient_email: string;
  order_details: {
    order_number?: string;
    shop_name?: string;
    token_number?: string;
    document_name?: string;
    service_mode?: string;
    payment_method?: string;
    grand_total?: number | string;
    cancelled_at?: string;
    refund_status?: string | null;
  };
  attempts: number;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character] || character);

function createEmail(order: CancelledOrderEmail) {
  const details = order.order_details;
  const orderNumber = details.order_number || order.order_id;
  const amount = Number(details.grand_total);
  const formattedAmount = Number.isFinite(amount)
    ? `₹${amount.toFixed(2)}`
    : 'Not available';
  const refundEligible = details.refund_status === 'eligible';
  const date = details.cancelled_at
    ? new Date(details.cancelled_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    : 'Not available';
  const fields: Array<[string, string]> = [
    ['Order ID', orderNumber],
    ['Shop', details.shop_name || 'Not available'],
    ['Document', details.document_name || 'Not available'],
    ['Service', details.service_mode || 'Not available'],
    ['Token', details.token_number || 'Not available'],
    ['Amount paid', formattedAmount],
    ['Cancelled on', date]
  ];
  const rows = fields.map(([label, value]) =>
    `<tr><td style="padding:11px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:14px">${escapeHtml(label)}</td><td style="padding:11px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;text-align:right">${escapeHtml(value)}</td></tr>`
  ).join('');
  const refundText = refundEligible
    ? 'Your online payment is eligible for a refund. Once your refund is approved and processing begins, it usually takes 4–7 working days to reach your account.'
    : 'If you have questions about this cancellation, please contact the print shop.';
  const cancellationText = 'Your order was not printed within 8 hours, so it has been cancelled automatically.';

  return {
    subject: `Print order ${orderNumber} cancelled`,
    html: `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="color-scheme" content="light">
          <meta name="supported-color-schemes" content="light">
        </head>
        <body bgcolor="#f1f5f9" style="margin:0;background:#f1f5f9;color:#0f172a;font-family:Arial,Helvetica,sans-serif">
          <div style="margin:0;background:#f1f5f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px">
              <tr>
                <td align="center" style="padding:28px 24px 12px">
                  <img src="${PRINTON24_LOGO_URL}" alt="PrintOn24" width="160" style="display:block;width:160px;max-width:100%;height:auto;border:0">
                </td>
              </tr>
              <tr>
                <td style="padding:16px 28px 8px">
                  <h1 style="margin:0 0 12px;color:#FF1300;font-size:24px;line-height:1.3;text-align:center">Your order has been cancelled</h1>
                  <p style="margin:0;color:#475569;font-size:15px;line-height:1.7">${escapeHtml(cancellationText)}</p>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 28px 8px">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px">
                    <tr>
                      <td style="padding:18px 20px">
                        <h2 style="margin:0 0 8px;color:#9a3412;font-size:17px">Refund update</h2>
                        <p style="margin:0;color:#7c2d12;font-size:14px;line-height:1.7">${escapeHtml(refundText)}</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 28px 28px">
                  <h2 style="margin:0 0 12px;font-size:18px">Order details</h2>
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-collapse:collapse;border-radius:10px">
                    ${rows}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:0 28px 24px;color:#64748b;font-size:12px;line-height:1.6;text-align:center">This is an automated update from PrintOn24.</td>
              </tr>
            </table>
          </div>
        </body>
      </html>
    `,
    text: [
      'Your order has been cancelled',
      cancellationText,
      '',
      'Refund update',
      refundText,
      '',
      'Order details',
      ...fields.map(([label, value]) => `${label}: ${value}`),
      '',
      'This is an automated update from PrintOn24.'
    ].join('\n')
  };
}

function hasServiceRoleAccess(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const payload = token?.split('.')[1];
  if (!payload) return false;

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(atob(paddedBase64)).role === 'service_role';
  } catch {
    return false;
  }
}

deno.serve(async req => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  if (!hasServiceRoleAccess(req)) {
    return new Response('Unauthorized', { status: 401 });
  }

  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) {
    console.error('Cancelled-order email worker is missing required server configuration.');
    return Response.json({ error: 'Email worker is not configured.' }, { status: 500 });
  }

  let requestBody: { action?: unknown; to?: unknown };
  try {
    requestBody = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (requestBody.action === 'test') {
    const recipient = typeof requestBody.to === 'string' ? requestBody.to.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return Response.json({ error: 'A valid recipient email is required.' }, { status: 400 });
    }

    const previewOrder: CancelledOrderEmail = {
      order_id: 'ord_preview_001',
      recipient_email: recipient,
      order_details: {
        order_number: 'ORD-PREVIEW-001',
        shop_name: 'PrintOn24 Demo Shop',
        token_number: 'TK-123',
        document_name: 'Sample Document.pdf',
        service_mode: 'Self-Service',
        payment_method: 'PayU Online',
        grand_total: 125,
        cancelled_at: new Date().toISOString(),
        refund_status: 'eligible'
      },
      attempts: 0
    };
    const email = createEmail(previewOrder);
    const testResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `printon24-test-${crypto.randomUUID()}`
      },
      body: JSON.stringify({
        from: RESEND_FROM_EMAIL,
        to: [recipient],
        subject: email.subject,
        html: email.html,
        text: email.text
      })
    });

    if (!testResponse.ok) {
      const providerError = (await testResponse.text()).slice(0, 1000);
      console.error(`Resend test email failed (${testResponse.status}):`, providerError);
      return Response.json({ error: 'Resend could not send the test email.' }, { status: 502 });
    }

    return Response.json({ sent: true });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Cancelled-order email worker is missing Supabase server configuration.');
    return Response.json({ error: 'Email worker is not configured.' }, { status: 500 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: orders, error: claimError } = await supabase.rpc(
    'claim_cancelled_order_emails',
    { batch_size: 20 }
  );
  if (claimError) {
    console.error('Unable to claim cancelled-order email outbox rows:', claimError.message);
    return Response.json({ error: 'Could not load queued emails.' }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;
  for (const order of (orders || []) as CancelledOrderEmail[]) {
    try {
      const email = createEmail(order);
      const resendResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `cancelled-order-${order.order_id}`
        },
        body: JSON.stringify({
          from: RESEND_FROM_EMAIL,
          to: [order.recipient_email],
          subject: email.subject,
          html: email.html,
          text: email.text
        })
      });

      if (!resendResponse.ok) {
        const providerError = (await resendResponse.text()).slice(0, 1000);
        throw new Error(`Resend request failed (${resendResponse.status}): ${providerError}`);
      }

      const { error: completeError } = await supabase.rpc(
        'complete_cancelled_order_email',
        { target_order_id: order.order_id }
      );
      if (completeError) {
        throw new Error(`Could not mark email as sent: ${completeError.message}`);
      }
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown email delivery error';
      console.error(`Cancelled-order email failed for ${order.order_id}:`, message);
      const { error: failError } = await supabase.rpc(
        'fail_cancelled_order_email',
        { target_order_id: order.order_id, failure_message: message }
      );
      if (failError) {
        console.error(`Could not schedule email retry for ${order.order_id}:`, failError.message);
      }
      failed += 1;
    }
  }

  return Response.json({ claimed: orders?.length || 0, sent, failed });
});
