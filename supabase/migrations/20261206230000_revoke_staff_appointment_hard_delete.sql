begin;

-- Normal cancellation is a logical status transition handled by the dedicated
-- booking APIs. Do not let authenticated dashboard clients hard-delete
-- appointments through the Data API: cascading foreign keys can erase related
-- attendance, reminders, waitlist and review evidence, while SET NULL can
-- detach financial and operational records.
drop policy if exists appointments_staff_delete_tenant
  on public.appointments;

revoke delete on table public.appointments
  from public, anon, authenticated;

do $appointment_delete_privilege_check$
begin
  if has_table_privilege('anon', 'public.appointments', 'DELETE') then
    raise exception 'anon must not retain DELETE on appointments';
  end if;

  if has_table_privilege('authenticated', 'public.appointments', 'DELETE') then
    raise exception 'authenticated must not retain DELETE on appointments';
  end if;

  if not has_table_privilege('service_role', 'public.appointments', 'DELETE') then
    raise exception 'service_role must retain backend DELETE capability';
  end if;
end;
$appointment_delete_privilege_check$;

notify pgrst, 'reload schema';

commit;
