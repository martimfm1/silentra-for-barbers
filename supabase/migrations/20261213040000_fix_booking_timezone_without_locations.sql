-- Preserve the default timezone when a barbershop has no active locations.
-- A SELECT ... INTO with no matching location clears both target variables,
-- including the Europe/Lisbon initializer. That made every no-location booking
-- resolve its weekday/time as NULL and fail BOOKING_OUTSIDE_WORKING_HOURS.
DO $migration$
DECLARE
  v_definition text;
  v_patched_definition text;
BEGIN
  SELECT pg_get_functiondef(p.oid)
    INTO v_definition
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'create_booking_atomic'
    AND pg_get_function_identity_arguments(p.oid) =
      'p_barbershop_id uuid, p_service_id uuid, p_professional_id uuid, p_date_hour timestamp with time zone, p_duration_minutes integer, p_manual_name text, p_manual_phone text, p_manual_email text, p_manual_birth_date date, p_status text';

  IF v_definition IS NULL THEN
    RAISE EXCEPTION 'Could not find public.create_booking_atomic with the expected signature';
  END IF;

  IF position('v_timezone := coalesce(v_timezone, ''Europe/Lisbon'');' IN v_definition) > 0 THEN
    RETURN;
  END IF;

  v_patched_definition := replace(
    v_definition,
    '  if v_location_id is not null then',
    '  v_timezone := coalesce(v_timezone, ''Europe/Lisbon'');

  if v_location_id is not null then'
  );

  IF v_patched_definition = v_definition THEN
    RAISE EXCEPTION 'Could not locate the timezone initialization point in create_booking_atomic';
  END IF;

  EXECUTE v_patched_definition;
END
$migration$;
