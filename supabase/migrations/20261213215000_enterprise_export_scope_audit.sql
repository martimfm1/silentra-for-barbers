begin;

alter table public.barbershop_data_exports
  add column if not exists scope jsonb not null default '{}'::jsonb;

alter table public.barbershop_data_exports
  drop constraint if exists barbershop_data_exports_scope_object_check;

alter table public.barbershop_data_exports
  add constraint barbershop_data_exports_scope_object_check
  check (jsonb_typeof(scope) = 'object');

comment on column public.barbershop_data_exports.scope is
  'Non-PII filter metadata used for the export, including date range and authorized location/professional/service IDs. Never stores file contents or customer data.';

notify pgrst, 'reload schema';
commit;
