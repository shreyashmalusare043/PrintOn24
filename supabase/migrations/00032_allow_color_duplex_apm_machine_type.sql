DO $$
DECLARE
  machine_type_oid oid;
BEGIN
  SELECT atttypid
  INTO machine_type_oid
  FROM pg_attribute
  WHERE attrelid = 'public.print_shops'::regclass
    AND attname = 'apm_machine_type'
    AND NOT attisdropped;

  ALTER TABLE public.print_shops
    DROP CONSTRAINT IF EXISTS print_shops_apm_machine_type_check;

  IF machine_type_oid = 'text[]'::regtype THEN
    ALTER TABLE public.print_shops
      ADD CONSTRAINT print_shops_apm_machine_type_check
      CHECK (
        apm_machine_type IS NULL OR apm_machine_type <@ ARRAY[
          'bw_single_side',
          'bw_duplex',
          'color_single_side',
          'color_duplex',
          'bw_color_single_side',
          'bw_color_duplex'
        ]::text[]
      );
  ELSIF machine_type_oid = 'jsonb'::regtype THEN
    ALTER TABLE public.print_shops
      ADD CONSTRAINT print_shops_apm_machine_type_check
      CHECK (
        apm_machine_type IS NULL OR apm_machine_type <@ '[
          "bw_single_side",
          "bw_duplex",
          "color_single_side",
          "color_duplex",
          "bw_color_single_side",
          "bw_color_duplex"
        ]'::jsonb
      );
  ELSE
    RAISE EXCEPTION 'Unsupported type for public.print_shops.apm_machine_type: %', machine_type_oid::regtype;
  END IF;
END
$$;
