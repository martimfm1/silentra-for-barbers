-- Additive service catalogue metadata. Existing services keep safe defaults.
begin;

alter table public.services
  add column if not exists description text,
  add column if not exists category varchar(80),
  add column if not exists color varchar(7) not null default '#10b981';

alter table public.services
  drop constraint if exists services_color_hex_check;
alter table public.services
  add constraint services_color_hex_check
  check (color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.services
  drop constraint if exists services_description_length_check;
alter table public.services
  add constraint services_description_length_check
  check (description is null or char_length(description) <= 500);

commit;
