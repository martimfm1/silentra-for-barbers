begin;

-- Keep the bearer token in a server-only table. Do not add it to barbershops,
-- whose existing read grants may expose ordinary profile columns to clients.
create table if not exists public.barbershop_checkin_qr (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  token text not null unique
    check (char_length(token) between 32 and 128),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.barbershop_checkin_qr enable row level security;
revoke all on table public.barbershop_checkin_qr from public, anon, authenticated;
grant select, insert, update, delete on table public.barbershop_checkin_qr to service_role;

create table if not exists public.walk_in_queue (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  professional_id uuid references public.professionals(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  customer_name text not null
    check (char_length(btrim(customer_name)) between 2 and 120),
  customer_phone text not null
    check (char_length(btrim(customer_phone)) between 7 and 30),
  customer_email text
    check (customer_email is null or char_length(btrim(customer_email)) between 5 and 254),
  status text not null default 'waiting'
    check (status in ('waiting', 'called', 'in_service', 'completed', 'cancelled', 'no_show')),
  source text not null default 'qr'
    check (source in ('qr', 'staff')),
  checked_in_at timestamptz not null default now(),
  called_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists walk_in_queue_active_shop_idx
  on public.walk_in_queue (barbershop_id, status, checked_in_at)
  where status in ('waiting', 'called', 'in_service');

create index if not exists walk_in_queue_shop_professional_idx
  on public.walk_in_queue (barbershop_id, professional_id, status, checked_in_at)
  where status in ('waiting', 'called', 'in_service');

create unique index if not exists walk_in_queue_active_phone_uidx
  on public.walk_in_queue (barbershop_id, customer_phone)
  where status in ('waiting', 'called', 'in_service');


create unique index if not exists walk_in_queue_appointment_uidx
  on public.walk_in_queue (appointment_id)
  where appointment_id is not null;

alter table public.walk_in_queue enable row level security;
revoke all on table public.walk_in_queue from public, anon, authenticated;
grant select, insert, update, delete on table public.walk_in_queue to service_role;

comment on table public.barbershop_checkin_qr is
  'Server-only bearer tokens for public walk-in check-in QR codes. Rotate to revoke previously printed codes.';
comment on table public.walk_in_queue is
  'Walk-in customers checked in at a barbershop. Access only through tenant-scoped server APIs; never expose queue records directly through the Data API.';

notify pgrst, 'reload schema';

commit;