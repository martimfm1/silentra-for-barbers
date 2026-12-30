begin;

create or replace function private.prevent_booking_over_accepted_special_hour_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_conflict boolean;
begin
  if new.barbershop_id is null
    or new.status not in ('pending', 'scheduled') then
    return new;
  end if;

  -- Match the lock used by create_booking_atomic and the special-hour decision
  -- RPC, so a booking and an acceptance cannot pass each other's checks.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  v_start := new.date_hour;
  v_end := v_start + pg_catalog.make_interval(
    mins => greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
      + greatest(0, least(coalesce(new.buffer_minutes, 0), 120))
  );

  select exists (
    select 1
    from public.special_hour_requests request
    join public.services service
      on service.id = request.service_id
     and service.barbershop_id = request.barbershop_id
    left join public.professionals professional
      on professional.id = request.professional_id
     and professional.barbershop_id = request.barbershop_id
    where request.barbershop_id = new.barbershop_id
      and request.status = 'accepted'
      and (new.professional_id is null or request.professional_id = new.professional_id)
      and request.requested_at < v_end
      and request.requested_at + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(service.duration, 30), 1440))
          + greatest(0, least(greatest(coalesce(professional.buffer_minutes, 0), coalesce(service.buffer_minutes, 0)), 120))
      ) > v_start
  ) into v_conflict;

  if v_conflict then
    raise exception using errcode = '23P01',
      message = 'BOOKING_CONFLICT_WITH_ACCEPTED_SPECIAL_HOUR_REQUEST';
  end if;

  return new;
end;
$function$;

revoke all on function private.prevent_booking_over_accepted_special_hour_request()
  from public, anon, authenticated;
grant execute on function private.prevent_booking_over_accepted_special_hour_request()
  to service_role;

drop trigger if exists appointments_prevent_accepted_special_hour_overlap
  on public.appointments;
create trigger appointments_prevent_accepted_special_hour_overlap
before insert or update of barbershop_id, professional_id, date_hour, duration_minutes, buffer_minutes, status
on public.appointments
for each row
execute function private.prevent_booking_over_accepted_special_hour_request();

comment on function private.prevent_booking_over_accepted_special_hour_request() is
  'Prevents normal appointment writes from overlapping accepted special-hour requests under the shared tenant booking lock.';

commit;
