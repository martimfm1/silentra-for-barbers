BEGIN;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS products_sold jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $products_sold_constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.appointments'::regclass
      AND conname = 'appointments_products_sold_array_check'
  ) THEN
    ALTER TABLE public.appointments
      ADD CONSTRAINT appointments_products_sold_array_check
      CHECK (jsonb_typeof(products_sold) = 'array')
      NOT VALID;
  END IF;
END
$products_sold_constraint$;

ALTER TABLE public.appointments
  VALIDATE CONSTRAINT appointments_products_sold_array_check;

COMMENT ON COLUMN public.appointments.products_sold IS
  'Snapshot of retail products sold during this appointment: name, quantity, unit_price and total_price.';

NOTIFY pgrst, 'reload schema';

COMMIT;
