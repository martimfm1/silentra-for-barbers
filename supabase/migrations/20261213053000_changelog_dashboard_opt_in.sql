begin;

alter table public.user_changelog_preferences
  add column if not exists dashboard_enabled boolean not null default false;

comment on column public.user_changelog_preferences.dashboard_enabled is
  'Whether the user opted in to showing changelog banner and preview on the dashboard. Defaults to false.';

commit;
