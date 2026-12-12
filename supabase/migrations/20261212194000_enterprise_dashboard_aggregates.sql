-- Enterprise Global Dashboard: tenant-scoped aggregates.
-- The browser receives aggregates only; raw appointments never leave Postgres.
begin;

create index if not exists appointments_enterprise_dashboard_service_idx
  on public.appointments (barbershop_id, location_id, service_id, date_hour desc);

create index if not exists pos_transactions_enterprise_dashboard_standalone_idx
  on public.pos_transactions (barbershop_id, location_id, created_at desc)
  include (total)
  where status = 'completed' and appointment_id is null;

create index if not exists appointment_attendance_enterprise_dashboard_idx
  on public.appointment_attendance_records (barbershop_id, appointment_id, outcome);

create index if not exists pos_transactions_enterprise_dashboard_appointment_idx
  on public.pos_transactions (barbershop_id, appointment_id)
  include (total, status)
  where appointment_id is not null;

create index if not exists appointments_enterprise_dashboard_client_history_idx
  on public.appointments (barbershop_id, client_id, status, date_hour)
  where client_id is not null;

create or replace function private.enterprise_dashboard_unavailable_ranges(
  p_day_schedule jsonb,
  p_barbershop_id uuid,
  p_location_id uuid,
  p_professional_id uuid,
  p_local_date date,
  p_start_minute integer,
  p_end_minute integer
)
returns int4multirange
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(
    pg_catalog.range_agg(
      pg_catalog.int4range(blocked.start_minute, blocked.end_minute, '[)')
    ),
    '{}'::int4multirange
  )
  from (
    select
      greatest(
        p_start_minute,
        split_part(interval.value ->> 'start', ':', 1)::integer * 60
          + split_part(interval.value ->> 'start', ':', 2)::integer
      ) as start_minute,
      least(
        p_end_minute,
        split_part(interval.value ->> 'end', ':', 1)::integer * 60
          + split_part(interval.value ->> 'end', ':', 2)::integer
      ) as end_minute
    from pg_catalog.jsonb_array_elements(
      coalesce(p_day_schedule -> 'break_intervals', '[]'::jsonb)
    ) as interval(value)
    where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]  p_barbershop_id uuid,
  p_location_ids uuid[],
  p_from date,
  p_to date,
  p_previous_from date,
  p_previous_to date,
  p_professional_id uuid default null,
  p_service_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_location_count integer;
  v_invalid_location_count integer;
  v_payload jsonb;
begin
  if p_barbershop_id is null
    or p_from is null
    or p_to is null
    or p_previous_from is null
    or p_previous_to is null
    or p_to < p_from
    or p_previous_to < p_previous_from
    or p_to - p_from > 365
    or p_previous_to - p_previous_from <> p_to - p_from then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_RANGE';
  end if;

  select count(*)::integer
    into v_location_count
  from public.locations as location
  where location.parent_barbershop_id = p_barbershop_id
    and location.active = true;

  if coalesce(cardinality(p_location_ids), 0) = 0 then
    if v_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_LOCATION_SCOPE_REQUIRED';
    end if;
  else
    select count(*)::integer
      into v_invalid_location_count
    from unnest(p_location_ids) as requested(location_id)
    left join public.locations as location
      on location.id = requested.location_id
      and location.parent_barbershop_id = p_barbershop_id
      and location.active = true
    where location.id is null;

    if v_invalid_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_INVALID_LOCATION_SCOPE';
    end if;
  end if;

  if p_professional_id is not null and not exists (
    select 1 from public.professionals as professional
    where professional.id = p_professional_id
      and professional.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_PROFESSIONAL';
  end if;

  if p_service_id is not null and not exists (
    select 1 from public.services as service
    where service.id = p_service_id
      and service.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_SERVICE';
  end if;

  with organization as (
    select
      barbershop.id,
      barbershop.name,
      barbershop.weekly_schedule
    from public.barbershops as barbershop
    where barbershop.id = p_barbershop_id
  ),
  selected_locations as (
    select
      location.id,
      location.name,
      location.timezone,
      coalesce(location.weekly_schedule, organization.weekly_schedule) as weekly_schedule,
      location.is_default
    from public.locations as location
    cross join organization
    where location.parent_barbershop_id = p_barbershop_id
      and location.active = true
      and location.id = any(coalesce(p_location_ids, array[]::uuid[]))

    union all

    select
      null::uuid as id,
      organization.name,
      'Europe/Lisbon'::text as timezone,
      organization.weekly_schedule,
      false as is_default
    from organization
    where coalesce(cardinality(p_location_ids), 0) = 0
      and not exists (
        select 1 from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id
          and location.active = true
      )
  ),
  location_windows as (
    select
      location.*,
      (p_from::timestamp without time zone at time zone location.timezone) as current_start,
      ((p_to + 1)::timestamp without time zone at time zone location.timezone) as current_end,
      (p_previous_from::timestamp without time zone at time zone location.timezone) as previous_start,
      ((p_previous_to + 1)::timestamp without time zone at time zone location.timezone) as previous_end
    from selected_locations as location
  ),
  current_appointments as (
    select
      appointment.id,
      appointment.location_id as stored_location_id,
      location.id as location_id,
      location.name as location_name,
      location.timezone,
      appointment.client_id,
      appointment.service_id,
      appointment.professional_id,
      appointment.status::text as status,
      appointment.date_hour,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      (
        extract(hour from appointment.date_hour at time zone location.timezone)::integer * 60
        + extract(minute from appointment.date_hour at time zone location.timezone)::integer
      ) as local_minute,
      greatest(1, least(coalesce(appointment.duration_minutes, service.duration, 30), 1440))
        + greatest(0, coalesce(appointment.buffer_minutes, service.buffer_minutes, 0)) as reserved_minutes,
      coalesce(appointment.service_price, service.price, 0)::numeric as service_revenue,
      coalesce(appointment.value_products, 0)::numeric as product_revenue,
      service.name as service_name,
      professional.name as professional_name,
      location.current_start,
      location.current_end
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join public.professionals as professional
      on professional.id = appointment.professional_id
      and professional.barbershop_id = p_barbershop_id
    where appointment.date_hour >= location.current_start
      and appointment.date_hour < location.current_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  previous_appointments as (
    select
      appointment.id,
      location.id as location_id,
      appointment.client_id,
      appointment.service_id,
      appointment.service_price,
      appointment.value_products,
      appointment.status::text as status,
      appointment.date_hour
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where appointment.date_hour >= location.previous_start
      and appointment.date_hour < location.previous_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  appointment_pos_totals as (
    select
      transaction.appointment_id,
      count(*)::integer as transaction_count,
      coalesce(sum(transaction.total) filter (where transaction.status = 'completed'), 0)::numeric as revenue
    from public.pos_transactions as transaction
    where transaction.barbershop_id = p_barbershop_id
      and transaction.appointment_id is not null
      and transaction.appointment_id in (
        select id from current_appointments
        union
        select id from previous_appointments
      )
    group by transaction.appointment_id
  ),
  current_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      appointment.local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else appointment.service_revenue + appointment.product_revenue
      end::numeric as revenue
    from current_appointments as appointment
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  previous_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else coalesce(appointment.service_price, service.price, 0)
          + coalesce(appointment.value_products, 0)
      end::numeric as revenue
    from previous_appointments as appointment
    join location_windows as location on location.id is not distinct from appointment.location_id
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  current_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.current_start
      and transaction.created_at < location.current_end
      and p_professional_id is null
      and p_service_id is null
  ),
  previous_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.previous_start
      and transaction.created_at < location.previous_end
      and p_professional_id is null
      and p_service_id is null
  ),
  current_revenue_events as (
    select location_id, local_date, revenue
    from current_appointment_revenue
    union all
    select location_id, local_date, revenue
    from current_standalone_pos
  ),
  previous_revenue_events as (
    select location_id, local_date, revenue
    from previous_appointment_revenue
    union all
    select location_id, local_date, revenue
    from previous_standalone_pos
  ),
  current_client_rows as (
    select distinct
      appointment.location_id,
      appointment.client_id,
      (
        user_record.created_at >= location.current_start
        and user_record.created_at < location.current_end
      ) as is_new,
      exists (
        select 1
        from public.appointments as previous_visit
        where previous_visit.barbershop_id = p_barbershop_id
          and previous_visit.client_id = appointment.client_id
          and previous_visit.status = 'completed'
          and previous_visit.date_hour < location.current_start
      ) as is_returning
    from current_appointments as appointment
    join location_windows as location
      on location.id is not distinct from appointment.location_id
    join public.users as user_record
      on user_record.id = appointment.client_id
      and user_record.barbershop_id = p_barbershop_id
      and user_record.role = 'client'
    where appointment.client_id is not null
  ),
  previous_clients as (
    select count(distinct appointment.client_id)::integer as clients
    from previous_appointments as appointment
    where appointment.client_id is not null
  ),
  current_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  previous_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from previous_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  appointment_location_metrics as (
    select
      appointment.location_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed,
      count(*) filter (where appointment.status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where appointment.status = 'cancelled')::integer as cancelled,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows,
      count(distinct appointment.client_id)::integer as clients
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
    group by appointment.location_id
  ),
  client_location_metrics as (
    select
      location_id,
      count(distinct client_id)::integer as clients,
      count(distinct client_id) filter (where is_new)::integer as new_clients,
      count(distinct client_id) filter (where is_returning)::integer as returning_clients
    from current_client_rows
    group by location_id
  ),
  revenue_location_metrics as (
    select
      location_id,
      coalesce(sum(revenue), 0)::numeric as revenue
    from current_revenue_events
    group by location_id
  ),
  service_metrics as (
    select
      appointment.service_id,
      coalesce(appointment.service_name, 'Serviço removido') as name,
      count(*)::integer as bookings,
      coalesce(sum(revenue.revenue), 0)::numeric as revenue
    from current_appointments as appointment
    left join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.status = 'completed'
      and appointment.service_id is not null
    group by appointment.service_id, appointment.service_name
  ),
  professional_roster as (
    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    join public.professional_locations as assignment
      on assignment.barbershop_id = p_barbershop_id
      and assignment.location_id = location.id
      and assignment.active = true
    join public.professionals as professional
      on professional.id = assignment.professional_id
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
    where location.id is not null
      and (p_professional_id is null or professional.id = p_professional_id)

    union all

    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    cross join public.professionals as professional
    where location.id is null
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
      and (p_professional_id is null or professional.id = p_professional_id)
  ),
  professional_days as (
    select
      roster.location_id,
      roster.professional_id,
      roster.name,
      roster.timezone,
      series.local_date::date as local_date,
      roster.weekly_schedule,
      case extract(isodow from series.local_date)::integer
        when 1 then 'monday'
        when 2 then 'tuesday'
        when 3 then 'wednesday'
        when 4 then 'thursday'
        when 5 then 'friday'
        when 6 then 'saturday'
        else 'sunday'
      end as weekday_key
    from professional_roster as roster
    cross join lateral generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  work_intervals as (
    select
      day.location_id,
      day.professional_id,
      day.name,
      day.timezone,
      day.local_date,
      day.weekday_key,
      day.weekly_schedule -> day.weekday_key as day_schedule,
      work_interval.value as work_interval,
      (
        split_part(work_interval.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'start', ':', 2)::integer
      ) as work_start,
      (
        split_part(work_interval.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'end', ':', 2)::integer
      ) as work_end
    from professional_days as day
    cross join lateral jsonb_array_elements(
      coalesce(day.weekly_schedule -> day.weekday_key -> 'work_intervals', '[]'::jsonb)
    ) as work_interval(value)
    where coalesce((day.weekly_schedule -> day.weekday_key ->> 'day_off')::boolean, false) = false
      and work_interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and work_interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  capacity_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        work.work_end - work.work_start - unavailable.minutes
      )), 0)::integer as capacity_minutes
    from work_intervals as work
    cross join lateral (
      select coalesce(sum(
        pg_catalog.upper(segment.value) - pg_catalog.lower(segment.value)
      ), 0)::integer as minutes
      from pg_catalog.unnest(
        private.enterprise_dashboard_unavailable_ranges(
          work.day_schedule,
          p_barbershop_id,
          work.location_id,
          work.professional_id,
          work.local_date,
          work.work_start,
          work.work_end
        )
      ) as segment(value)
    ) as unavailable
    group by work.location_id, work.professional_id
  ),
  booked_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        clipped.end_minute - clipped.start_minute - unavailable.minutes
      )), 0)::integer as booked_minutes
    from work_intervals as work
    join current_appointments as appointment
      on appointment.location_id is not distinct from work.location_id
      and appointment.local_date = work.local_date
      and appointment.status <> 'cancelled'
      and (
        appointment.professional_id is null
        or appointment.professional_id = work.professional_id
      )
    cross join lateral (
      select
        greatest(work.work_start, appointment.local_minute) as start_minute,
        least(
          work.work_end,
          appointment.local_minute + appointment.reserved_minutes
        ) as end_minute
    ) as clipped
    cross join lateral (
      select coalesce(sum(
        pg_catalog.upper(segment.value) - pg_catalog.lower(segment.value)
      ), 0)::integer as minutes
      from pg_catalog.unnest(
        private.enterprise_dashboard_unavailable_ranges(
          work.day_schedule,
          p_barbershop_id,
          work.location_id,
          work.professional_id,
          work.local_date,
          clipped.start_minute,
          clipped.end_minute
        )
      ) as segment(value)
    ) as unavailable
    where clipped.end_minute > clipped.start_minute
    group by work.location_id, work.professional_id
  ),
  capacity_by_location as (
    select
      location_id,
      sum(capacity_minutes)::integer as capacity_minutes
    from capacity_by_professional
    group by location_id
  ),
  booked_by_location as (
    select
      location_id,
      sum(booked_minutes)::integer as booked_minutes
    from booked_by_professional
    group by location_id
  ),
  professional_appointment_metrics as (
    select
      appointment.professional_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed
    from current_appointments as appointment
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_revenue_metrics as (
    select
      appointment.professional_id,
      sum(revenue.revenue)::numeric as revenue
    from current_appointments as appointment
    join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_rows as (
    select
      roster.professional_id,
      roster.name,
      sum(coalesce(capacity.capacity_minutes, 0))::integer as capacity_minutes,
      sum(coalesce(booked.booked_minutes, 0))::integer as booked_minutes,
      coalesce(max(metrics.appointments), 0)::integer as appointments,
      coalesce(max(metrics.completed), 0)::integer as completed,
      coalesce(max(revenue.revenue), 0)::numeric as revenue
    from professional_roster as roster
    left join capacity_by_professional as capacity
      on capacity.location_id is not distinct from roster.location_id
      and capacity.professional_id = roster.professional_id
    left join booked_by_professional as booked
      on booked.location_id is not distinct from roster.location_id
      and booked.professional_id = roster.professional_id
    left join professional_appointment_metrics as metrics
      on metrics.professional_id = roster.professional_id
    left join professional_revenue_metrics as revenue
      on revenue.professional_id = roster.professional_id
    group by roster.professional_id, roster.name
  ),
  location_rows as (
    select
      location.id as location_id,
      location.name,
      coalesce(appointments.appointments, 0)::integer as appointments,
      coalesce(appointments.completed, 0)::integer as completed,
      coalesce(appointments.scheduled, 0)::integer as scheduled,
      coalesce(appointments.cancelled, 0)::integer as cancelled,
      coalesce(appointments.no_shows, 0)::integer as no_shows,
      coalesce(clients.clients, 0)::integer as clients,
      coalesce(clients.new_clients, 0)::integer as new_clients,
      coalesce(clients.returning_clients, 0)::integer as returning_clients,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(capacity.capacity_minutes, 0)::integer as capacity_minutes,
      coalesce(booked.booked_minutes, 0)::integer as booked_minutes,
      case
        when coalesce(capacity.capacity_minutes, 0) > 0
          then least(100, round(100.0 * coalesce(booked.booked_minutes, 0) / capacity.capacity_minutes, 1))
        else null
      end as occupancy_rate
    from location_windows as location
    left join appointment_location_metrics as appointments
      on appointments.location_id is not distinct from location.id
    left join client_location_metrics as clients
      on clients.location_id is not distinct from location.id
    left join revenue_location_metrics as revenue
      on revenue.location_id is not distinct from location.id
    left join capacity_by_location as capacity
      on capacity.location_id is not distinct from location.id
    left join booked_by_location as booked
      on booked.location_id is not distinct from location.id
  ),
  hourly_grid as (
    select distinct hour_bucket.hour_value::integer as hour
    from work_intervals as work
    cross join lateral generate_series(
      greatest(0, floor(work.work_start / 60.0)::integer),
      least(23, ceil(work.work_end / 60.0)::integer - 1)
    ) as hour_bucket(hour_value)
  ),
  hourly_counts as (
    select local_minute / 60 as hour, count(*)::integer as appointments
    from current_appointments
    where status <> 'cancelled'
    group by local_minute / 60
  ),
  trend_dates as (
    select series.local_date::date as local_date
    from generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  trend_rows as (
    select
      dates.local_date,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(appointments.appointments, 0)::integer as appointments
    from trend_dates as dates
    left join (
      select local_date, sum(revenue)::numeric as revenue
      from current_revenue_events
      group by local_date
    ) as revenue on revenue.local_date = dates.local_date
    left join (
      select local_date, count(*)::integer as appointments
      from current_appointments
      group by local_date
    ) as appointments on appointments.local_date = dates.local_date
  )
  select jsonb_build_object(
    'overview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from current_revenue_events), 0),
      'appointments', (select appointments from current_appointment_metrics),
      'completedAppointments', (select completed from current_appointment_metrics),
      'scheduledAppointments', (select scheduled from current_appointment_metrics),
      'cancelledAppointments', (select cancelled from current_appointment_metrics),
      'noShows', (select no_shows from current_appointment_metrics),
      'clients', (select count(distinct client_id)::integer from current_client_rows),
      'newClients', (select count(distinct client_id)::integer from current_client_rows where is_new),
      'returningClients', (select count(distinct client_id)::integer from current_client_rows where is_returning),
      'capacityMinutes', coalesce((select sum(capacity_minutes) from capacity_by_location), 0),
      'bookedMinutes', coalesce((select sum(booked_minutes) from booked_by_location), 0),
      'occupancyRate', case
        when coalesce((select sum(capacity_minutes) from capacity_by_location), 0) > 0
          then least(
            100,
            round(
              100.0 * coalesce((select sum(booked_minutes) from booked_by_location), 0)
              / nullif((select sum(capacity_minutes) from capacity_by_location), 0),
              1
            )
          )
        else null
      end
    ),
    'previousOverview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from previous_revenue_events), 0),
      'appointments', (select appointments from previous_appointment_metrics),
      'completedAppointments', (select completed from previous_appointment_metrics),
      'cancelledAppointments', (select cancelled from previous_appointment_metrics),
      'noShows', (select no_shows from previous_appointment_metrics),
      'clients', (select clients from previous_clients)
    ),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'name', name,
        'revenue', revenue,
        'appointments', appointments,
        'completedAppointments', completed,
        'scheduledAppointments', scheduled,
        'cancelledAppointments', cancelled,
        'noShows', no_shows,
        'clients', clients,
        'newClients', new_clients,
        'returningClients', returning_clients,
        'occupancyRate', occupancy_rate,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes
      ) order by revenue desc, name)
      from location_rows
    ), '[]'::jsonb),
    'topServices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'serviceId', service_id,
        'name', name,
        'bookings', bookings,
        'revenue', revenue
      ) order by bookings desc, revenue desc)
      from (
        select * from service_metrics
        order by bookings desc, revenue desc
        limit 8
      ) as service
    ), '[]'::jsonb),
    'professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professionalId', professional_id,
        'name', name,
        'appointments', appointments,
        'completedAppointments', completed,
        'revenue', revenue,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes,
        'occupancyRate', case
          when capacity_minutes > 0
            then least(100, round(100.0 * booked_minutes / capacity_minutes, 1))
          else null
        end
      ) order by revenue desc, appointments desc, name)
      from professional_rows
    ), '[]'::jsonb),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', local_date,
        'revenue', revenue,
        'appointments', appointments
      ) order by local_date)
      from trend_rows
    ), '[]'::jsonb),
    'hourlyDemand', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hour', grid.hour,
        'appointments', coalesce(counts.appointments, 0)
      ) order by grid.hour)
      from hourly_grid as grid
      left join hourly_counts as counts on counts.hour = grid.hour
    ), '[]'::jsonb)
  )
  into v_payload;

  return coalesce(v_payload, '{}'::jsonb);
end;
$function$;

revoke all on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) from public, anon, authenticated;

grant execute on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) to service_role;

comment on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) is 'Returns tenant- and location-scoped Enterprise dashboard aggregates. Raw appointment rows remain in PostgreSQL.';

notify pgrst, 'reload schema';
commit;

      and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]  p_barbershop_id uuid,
  p_location_ids uuid[],
  p_from date,
  p_to date,
  p_previous_from date,
  p_previous_to date,
  p_professional_id uuid default null,
  p_service_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_location_count integer;
  v_invalid_location_count integer;
  v_payload jsonb;
begin
  if p_barbershop_id is null
    or p_from is null
    or p_to is null
    or p_previous_from is null
    or p_previous_to is null
    or p_to < p_from
    or p_previous_to < p_previous_from
    or p_to - p_from > 365
    or p_previous_to - p_previous_from <> p_to - p_from then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_RANGE';
  end if;

  select count(*)::integer
    into v_location_count
  from public.locations as location
  where location.parent_barbershop_id = p_barbershop_id
    and location.active = true;

  if coalesce(cardinality(p_location_ids), 0) = 0 then
    if v_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_LOCATION_SCOPE_REQUIRED';
    end if;
  else
    select count(*)::integer
      into v_invalid_location_count
    from unnest(p_location_ids) as requested(location_id)
    left join public.locations as location
      on location.id = requested.location_id
      and location.parent_barbershop_id = p_barbershop_id
      and location.active = true
    where location.id is null;

    if v_invalid_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_INVALID_LOCATION_SCOPE';
    end if;
  end if;

  if p_professional_id is not null and not exists (
    select 1 from public.professionals as professional
    where professional.id = p_professional_id
      and professional.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_PROFESSIONAL';
  end if;

  if p_service_id is not null and not exists (
    select 1 from public.services as service
    where service.id = p_service_id
      and service.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_SERVICE';
  end if;

  with organization as (
    select
      barbershop.id,
      barbershop.name,
      barbershop.weekly_schedule
    from public.barbershops as barbershop
    where barbershop.id = p_barbershop_id
  ),
  selected_locations as (
    select
      location.id,
      location.name,
      location.timezone,
      coalesce(location.weekly_schedule, organization.weekly_schedule) as weekly_schedule,
      location.is_default
    from public.locations as location
    cross join organization
    where location.parent_barbershop_id = p_barbershop_id
      and location.active = true
      and location.id = any(coalesce(p_location_ids, array[]::uuid[]))

    union all

    select
      null::uuid as id,
      organization.name,
      'Europe/Lisbon'::text as timezone,
      organization.weekly_schedule,
      false as is_default
    from organization
    where coalesce(cardinality(p_location_ids), 0) = 0
      and not exists (
        select 1 from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id
          and location.active = true
      )
  ),
  location_windows as (
    select
      location.*,
      (p_from::timestamp without time zone at time zone location.timezone) as current_start,
      ((p_to + 1)::timestamp without time zone at time zone location.timezone) as current_end,
      (p_previous_from::timestamp without time zone at time zone location.timezone) as previous_start,
      ((p_previous_to + 1)::timestamp without time zone at time zone location.timezone) as previous_end
    from selected_locations as location
  ),
  current_appointments as (
    select
      appointment.id,
      appointment.location_id as stored_location_id,
      location.id as location_id,
      location.name as location_name,
      location.timezone,
      appointment.client_id,
      appointment.service_id,
      appointment.professional_id,
      appointment.status::text as status,
      appointment.date_hour,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      (
        extract(hour from appointment.date_hour at time zone location.timezone)::integer * 60
        + extract(minute from appointment.date_hour at time zone location.timezone)::integer
      ) as local_minute,
      greatest(1, least(coalesce(appointment.duration_minutes, service.duration, 30), 1440))
        + greatest(0, coalesce(appointment.buffer_minutes, service.buffer_minutes, 0)) as reserved_minutes,
      coalesce(appointment.service_price, service.price, 0)::numeric as service_revenue,
      coalesce(appointment.value_products, 0)::numeric as product_revenue,
      service.name as service_name,
      professional.name as professional_name,
      location.current_start,
      location.current_end
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join public.professionals as professional
      on professional.id = appointment.professional_id
      and professional.barbershop_id = p_barbershop_id
    where appointment.date_hour >= location.current_start
      and appointment.date_hour < location.current_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  previous_appointments as (
    select
      appointment.id,
      location.id as location_id,
      appointment.client_id,
      appointment.service_id,
      appointment.service_price,
      appointment.value_products,
      appointment.status::text as status,
      appointment.date_hour
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where appointment.date_hour >= location.previous_start
      and appointment.date_hour < location.previous_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  appointment_pos_totals as (
    select
      transaction.appointment_id,
      count(*)::integer as transaction_count,
      coalesce(sum(transaction.total) filter (where transaction.status = 'completed'), 0)::numeric as revenue
    from public.pos_transactions as transaction
    where transaction.barbershop_id = p_barbershop_id
      and transaction.appointment_id is not null
    group by transaction.appointment_id
  ),
  current_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      appointment.local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else appointment.service_revenue + appointment.product_revenue
      end::numeric as revenue
    from current_appointments as appointment
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  previous_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else coalesce(appointment.service_price, service.price, 0)
          + coalesce(appointment.value_products, 0)
      end::numeric as revenue
    from previous_appointments as appointment
    join location_windows as location on location.id is not distinct from appointment.location_id
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  current_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.current_start
      and transaction.created_at < location.current_end
      and p_professional_id is null
      and p_service_id is null
  ),
  previous_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.previous_start
      and transaction.created_at < location.previous_end
      and p_professional_id is null
      and p_service_id is null
  ),
  current_revenue_events as (
    select location_id, local_date, revenue
    from current_appointment_revenue
    union all
    select location_id, local_date, revenue
    from current_standalone_pos
  ),
  previous_revenue_events as (
    select location_id, local_date, revenue
    from previous_appointment_revenue
    union all
    select location_id, local_date, revenue
    from previous_standalone_pos
  ),
  current_client_rows as (
    select distinct
      appointment.location_id,
      appointment.client_id,
      (
        user_record.created_at >= location.current_start
        and user_record.created_at < location.current_end
      ) as is_new,
      exists (
        select 1
        from public.appointments as previous_visit
        where previous_visit.barbershop_id = p_barbershop_id
          and previous_visit.client_id = appointment.client_id
          and previous_visit.status = 'completed'
          and previous_visit.date_hour < location.current_start
      ) as is_returning
    from current_appointments as appointment
    join location_windows as location
      on location.id is not distinct from appointment.location_id
    join public.users as user_record
      on user_record.id = appointment.client_id
      and user_record.barbershop_id = p_barbershop_id
      and user_record.role = 'client'
    where appointment.client_id is not null
  ),
  previous_clients as (
    select count(distinct appointment.client_id)::integer as clients
    from previous_appointments as appointment
    where appointment.client_id is not null
  ),
  current_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  previous_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from previous_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  appointment_location_metrics as (
    select
      appointment.location_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed,
      count(*) filter (where appointment.status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where appointment.status = 'cancelled')::integer as cancelled,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows,
      count(distinct appointment.client_id)::integer as clients
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
    group by appointment.location_id
  ),
  client_location_metrics as (
    select
      location_id,
      count(distinct client_id)::integer as clients,
      count(distinct client_id) filter (where is_new)::integer as new_clients,
      count(distinct client_id) filter (where is_returning)::integer as returning_clients
    from current_client_rows
    group by location_id
  ),
  revenue_location_metrics as (
    select
      location_id,
      coalesce(sum(revenue), 0)::numeric as revenue
    from current_revenue_events
    group by location_id
  ),
  service_metrics as (
    select
      appointment.service_id,
      coalesce(appointment.service_name, 'Serviço removido') as name,
      count(*)::integer as bookings,
      coalesce(sum(revenue.revenue), 0)::numeric as revenue
    from current_appointments as appointment
    left join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.status = 'completed'
      and appointment.service_id is not null
    group by appointment.service_id, appointment.service_name
  ),
  professional_roster as (
    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    join public.professional_locations as assignment
      on assignment.barbershop_id = p_barbershop_id
      and assignment.location_id = location.id
      and assignment.active = true
    join public.professionals as professional
      on professional.id = assignment.professional_id
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
    where location.id is not null
      and (p_professional_id is null or professional.id = p_professional_id)

    union all

    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    cross join public.professionals as professional
    where location.id is null
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
      and (p_professional_id is null or professional.id = p_professional_id)
  ),
  professional_days as (
    select
      roster.location_id,
      roster.professional_id,
      roster.name,
      roster.timezone,
      series.local_date::date as local_date,
      roster.weekly_schedule,
      case extract(isodow from series.local_date)::integer
        when 1 then 'monday'
        when 2 then 'tuesday'
        when 3 then 'wednesday'
        when 4 then 'thursday'
        when 5 then 'friday'
        when 6 then 'saturday'
        else 'sunday'
      end as weekday_key
    from professional_roster as roster
    cross join lateral generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  work_intervals as (
    select
      day.location_id,
      day.professional_id,
      day.name,
      day.timezone,
      day.local_date,
      day.weekday_key,
      day.weekly_schedule -> day.weekday_key as day_schedule,
      work_interval.value as work_interval,
      (
        split_part(work_interval.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'start', ':', 2)::integer
      ) as work_start,
      (
        split_part(work_interval.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'end', ':', 2)::integer
      ) as work_end
    from professional_days as day
    cross join lateral jsonb_array_elements(
      coalesce(day.weekly_schedule -> day.weekday_key -> 'work_intervals', '[]'::jsonb)
    ) as work_interval(value)
    where coalesce((day.weekly_schedule -> day.weekday_key ->> 'day_off')::boolean, false) = false
      and work_interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and work_interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  capacity_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        work.work_end - work.work_start
        - coalesce(breaks.minutes, 0)
        - coalesce(blocks.minutes, 0)
      )), 0)::integer as capacity_minutes
    from work_intervals as work
    left join lateral (
      select sum(greatest(
        0,
        least(work.work_end, (
          split_part(interval.value ->> 'end', ':', 1)::integer * 60
          + split_part(interval.value ->> 'end', ':', 2)::integer
        ))
        - greatest(work.work_start, (
          split_part(interval.value ->> 'start', ':', 1)::integer * 60
          + split_part(interval.value ->> 'start', ':', 2)::integer
        ))
      ))::integer as minutes
      from jsonb_array_elements(
        coalesce(work.day_schedule -> 'break_intervals', '[]'::jsonb)
      ) as interval(value)
      where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    ) as breaks on true
    left join lateral (
      select sum(greatest(
        0,
        least(work.work_end, case
          when block.start_time is null or block.end_time is null then 1440
          else extract(hour from block.end_time)::integer * 60 + extract(minute from block.end_time)::integer
        end)
        - greatest(work.work_start, case
          when block.start_time is null or block.end_time is null then 0
          else extract(hour from block.start_time)::integer * 60 + extract(minute from block.start_time)::integer
        end)
      ))::integer as minutes
      from public.schedule_blocks as block
      where block.barbershop_id = p_barbershop_id
        and block.date = work.local_date
        and (block.location_id is null or block.location_id = work.location_id)
        and (block.professional_id is null or block.professional_id = work.professional_id)
    ) as blocks on true
    group by work.location_id, work.professional_id
  ),
  booked_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        least(work.work_end, appointment.local_minute + appointment.reserved_minutes)
          - greatest(work.work_start, appointment.local_minute)
        - coalesce(breaks.minutes, 0)
        - coalesce(blocks.minutes, 0)
      )), 0)::integer as booked_minutes
    from work_intervals as work
    join current_appointments as appointment
      on appointment.location_id is not distinct from work.location_id
      and appointment.local_date = work.local_date
      and appointment.status <> 'cancelled'
      and (
        appointment.professional_id is null
        or appointment.professional_id = work.professional_id
      )
    left join lateral (
      select sum(greatest(
        0,
        least(appointment.local_minute + appointment.reserved_minutes, (
          split_part(interval.value ->> 'end', ':', 1)::integer * 60
          + split_part(interval.value ->> 'end', ':', 2)::integer
        ))
        - greatest(appointment.local_minute, (
          split_part(interval.value ->> 'start', ':', 1)::integer * 60
          + split_part(interval.value ->> 'start', ':', 2)::integer
        ))
      ))::integer as minutes
      from jsonb_array_elements(
        coalesce(work.day_schedule -> 'break_intervals', '[]'::jsonb)
      ) as interval(value)
      where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    ) as breaks on true
    left join lateral (
      select sum(greatest(
        0,
        least(appointment.local_minute + appointment.reserved_minutes, case
          when block.start_time is null or block.end_time is null then 1440
          else extract(hour from block.end_time)::integer * 60 + extract(minute from block.end_time)::integer
        end)
        - greatest(appointment.local_minute, case
          when block.start_time is null or block.end_time is null then 0
          else extract(hour from block.start_time)::integer * 60 + extract(minute from block.start_time)::integer
        end)
      ))::integer as minutes
      from public.schedule_blocks as block
      where block.barbershop_id = p_barbershop_id
        and block.date = work.local_date
        and (block.location_id is null or block.location_id = work.location_id)
        and (block.professional_id is null or block.professional_id = work.professional_id)
    ) as blocks on true
    group by work.location_id, work.professional_id
  ),
  capacity_by_location as (
    select
      location_id,
      sum(capacity_minutes)::integer as capacity_minutes
    from capacity_by_professional
    group by location_id
  ),
  booked_by_location as (
    select
      location_id,
      sum(booked_minutes)::integer as booked_minutes
    from booked_by_professional
    group by location_id
  ),
  professional_appointment_metrics as (
    select
      appointment.professional_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed
    from current_appointments as appointment
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_revenue_metrics as (
    select
      appointment.professional_id,
      sum(revenue.revenue)::numeric as revenue
    from current_appointments as appointment
    join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_rows as (
    select
      roster.professional_id,
      roster.name,
      sum(coalesce(capacity.capacity_minutes, 0))::integer as capacity_minutes,
      sum(coalesce(booked.booked_minutes, 0))::integer as booked_minutes,
      coalesce(max(metrics.appointments), 0)::integer as appointments,
      coalesce(max(metrics.completed), 0)::integer as completed,
      coalesce(max(revenue.revenue), 0)::numeric as revenue
    from professional_roster as roster
    left join capacity_by_professional as capacity
      on capacity.location_id is not distinct from roster.location_id
      and capacity.professional_id = roster.professional_id
    left join booked_by_professional as booked
      on booked.location_id is not distinct from roster.location_id
      and booked.professional_id = roster.professional_id
    left join professional_appointment_metrics as metrics
      on metrics.professional_id = roster.professional_id
    left join professional_revenue_metrics as revenue
      on revenue.professional_id = roster.professional_id
    group by roster.professional_id, roster.name
  ),
  location_rows as (
    select
      location.id as location_id,
      location.name,
      coalesce(appointments.appointments, 0)::integer as appointments,
      coalesce(appointments.completed, 0)::integer as completed,
      coalesce(appointments.scheduled, 0)::integer as scheduled,
      coalesce(appointments.cancelled, 0)::integer as cancelled,
      coalesce(appointments.no_shows, 0)::integer as no_shows,
      coalesce(clients.clients, 0)::integer as clients,
      coalesce(clients.new_clients, 0)::integer as new_clients,
      coalesce(clients.returning_clients, 0)::integer as returning_clients,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(capacity.capacity_minutes, 0)::integer as capacity_minutes,
      coalesce(booked.booked_minutes, 0)::integer as booked_minutes,
      case
        when coalesce(capacity.capacity_minutes, 0) > 0
          then least(100, round(100.0 * coalesce(booked.booked_minutes, 0) / capacity.capacity_minutes, 1))
        else null
      end as occupancy_rate
    from location_windows as location
    left join appointment_location_metrics as appointments
      on appointments.location_id is not distinct from location.id
    left join client_location_metrics as clients
      on clients.location_id is not distinct from location.id
    left join revenue_location_metrics as revenue
      on revenue.location_id is not distinct from location.id
    left join capacity_by_location as capacity
      on capacity.location_id is not distinct from location.id
    left join booked_by_location as booked
      on booked.location_id is not distinct from location.id
  ),
  hourly_grid as (
    select distinct hour_bucket.hour_value::integer as hour
    from work_intervals as work
    cross join lateral generate_series(
      greatest(0, floor(work.work_start / 60.0)::integer),
      least(23, ceil(work.work_end / 60.0)::integer - 1)
    ) as hour_bucket(hour_value)
  ),
  hourly_counts as (
    select local_minute / 60 as hour, count(*)::integer as appointments
    from current_appointments
    where status <> 'cancelled'
    group by local_minute / 60
  ),
  trend_dates as (
    select series.local_date::date as local_date
    from generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  trend_rows as (
    select
      dates.local_date,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(appointments.appointments, 0)::integer as appointments
    from trend_dates as dates
    left join (
      select local_date, sum(revenue)::numeric as revenue
      from current_revenue_events
      group by local_date
    ) as revenue on revenue.local_date = dates.local_date
    left join (
      select local_date, count(*)::integer as appointments
      from current_appointments
      group by local_date
    ) as appointments on appointments.local_date = dates.local_date
  )
  select jsonb_build_object(
    'overview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from current_revenue_events), 0),
      'appointments', (select appointments from current_appointment_metrics),
      'completedAppointments', (select completed from current_appointment_metrics),
      'scheduledAppointments', (select scheduled from current_appointment_metrics),
      'cancelledAppointments', (select cancelled from current_appointment_metrics),
      'noShows', (select no_shows from current_appointment_metrics),
      'clients', (select count(distinct client_id)::integer from current_client_rows),
      'newClients', (select count(distinct client_id)::integer from current_client_rows where is_new),
      'returningClients', (select count(distinct client_id)::integer from current_client_rows where is_returning),
      'capacityMinutes', coalesce((select sum(capacity_minutes) from capacity_by_location), 0),
      'bookedMinutes', coalesce((select sum(booked_minutes) from booked_by_location), 0),
      'occupancyRate', case
        when coalesce((select sum(capacity_minutes) from capacity_by_location), 0) > 0
          then least(
            100,
            round(
              100.0 * coalesce((select sum(booked_minutes) from booked_by_location), 0)
              / nullif((select sum(capacity_minutes) from capacity_by_location), 0),
              1
            )
          )
        else null
      end
    ),
    'previousOverview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from previous_revenue_events), 0),
      'appointments', (select appointments from previous_appointment_metrics),
      'completedAppointments', (select completed from previous_appointment_metrics),
      'cancelledAppointments', (select cancelled from previous_appointment_metrics),
      'noShows', (select no_shows from previous_appointment_metrics),
      'clients', (select clients from previous_clients)
    ),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'name', name,
        'revenue', revenue,
        'appointments', appointments,
        'completedAppointments', completed,
        'scheduledAppointments', scheduled,
        'cancelledAppointments', cancelled,
        'noShows', no_shows,
        'clients', clients,
        'newClients', new_clients,
        'returningClients', returning_clients,
        'occupancyRate', occupancy_rate,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes
      ) order by revenue desc, name)
      from location_rows
    ), '[]'::jsonb),
    'topServices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'serviceId', service_id,
        'name', name,
        'bookings', bookings,
        'revenue', revenue
      ) order by bookings desc, revenue desc)
      from (
        select * from service_metrics
        order by bookings desc, revenue desc
        limit 8
      ) as service
    ), '[]'::jsonb),
    'professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professionalId', professional_id,
        'name', name,
        'appointments', appointments,
        'completedAppointments', completed,
        'revenue', revenue,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes,
        'occupancyRate', case
          when capacity_minutes > 0
            then least(100, round(100.0 * booked_minutes / capacity_minutes, 1))
          else null
        end
      ) order by revenue desc, appointments desc, name)
      from professional_rows
    ), '[]'::jsonb),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', local_date,
        'revenue', revenue,
        'appointments', appointments
      ) order by local_date)
      from trend_rows
    ), '[]'::jsonb),
    'hourlyDemand', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hour', grid.hour,
        'appointments', coalesce(counts.appointments, 0)
      ) order by grid.hour)
      from hourly_grid as grid
      left join hourly_counts as counts on counts.hour = grid.hour
    ), '[]'::jsonb)
  )
  into v_payload;

  return coalesce(v_payload, '{}'::jsonb);
end;
$function$;

revoke all on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) from public, anon, authenticated;

grant execute on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) to service_role;

comment on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) is 'Returns tenant- and location-scoped Enterprise dashboard aggregates. Raw appointment rows remain in PostgreSQL.';

notify pgrst, 'reload schema';
commit;


    union all

    select
      greatest(
        p_start_minute,
        case
          when block.start_time is null or block.end_time is null then 0
          else extract(hour from block.start_time)::integer * 60
            + extract(minute from block.start_time)::integer
        end
      ) as start_minute,
      least(
        p_end_minute,
        case
          when block.start_time is null or block.end_time is null then 1440
          else extract(hour from block.end_time)::integer * 60
            + extract(minute from block.end_time)::integer
        end
      ) as end_minute
    from public.schedule_blocks as block
    where block.barbershop_id = p_barbershop_id
      and block.date = p_local_date
      and (block.location_id is null or block.location_id = p_location_id)
      and (block.professional_id is null or block.professional_id = p_professional_id)
  ) as blocked
  where blocked.start_minute < blocked.end_minute;
$function$;

revoke all on function private.enterprise_dashboard_unavailable_ranges(
  jsonb, uuid, uuid, uuid, date, integer, integer
) from public, anon, authenticated, service_role;

create or replace function public.get_enterprise_dashboard_aggregates(
  p_barbershop_id uuid,
  p_location_ids uuid[],
  p_from date,
  p_to date,
  p_previous_from date,
  p_previous_to date,
  p_professional_id uuid default null,
  p_service_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_location_count integer;
  v_invalid_location_count integer;
  v_payload jsonb;
begin
  if p_barbershop_id is null
    or p_from is null
    or p_to is null
    or p_previous_from is null
    or p_previous_to is null
    or p_to < p_from
    or p_previous_to < p_previous_from
    or p_to - p_from > 365
    or p_previous_to - p_previous_from <> p_to - p_from then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_RANGE';
  end if;

  select count(*)::integer
    into v_location_count
  from public.locations as location
  where location.parent_barbershop_id = p_barbershop_id
    and location.active = true;

  if coalesce(cardinality(p_location_ids), 0) = 0 then
    if v_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_LOCATION_SCOPE_REQUIRED';
    end if;
  else
    select count(*)::integer
      into v_invalid_location_count
    from unnest(p_location_ids) as requested(location_id)
    left join public.locations as location
      on location.id = requested.location_id
      and location.parent_barbershop_id = p_barbershop_id
      and location.active = true
    where location.id is null;

    if v_invalid_location_count > 0 then
      raise exception using errcode = '42501', message = 'ENTERPRISE_DASHBOARD_INVALID_LOCATION_SCOPE';
    end if;
  end if;

  if p_professional_id is not null and not exists (
    select 1 from public.professionals as professional
    where professional.id = p_professional_id
      and professional.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_PROFESSIONAL';
  end if;

  if p_service_id is not null and not exists (
    select 1 from public.services as service
    where service.id = p_service_id
      and service.barbershop_id = p_barbershop_id
  ) then
    raise exception using errcode = '22023', message = 'ENTERPRISE_DASHBOARD_INVALID_SERVICE';
  end if;

  with organization as (
    select
      barbershop.id,
      barbershop.name,
      barbershop.weekly_schedule
    from public.barbershops as barbershop
    where barbershop.id = p_barbershop_id
  ),
  selected_locations as (
    select
      location.id,
      location.name,
      location.timezone,
      coalesce(location.weekly_schedule, organization.weekly_schedule) as weekly_schedule,
      location.is_default
    from public.locations as location
    cross join organization
    where location.parent_barbershop_id = p_barbershop_id
      and location.active = true
      and location.id = any(coalesce(p_location_ids, array[]::uuid[]))

    union all

    select
      null::uuid as id,
      organization.name,
      'Europe/Lisbon'::text as timezone,
      organization.weekly_schedule,
      false as is_default
    from organization
    where coalesce(cardinality(p_location_ids), 0) = 0
      and not exists (
        select 1 from public.locations as location
        where location.parent_barbershop_id = p_barbershop_id
          and location.active = true
      )
  ),
  location_windows as (
    select
      location.*,
      (p_from::timestamp without time zone at time zone location.timezone) as current_start,
      ((p_to + 1)::timestamp without time zone at time zone location.timezone) as current_end,
      (p_previous_from::timestamp without time zone at time zone location.timezone) as previous_start,
      ((p_previous_to + 1)::timestamp without time zone at time zone location.timezone) as previous_end
    from selected_locations as location
  ),
  current_appointments as (
    select
      appointment.id,
      appointment.location_id as stored_location_id,
      location.id as location_id,
      location.name as location_name,
      location.timezone,
      appointment.client_id,
      appointment.service_id,
      appointment.professional_id,
      appointment.status::text as status,
      appointment.date_hour,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      (
        extract(hour from appointment.date_hour at time zone location.timezone)::integer * 60
        + extract(minute from appointment.date_hour at time zone location.timezone)::integer
      ) as local_minute,
      greatest(1, least(coalesce(appointment.duration_minutes, service.duration, 30), 1440))
        + greatest(0, coalesce(appointment.buffer_minutes, service.buffer_minutes, 0)) as reserved_minutes,
      coalesce(appointment.service_price, service.price, 0)::numeric as service_revenue,
      coalesce(appointment.value_products, 0)::numeric as product_revenue,
      service.name as service_name,
      professional.name as professional_name,
      location.current_start,
      location.current_end
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join public.professionals as professional
      on professional.id = appointment.professional_id
      and professional.barbershop_id = p_barbershop_id
    where appointment.date_hour >= location.current_start
      and appointment.date_hour < location.current_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  previous_appointments as (
    select
      appointment.id,
      location.id as location_id,
      appointment.client_id,
      appointment.service_id,
      appointment.service_price,
      appointment.value_products,
      appointment.status::text as status,
      appointment.date_hour
    from location_windows as location
    join public.appointments as appointment
      on appointment.barbershop_id = p_barbershop_id
      and (
        appointment.location_id = location.id
        or (
          appointment.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where appointment.date_hour >= location.previous_start
      and appointment.date_hour < location.previous_end
      and (p_professional_id is null or appointment.professional_id = p_professional_id)
      and (p_service_id is null or appointment.service_id = p_service_id)
  ),
  appointment_pos_totals as (
    select
      transaction.appointment_id,
      count(*)::integer as transaction_count,
      coalesce(sum(transaction.total) filter (where transaction.status = 'completed'), 0)::numeric as revenue
    from public.pos_transactions as transaction
    where transaction.barbershop_id = p_barbershop_id
      and transaction.appointment_id is not null
    group by transaction.appointment_id
  ),
  current_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      appointment.local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else appointment.service_revenue + appointment.product_revenue
      end::numeric as revenue
    from current_appointments as appointment
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  previous_appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else coalesce(appointment.service_price, service.price, 0)
          + coalesce(appointment.value_products, 0)
      end::numeric as revenue
    from previous_appointments as appointment
    join location_windows as location on location.id is not distinct from appointment.location_id
    left join public.services as service
      on service.id = appointment.service_id
      and service.barbershop_id = p_barbershop_id
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  current_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.current_start
      and transaction.created_at < location.current_end
      and p_professional_id is null
      and p_service_id is null
  ),
  previous_standalone_pos as (
    select
      location.id as location_id,
      (transaction.created_at at time zone location.timezone)::date as local_date,
      transaction.total::numeric as revenue
    from location_windows as location
    join public.pos_transactions as transaction
      on transaction.barbershop_id = p_barbershop_id
      and transaction.status = 'completed'
      and transaction.appointment_id is null
      and (
        transaction.location_id = location.id
        or (
          transaction.location_id is null
          and (location.id is null or location.is_default = true)
        )
      )
    where transaction.created_at >= location.previous_start
      and transaction.created_at < location.previous_end
      and p_professional_id is null
      and p_service_id is null
  ),
  current_revenue_events as (
    select location_id, local_date, revenue
    from current_appointment_revenue
    union all
    select location_id, local_date, revenue
    from current_standalone_pos
  ),
  previous_revenue_events as (
    select location_id, local_date, revenue
    from previous_appointment_revenue
    union all
    select location_id, local_date, revenue
    from previous_standalone_pos
  ),
  current_client_rows as (
    select distinct
      appointment.location_id,
      appointment.client_id,
      (
        user_record.created_at >= location.current_start
        and user_record.created_at < location.current_end
      ) as is_new,
      exists (
        select 1
        from public.appointments as previous_visit
        where previous_visit.barbershop_id = p_barbershop_id
          and previous_visit.client_id = appointment.client_id
          and previous_visit.status = 'completed'
          and previous_visit.date_hour < location.current_start
      ) as is_returning
    from current_appointments as appointment
    join location_windows as location
      on location.id is not distinct from appointment.location_id
    join public.users as user_record
      on user_record.id = appointment.client_id
      and user_record.barbershop_id = p_barbershop_id
      and user_record.role = 'client'
    where appointment.client_id is not null
  ),
  previous_clients as (
    select count(distinct appointment.client_id)::integer as clients
    from previous_appointments as appointment
    where appointment.client_id is not null
  ),
  current_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  previous_appointment_metrics as (
    select
      count(*)::integer as appointments,
      count(*) filter (where status = 'completed')::integer as completed,
      count(*) filter (where status = 'cancelled')::integer as cancelled,
      count(distinct client_id)::integer as clients,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows
    from previous_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
  ),
  appointment_location_metrics as (
    select
      appointment.location_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed,
      count(*) filter (where appointment.status in ('pending', 'scheduled'))::integer as scheduled,
      count(*) filter (where appointment.status = 'cancelled')::integer as cancelled,
      count(*) filter (where attendance.outcome = 'no_show')::integer as no_shows,
      count(distinct appointment.client_id)::integer as clients
    from current_appointments as appointment
    left join public.appointment_attendance_records as attendance
      on attendance.barbershop_id = p_barbershop_id
      and attendance.appointment_id = appointment.id
      and attendance.outcome = 'no_show'
    group by appointment.location_id
  ),
  client_location_metrics as (
    select
      location_id,
      count(distinct client_id)::integer as clients,
      count(distinct client_id) filter (where is_new)::integer as new_clients,
      count(distinct client_id) filter (where is_returning)::integer as returning_clients
    from current_client_rows
    group by location_id
  ),
  revenue_location_metrics as (
    select
      location_id,
      coalesce(sum(revenue), 0)::numeric as revenue
    from current_revenue_events
    group by location_id
  ),
  service_metrics as (
    select
      appointment.service_id,
      coalesce(appointment.service_name, 'Serviço removido') as name,
      count(*)::integer as bookings,
      coalesce(sum(revenue.revenue), 0)::numeric as revenue
    from current_appointments as appointment
    left join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.status = 'completed'
      and appointment.service_id is not null
    group by appointment.service_id, appointment.service_name
  ),
  professional_roster as (
    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    join public.professional_locations as assignment
      on assignment.barbershop_id = p_barbershop_id
      and assignment.location_id = location.id
      and assignment.active = true
    join public.professionals as professional
      on professional.id = assignment.professional_id
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
    where location.id is not null
      and (p_professional_id is null or professional.id = p_professional_id)

    union all

    select
      location.id as location_id,
      professional.id as professional_id,
      professional.name as name,
      coalesce(professional.weekly_schedule, location.weekly_schedule) as weekly_schedule,
      location.timezone
    from location_windows as location
    cross join public.professionals as professional
    where location.id is null
      and professional.barbershop_id = p_barbershop_id
      and professional.active = true
      and (p_professional_id is null or professional.id = p_professional_id)
  ),
  professional_days as (
    select
      roster.location_id,
      roster.professional_id,
      roster.name,
      roster.timezone,
      series.local_date::date as local_date,
      roster.weekly_schedule,
      case extract(isodow from series.local_date)::integer
        when 1 then 'monday'
        when 2 then 'tuesday'
        when 3 then 'wednesday'
        when 4 then 'thursday'
        when 5 then 'friday'
        when 6 then 'saturday'
        else 'sunday'
      end as weekday_key
    from professional_roster as roster
    cross join lateral generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  work_intervals as (
    select
      day.location_id,
      day.professional_id,
      day.name,
      day.timezone,
      day.local_date,
      day.weekday_key,
      day.weekly_schedule -> day.weekday_key as day_schedule,
      work_interval.value as work_interval,
      (
        split_part(work_interval.value ->> 'start', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'start', ':', 2)::integer
      ) as work_start,
      (
        split_part(work_interval.value ->> 'end', ':', 1)::integer * 60
        + split_part(work_interval.value ->> 'end', ':', 2)::integer
      ) as work_end
    from professional_days as day
    cross join lateral jsonb_array_elements(
      coalesce(day.weekly_schedule -> day.weekday_key -> 'work_intervals', '[]'::jsonb)
    ) as work_interval(value)
    where coalesce((day.weekly_schedule -> day.weekday_key ->> 'day_off')::boolean, false) = false
      and work_interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and work_interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  capacity_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        work.work_end - work.work_start
        - coalesce(breaks.minutes, 0)
        - coalesce(blocks.minutes, 0)
      )), 0)::integer as capacity_minutes
    from work_intervals as work
    left join lateral (
      select sum(greatest(
        0,
        least(work.work_end, (
          split_part(interval.value ->> 'end', ':', 1)::integer * 60
          + split_part(interval.value ->> 'end', ':', 2)::integer
        ))
        - greatest(work.work_start, (
          split_part(interval.value ->> 'start', ':', 1)::integer * 60
          + split_part(interval.value ->> 'start', ':', 2)::integer
        ))
      ))::integer as minutes
      from jsonb_array_elements(
        coalesce(work.day_schedule -> 'break_intervals', '[]'::jsonb)
      ) as interval(value)
      where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    ) as breaks on true
    left join lateral (
      select sum(greatest(
        0,
        least(work.work_end, case
          when block.start_time is null or block.end_time is null then 1440
          else extract(hour from block.end_time)::integer * 60 + extract(minute from block.end_time)::integer
        end)
        - greatest(work.work_start, case
          when block.start_time is null or block.end_time is null then 0
          else extract(hour from block.start_time)::integer * 60 + extract(minute from block.start_time)::integer
        end)
      ))::integer as minutes
      from public.schedule_blocks as block
      where block.barbershop_id = p_barbershop_id
        and block.date = work.local_date
        and (block.location_id is null or block.location_id = work.location_id)
        and (block.professional_id is null or block.professional_id = work.professional_id)
    ) as blocks on true
    group by work.location_id, work.professional_id
  ),
  booked_by_professional as (
    select
      work.location_id,
      work.professional_id,
      coalesce(sum(greatest(
        0,
        least(work.work_end, appointment.local_minute + appointment.reserved_minutes)
          - greatest(work.work_start, appointment.local_minute)
        - coalesce(breaks.minutes, 0)
        - coalesce(blocks.minutes, 0)
      )), 0)::integer as booked_minutes
    from work_intervals as work
    join current_appointments as appointment
      on appointment.location_id is not distinct from work.location_id
      and appointment.local_date = work.local_date
      and appointment.status <> 'cancelled'
      and (
        appointment.professional_id is null
        or appointment.professional_id = work.professional_id
      )
    left join lateral (
      select sum(greatest(
        0,
        least(appointment.local_minute + appointment.reserved_minutes, (
          split_part(interval.value ->> 'end', ':', 1)::integer * 60
          + split_part(interval.value ->> 'end', ':', 2)::integer
        ))
        - greatest(appointment.local_minute, (
          split_part(interval.value ->> 'start', ':', 1)::integer * 60
          + split_part(interval.value ->> 'start', ':', 2)::integer
        ))
      ))::integer as minutes
      from jsonb_array_elements(
        coalesce(work.day_schedule -> 'break_intervals', '[]'::jsonb)
      ) as interval(value)
      where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    ) as breaks on true
    left join lateral (
      select sum(greatest(
        0,
        least(appointment.local_minute + appointment.reserved_minutes, case
          when block.start_time is null or block.end_time is null then 1440
          else extract(hour from block.end_time)::integer * 60 + extract(minute from block.end_time)::integer
        end)
        - greatest(appointment.local_minute, case
          when block.start_time is null or block.end_time is null then 0
          else extract(hour from block.start_time)::integer * 60 + extract(minute from block.start_time)::integer
        end)
      ))::integer as minutes
      from public.schedule_blocks as block
      where block.barbershop_id = p_barbershop_id
        and block.date = work.local_date
        and (block.location_id is null or block.location_id = work.location_id)
        and (block.professional_id is null or block.professional_id = work.professional_id)
    ) as blocks on true
    group by work.location_id, work.professional_id
  ),
  capacity_by_location as (
    select
      location_id,
      sum(capacity_minutes)::integer as capacity_minutes
    from capacity_by_professional
    group by location_id
  ),
  booked_by_location as (
    select
      location_id,
      sum(booked_minutes)::integer as booked_minutes
    from booked_by_professional
    group by location_id
  ),
  professional_appointment_metrics as (
    select
      appointment.professional_id,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed
    from current_appointments as appointment
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_revenue_metrics as (
    select
      appointment.professional_id,
      sum(revenue.revenue)::numeric as revenue
    from current_appointments as appointment
    join current_appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.professional_id is not null
    group by appointment.professional_id
  ),
  professional_rows as (
    select
      roster.professional_id,
      roster.name,
      sum(coalesce(capacity.capacity_minutes, 0))::integer as capacity_minutes,
      sum(coalesce(booked.booked_minutes, 0))::integer as booked_minutes,
      coalesce(max(metrics.appointments), 0)::integer as appointments,
      coalesce(max(metrics.completed), 0)::integer as completed,
      coalesce(max(revenue.revenue), 0)::numeric as revenue
    from professional_roster as roster
    left join capacity_by_professional as capacity
      on capacity.location_id is not distinct from roster.location_id
      and capacity.professional_id = roster.professional_id
    left join booked_by_professional as booked
      on booked.location_id is not distinct from roster.location_id
      and booked.professional_id = roster.professional_id
    left join professional_appointment_metrics as metrics
      on metrics.professional_id = roster.professional_id
    left join professional_revenue_metrics as revenue
      on revenue.professional_id = roster.professional_id
    group by roster.professional_id, roster.name
  ),
  location_rows as (
    select
      location.id as location_id,
      location.name,
      coalesce(appointments.appointments, 0)::integer as appointments,
      coalesce(appointments.completed, 0)::integer as completed,
      coalesce(appointments.scheduled, 0)::integer as scheduled,
      coalesce(appointments.cancelled, 0)::integer as cancelled,
      coalesce(appointments.no_shows, 0)::integer as no_shows,
      coalesce(clients.clients, 0)::integer as clients,
      coalesce(clients.new_clients, 0)::integer as new_clients,
      coalesce(clients.returning_clients, 0)::integer as returning_clients,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(capacity.capacity_minutes, 0)::integer as capacity_minutes,
      coalesce(booked.booked_minutes, 0)::integer as booked_minutes,
      case
        when coalesce(capacity.capacity_minutes, 0) > 0
          then least(100, round(100.0 * coalesce(booked.booked_minutes, 0) / capacity.capacity_minutes, 1))
        else null
      end as occupancy_rate
    from location_windows as location
    left join appointment_location_metrics as appointments
      on appointments.location_id is not distinct from location.id
    left join client_location_metrics as clients
      on clients.location_id is not distinct from location.id
    left join revenue_location_metrics as revenue
      on revenue.location_id is not distinct from location.id
    left join capacity_by_location as capacity
      on capacity.location_id is not distinct from location.id
    left join booked_by_location as booked
      on booked.location_id is not distinct from location.id
  ),
  hourly_grid as (
    select distinct hour_bucket.hour_value::integer as hour
    from work_intervals as work
    cross join lateral generate_series(
      greatest(0, floor(work.work_start / 60.0)::integer),
      least(23, ceil(work.work_end / 60.0)::integer - 1)
    ) as hour_bucket(hour_value)
  ),
  hourly_counts as (
    select local_minute / 60 as hour, count(*)::integer as appointments
    from current_appointments
    where status <> 'cancelled'
    group by local_minute / 60
  ),
  trend_dates as (
    select series.local_date::date as local_date
    from generate_series(p_from, p_to, interval '1 day') as series(local_date)
  ),
  trend_rows as (
    select
      dates.local_date,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(appointments.appointments, 0)::integer as appointments
    from trend_dates as dates
    left join (
      select local_date, sum(revenue)::numeric as revenue
      from current_revenue_events
      group by local_date
    ) as revenue on revenue.local_date = dates.local_date
    left join (
      select local_date, count(*)::integer as appointments
      from current_appointments
      group by local_date
    ) as appointments on appointments.local_date = dates.local_date
  )
  select jsonb_build_object(
    'overview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from current_revenue_events), 0),
      'appointments', (select appointments from current_appointment_metrics),
      'completedAppointments', (select completed from current_appointment_metrics),
      'scheduledAppointments', (select scheduled from current_appointment_metrics),
      'cancelledAppointments', (select cancelled from current_appointment_metrics),
      'noShows', (select no_shows from current_appointment_metrics),
      'clients', (select count(distinct client_id)::integer from current_client_rows),
      'newClients', (select count(distinct client_id)::integer from current_client_rows where is_new),
      'returningClients', (select count(distinct client_id)::integer from current_client_rows where is_returning),
      'capacityMinutes', coalesce((select sum(capacity_minutes) from capacity_by_location), 0),
      'bookedMinutes', coalesce((select sum(booked_minutes) from booked_by_location), 0),
      'occupancyRate', case
        when coalesce((select sum(capacity_minutes) from capacity_by_location), 0) > 0
          then least(
            100,
            round(
              100.0 * coalesce((select sum(booked_minutes) from booked_by_location), 0)
              / nullif((select sum(capacity_minutes) from capacity_by_location), 0),
              1
            )
          )
        else null
      end
    ),
    'previousOverview', jsonb_build_object(
      'revenue', coalesce((select sum(revenue) from previous_revenue_events), 0),
      'appointments', (select appointments from previous_appointment_metrics),
      'completedAppointments', (select completed from previous_appointment_metrics),
      'cancelledAppointments', (select cancelled from previous_appointment_metrics),
      'noShows', (select no_shows from previous_appointment_metrics),
      'clients', (select clients from previous_clients)
    ),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'name', name,
        'revenue', revenue,
        'appointments', appointments,
        'completedAppointments', completed,
        'scheduledAppointments', scheduled,
        'cancelledAppointments', cancelled,
        'noShows', no_shows,
        'clients', clients,
        'newClients', new_clients,
        'returningClients', returning_clients,
        'occupancyRate', occupancy_rate,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes
      ) order by revenue desc, name)
      from location_rows
    ), '[]'::jsonb),
    'topServices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'serviceId', service_id,
        'name', name,
        'bookings', bookings,
        'revenue', revenue
      ) order by bookings desc, revenue desc)
      from (
        select * from service_metrics
        order by bookings desc, revenue desc
        limit 8
      ) as service
    ), '[]'::jsonb),
    'professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'professionalId', professional_id,
        'name', name,
        'appointments', appointments,
        'completedAppointments', completed,
        'revenue', revenue,
        'capacityMinutes', capacity_minutes,
        'bookedMinutes', booked_minutes,
        'occupancyRate', case
          when capacity_minutes > 0
            then least(100, round(100.0 * booked_minutes / capacity_minutes, 1))
          else null
        end
      ) order by revenue desc, appointments desc, name)
      from professional_rows
    ), '[]'::jsonb),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', local_date,
        'revenue', revenue,
        'appointments', appointments
      ) order by local_date)
      from trend_rows
    ), '[]'::jsonb),
    'hourlyDemand', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hour', grid.hour,
        'appointments', coalesce(counts.appointments, 0)
      ) order by grid.hour)
      from hourly_grid as grid
      left join hourly_counts as counts on counts.hour = grid.hour
    ), '[]'::jsonb)
  )
  into v_payload;

  return coalesce(v_payload, '{}'::jsonb);
end;
$function$;

revoke all on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) from public, anon, authenticated;

grant execute on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) to service_role;

comment on function public.get_enterprise_dashboard_aggregates(
  uuid, uuid[], date, date, date, date, uuid, uuid
) is 'Returns tenant- and location-scoped Enterprise dashboard aggregates. Raw appointment rows remain in PostgreSQL.';

notify pgrst, 'reload schema';
commit;
