BEGIN;

-- Restore the Data API table privileges for the public service catalogue.
-- RLS already limits authenticated writes to the caller's active barbershop;
-- the public SELECT policy is intentional for the storefront and booking flow.
REVOKE ALL PRIVILEGES ON TABLE public.services FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.services TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.services TO service_role;

DO $verify_services_table_privileges$
BEGIN
  IF NOT has_table_privilege('anon', 'public.services', 'SELECT')
    OR NOT has_table_privilege('authenticated', 'public.services', 'SELECT')
    OR NOT has_table_privilege('authenticated', 'public.services', 'INSERT')
    OR NOT has_table_privilege('authenticated', 'public.services', 'UPDATE')
    OR NOT has_table_privilege('authenticated', 'public.services', 'DELETE')
    OR NOT has_table_privilege('service_role', 'public.services', 'SELECT')
    OR NOT has_table_privilege('service_role', 'public.services', 'INSERT')
    OR NOT has_table_privilege('service_role', 'public.services', 'UPDATE')
    OR NOT has_table_privilege('service_role', 'public.services', 'DELETE') THEN
    RAISE EXCEPTION
      'SECURITY_ASSERTION_FAILED: services table privileges must support public reads, tenant-scoped authenticated writes, and trusted server access';
  END IF;

  IF has_table_privilege('anon', 'public.services', 'INSERT')
    OR has_table_privilege('anon', 'public.services', 'UPDATE')
    OR has_table_privilege('anon', 'public.services', 'DELETE') THEN
    RAISE EXCEPTION
      'SECURITY_ASSERTION_FAILED: anonymous users must not write services';
  END IF;
END
$verify_services_table_privileges$;

NOTIFY pgrst, 'reload schema';

COMMIT;

