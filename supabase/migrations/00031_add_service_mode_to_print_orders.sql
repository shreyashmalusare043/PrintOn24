ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS service_mode text NOT NULL DEFAULT 'Counter';
