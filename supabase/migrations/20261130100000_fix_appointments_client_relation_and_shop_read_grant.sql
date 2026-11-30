BEGIN;

-- Keep a single PostgREST relationship from appointments.client_id to users.
-- The base migration created appointments_client_id_fkey; the later history
-- hardening migration added fk_appointments_user without removing that older
-- FK. Two equivalent constraints make users(...) embeds ambiguous.
DO $normalize_appointment_client_fk$
DECLARE
  v_client_id_attnum smallint;
  v_constraint record;
BEGIN
  SELECT attnum
    INTO v_client_id_attnum
  FROM pg_catalog.pg_attribute
  WHERE attrelid = 'public.appointments'::regclass
    AND attname = 'client_id'
    AND NOT attisdropped;

  IF v_client_id_attnum IS NULL THEN
    RAISE EXCEPTION 'appointments.client_id is missing; cannot normalize its client relationship';
  END IF;

  FOR v_constraint IN
    SELECT conname
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.appointments'::regclass
      AND confrelid = 'public.users'::regclass
      AND contype = 'f'
      AND conkey = ARRAY[v_client_id_attnum]::smallint[]
  LOOP
    EXECUTE format(
      'ALTER TABLE public.appointments DROP CONSTRAINT %I',
      v_constraint.conname
    );
  END LOOP;
END
$normalize_appointment_client_fk$;

ALTER TABLE public.appointments
  ADD CONSTRAINT fk_appointments_user
  FOREIGN KEY (client_id)
  REFERENCES public.users(id)
  ON DELETE RESTRICT
  NOT VALID;

ALTER TABLE public.appointments
  VALIDATE CONSTRAINT fk_appointments_user;

-- shops is the public marketplace/catalog table. Its RLS policy already allows
-- public SELECT; table privileges must also permit that read for the Data API.
-- No INSERT, UPDATE or DELETE privilege is added here.
GRANT SELECT ON TABLE public.shops TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
