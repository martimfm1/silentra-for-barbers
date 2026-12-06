-- Tenant-scoped CRM insights calculated from completed appointment history.
-- The median interval is only considered reliable after 3 completed visits
-- (2 observed intervals). Return states use Europe/Lisbon calendar dates:
-- on_track (>7 days before expected), due_soon (within +/-7 days),
-- overdue (>7 days after expected). This is an estimate, not a promise.
create or replace function public.get_client_crm_insights(
  p_barbershop_id uuid,
  p_client_id uuid
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
with client_scope as (
  select u.id
  from public.users as u
  where u.id = p_client_id
    and u.barbershop_id = p_barbershop_id
    and u.role = 'client'
),
completed as (
  select
    a.id,
    a.date_hour,
    a.professional_id,
    a.service_id,
    a.products_sold
  from public.appointments as a
  inner join client_scope as client
    on client.id = a.client_id
  where a.barbershop_id = p_barbershop_id
    and a.client_id = p_client_id
    and a.status::text = 'completed'
),
ordered_visits as (
  select
    date_hour,
    lag(date_hour) over (order by date_hour, id) as previous_visit_at
  from completed
),
visit_metrics as (
  select
    count(*)::integer as completed_visit_count,
    max(date_hour) as last_visit_at,
    count(*) filter (where previous_visit_at is not null)::integer as interval_sample_count,
    percentile_cont(0.5) within group (
      order by (extract(epoch from (date_hour - previous_visit_at)) / 86400.0)::double precision
    ) filter (where previous_visit_at is not null) as median_interval_days
  from ordered_visits
),
return_projection as (
  select
    metrics.*,
    case
      when completed_visit_count >= 3 and median_interval_days is not null
        then last_visit_at + (median_interval_days * interval '1 day')
      else null
    end as expected_return_at
  from visit_metrics as metrics
),
return_state as (
  select
    projection.*,
    (now() at time zone 'Europe/Lisbon')::date as local_today,
    (expected_return_at at time zone 'Europe/Lisbon')::date as expected_return_date,
    case
      when completed_visit_count < 3 or expected_return_at is null then 'insufficient_data'
      when (now() at time zone 'Europe/Lisbon')::date <
        (expected_return_at at time zone 'Europe/Lisbon')::date - 7 then 'on_track'
      when (now() at time zone 'Europe/Lisbon')::date <=
        (expected_return_at at time zone 'Europe/Lisbon')::date + 7 then 'due_soon'
      else 'overdue'
    end as return_status
  from return_projection as projection
),
professional_total as (
  select count(*)::integer as assigned_visit_count
  from completed
  where professional_id is not null
),
professional_counts as (
  select
    p.id,
    p.name,
    count(*)::integer as visit_count,
    max(c.date_hour) as last_visit_at
  from completed as c
  inner join public.professionals as p
    on p.id = c.professional_id
   and p.barbershop_id = p_barbershop_id
  where c.professional_id is not null
  group by p.id, p.name
),
professional_ranked as (
  select
    counts.*,
    round(
      counts.visit_count::numeric / nullif(total.assigned_visit_count, 0) * 100
    )::integer as share_percent,
    row_number() over (
      order by counts.visit_count desc, counts.last_visit_at desc, counts.name asc
    ) as position
  from professional_counts as counts
  cross join professional_total as total
),
service_total as (
  select count(*)::integer as service_visit_count
  from completed
  where service_id is not null
),
service_counts as (
  select
    s.id,
    s.name,
    count(*)::integer as visit_count,
    max(c.date_hour) as last_visit_at
  from completed as c
  inner join public.services as s
    on s.id = c.service_id
   and s.barbershop_id = p_barbershop_id
  where c.service_id is not null
  group by s.id, s.name
),
service_ranked as (
  select
    counts.*,
    round(
      counts.visit_count::numeric / nullif(total.service_visit_count, 0) * 100
    )::integer as share_percent,
    row_number() over (
      order by counts.visit_count desc, counts.last_visit_at desc, counts.name asc
    ) as position
  from service_counts as counts
  cross join service_total as total
),
product_counts as (
  select
    btrim(item.value ->> 'name') as product_name,
    sum(
      case
        when coalesce(item.value ->> 'quantity', '') ~ '^[0-9]+([.][0-9]+)?$'
          then (item.value ->> 'quantity')::numeric
        else 1::numeric
      end
    ) as quantity,
    count(distinct c.id)::integer as purchase_count,
    max(c.date_hour) as last_purchased_at
  from completed as c
  cross join lateral jsonb_array_elements(
    case
      when jsonb_typeof(c.products_sold) = 'array' then c.products_sold
      else '[]'::jsonb
    end
  ) as item(value)
  where nullif(btrim(item.value ->> 'name'), '') is not null
  group by btrim(item.value ->> 'name')
),
top_products as (
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'name', ranked.product_name,
          'quantity', round(ranked.quantity, 2),
          'purchaseCount', ranked.purchase_count,
          'lastPurchasedAt', ranked.last_purchased_at
        )
        order by ranked.purchase_count desc, ranked.quantity desc, ranked.product_name asc
      ),
      '[]'::jsonb
    ) as items
  from (
    select *
    from product_counts
    order by purchase_count desc, quantity desc, product_name asc
    limit 3
  ) as ranked
)
select jsonb_build_object(
  'completedVisitCount', state.completed_visit_count,
  'lastVisitAt', state.last_visit_at,
  'intervalSampleCount', state.interval_sample_count,
  'medianIntervalDays',
    case
      when state.completed_visit_count >= 3 and state.median_interval_days is not null
        then round(state.median_interval_days::numeric, 1)
      else null
    end,
  'expectedReturnAt', state.expected_return_at,
  'daysFromExpectedReturn',
    case
      when state.expected_return_date is null then null
      else (state.local_today - state.expected_return_date)::integer
    end,
  'returnStatus', state.return_status,
  'mostFrequentProfessional', (
    select jsonb_build_object(
      'id', ranked.id,
      'name', ranked.name,
      'visitCount', ranked.visit_count,
      'sharePercent', ranked.share_percent,
      'isHabitual', ranked.visit_count >= 2 and ranked.share_percent >= 50
    )
    from professional_ranked as ranked
    where ranked.position = 1
  ),
  'mostFrequentService', (
    select jsonb_build_object(
      'id', ranked.id,
      'name', ranked.name,
      'visitCount', ranked.visit_count,
      'sharePercent', ranked.share_percent,
      'isRecurring', ranked.visit_count >= 2 and ranked.share_percent >= 50
    )
    from service_ranked as ranked
    where ranked.position = 1
  ),
  'topProducts', products.items
)
from return_state as state
cross join top_products as products;
$function$;

revoke all on function public.get_client_crm_insights(uuid, uuid) from public;
revoke all on function public.get_client_crm_insights(uuid, uuid) from anon;
revoke all on function public.get_client_crm_insights(uuid, uuid) from authenticated;
grant execute on function public.get_client_crm_insights(uuid, uuid) to service_role;

comment on function public.get_client_crm_insights(uuid, uuid) is
  'Returns tenant-scoped visit frequency and recurring CRM preferences. Requires at least 3 completed appointments before estimating return cadence.';

notify pgrst, 'reload schema';
