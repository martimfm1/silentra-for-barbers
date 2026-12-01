begin;

alter table public.barbershops
  add column if not exists auto_reminders_two_hours boolean not null default false,
  add column if not exists customer_reschedule_limit smallint not null default 0;

alter table public.appointments
  add column if not exists customer_reschedule_count smallint not null default 0;

alter table public.appointment_reminder_outbox
  add column if not exists reminder_type text not null default '24h';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'barbershops_customer_reschedule_limit_check'
      and conrelid = 'public.barbershops'::regclass
  ) then
    alter table public.barbershops
      add constraint barbershops_customer_reschedule_limit_check
      check (customer_reschedule_limit between 0 and 10);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'appointments_customer_reschedule_count_check'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_customer_reschedule_count_check
      check (customer_reschedule_count between 0 and 50);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'barbershops_auto_reminders_two_hours_check'
      and conrelid = 'public.barbershops'::regclass
  ) then
    alter table public.barbershops
      add constraint barbershops_auto_reminders_two_hours_check
      check (not auto_reminders_two_hours or auto_reminders);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'appointment_reminder_outbox_type_check'
      and conrelid = 'public.appointment_reminder_outbox'::regclass
  ) then
    alter table public.appointment_reminder_outbox
      add constraint appointment_reminder_outbox_type_check
      check (reminder_type in ('24h', '2h'));
  end if;
end;
$$;

grant select (auto_reminders_two_hours, customer_reschedule_limit)
  on table public.barbershops to authenticated;

comment on column public.barbershops.auto_reminders_two_hours is
  'When automatic reminders are enabled, also send an optional reminder two hours before a confirmed appointment.';
comment on column public.barbershops.customer_reschedule_limit is
  'Maximum customer self-service changes to the same appointment. Zero means no limit.';
comment on column public.appointments.customer_reschedule_count is
  'Number of successful self-service changes made by the customer for this appointment.';
comment on column public.appointment_reminder_outbox.reminder_type is
  'Reminder lead time: 24h is the original reminder and 2h is the optional same-day reminder.';

create or replace function public.update_barbershop_config(
  p_barbershop_id uuid,
  p_config jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_cancellation_hours integer;
  v_cancellation_raw text;
  v_default_language text;
  v_booking_notice_minutes integer;
  v_booking_notice_raw text;
  v_customer_reschedule_limit integer;
  v_customer_reschedule_limit_raw text;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null
     or p_config is null
     or jsonb_typeof(p_config) <> 'object' then
    raise exception 'invalid barbershop config';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id = p_barbershop_id
      and u.role in ('owner', 'admin')
  ) then
    raise exception 'barbershop update not permitted';
  end if;

  v_plan := public.get_effective_billing_plan_for_barbershop(p_barbershop_id);

  if p_config ? 'default_language' then
    v_default_language := lower(btrim(p_config->>'default_language'));
    if v_default_language not in ('pt', 'en') then
      raise exception 'invalid default language';
    end if;
  end if;

  if p_config ? 'time_limit_cancellation_hours' then
    v_cancellation_raw := nullif(btrim(p_config->>'time_limit_cancellation_hours'), '');

    if v_cancellation_raw is null or v_cancellation_raw !~ '^[0-9]+$' then
      raise exception 'invalid cancellation window';
    end if;

    begin
      v_cancellation_hours := v_cancellation_raw::integer;
    exception
      when numeric_value_out_of_range or invalid_text_representation then
        raise exception 'invalid cancellation window';
    end;

    if v_cancellation_hours < 0 or v_cancellation_hours > 720 then
      raise exception 'invalid cancellation window';
    end if;
  end if;

  if p_config ? 'minimum_booking_notice_minutes' then
    v_booking_notice_raw := nullif(btrim(p_config->>'minimum_booking_notice_minutes'), '');
    if v_booking_notice_raw is null or v_booking_notice_raw !~ '^[0-9]+$' then raise exception 'invalid minimum booking notice'; end if;
    begin v_booking_notice_minutes := v_booking_notice_raw::integer;
    exception when numeric_value_out_of_range or invalid_text_representation then raise exception 'invalid minimum booking notice'; end;
    if v_booking_notice_minutes < 0 or v_booking_notice_minutes > 43200 then raise exception 'invalid minimum booking notice'; end if;
  end if;

  if p_config ? 'customer_reschedule_limit' then
    v_customer_reschedule_limit_raw := nullif(btrim(p_config->>'customer_reschedule_limit'), '');
    if v_customer_reschedule_limit_raw is null or v_customer_reschedule_limit_raw !~ '^[0-9]+$' then
      raise exception 'invalid customer reschedule limit';
    end if;
    begin
      v_customer_reschedule_limit := v_customer_reschedule_limit_raw::integer;
    exception
      when numeric_value_out_of_range or invalid_text_representation then
        raise exception 'invalid customer reschedule limit';
    end;
    if v_customer_reschedule_limit < 0 or v_customer_reschedule_limit > 10 then
      raise exception 'invalid customer reschedule limit';
    end if;
  end if;

  if coalesce(v_plan, 'free') not in ('pro', 'enterprise')
     and (
       (
         p_config ? 'auto_confirm_bookings'
         and coalesce((p_config->>'auto_confirm_bookings')::boolean, false)
       )
       or (
         p_config ? 'auto_complete_bookings'
         and coalesce((p_config->>'auto_complete_bookings')::boolean, false)
       )
     ) then
    raise exception using
      errcode = '42501',
      message = 'AUTOMATIC_BOOKING_SETTINGS_PRO_REQUIRED';
  end if;

  update public.barbershops b
  set
    name = case
      when p_config ? 'name' then nullif(btrim(p_config->>'name'), '')
      else b.name
    end,
    phone = case
      when p_config ? 'phone' then nullif(btrim(p_config->>'phone'), '')
      else b.phone
    end,
    address = case
      when p_config ? 'address' then nullif(btrim(p_config->>'address'), '')
      else b.address
    end,
    opening_time = case
      when p_config ? 'opening_time' then nullif(p_config->>'opening_time', '')::time
      else b.opening_time
    end,
    closing_time = case
      when p_config ? 'closing_time' then nullif(p_config->>'closing_time', '')::time
      else b.closing_time
    end,
    lunch_start = case
      when p_config ? 'lunch_start' then nullif(p_config->>'lunch_start', '')::time
      else b.lunch_start
    end,
    lunch_end = case
      when p_config ? 'lunch_end' then nullif(p_config->>'lunch_end', '')::time
      else b.lunch_end
    end,
    closed_days = case
      when p_config ? 'closed_days' then nullif(btrim(p_config->>'closed_days'), '')
      else b.closed_days
    end,
    allow_online_bookings = case
      when p_config ? 'allow_online_bookings' then coalesce((p_config->>'allow_online_bookings')::boolean, false)
      else b.allow_online_bookings
    end,
    auto_reminders = case
      when p_config ? 'auto_reminders' then coalesce((p_config->>'auto_reminders')::boolean, false)
      else b.auto_reminders
    end,
    auto_reminders_two_hours = case
      when p_config ? 'auto_reminders'
       and coalesce((p_config->>'auto_reminders')::boolean, false) is false
      then false
      when p_config ? 'auto_reminders_two_hours'
      then coalesce((p_config->>'auto_reminders_two_hours')::boolean, false)
      else b.auto_reminders_two_hours
    end,
    customer_reschedule_limit = case
      when p_config ? 'customer_reschedule_limit' then v_customer_reschedule_limit
      else b.customer_reschedule_limit
    end,
    auto_confirm_bookings = case
      when p_config ? 'auto_confirm_bookings' then coalesce((p_config->>'auto_confirm_bookings')::boolean, false)
      else b.auto_confirm_bookings
    end,
    auto_complete_bookings = case
      when p_config ? 'auto_complete_bookings' then coalesce((p_config->>'auto_complete_bookings')::boolean, false)
      else b.auto_complete_bookings
    end,
    time_limit_cancellation_hours = case
      when p_config ? 'time_limit_cancellation_hours' then v_cancellation_hours
      else b.time_limit_cancellation_hours
    end,
    minimum_booking_notice_minutes = case
      when p_config ? 'minimum_booking_notice_minutes' then v_booking_notice_minutes
      else b.minimum_booking_notice_minutes
    end,
    require_birth_date = case
      when p_config ? 'require_birth_date' then coalesce((p_config->>'require_birth_date')::boolean, false)
      else b.require_birth_date
    end,
    periodic_reports_daily_enabled = case
      when p_config ? 'periodic_reports_daily_enabled' then coalesce((p_config->>'periodic_reports_daily_enabled')::boolean, false)
      else b.periodic_reports_daily_enabled
    end,
    periodic_reports_weekly_enabled = case
      when p_config ? 'periodic_reports_weekly_enabled' then coalesce((p_config->>'periodic_reports_weekly_enabled')::boolean, false)
      else b.periodic_reports_weekly_enabled
    end,
    periodic_reports_monthly_enabled = case
      when p_config ? 'periodic_reports_monthly_enabled' then coalesce((p_config->>'periodic_reports_monthly_enabled')::boolean, false)
      else b.periodic_reports_monthly_enabled
    end,
    periodic_reports_daily_enabled_at = case
      when p_config ? 'periodic_reports_daily_enabled'
       and coalesce((p_config->>'periodic_reports_daily_enabled')::boolean, false)
       and not b.periodic_reports_daily_enabled
      then now()
      else b.periodic_reports_daily_enabled_at
    end,
    periodic_reports_weekly_enabled_at = case
      when p_config ? 'periodic_reports_weekly_enabled'
       and coalesce((p_config->>'periodic_reports_weekly_enabled')::boolean, false)
       and not b.periodic_reports_weekly_enabled
      then now()
      else b.periodic_reports_weekly_enabled_at
    end,
    periodic_reports_monthly_enabled_at = case
      when p_config ? 'periodic_reports_monthly_enabled'
       and coalesce((p_config->>'periodic_reports_monthly_enabled')::boolean, false)
       and not b.periodic_reports_monthly_enabled
      then now()
      else b.periodic_reports_monthly_enabled_at
    end,
    default_language = case
      when p_config ? 'default_language' then v_default_language
      else b.default_language
    end,
    updated_at = now()
  where b.id = p_barbershop_id;

  if not found then
    raise exception 'barbershop not found';
  end if;
end;
$$;


revoke all on function public.update_barbershop_config(uuid, jsonb) from public;
grant execute on function public.update_barbershop_config(uuid, jsonb) to authenticated;

create or replace function public.enqueue_appointment_reminder(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment public.appointments;
  v_enabled boolean;
  v_two_hours_enabled boolean;
  v_plan text;
  v_due_at timestamptz;
begin
  select * into v_appointment
  from public.appointments
  where id = p_appointment_id;

  if not found then return; end if;

  select b.auto_reminders, b.auto_reminders_two_hours
  into v_enabled, v_two_hours_enabled
  from public.barbershops b
  where b.id = v_appointment.barbershop_id;

  if v_appointment.status <> 'scheduled'
     or coalesce(v_enabled, false) is not true then
    update public.appointment_reminder_outbox
    set status = 'cancelled', updated_at = now(), locked_at = null
    where appointment_id = p_appointment_id
      and status in ('pending', 'processing');
    return;
  end if;

  update public.appointment_reminder_outbox
  set status = 'cancelled', updated_at = now(), locked_at = null
  where appointment_id = p_appointment_id
    and status in ('pending', 'processing')
    and scheduled_for is distinct from case
      when reminder_type = '2h'
        then v_appointment.date_hour - interval '2 hours'
      else v_appointment.date_hour - interval '24 hours'
    end;

  select public.get_effective_billing_plan_for_barbershop(v_appointment.barbershop_id)
  into v_plan;

  if coalesce(v_plan, 'free') not in ('pro', 'enterprise') then
    update public.appointment_reminder_outbox
    set status = 'cancelled', updated_at = now(), locked_at = null
    where appointment_id = p_appointment_id
      and status in ('pending', 'processing');
    return;
  end if;

  if v_appointment.date_hour > now() + interval '24 hours' then
    v_due_at := v_appointment.date_hour - interval '24 hours';
    insert into public.appointment_reminder_outbox (
      appointment_id, barbershop_id, scheduled_for, reminder_type, available_at
    ) values (
      v_appointment.id, v_appointment.barbershop_id, v_due_at, '24h', v_due_at
    )
    on conflict (appointment_id, scheduled_for) where status <> 'cancelled' do nothing;
  end if;

  if coalesce(v_two_hours_enabled, false)
     and v_appointment.date_hour > now() + interval '2 hours' then
    v_due_at := v_appointment.date_hour - interval '2 hours';
    insert into public.appointment_reminder_outbox (
      appointment_id, barbershop_id, scheduled_for, reminder_type, available_at
    ) values (
      v_appointment.id, v_appointment.barbershop_id, v_due_at, '2h', v_due_at
    )
    on conflict (appointment_id, scheduled_for) where status <> 'cancelled' do nothing;
  else
    update public.appointment_reminder_outbox
    set status = 'cancelled', updated_at = now(), locked_at = null
    where appointment_id = p_appointment_id
      and reminder_type = '2h'
      and status in ('pending', 'processing');
  end if;
end;
$$;

revoke all on function public.enqueue_appointment_reminder(uuid) from public, anon, authenticated;
grant execute on function public.enqueue_appointment_reminder(uuid) to service_role;

create or replace function public.sync_barbershop_appointment_reminders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment_id uuid;
begin
  if new.auto_reminders is true then
    for v_appointment_id in
      select a.id
      from public.appointments a
      where a.barbershop_id = new.id
        and a.status = 'scheduled'
        and a.date_hour > now() + interval '2 hours'
    loop
      perform public.enqueue_appointment_reminder(v_appointment_id);
    end loop;
  else
    update public.appointment_reminder_outbox
    set status = 'cancelled', updated_at = now(), locked_at = null
    where barbershop_id = new.id
      and status in ('pending', 'processing');
  end if;
  return new;
end;
$$;

revoke all on function public.sync_barbershop_appointment_reminders() from public, anon, authenticated;

drop trigger if exists barbershops_sync_appointment_reminders on public.barbershops;
create trigger barbershops_sync_appointment_reminders
after update of auto_reminders, auto_reminders_two_hours
on public.barbershops
for each row
when (
  old.auto_reminders is distinct from new.auto_reminders
  or old.auto_reminders_two_hours is distinct from new.auto_reminders_two_hours
)
execute function public.sync_barbershop_appointment_reminders();

drop trigger if exists barbershops_enforce_appointment_reminders_plan on public.barbershops;
create trigger barbershops_enforce_appointment_reminders_plan
before insert or update of auto_reminders, auto_reminders_two_hours
on public.barbershops
for each row
execute function public.enforce_appointment_reminders_plan();

drop function if exists public.claim_appointment_reminder_events(integer);

create function public.claim_appointment_reminder_events(p_batch_size integer default 100)
returns table (
  id uuid,
  appointment_id uuid,
  barbershop_id uuid,
  scheduled_for timestamptz,
  reminder_type text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidates as (
    select o.id
    from public.appointment_reminder_outbox o
    where o.status = 'pending'
      and o.available_at <= now()
      and o.attempts < 8
    order by o.available_at asc, o.created_at asc
    for update skip locked
    limit greatest(1, least(coalesce(p_batch_size, 100), 250))
  )
  update public.appointment_reminder_outbox o
  set status = 'processing',
      attempts = o.attempts + 1,
      locked_at = now(),
      updated_at = now(),
      last_error = null
  from candidates c
  where o.id = c.id
  returning o.id, o.appointment_id, o.barbershop_id, o.scheduled_for, o.reminder_type, o.attempts;
end;
$$;

revoke all on function public.claim_appointment_reminder_events(integer) from public, anon, authenticated;
grant execute on function public.claim_appointment_reminder_events(integer) to service_role;

notify pgrst, 'reload schema';

commit;
