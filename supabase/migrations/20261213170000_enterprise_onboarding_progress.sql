begin;

create table if not exists public.enterprise_onboarding_progress (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  draft jsonb not null default '{}'::jsonb,
  completed_steps text[] not null default '{}',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enterprise_onboarding_draft_object check (jsonb_typeof(draft) = 'object'),
  constraint enterprise_onboarding_draft_size check (pg_column_size(draft) <= 32768),
  constraint enterprise_onboarding_steps_valid check (
    completed_steps <@ array[
      'organization','business_profile','first_location','more_locations',
      'professionals','assignments','services_hours','team_permissions',
      'website_booking','external_integration','test_booking','final_review'
    ]::text[]
  )
);

create index if not exists enterprise_onboarding_progress_updated_idx
  on public.enterprise_onboarding_progress(updated_at desc);

alter table public.enterprise_onboarding_progress enable row level security;

revoke all on table public.enterprise_onboarding_progress from public, anon, authenticated;
grant select, insert, update on table public.enterprise_onboarding_progress to service_role;

comment on table public.enterprise_onboarding_progress is
  'Tenant-scoped Enterprise onboarding progress. Access is mediated by the authenticated Enterprise API.';

notify pgrst, 'reload schema';
commit;
