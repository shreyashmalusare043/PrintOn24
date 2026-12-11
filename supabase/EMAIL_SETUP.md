# Cancelled-order email setup

The email worker sends one message for each paid online order that is automatically cancelled after 8 hours. It includes the order details, refund eligibility and the expected 4–7 working-day timeline after refund approval and processing. It does not issue refunds.

1. Apply migrations `00033_cancel_expired_orders_and_track_refunds.sql` and `00034_email_cancelled_online_orders.sql`.
2. Deploy the `send-cancelled-order-email` Edge Function.
3. In Supabase Edge Function secrets, set `RESEND_API_KEY`.
4. Verify the `printon24.in` domain with Resend and enable sending from `account@printon24.in`.
5. In Supabase Vault, add:
   - `project_url`: the project URL, such as `https://<project-ref>.supabase.co`
   - `service_role_key`: the project's service-role key

The scheduled database job invokes the worker once per minute. If the Vault values are missing, the job skips the invocation. Resend failures are retried with backoff; after 8 attempts an outbox row is marked failed.

To preview the cancellation email with sample order details, POST `{"action":"test","to":"recipient@example.com"}` to the function with a service-role JWT in the `Authorization` header. Never expose the service-role key in browser code.
