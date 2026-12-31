begin;

-- A customer declaration is distinct from payment validation by staff.
alter table public.appointments
  add column if not exists payment_reported_at timestamptz;

comment on column public.appointments.payment_reported_at is
  'When the customer declared that an MB WAY prepayment had been sent. This is not proof of receipt or staff validation.';

drop index if exists public.appointments_mbway_expiry_idx;
create index if not exists appointments_mbway_expiry_idx
  on public.appointments (payment_expires_at)
  where status = 'pending'
    and payment_status = 'awaiting_review'
    and payment_reported_at is null;

-- Preserve the latest atomic booking implementation while making reported
-- payments continue to hold capacity after the initial 15-minute window.
do $booking_rpc$
declare
  v_definition text;
  v_updated text;
begin
  select pg_catalog.pg_get_functiondef(
    'public.create_booking_atomic(uuid,uuid,uuid,timestamptz,integer,text,text,text,date,text)'::regprocedure
  ) into v_definition;

  v_updated := replace(
    v_definition,
    'and a.payment_expires_at <= now()',
    'and a.payment_expires_at <= now()' || E'\n        and a.payment_reported_at is null'
  );

  if v_updated = v_definition and position('a.payment_reported_at is null' in v_definition) = 0 then
    raise exception 'Could not safely update create_booking_atomic MB WAY expiry predicate';
  end if;

  if v_updated <> v_definition then
    execute v_updated;
  end if;
end;
$booking_rpc$;

-- Stop the old database-only expiry worker. The Vercel worker below now owns
-- both the atomic expiry transition and the customer notification.
do $unschedule_mbway_expiry$
declare
  v_job_id bigint;
begin
  if to_regclass('cron.job') is not null then
    for v_job_id in
      select jobid from cron.job
      where jobname = 'silentra-mbway-prepayment-expiry'
    loop
      perform cron.unschedule(v_job_id);
    end loop;
  end if;
end;
$unschedule_mbway_expiry$;

create or replace function public.expire_manual_mbway_prepayments()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_expired integer;
begin
  update public.appointments
  set
    status = 'cancelled',
    payment_status = 'expired',
    cancelled_at = pg_catalog.now(),
    cancellation_reason = 'Pré-pagamento MB WAY não comunicado dentro do prazo.'
  where status = 'pending'
    and payment_method = 'mbway'
    and payment_status = 'awaiting_review'
    and payment_reported_at is null
    and payment_expires_at is not null
    and payment_expires_at <= pg_catalog.now();

  get diagnostics v_expired = row_count;
  return v_expired;
end;
$function$;

revoke all on function public.expire_manual_mbway_prepayments()
  from public, anon, authenticated;
grant execute on function public.expire_manual_mbway_prepayments()
  to service_role;

-- Exclusion constraints are checked before AFTER triggers. Preserve the
-- existing advisory-lock cleanup, but never release a slot after the customer
-- has reported the payment within the original payment window.
create or replace function public.release_expired_mbway_holds_before_capacity_check()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_exclude_id uuid;
begin
  if pg_catalog.pg_trigger_depth() > 1 then
    return new;
  end if;

  if new.status not in (
    'pending'::public.appointment_status,
    'scheduled'::public.appointment_status
  ) then
    return new;
  end if;

  if tg_op = 'UPDATE'
    and old.payment_method = 'mbway'
    and old.payment_status in ('awaiting_review', 'expired')
    and old.payment_reported_at is null
    and old.payment_expires_at is not null
    and old.payment_expires_at <= pg_catalog.now()
  then
    raise exception using
      errcode = 'P0001',
      message = 'MBWAY_PREPAYMENT_EXPIRED';
  end if;

  if new.payment_status = 'awaiting_review'
    and new.payment_reported_at is null
    and new.payment_expires_at is not null
    and new.payment_expires_at <= pg_catalog.now()
  then
    raise exception using
      errcode = 'P0001',
      message = 'MBWAY_PREPAYMENT_EXPIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  v_exclude_id := case when tg_op = 'UPDATE' then old.id else null end;

  update public.appointments a
  set
    status = 'cancelled'::public.appointment_status,
    payment_status = 'expired',
    cancelled_at = pg_catalog.now(),
    cancellation_reason = 'Pré-pagamento MB WAY não comunicado dentro do prazo.'
  where a.barbershop_id = new.barbershop_id
    and a.id is distinct from v_exclude_id
    and a.status = 'pending'::public.appointment_status
    and a.payment_method = 'mbway'
    and a.payment_status = 'awaiting_review'
    and a.payment_reported_at is null
    and a.payment_expires_at is not null
    and a.payment_expires_at <= pg_catalog.now();

  return new;
end;
$function$;

revoke all on function public.release_expired_mbway_holds_before_capacity_check()
  from public, anon, authenticated, service_role;

drop trigger if exists a_release_expired_mbway_holds_before_capacity_check
  on public.appointments;
create trigger a_release_expired_mbway_holds_before_capacity_check
before insert or update of
  barbershop_id, professional_id, date_hour, duration_minutes, status
on public.appointments
for each row
execute function public.release_expired_mbway_holds_before_capacity_check();

-- The overlap trigger uses the same expiry boundary as the booking RPC.
create or replace function public.enforce_appointment_capacity_overlap()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $function$
begin
  if new.status not in (
    'pending'::public.appointment_status,
    'scheduled'::public.appointment_status
  ) or (
    new.payment_status = 'awaiting_review'
    and new.payment_reported_at is null
    and new.payment_expires_at is not null
    and new.payment_expires_at <= pg_catalog.now()
  ) then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.barbershop_id::text, 0)
  );

  if exists (
    select 1
    from public.appointments a
    where a.barbershop_id = new.barbershop_id
      and a.id is distinct from new.id
      and a.status in (
        'pending'::public.appointment_status,
        'scheduled'::public.appointment_status
      )
      and not (
        a.payment_status = 'awaiting_review'
        and a.payment_reported_at is null
        and a.payment_expires_at is not null
        and a.payment_expires_at <= pg_catalog.now()
      )
      and a.date_hour < new.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(new.duration_minutes, 30), 1440))
      )
      and a.date_hour + pg_catalog.make_interval(
        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440))
      ) > new.date_hour
      and (
        new.professional_id is null
        or a.professional_id is null
        or a.professional_id = new.professional_id
      )
  ) then
    raise exception using
      errcode = '23P01',
      message = 'BOOKING_CONFLICT';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_appointment_capacity_overlap()
  from public, anon, authenticated, service_role;

-- Reported payments are appointment events for barbers with agenda access.
create or replace function private.create_appointment_dashboard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_type text;
  v_metadata jsonb;
  v_notify_payment boolean := false;
begin
  if tg_op = 'INSERT' then
    v_notify_payment := new.payment_status = 'awaiting_review';
  elsif tg_op = 'UPDATE' then
    v_notify_payment :=
      old.payment_status is distinct from new.payment_status
      and new.payment_status is not null;
  end if;

  if v_notify_payment then
    insert into public.dashboard_notifications (
      barbershop_id, recipient_user_id, type, entity_id, metadata
    )
    select
      new.barbershop_id,
      profile.id,
      'payment.updated',
      new.id,
      pg_catalog.jsonb_build_object(
        'paymentStatus', new.payment_status,
        'paymentAmount', new.payment_amount
      )
    from public.users as profile
    where profile.barbershop_id = new.barbershop_id
      and private.user_has_barbershop_permission(
        profile.id,
        new.barbershop_id,
        array['billing']::text[]
      );
  end if;

  if tg_op = 'INSERT' then
    v_type := 'appointment.created';
  elsif new.status is distinct from old.status
    and pg_catalog.lower(new.status::text) in ('cancelled', 'canceled') then
    v_type := 'appointment.cancelled';
  elsif new.payment_reported_at is distinct from old.payment_reported_at
    and new.payment_reported_at is not null then
    v_type := 'appointment.payment_reported';
  elsif new.date_hour is distinct from old.date_hour then
    v_type := 'appointment.rescheduled';
  else
    v_type := null;
  end if;

  if v_type is null then
    return new;
  end if;

  v_metadata := pg_catalog.jsonb_build_object(
    'dateHour', new.date_hour,
    'status', new.status::text,
    'paymentStatus', new.payment_status,
    'paymentReportedAt', new.payment_reported_at,
    'paymentAmount', new.payment_amount
  );

  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    new.barbershop_id,
    profile.id,
    v_type,
    new.id,
    v_metadata
  from public.users as profile
  where profile.barbershop_id = new.barbershop_id
    and private.user_has_barbershop_permission(
      profile.id,
      new.barbershop_id,
      array['agenda', 'appointments']::text[]
    );

  return new;
end;
$function$;

revoke all on function private.create_appointment_dashboard_notifications()
  from public, anon, authenticated, service_role;

drop trigger if exists appointments_dashboard_notifications
  on public.appointments;
create trigger appointments_dashboard_notifications
after insert or update of
  status, date_hour, payment_status, payment_expires_at, payment_reported_at
on public.appointments
for each row
execute function private.create_appointment_dashboard_notifications();

-- Keep customer declarations server-only, just like all other settlement fields.
do $financial_insert_guard$
declare
  v_definition text;
  v_updated text;
begin
  select pg_catalog.pg_get_functiondef(
    'private.guard_authenticated_appointment_financial_insert()'::regprocedure
  ) into v_definition;
  v_updated := replace(
    v_definition,
    'or new.payment_reviewed_at is not null',
    'or new.payment_reviewed_at is not null' || E'\n      or new.payment_reported_at is not null'
  );
  if v_updated <> v_definition then
    execute v_updated;
  elsif position('new.payment_reported_at' in v_definition) = 0 then
    raise exception 'Could not safely update authenticated appointment insert guard';
  end if;
end;
$financial_insert_guard$;

notify pgrst, 'reload schema';

commit;
