begin;

create table if not exists public.user_changelog_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dismissed_campaign_id text,
  dismissed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint user_changelog_preferences_campaign_pair check (
    (dismissed_campaign_id is null and dismissed_at is null)
    or (dismissed_campaign_id is not null and dismissed_at is not null)
  ),
  constraint user_changelog_preferences_campaign_format check (
    dismissed_campaign_id is null
    or dismissed_campaign_id ~ '^[a-z0-9][a-z0-9-]{2,79}$'
  )
);

alter table public.user_changelog_preferences enable row level security;

drop policy if exists user_changelog_preferences_select_own
  on public.user_changelog_preferences;
create policy user_changelog_preferences_select_own
  on public.user_changelog_preferences
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_changelog_preferences_insert_own
  on public.user_changelog_preferences;
create policy user_changelog_preferences_insert_own
  on public.user_changelog_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists user_changelog_preferences_update_own
  on public.user_changelog_preferences;
create policy user_changelog_preferences_update_own
  on public.user_changelog_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.user_changelog_preferences from public, anon, authenticated, service_role;
grant select, insert, update on public.user_changelog_preferences to authenticated;

comment on table public.user_changelog_preferences is
  'Per-user changelog discovery campaign dismissal state. Users can only read and update their own preference.';

commit;
