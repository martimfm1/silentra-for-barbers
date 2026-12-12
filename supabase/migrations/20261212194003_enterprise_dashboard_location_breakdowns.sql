-- Location-level service, professional and weekly trend breakdowns for the Enterprise dashboard.
begin;

create or replace function public.get_enterprise_dashboard_location_breakdowns(
  p_barbershop_id uuid,
  p_location_ids uuid[],
  p_from date,
  p_to date,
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
    or p_to < p_from
    or p_to - p_from > 365 then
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
    select barbershop.id, barbershop.name, barbershop.weekly_schedule
    from public.barbershops as barbershop
    where barbershop.id = p_barbershop_id
  ),
  selected_locations as (
    select
      location.id,
      location.name,
      location.timezone,
      location.is_default
    from public.locations as location
    where location.parent_barbershop_id = p_barbershop_id
      and location.active = true
      and location.id = any(coalesce(p_location_ids, array[]::uuid[]))

    union all

    select
      null::uuid as id,
      organization.name,
      'Europe/Lisbon'::text as timezone,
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
      ((p_to + 1)::timestamp without time zone at time zone location.timezone) as current_end
    from selected_locations as location
  ),
  period_appointments as (
    select
      appointment.id,
      location.id as location_id,
      location.name as location_name,
      appointment.client_id,
      appointment.service_id,
      appointment.professional_id,
      coalesce(service.name, 'Serviço removido') as service_name,
      coalesce(professional.name, 'Profissional removido') as professional_name,
      appointment.status::text as status,
      (appointment.date_hour at time zone location.timezone)::date as local_date,
      coalesce(appointment.service_price, service.price, 0)::numeric as service_revenue,
      coalesce(appointment.value_products, 0)::numeric as product_revenue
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
  appointment_pos_totals as (
    select
      transaction.appointment_id,
      count(*)::integer as transaction_count,
      coalesce(sum(transaction.total) filter (where transaction.status = 'completed'), 0)::numeric as revenue
    from public.pos_transactions as transaction
    where transaction.barbershop_id = p_barbershop_id
      and transaction.appointment_id in (select id from period_appointments)
    group by transaction.appointment_id
  ),
  appointment_revenue as (
    select
      appointment.id as appointment_id,
      appointment.location_id,
      appointment.local_date,
      case
        when coalesce(pos.transaction_count, 0) > 0 then coalesce(pos.revenue, 0)
        else appointment.service_revenue + appointment.product_revenue
      end::numeric as revenue
    from period_appointments as appointment
    left join appointment_pos_totals as pos
      on pos.appointment_id = appointment.id
    where appointment.status = 'completed'
  ),
  standalone_pos as (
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
  revenue_events as (
    select location_id, local_date, revenue from appointment_revenue
    union all
    select location_id, local_date, revenue from standalone_pos
  ),
  service_rows as (
    select
      appointment.location_id,
      appointment.service_id,
      appointment.service_name as name,
      count(*)::integer as bookings,
      coalesce(sum(revenue.revenue), 0)::numeric as revenue
    from period_appointments as appointment
    left join appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.status = 'completed'
      and appointment.service_id is not null
    group by appointment.location_id, appointment.service_id, appointment.service_name
  ),
  ranked_services as (
    select
      service.*,
      row_number() over (
        partition by service.location_id
        order by service.bookings desc, service.revenue desc, service.name
      ) as rank
    from service_rows as service
  ),
  professional_rows as (
    select
      appointment.location_id,
      appointment.professional_id,
      appointment.professional_name as name,
      count(*)::integer as appointments,
      count(*) filter (where appointment.status = 'completed')::integer as completed,
      coalesce(sum(revenue.revenue), 0)::numeric as revenue
    from period_appointments as appointment
    left join appointment_revenue as revenue
      on revenue.appointment_id = appointment.id
    where appointment.professional_id is not null
    group by
      appointment.location_id,
      appointment.professional_id,
      appointment.professional_name
  ),
  ranked_professionals as (
    select
      professional.*,
      row_number() over (
        partition by professional.location_id
        order by professional.revenue desc, professional.appointments desc, professional.name
      ) as rank
    from professional_rows as professional
  ),
  weekly_revenue as (
    select
      location_id,
      date_trunc('week', local_date::timestamp)::date as week_start,
      sum(revenue)::numeric as revenue
    from revenue_events
    group by location_id, date_trunc('week', local_date::timestamp)::date
  ),
  weekly_appointments as (
    select
      location_id,
      date_trunc('week', local_date::timestamp)::date as week_start,
      count(*)::integer as appointments
    from period_appointments
    group by location_id, date_trunc('week', local_date::timestamp)::date
  ),
  trend_rows as (
    select
      location.id as location_id,
      location.name as location_name,
      weeks.week_start::date as week_start,
      coalesce(revenue.revenue, 0)::numeric as revenue,
      coalesce(appointments.appointments, 0)::integer as appointments
    from location_windows as location
    cross join lateral generate_series(
      date_trunc('week', p_from::timestamp),
      date_trunc('week', p_to::timestamp),
      interval '1 week'
    ) as weeks(week_start)
    left join weekly_revenue as revenue
      on revenue.location_id is not distinct from location.id
      and revenue.week_start = weeks.week_start::date
    left join weekly_appointments as appointments
      on appointments.location_id is not distinct from location.id
      and appointments.week_start = weeks.week_start::date
  )
  select jsonb_build_object(
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'serviceId', service_id,
        'name', name,
        'bookings', bookings,
        'revenue', revenue
      ) order by location_id, rank)
      from ranked_services
      where rank <= 5
    ), '[]'::jsonb),
    'professionals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'professionalId', professional_id,
        'name', name,
        'appointments', appointments,
        'completedAppointments', completed,
        'revenue', revenue
      ) order by location_id, rank)
      from ranked_professionals
      where rank <= 5
    ), '[]'::jsonb),
    'trend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locationId', location_id,
        'weekStart', week_start,
        'revenue', revenue,
        'appointments', appointments
      ) order by location_id, week_start)
      from trend_rows
    ), '[]'::jsonb)
  )
  into v_payload;

  return coalesce(v_payload, '{}'::jsonb);
end;
$function$;

revoke all on function public.get_enterprise_dashboard_location_breakdowns(
  uuid, uuid[], date, date, uuid, uuid
) from public, anon, authenticated;

grant execute on function public.get_enterprise_dashboard_location_breakdowns(
  uuid, uuid[], date, date, uuid, uuid
) to service_role;

comment on function public.get_enterprise_dashboard_location_breakdowns(
  uuid, uuid[], date, date, uuid, uuid
) is 'Returns tenant- and location-scoped per-location service, professional and weekly trend aggregates.';

notify pgrst, 'reload schema';
commit;
