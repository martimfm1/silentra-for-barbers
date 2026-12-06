begin;

create table if not exists public.appointment_attendance_records (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  outcome text not null
    constraint appointment_attendance_records_outcome_check
    check (outcome in ('no_show', 'late_cancelled')),
  note text not null
    constraint appointment_attendance_records_note_check
    check (char_length(btrim(note)) between 3 and 500),
  recorded_by uuid not null,
  recorded_by_name text not null
    constraint appointment_attendance_records_actor_name_check
    check (char_length(btrim(recorded_by_name)) between 1 and 120),
  recorded_at timestamptz not null default now()
);

create index if not exists appointment_attendance_records_shop_outcome_idx
  on public.appointment_attendance_records (barbershop_id, outcome, recorded_at desc);

alter table public.appointment_attendance_records enable row level security;

-- Classification details are internal operational data. Only trusted server
-- routes may read or mutate them; direct browser access is intentionally denied.
revoke all on table public.appointment_attendance_records from public, anon, authenticated;
grant select, insert, update, delete on table public.appointment_attendance_records to service_role;

create or replace function public.set_appointment_attendance_classification(
  p_barbershop_id uuid,
  p_appointment_id uuid,
  p_actor_id uuid,
  p_actor_name text,
  p_outcome text,
  p_note text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_appointment record;
  v_existing public.appointment_attendance_records;
  v_note text := btrim(coalesce(p_note, ''));
  v_actor_name text := left(btrim(coalesce(p_actor_name, '')), 120);
begin
  if p_barbershop_id is null
    or p_appointment_id is null
    or p_actor_id is null
    or v_actor_name = ''
    or char_length(v_note) < 3
    or char_length(v_note) > 500
  then
    raise exception using errcode = '22023', message = 'APPOINTMENT_ATTENDANCE_INVALID_INPUT';
  end if;

  if p_outcome is null or p_outcome not in ('no_show', 'late_cancelled', 'remove') then
    raise exception using errcode = '22023', message = 'APPOINTMENT_ATTENDANCE_INVALID_OUTCOME';
  end if;

  -- Serialize classification changes with other attendance actions and with
  -- appointment status updates. No background job ever creates a classification.
  select
    appointment.id,
    appointment.status::text as status,
    appointment.date_hour,
    appointment.cancelled_at
  into v_appointment
  from public.appointments as appointment
  where appointment.id = p_appointment_id
    and appointment.barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'APPOINTMENT_ATTENDANCE_APPOINTMENT_NOT_FOUND';
  end if;

  select *
    into v_existing
  from public.appointment_attendance_records as record
  where record.appointment_id = p_appointment_id
    and record.barbershop_id = p_barbershop_id
  for update;

  if p_outcome = 'remove' then
    if not found then
      raise exception using errcode = 'P0001', message = 'APPOINTMENT_ATTENDANCE_NOT_FOUND';
    end if;

    delete from public.appointment_attendance_records
    where id = v_existing.id;

    insert into public.audit_logs (
      action,
      entity_type,
      entity_id,
      barbershop_id,
      actor_id,
      actor_type,
      actor_name,
      metadata
    ) values (
      'appointment.attendance_classification_removed',
      'appointment',
      p_appointment_id::text,
      p_barbershop_id,
      p_actor_id,
      'staff',
      v_actor_name,
      jsonb_build_object(
        'previousOutcome', v_existing.outcome,
        'reason', v_note
      )
    );

    return jsonb_build_object(
      'outcome', null,
      'removedOutcome', v_existing.outcome
    );
  end if;

  if found then
    raise exception using errcode = 'P0001', message = 'APPOINTMENT_ATTENDANCE_ALREADY_CLASSIFIED';
  end if;

  if p_outcome = 'no_show' then
    if v_appointment.status <> 'scheduled'
      or v_appointment.date_hour > pg_catalog.clock_timestamp()
    then
      raise exception using errcode = 'P0001', message = 'APPOINTMENT_NO_SHOW_NOT_ELIGIBLE';
    end if;
  elsif p_outcome = 'late_cancelled' then
    if v_appointment.status <> 'cancelled'
      or v_appointment.cancelled_at is null
    then
      raise exception using errcode = 'P0001', message = 'APPOINTMENT_LATE_CANCELLATION_NOT_ELIGIBLE';
    end if;
  end if;

  insert into public.appointment_attendance_records (
    barbershop_id,
    appointment_id,
    outcome,
    note,
    recorded_by,
    recorded_by_name
  ) values (
    p_barbershop_id,
    p_appointment_id,
    p_outcome,
    v_note,
    p_actor_id,
    v_actor_name
  ) returning * into v_existing;

  insert into public.audit_logs (
    action,
    entity_type,
    entity_id,
    barbershop_id,
    actor_id,
    actor_type,
    actor_name,
    metadata
  ) values (
    'appointment.attendance_classified',
    'appointment',
    p_appointment_id::text,
    p_barbershop_id,
    p_actor_id,
    'staff',
    v_actor_name,
    jsonb_build_object(
      'outcome', p_outcome,
      'reason', v_note,
      'scheduledAt', v_appointment.date_hour,
      'cancelledAt', v_appointment.cancelled_at
    )
  );

  return jsonb_build_object(
    'outcome', v_existing.outcome,
    'note', v_existing.note,
    'recordedAt', v_existing.recorded_at,
    'recordedByName', v_existing.recorded_by_name
  );
end;
$function$;

revoke all on function public.set_appointment_attendance_classification(uuid, uuid, uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.set_appointment_attendance_classification(uuid, uuid, uuid, text, text, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
