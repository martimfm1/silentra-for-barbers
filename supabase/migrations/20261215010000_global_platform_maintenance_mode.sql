-- Global maintenance mode. Reuses the existing announcement record as the
-- single source of truth; maintenance notices can remain scheduled without
-- interrupting access until starts_at is reached.
alter table public.platform_maintenance_notice
  add column if not exists singleton boolean not null default true,
  add column if not exists contact_url text not null default 'mailto:support@silentra.me',
  add column if not exists auto_disable boolean not null default false,
  add column if not exists activated_at timestamptz,
  add column if not exists activated_by uuid references auth.users(id) on delete set null,
  add column if not exists deactivated_at timestamptz,
  add column if not exists deactivated_by uuid references auth.users(id) on delete set null;

-- Preserve the latest existing notice if older versions left more than one row.
with ranked as (
  select id, row_number() over (order by updated_at desc, id) as row_number
  from public.platform_maintenance_notice
)
delete from public.platform_maintenance_notice
where id in (select id from ranked where row_number > 1);

create unique index if not exists platform_maintenance_notice_singleton_idx
  on public.platform_maintenance_notice (singleton)
  where singleton;

create table if not exists public.platform_maintenance_audit (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid references public.platform_maintenance_notice(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('scheduled', 'activated', 'deactivated', 'updated', 'auto_activated', 'auto_deactivated')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_maintenance_audit_created_at_idx
  on public.platform_maintenance_audit (created_at desc);

alter table public.platform_maintenance_audit enable row level security;
drop policy if exists "platform maintenance audit is server only" on public.platform_maintenance_audit;
create policy "platform maintenance audit is server only"
  on public.platform_maintenance_audit for all
  using (false)
  with check (false);

revoke all on public.platform_maintenance_notice from anon, authenticated;
revoke all on public.platform_maintenance_audit from anon, authenticated;
grant select, insert, update, delete on public.platform_maintenance_notice to service_role;
grant select, insert on public.platform_maintenance_audit to service_role;

create or replace function public.set_platform_maintenance(
  p_enabled boolean,
  p_title text,
  p_message text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_contact_url text,
  p_auto_disable boolean,
  p_actor_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_notice public.platform_maintenance_notice%rowtype;
  v_previous public.platform_maintenance_notice%rowtype;
  v_action text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 3 and 100
    or p_message is null or char_length(trim(p_message)) not between 5 and 1000
    or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or p_contact_url is null or char_length(p_contact_url) > 500 then
    raise exception 'invalid maintenance configuration' using errcode = '22023';
  end if;

  select * into v_previous
  from public.platform_maintenance_notice
  where singleton
  for update;

  insert into public.platform_maintenance_notice (
    singleton, enabled, title, message, starts_at, ends_at,
    contact_url, auto_disable, updated_at, updated_by,
    activated_at, activated_by, deactivated_at, deactivated_by
  ) values (
    true, p_enabled, trim(p_title), trim(p_message), p_starts_at, p_ends_at,
    trim(p_contact_url), p_auto_disable, now(), p_actor_id,
    case when p_enabled and p_starts_at <= now() then now() else null end,
    case when p_enabled and p_starts_at <= now() then p_actor_id else null end,
    case when not p_enabled then now() else null end,
    case when not p_enabled then p_actor_id else null end
  )
  on conflict (singleton) where singleton
  do update set
    enabled = excluded.enabled,
    title = excluded.title,
    message = excluded.message,
    starts_at = excluded.starts_at,
    ends_at = excluded.ends_at,
    contact_url = excluded.contact_url,
    auto_disable = excluded.auto_disable,
    updated_at = now(),
    updated_by = p_actor_id,
    activated_at = case when excluded.enabled and excluded.starts_at <= now() then
      case when not coalesce(v_previous.enabled, false) or v_previous.activated_at is null then now() else v_previous.activated_at end
      else v_previous.activated_at end,
    activated_by = case when excluded.enabled and excluded.starts_at <= now() then
      case when not coalesce(v_previous.enabled, false) or v_previous.activated_at is null then p_actor_id else v_previous.activated_by end
      else v_previous.activated_by end,
    deactivated_at = case when not excluded.enabled then now() else v_previous.deactivated_at end,
    deactivated_by = case when not excluded.enabled then p_actor_id else v_previous.deactivated_by end
  returning * into v_notice;

  v_action := case
    when not p_enabled then 'deactivated'
    when p_starts_at > now() then 'scheduled'
    when not coalesce(v_previous.enabled, false) or v_previous.activated_at is null then 'activated'
    else 'updated'
  end;

  insert into public.platform_maintenance_audit (notice_id, actor_id, action, details)
  values (
    v_notice.id, p_actor_id, v_action,
    jsonb_build_object('starts_at', p_starts_at, 'ends_at', p_ends_at,
      'auto_disable', p_auto_disable, 'title', trim(p_title))
  );

  return to_jsonb(v_notice);
end;
$$;

revoke all on function public.set_platform_maintenance(boolean, text, text, timestamptz, timestamptz, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.set_platform_maintenance(boolean, text, text, timestamptz, timestamptz, text, boolean, uuid) to service_role;

create or replace function public.process_platform_maintenance_schedule()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_notice public.platform_maintenance_notice%rowtype;
  v_activated integer := 0;
  v_deactivated integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    and session_user not in ('postgres', 'supabase_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.platform_maintenance_notice
  set activated_at = starts_at, activated_by = null, updated_at = now()
  where singleton and enabled and starts_at <= now() and activated_at is null
  returning * into v_notice;

  if found then
    v_activated := 1;
    insert into public.platform_maintenance_audit (notice_id, actor_id, action, details)
    values (v_notice.id, null, 'auto_activated',
      jsonb_build_object('starts_at', v_notice.starts_at, 'ends_at', v_notice.ends_at));
  end if;

  update public.platform_maintenance_notice
  set enabled = false, deactivated_at = now(), deactivated_by = null, updated_at = now()
  where singleton and enabled and auto_disable and ends_at <= now()
  returning * into v_notice;

  if found then
    v_deactivated := 1;
    insert into public.platform_maintenance_audit (notice_id, actor_id, action, details)
    values (v_notice.id, null, 'auto_deactivated',
      jsonb_build_object('ends_at', v_notice.ends_at));
  end if;

  return jsonb_build_object('activated', v_activated, 'deactivated', v_deactivated);
end;
$$;

revoke all on function public.process_platform_maintenance_schedule() from public, anon, authenticated;
grant execute on function public.process_platform_maintenance_schedule() to service_role;


-- Execute the scheduler inside Postgres once per minute. This does not rely
-- on frontend polling or Vercel Cron availability/frequency.
create extension if not exists pg_cron;

do $maintenance_schedule$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'silentra-global-maintenance-scheduler'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'silentra-global-maintenance-scheduler',
    '* * * * *',
    $$select public.process_platform_maintenance_schedule();$$
  );
end;
$maintenance_schedule$;

notify pgrst, 'reload schema';
