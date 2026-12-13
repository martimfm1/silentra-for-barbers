-- Multi-location smart waitlist.
-- The location is carried from the cancelled appointment through matching and
-- notification. Legacy rows without a location remain isolated from location rows.

begin;

-- Rollout gate: branch waitlists remain disabled until isolation/concurrency QA passes.
alter table public.locations
  add column if not exists waitlist_enabled boolean not null default false;

-- Waitlist requests must carry the selected branch, not just the organization.
alter table public.booking_waitlist
  add column if not exists location_id uuid;

create unique index if not exists locations_parent_barbershop_id_id_uidx
  on public.locations (parent_barbershop_id, id);

do $waitlist_location$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'booking_waitlist_location_tenant_fkey'
      and conrelid = 'public.booking_waitlist'::regclass
  ) then
    alter table public.booking_waitlist
      add constraint booking_waitlist_location_tenant_fkey
      foreign key (barbershop_id, location_id)
      references public.locations(parent_barbershop_id, id)
      on delete restrict;
  end if;
end;
$waitlist_location$;

create index if not exists booking_waitlist_location_queue_idx
  on public.booking_waitlist (barbershop_id, location_id, status, preferred_date, created_at);

alter table public.booking_waitlist_vacancies
  add column if not exists location_id uuid,
  add column if not exists slot_starts_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'booking_waitlist_vacancies_location_tenant_fkey'
      and conrelid = 'public.booking_waitlist_vacancies'::regclass
  ) then
    alter table public.booking_waitlist_vacancies
      add constraint booking_waitlist_vacancies_location_tenant_fkey
      foreign key (barbershop_id, location_id)
      references public.locations(parent_barbershop_id, id)
      on delete restrict;
  end if;
end;
$$;

update public.booking_waitlist_vacancies v
set location_id = a.location_id,
    slot_starts_at = a.date_hour
from public.appointments a
where a.id = v.appointment_id
  and (v.location_id is distinct from a.location_id
    or v.slot_starts_at is null);

update public.booking_waitlist_vacancies
set slot_starts_at = (slot_date::text || ' ' || slot_time::text)::timestamp at time zone 'UTC'
where slot_starts_at is null;

create index if not exists booking_waitlist_vacancies_location_queue_idx
  on public.booking_waitlist_vacancies
    (barbershop_id, location_id, status, available_at, created_at);


-- Push delivery is an independent durable outbox. Email acceptance remains
-- authoritative; retries here can never cause the original email to be resent.
create table if not exists public.booking_waitlist_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  vacancy_id uuid not null unique references public.booking_waitlist_vacancies(id) on delete cascade,
  waitlist_id uuid not null references public.booking_waitlist(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  available_at timestamptz not null default now(),
  email_accepted_at timestamptz,
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_waitlist_push_deliveries_queue_idx
  on public.booking_waitlist_push_deliveries (status, available_at, created_at);

alter table public.booking_waitlist_push_deliveries enable row level security;
revoke all on table public.booking_waitlist_push_deliveries from public, anon, authenticated;
grant all on table public.booking_waitlist_push_deliveries to service_role;

-- Capture the exact location and absolute instant from the cancelled appointment.
create or replace function public.enqueue_booking_waitlist_vacancy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
  v_timezone text := 'UTC';
  v_slot_date date;
  v_slot_time time;
begin
  if new.status::text <> 'cancelled'
     or (tg_op = 'UPDATE' and old.status::text = 'cancelled')
     or new.service_id is null
     or new.date_hour <= now() then
    return new;
  end if;

  select s.id into v_shop_id
  from public.shops s
  where s.barbershop_id = new.barbershop_id
  limit 1;

  if v_shop_id is null then return new; end if;

  if new.location_id is not null then
    select l.timezone into v_timezone
    from public.locations l
    where l.id = new.location_id
      and l.parent_barbershop_id = new.barbershop_id
      and l.active = true
      and l.booking_enabled = true;

    if not found then return new; end if;
  else
    -- Legacy no-location tenants keep the previous UTC semantics. A tenant
    -- with active locations must never silently turn a branch vacancy global.
    if exists (
      select 1 from public.locations l
      where l.parent_barbershop_id = new.barbershop_id and l.active = true
    ) then
      return new;
    end if;
  end if;

  v_slot_date := (new.date_hour at time zone v_timezone)::date;
  v_slot_time := (new.date_hour at time zone v_timezone)::time;

  insert into public.booking_waitlist_vacancies (
    appointment_id, barbershop_id, shop_id, service_id, professional_id,
    location_id, slot_starts_at, slot_date, slot_time, duration_minutes,
    status, available_at
  )
  values (
    new.id, new.barbershop_id, v_shop_id, new.service_id, new.professional_id,
    new.location_id, new.date_hour, v_slot_date, v_slot_time,
    greatest(1, least(coalesce(new.duration_minutes, 30), 1440)),
    'pending', now()
  )
  on conflict (appointment_id) do update
  set barbershop_id = excluded.barbershop_id,
      shop_id = excluded.shop_id,
      service_id = excluded.service_id,
      professional_id = excluded.professional_id,
      location_id = excluded.location_id,
      slot_starts_at = excluded.slot_starts_at,
      slot_date = excluded.slot_date,
      slot_time = excluded.slot_time,
      duration_minutes = excluded.duration_minutes,
      status = 'pending',
      waitlist_id = null,
      offer_expires_at = null,
      available_at = now(),
      locked_at = null,
      sent_at = null,
      attempts = 0,
      last_error = null,
      updated_at = now()
  where public.booking_waitlist_vacancies.status in ('completed', 'no_match', 'failed');

  return new;
end;
$$;

-- An appointment consumes only capacity at its own location. It must not
-- invalidate an offer at a different branch in the same organization.
create or replace function public.sync_booking_waitlist_vacancies()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vacancy record;
  v_local_date date;
  v_local_time time;
  v_timezone text := 'UTC';
begin
  if new.status::text not in ('pending', 'scheduled') then return new; end if;

  if new.location_id is not null then
    select l.timezone into v_timezone
    from public.locations l
    where l.id = new.location_id
      and l.parent_barbershop_id = new.barbershop_id;
    if not found then return new; end if;
  elsif exists (
    select 1 from public.locations l
    where l.parent_barbershop_id = new.barbershop_id and l.active = true
  ) then
    return new;
  end if;

  v_local_date := (new.date_hour at time zone v_timezone)::date;
  v_local_time := (new.date_hour at time zone v_timezone)::time;

  for v_vacancy in
    select v.*
    from public.booking_waitlist_vacancies v
    where v.barbershop_id = new.barbershop_id
      and v.location_id is not distinct from new.location_id
      and v.status in ('pending', 'dispatching', 'offered')
      and v.slot_starts_at is not null
      and new.date_hour < v.slot_starts_at + make_interval(mins => v.duration_minutes)
      and new.date_hour + make_interval(mins => greatest(1, least(coalesce(new.duration_minutes, 30), 1440))) > v.slot_starts_at
      and (
        v.professional_id is null
        or new.professional_id is null
        or v.professional_id = new.professional_id
      )
    for update
  loop
    if v_vacancy.waitlist_id is not null then
      if new.date_hour = v_vacancy.slot_starts_at
         and new.service_id = v_vacancy.service_id
         and lower(coalesce(new.manual_email, '')) = (
           select lower(w.customer_email)
           from public.booking_waitlist w
           where w.id = v_vacancy.waitlist_id
         ) then
        update public.booking_waitlist
        set status = 'booked', linked_appointment_id = new.id,
            offer_expires_at = null, updated_at = now()
        where id = v_vacancy.waitlist_id and status = 'offered';
      else
        update public.booking_waitlist
        set status = 'waiting', offered_date = null, offered_time = null,
            offer_expires_at = null, updated_at = now()
        where id = v_vacancy.waitlist_id and status = 'offered';
      end if;
    end if;

    update public.booking_waitlist_vacancies
    set status = 'completed', offer_expires_at = null, locked_at = null,
        updated_at = now(), last_error = null
    where id = v_vacancy.id;
  end loop;

  return new;
end;
$$;

-- Replace the claim RPC so every lock, overlap and candidate predicate is
-- location-scoped. The row lock remains the single-offer concurrency guard.
drop function if exists public.claim_booking_waitlist_vacancies(integer);

create function public.claim_booking_waitlist_vacancies(p_batch_size integer default 25)
returns table (
  vacancy_id uuid,
  waitlist_id uuid,
  shop_id uuid,
  service_id uuid,
  professional_id uuid,
  barbershop_id uuid,
  location_id uuid,
  location_name text,
  location_timezone text,
  preferred_date date,
  offered_time time,
  offer_expires_at timestamptz,
  customer_name text,
  customer_email text,
  customer_phone text,
  service_name text,
  professional_name text,
  shop_name text,
  default_language text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vacancy record;
  v_waitlist_id uuid;
  v_expiry timestamptz;
  v_retry_at timestamptz;
  v_timezone text;
  v_local_date date;
  v_local_time time;
  v_day_key text;
  v_weekly_schedule jsonb;
begin
  perform public.recover_stale_booking_waitlist_offers();

  for v_vacancy in
    select v.*
    from public.booking_waitlist_vacancies v
    where v.status = 'pending'
      and v.available_at <= now()
      and v.attempts < 5
      and v.slot_starts_at > now()
      and (
        (v.location_id is not null and exists (
          select 1 from public.locations l
          where l.id = v.location_id
            and l.parent_barbershop_id = v.barbershop_id
            and l.active = true and l.booking_enabled = true
            and (
              (select count(*) from public.locations enabled_scope
               where enabled_scope.parent_barbershop_id = v.barbershop_id
                 and enabled_scope.active = true) <= 1
              or l.waitlist_enabled = true
            )
        ))
        or (v.location_id is null and not exists (
          select 1 from public.locations l
          where l.parent_barbershop_id = v.barbershop_id and l.active = true
        ))
      )
    order by v.created_at asc, v.id asc
    limit greatest(1, least(coalesce(p_batch_size, 25), 100))
    for update skip locked
  loop
    v_timezone := 'UTC';
    if v_vacancy.location_id is not null then
      select l.timezone into v_timezone
      from public.locations l
      where l.id = v_vacancy.location_id
        and l.parent_barbershop_id = v_vacancy.barbershop_id
        and l.active = true and l.booking_enabled = true
            and (
              (select count(*) from public.locations enabled_scope
               where enabled_scope.parent_barbershop_id = v_vacancy.barbershop_id
                 and enabled_scope.active = true) <= 1
              or l.waitlist_enabled = true
            );
      if not found then
        update public.booking_waitlist_vacancies
        set status = 'completed', updated_at = now(),
            last_error = 'Location is inactive or booking is disabled'
        where id = v_vacancy.id;
        continue;
      end if;
    end if;

    v_local_date := (v_vacancy.slot_starts_at at time zone v_timezone)::date;
    v_local_time := (v_vacancy.slot_starts_at at time zone v_timezone)::time;

    if v_vacancy.location_id is not null then
      v_day_key := case extract(isodow from v_local_date)::integer
        when 1 then 'monday' when 2 then 'tuesday' when 3 then 'wednesday'
        when 4 then 'thursday' when 5 then 'friday' when 6 then 'saturday'
        else 'sunday' end;
      select l.weekly_schedule into v_weekly_schedule
      from public.locations l
      where l.id = v_vacancy.location_id
        and l.parent_barbershop_id = v_vacancy.barbershop_id;

      if v_weekly_schedule is not null and (
        coalesce((v_weekly_schedule -> v_day_key ->> 'day_off')::boolean, false)
        or not exists (
          select 1
          from jsonb_array_elements(coalesce(v_weekly_schedule -> v_day_key -> 'work_intervals', '[]'::jsonb)) as interval_item(value)
          where (interval_item.value ->> 'start')::time <= v_local_time
            and (interval_item.value ->> 'end')::time >= v_local_time + make_interval(mins => v_vacancy.duration_minutes)
        )
        or exists (
          select 1
          from jsonb_array_elements(coalesce(v_weekly_schedule -> v_day_key -> 'break_intervals', '[]'::jsonb)) as interval_item(value)
          where v_local_time < (interval_item.value ->> 'end')::time
            and v_local_time + make_interval(mins => v_vacancy.duration_minutes) > (interval_item.value ->> 'start')::time
        )
      ) then
        update public.booking_waitlist_vacancies
        set status = 'completed', updated_at = now(),
            last_error = 'Slot is outside location opening hours or overlaps a break'
        where id = v_vacancy.id;
        continue;
      end if;
    end if;

    if v_local_date > (now() at time zone v_timezone)::date + 13 then
      update public.booking_waitlist_vacancies
      set status = 'completed', updated_at = now(),
          last_error = 'Slot is outside the public booking window'
      where id = v_vacancy.id;
      continue;
    end if;

    select max(coalesce(other.offer_expires_at, now() + interval '1 minute'))
      into v_retry_at
    from public.booking_waitlist_vacancies other
    where other.id <> v_vacancy.id
      and other.barbershop_id = v_vacancy.barbershop_id
      and other.location_id is not distinct from v_vacancy.location_id
      and other.slot_starts_at < v_vacancy.slot_starts_at + make_interval(mins => v_vacancy.duration_minutes)
      and other.slot_starts_at + make_interval(mins => other.duration_minutes) > v_vacancy.slot_starts_at
      and (
        other.professional_id is null
        or v_vacancy.professional_id is null
        or other.professional_id = v_vacancy.professional_id
      )
      and other.status in ('dispatching', 'offered')
      and coalesce(other.offer_expires_at, now() + interval '1 minute') > now();

    if v_retry_at is not null then
      update public.booking_waitlist_vacancies
      set status = 'pending', available_at = v_retry_at, updated_at = now(),
          last_error = 'An overlapping offer is still active at this location'
      where id = v_vacancy.id;
      continue;
    end if;

    if exists (
      select 1 from public.appointments a
      where a.barbershop_id = v_vacancy.barbershop_id
        and a.location_id is not distinct from v_vacancy.location_id
        and a.id <> v_vacancy.appointment_id
        and a.status::text in ('pending', 'scheduled')
        and a.date_hour < v_vacancy.slot_starts_at + make_interval(mins => v_vacancy.duration_minutes)
        and a.date_hour + make_interval(mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440))) > v_vacancy.slot_starts_at
        and (
          v_vacancy.professional_id is null
          or a.professional_id is null
          or a.professional_id = v_vacancy.professional_id
        )
    ) or exists (
      select 1 from public.schedule_blocks b
      where b.barbershop_id = v_vacancy.barbershop_id
        and b.location_id is not distinct from v_vacancy.location_id
        and b.date = v_local_date
        and (b.professional_id is null or b.professional_id = v_vacancy.professional_id)
        and (
          b.start_time is null or b.end_time is null
          or (v_local_time < b.end_time
            and v_local_time + make_interval(mins => v_vacancy.duration_minutes) > b.start_time)
        )
    ) then
      update public.booking_waitlist_vacancies
      set status = 'completed', updated_at = now(),
          last_error = 'Slot is no longer available at this location'
      where id = v_vacancy.id;
      continue;
    end if;

    v_waitlist_id := null;
    select w.id into v_waitlist_id
    from public.booking_waitlist w
    join public.services s
      on s.id = w.service_id and s.barbershop_id = w.barbershop_id and s.is_active = true
    left join public.professionals p
      on p.id = w.professional_id and p.barbershop_id = w.barbershop_id and p.active = true
    where w.barbershop_id = v_vacancy.barbershop_id
      and w.shop_id = v_vacancy.shop_id
      and w.location_id is not distinct from v_vacancy.location_id
      and w.service_id = v_vacancy.service_id
      and v_vacancy.duration_minutes >= greatest(1, least(coalesce(s.duration, 30), 1440))
      and w.preferred_date = v_local_date
      and w.status = 'waiting'
      and (w.professional_id is null or w.professional_id = v_vacancy.professional_id)
      and (w.professional_id is null or p.id is not null)
      and (
        w.preferred_time_start is null
        or (v_local_time >= w.preferred_time_start and v_local_time < w.preferred_time_end)
      )
      and (
        v_vacancy.location_id is null
        or (
          exists (select 1 from public.locations l
            where l.id = v_vacancy.location_id
              and l.parent_barbershop_id = v_vacancy.barbershop_id
              and l.active = true and l.booking_enabled = true
            and (
              (select count(*) from public.locations enabled_scope
               where enabled_scope.parent_barbershop_id = v_vacancy.barbershop_id
                 and enabled_scope.active = true) <= 1
              or l.waitlist_enabled = true
            ))
          and exists (select 1 from public.location_services ls
            where ls.barbershop_id = w.barbershop_id
              and ls.location_id = w.location_id
              and ls.service_id = w.service_id and ls.active = true)
          and (v_vacancy.professional_id is null or exists (
            select 1 from public.professional_locations pl
            where pl.barbershop_id = w.barbershop_id
              and pl.location_id = w.location_id
              and pl.professional_id = v_vacancy.professional_id
              and pl.active = true
          ))
          and (w.professional_id is null or exists (
            select 1 from public.professional_locations pl
            where pl.barbershop_id = w.barbershop_id
              and pl.location_id = w.location_id
              and pl.professional_id = v_vacancy.professional_id
              and pl.active = true
          ))
        )
      )
    order by w.created_at asc, w.id asc
    limit 1
    for update of w skip locked;

    if v_waitlist_id is null then
      update public.booking_waitlist_vacancies
      set status = 'no_match', updated_at = now(), last_error = null
      where id = v_vacancy.id;
      continue;
    end if;

    v_expiry := now() + interval '20 minutes';
    update public.booking_waitlist
    set status = 'offered', offered_date = v_local_date,
        offered_time = v_local_time, offer_expires_at = v_expiry,
        last_contacted_at = now(), updated_at = now()
    where id = v_waitlist_id and status = 'waiting';

    update public.booking_waitlist_vacancies as vacancy
    set status = 'dispatching', waitlist_id = v_waitlist_id,
        offer_expires_at = v_expiry, locked_at = now(),
        attempts = vacancy.attempts + 1, updated_at = now(), last_error = null
    where vacancy.id = v_vacancy.id;

    return query
    select v_vacancy.id, w.id, w.shop_id, w.service_id,
      v_vacancy.professional_id, w.barbershop_id, w.location_id,
      coalesce(l.name, '')::text, coalesce(l.timezone, 'UTC')::text,
      w.offered_date, w.offered_time, w.offer_expires_at,
      w.customer_name::text, w.customer_email::text, w.customer_phone::text,
      s.name::text, p.name::text, sh.name::text, coalesce(b.default_language, 'pt')::text,
      v_vacancy.attempts + 1
    from public.booking_waitlist w
    join public.services s on s.id = w.service_id
    left join public.professionals p on p.id = v_vacancy.professional_id
    join public.shops sh on sh.id = w.shop_id
    join public.barbershops b on b.id = w.barbershop_id
    left join public.locations l on l.id = w.location_id
      and l.parent_barbershop_id = w.barbershop_id
    where w.id = v_waitlist_id;
  end loop;
end;
$$;


create or replace function public.claim_booking_waitlist_push_deliveries(p_batch_size integer default 10)
returns table (
  delivery_id uuid,
  vacancy_id uuid,
  waitlist_id uuid,
  shop_id uuid,
  barbershop_id uuid,
  location_id uuid,
  location_name text,
  location_timezone text,
  service_id uuid,
  professional_id uuid,
  preferred_date date,
  offered_time time,
  offer_expires_at timestamptz,
  customer_name text,
  customer_email text,
  service_name text,
  professional_name text,
  shop_name text,
  default_language text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $waitlist_push_claim$
declare
  v_delivery record;
begin
  -- Expired or superseded offers must never generate a delayed push.
  update public.booking_waitlist_push_deliveries d
  set status = 'cancelled', locked_at = null, updated_at = now(),
      last_error = 'Waitlist offer is no longer active'
  where d.status in ('pending', 'processing')
    and exists (
      select 1
      from public.booking_waitlist w
      where w.id = d.waitlist_id
        and (w.status <> 'offered' or w.offer_expires_at <= now())
    );

  update public.booking_waitlist_push_deliveries as delivery
  set status = 'failed', locked_at = null, updated_at = now(),
      last_error = 'Push retry limit reached after worker interruption'
  where delivery.attempts >= 5
    and (
      delivery.status = 'pending'
      or (delivery.status = 'processing' and delivery.locked_at < now() - interval '10 minutes')
    );

  for v_delivery in
    select d.id
    from public.booking_waitlist_push_deliveries d
    join public.booking_waitlist w on w.id = d.waitlist_id
    join public.booking_waitlist_vacancies v
      on v.id = d.vacancy_id and v.waitlist_id = d.waitlist_id
    where d.attempts < 5
      and d.email_accepted_at is not null
      and (
        (d.status = 'pending' and d.available_at <= now())
        or (d.status = 'processing' and d.locked_at < now() - interval '10 minutes')
      )
      and w.status = 'offered'
      and w.offer_expires_at > now()
      and v.status = 'offered'
      and v.offer_expires_at > now()
    order by d.available_at asc, d.created_at asc, d.id asc
    limit greatest(1, least(coalesce(p_batch_size, 10), 50))
    for update of d skip locked
  loop
    update public.booking_waitlist_push_deliveries d
    set status = 'processing',
        attempts = d.attempts + 1,
        locked_at = now(),
        updated_at = now(),
        last_error = case
          when d.status = 'processing' then 'Recovered stale push delivery lease'
          else null
        end
    where d.id = v_delivery.id;

    return query
    select d.id, v.id, w.id, w.shop_id, w.barbershop_id, w.location_id,
      coalesce(l.name, ''), coalesce(l.timezone, 'Europe/Lisbon'),
      w.service_id, v.professional_id, w.offered_date, w.offered_time,
      w.offer_expires_at, w.customer_name, w.customer_email,
      s.name, p.name, sh.name, coalesce(b.default_language, 'pt'),
      d.attempts
    from public.booking_waitlist_push_deliveries d
    join public.booking_waitlist w on w.id = d.waitlist_id
    join public.booking_waitlist_vacancies v
      on v.id = d.vacancy_id and v.waitlist_id = d.waitlist_id
    join public.services s on s.id = w.service_id
    left join public.professionals p on p.id = v.professional_id
    join public.shops sh on sh.id = w.shop_id
    join public.barbershops b on b.id = w.barbershop_id
    left join public.locations l
      on l.id = w.location_id and l.parent_barbershop_id = w.barbershop_id
    where d.id = v_delivery.id;
  end loop;
end;
$waitlist_push_claim$;

create or replace function public.complete_booking_waitlist_push_delivery(p_delivery_id uuid, p_waitlist_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $waitlist_push_complete$
declare
  v_updated integer;
begin
  update public.booking_waitlist_push_deliveries
  set status = 'sent', sent_at = now(), locked_at = null,
      last_error = null, updated_at = now()
  where id = p_delivery_id and waitlist_id = p_waitlist_id and status = 'processing';
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$waitlist_push_complete$;

create or replace function public.fail_booking_waitlist_push_delivery(
  p_delivery_id uuid,
  p_waitlist_id uuid,
  p_error text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $waitlist_push_fail$
declare
  v_updated integer;
begin
  update public.booking_waitlist_push_deliveries as delivery
  set status = case when delivery.attempts >= 5 then 'failed' else 'pending' end,
      available_at = now() + make_interval(
        secs => least(1800, 60 * power(2, greatest(delivery.attempts - 1, 0))::integer)
      ),
      locked_at = null,
      last_error = left(coalesce(p_error, 'Push delivery failed'), 500),
      updated_at = now()
  where delivery.id = p_delivery_id
    and delivery.waitlist_id = p_waitlist_id
    and delivery.status = 'processing';
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$waitlist_push_fail$;

revoke all on function public.claim_booking_waitlist_push_deliveries(integer) from public, anon, authenticated;
revoke all on function public.complete_booking_waitlist_push_delivery(uuid, uuid) from public, anon, authenticated;
revoke all on function public.fail_booking_waitlist_push_delivery(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_booking_waitlist_push_deliveries(integer) to service_role;
grant execute on function public.complete_booking_waitlist_push_delivery(uuid, uuid) to service_role;
grant execute on function public.fail_booking_waitlist_push_delivery(uuid, uuid, text) to service_role;

revoke all on function public.enqueue_booking_waitlist_vacancy() from public, anon, authenticated;
revoke all on function public.sync_booking_waitlist_vacancies() from public, anon, authenticated;
revoke all on function public.claim_booking_waitlist_vacancies(integer) from public, anon, authenticated;
grant execute on function public.claim_booking_waitlist_vacancies(integer) to service_role;

notify pgrst, 'reload schema';
commit;
