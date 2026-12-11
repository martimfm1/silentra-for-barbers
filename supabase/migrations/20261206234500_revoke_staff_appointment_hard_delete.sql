begin;

-- Normal cancellation, completion, payment review and rescheduling are
-- performed by dedicated server-side APIs. Do not let authenticated clients
-- update appointment rows directly through the Data API: broad row UPDATE
-- permissions expose payment fields and bypass action-specific API guards.
drop policy if exists appointments_staff_update_tenant
  on public.appointments;

revoke update on table public.appointments
  from public, anon, authenticated;

-- Manual dashboard booking creation still uses authenticated INSERT. Restrict
-- that path to booking data only: payment settlement, prepayment review and
-- product-sale snapshots must be written by trusted server-side APIs/RPCs.
create or replace function private.guard_authenticated_appointment_financial_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if auth.role() = 'authenticated'
    and (
      new.payment_method is not null
      or new.payment_status is not null
      or new.payment_amount is not null
      or new.payment_expires_at is not null
      or new.payment_reviewed_at is not null
      or coalesce(new.value_products, 0) <> 0
      or nullif(pg_catalog.btrim(coalesce(new.description_products, '')), '') is not null
      or new.products_sold is distinct from '[]'::jsonb
    )
  then
    raise exception using
      errcode = '42501',
      message = 'APPOINTMENT_PAYMENT_FIELDS_SERVER_ONLY';
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_authenticated_appointment_financial_insert()
  from public, anon, authenticated;
grant execute on function private.guard_authenticated_appointment_financial_insert()
  to service_role;

drop trigger if exists a0_guard_authenticated_appointment_financial_insert
  on public.appointments;
create trigger a0_guard_authenticated_appointment_financial_insert
before insert on public.appointments
for each row
execute function private.guard_authenticated_appointment_financial_insert();

do $appointment_update_privilege_check$
begin
  if has_table_privilege('anon', 'public.appointments', 'UPDATE') then
    raise exception 'anon must not retain UPDATE on appointments';
  end if;

  if has_table_privilege('authenticated', 'public.appointments', 'UPDATE') then
    raise exception 'authenticated must not retain UPDATE on appointments';
  end if;

  if exists (
    select 1
    from pg_catalog.pg_attribute as attribute
    where attribute.attrelid = 'public.appointments'::regclass
      and attribute.attnum > 0
      and not attribute.attisdropped
      and has_column_privilege(
        'authenticated',
        'public.appointments',
        attribute.attname,
        'UPDATE'
      )
  ) then
    raise exception 'authenticated must not retain column-level UPDATE on appointments';
  end if;

  if not has_table_privilege('service_role', 'public.appointments', 'UPDATE') then
    raise exception 'service_role must retain backend UPDATE capability';
  end if;

  if not has_table_privilege('authenticated', 'public.appointments', 'INSERT') then
    raise exception 'authenticated must retain authorized manual booking INSERT capability';
  end if;
end;
$appointment_update_privilege_check$;

-- Normal cancellation remains a logical transition handled by the dedicated
-- booking APIs. Hard deletion can cascade-delete attendance, reminders,
-- waitlist and review evidence, while SET NULL can detach financial references.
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
