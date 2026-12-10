create table if not exists public.platform_maintenance_notice (
  id uuid primary key default gen_random_uuid(),
  enabled boolean not null default false,
  title text not null default 'Manutenção programada',
  message text not null default 'Estamos a preparar melhorias na plataforma.',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '2 hours'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint platform_maintenance_notice_title_length check (char_length(title) between 3 and 100),
  constraint platform_maintenance_notice_message_length check (char_length(message) between 5 and 1000),
  constraint platform_maintenance_notice_window check (ends_at > starts_at)
);

create index if not exists platform_maintenance_notice_enabled_window_idx
  on public.platform_maintenance_notice (enabled, starts_at, ends_at);

alter table public.platform_maintenance_notice enable row level security;

drop policy if exists "platform maintenance notice is not directly accessible" on public.platform_maintenance_notice;
create policy "platform maintenance notice is not directly accessible"
  on public.platform_maintenance_notice for all
  using (false)
  with check (false);

insert into public.platform_maintenance_notice (enabled, title, message, starts_at, ends_at)
select false, 'Manutenção programada', 'Estamos a preparar melhorias na plataforma.', now(), now() + interval '2 hours'
where not exists (select 1 from public.platform_maintenance_notice);

comment on table public.platform_maintenance_notice is
  'Singleton platform-wide maintenance announcement. Accessed only through server-side service-role APIs.';
