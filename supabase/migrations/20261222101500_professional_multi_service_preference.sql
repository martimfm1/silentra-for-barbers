begin;

alter table public.professionals
  add column if not exists accepts_multiple_services boolean not null default true;

comment on column public.professionals.accepts_multiple_services is
  'Whether this professional can receive public bookings containing multiple services.';

notify pgrst, 'reload schema';
commit;
