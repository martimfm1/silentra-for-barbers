-- Restore read-only Data API access for the dashboard's professional roster.
-- Professional writes must continue through the MFA-aware API/RPC path so that
-- team permissions and plan quotas cannot be bypassed with direct table writes.
REVOKE ALL PRIVILEGES ON TABLE public.professionals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.professionals TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.professionals TO service_role;

DO $verify_professional_table_privileges$
BEGIN
  IF NOT has_table_privilege('authenticated', 'public.professionals', 'SELECT')
    OR has_table_privilege('authenticated', 'public.professionals', 'INSERT')
    OR has_table_privilege('authenticated', 'public.professionals', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.professionals', 'DELETE')
    OR has_table_privilege('anon', 'public.professionals', 'SELECT')
    OR has_table_privilege('anon', 'public.professionals', 'INSERT')
    OR has_table_privilege('anon', 'public.professionals', 'UPDATE')
    OR has_table_privilege('anon', 'public.professionals', 'DELETE')
    OR NOT has_table_privilege('service_role', 'public.professionals', 'SELECT')
    OR NOT has_table_privilege('service_role', 'public.professionals', 'INSERT')
    OR NOT has_table_privilege('service_role', 'public.professionals', 'UPDATE')
    OR NOT has_table_privilege('service_role', 'public.professionals', 'DELETE')
  THEN
    RAISE EXCEPTION
      'SECURITY_ASSERTION_FAILED: professional privileges must remain tenant-RLS controlled and unavailable to anon';
  END IF;
END
$verify_professional_table_privileges$;
