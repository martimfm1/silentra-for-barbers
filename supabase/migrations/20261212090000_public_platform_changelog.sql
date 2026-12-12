begin;

create table if not exists public.platform_changelog_entries (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_pt text not null,
  title_en text,
  excerpt_pt text not null,
  excerpt_en text,
  content_pt text not null,
  content_en text,
  category text not null check (category in ('feature', 'improvement', 'fix', 'security', 'announcement')),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'archived')),
  featured boolean not null default false,
  published_at timestamptz,
  scheduled_at timestamptz,
  source_commit_sha text unique,
  source_commit_url text,
  source_commit_message text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_changelog_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint platform_changelog_published_date check (
    status <> 'published' or published_at is not null
  ),
  constraint platform_changelog_scheduled_date check (
    status <> 'scheduled' or scheduled_at is not null
  )
);

create index if not exists platform_changelog_public_feed_idx
  on public.platform_changelog_entries (published_at desc)
  where status = 'published';

create index if not exists platform_changelog_scheduled_idx
  on public.platform_changelog_entries (scheduled_at asc)
  where status = 'scheduled';

alter table public.platform_changelog_entries enable row level security;
revoke all on public.platform_changelog_entries from anon, authenticated;
grant all on public.platform_changelog_entries to service_role;

comment on table public.platform_changelog_entries is
  'Public product updates. Only server-authorized service-role paths can read drafts or mutate entries; public pages expose published fields only.';

commit;
