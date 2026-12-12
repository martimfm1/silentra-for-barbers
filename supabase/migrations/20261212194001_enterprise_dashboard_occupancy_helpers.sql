-- Merge breaks and schedule blocks into non-overlapping unavailable minute ranges.
begin;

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
    where interval.value ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and interval.value ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'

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

comment on function private.enterprise_dashboard_unavailable_ranges(
  jsonb, uuid, uuid, uuid, date, integer, integer
) is 'Returns merged break and schedule-block intervals clipped to a professional work interval.';

notify pgrst, 'reload schema';
commit;
