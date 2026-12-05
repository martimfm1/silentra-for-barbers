begin;

alter table public.barbershops
  add column if not exists checkin_qr_token text,
  add column if not exists checkin_qr_enabled boolean not null default false;

alter table public.barbershops
  drop constraint if exists barbershops_checkin_qr_token_length;
alter table public.barbershops
  add constraint barbershops_checkin_qr_token_length
  check (
    checkin_qr_token is null
    or char_length(checkin_qr_token) between 32 and 128
  );

create unique index if not exists barbershops_checkin_qr_token_uidx
  on public.barbershops (checkin_qr_token)
  where checkin_qr_token is not null;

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

create unique index if not exists walk_in_queue_appointment_uidx
  on public.walk_in_queue (appointment_id)
  where appointment_id is not null;

alter table public.walk_in_queue enable row level security;
revoke all on table public.walk_in_queue from public, anon, authenticated;
grant select, insert, update, delete on table public.walk_in_queue to service_role;

comment on table public.walk_in_queue is
  'Walk-in customers checked in at a barbershop. Access only through tenant-scoped server APIs; never expose queue records directly through the Data API.';

comment on column public.barbershops.checkin_qr_token is
  'Rotatable bearer token embedded in the physical walk-in check-in QR code. Read only by authorized server routes.';
comment on column public.barbershops.checkin_qr_enabled is
  'Whether public walk-in QR check-in is currently accepting new entries.';

notify pgrst, 'reload schema';

commit;