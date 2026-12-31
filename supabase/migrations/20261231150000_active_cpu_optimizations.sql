begin;

-- Minimal server-only database liveness probe. The successful RPC itself proves
-- that PostgREST can reach PostgreSQL without reading an application data row.
create or replace function public.silentra_database_health_check()
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $function$
  select true;
$function$;

revoke all on function public.silentra_database_health_check()
  from public, anon, authenticated;
grant execute on function public.silentra_database_health_check()
  to service_role;

-- A report can be requested by multiple dashboard instances at the same time.
-- A short lease ensures only one worker calculates a tenant/period snapshot.
create table if not exists public.barbershop_period_report_generation_locks (
  barbershop_id uuid not null
    references public.barbershops(id) on delete cascade,
  period_type text not null
    check (period_type in ('day', 'week', 'month')),
  period_start date not null,
  lock_token uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (barbershop_id, period_type, period_start)
);

alter table public.barbershop_period_report_generation_locks
  enable row level security;

revoke all on public.barbershop_period_report_generation_locks
  from public, anon, authenticated;
grant all on public.barbershop_period_report_generation_locks
  to service_role;

create or replace function public.claim_barbershop_period_report_generation(
  p_barbershop_id uuid,
  p_period_type text,
  p_period_start date,
  p_lock_token uuid,
  p_lease_seconds integer default 600
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_claimed_token uuid;
  v_lease_seconds integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using
      errcode = '42501',
      message = 'service role required';
  end if;

  if p_barbershop_id is null
     or p_period_type is null
     or p_period_type not in ('day', 'week', 'month')
     or p_period_start is null
     or p_lock_token is null then
    raise exception using
      errcode = '22023',
      message = 'invalid periodic report generation lock';
  end if;

  v_lease_seconds := greatest(60, least(coalesce(p_lease_seconds, 600), 900));

  insert into public.barbershop_period_report_generation_locks (
    barbershop_id,
    period_type,
    period_start,
    lock_token,
    expires_at,
    created_at
  )
  values (
    p_barbershop_id,
    p_period_type,
    p_period_start,
    p_lock_token,
    pg_catalog.clock_timestamp()
      + pg_catalog.make_interval(secs => v_lease_seconds),
    pg_catalog.clock_timestamp()
  )
  on conflict (barbershop_id, period_type, period_start)
  do update
    set lock_token = excluded.lock_token,
        expires_at = excluded.expires_at,
        created_at = excluded.created_at
    where public.barbershop_period_report_generation_locks.expires_at
      <= pg_catalog.clock_timestamp()
  returning lock_token into v_claimed_token;

  return coalesce(v_claimed_token = p_lock_token, false);
end;
$function$;

revoke all on function public.claim_barbershop_period_report_generation(
  uuid, text, date, uuid, integer
) from public, anon, authenticated;
grant execute on function public.claim_barbershop_period_report_generation(
  uuid, text, date, uuid, integer
) to service_role;

create or replace function public.release_barbershop_period_report_generation(
  p_barbershop_id uuid,
  p_period_type text,
  p_period_start date,
  p_lock_token uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $function$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception using
      errcode = '42501',
      message = 'service role required';
  end if;

  delete from public.barbershop_period_report_generation_locks
  where barbershop_id = p_barbershop_id
    and period_type = p_period_type
    and period_start = p_period_start
    and lock_token = p_lock_token;
end;
$function$;

revoke all on function public.release_barbershop_period_report_generation(
  uuid, text, date, uuid
) from public, anon, authenticated;
grant execute on function public.release_barbershop_period_report_generation(
  uuid, text, date, uuid
) to service_role;

notify pgrst, 'reload schema';

commit;
