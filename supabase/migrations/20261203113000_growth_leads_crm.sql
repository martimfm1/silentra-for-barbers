begin;

create table if not exists public.growth_leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  contact_name text,
  email text,
  phone text,
  channel text not null default 'unknown',
  campaign text,
  stage text not null default 'new'
    check (stage in ('new','contacted','demo','trial','converted','lost')),
  notes text,
  converted_barbershop_id uuid references public.barbershops(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint growth_leads_business_name_length check (char_length(business_name) between 1 and 160),
  constraint growth_leads_contact_name_length check (contact_name is null or char_length(contact_name) <= 120),
  constraint growth_leads_email_length check (email is null or char_length(email) <= 254),
  constraint growth_leads_phone_length check (phone is null or char_length(phone) <= 30),
  constraint growth_leads_notes_length check (notes is null or char_length(notes) <= 2000)
);

create index if not exists growth_leads_stage_created_idx
  on public.growth_leads (stage, created_at desc);
create index if not exists growth_leads_channel_created_idx
  on public.growth_leads (channel, created_at desc);
create index if not exists growth_leads_email_idx
  on public.growth_leads (lower(email)) where email is not null;

alter table public.growth_leads enable row level security;
revoke all on public.growth_leads from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.growth_leads to service_role;

comment on table public.growth_leads is
  'B2B sales pipeline for prospective Silentra barbershop customers. Store only necessary business contact details; service-role access only.';

commit;
