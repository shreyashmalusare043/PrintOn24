DROP POLICY IF EXISTS "Users can view own consents" ON public.user_consents;

CREATE POLICY "Authenticated users can view own consents" ON public.user_consents
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);
