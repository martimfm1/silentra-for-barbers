-- Supporting indexes for tenant- and location-scoped Enterprise reporting.
begin;

create index if not exists appointments_enterprise_dashboard_service_idx
  on public.appointments (barbershop_id, location_id, service_id, date_hour desc);

create index if not exists pos_transactions_enterprise_dashboard_standalone_idx
  on public.pos_transactions (barbershop_id, location_id, created_at desc)
  include (total)
  where status = 'completed' and appointment_id is null;

create index if not exists appointment_attendance_enterprise_dashboard_idx
  on public.appointment_attendance_records (barbershop_id, appointment_id, outcome);

create index if not exists pos_transactions_enterprise_dashboard_appointment_idx
  on public.pos_transactions (barbershop_id, appointment_id)
  include (total, status)
  where appointment_id is not null;

create index if not exists appointments_enterprise_dashboard_client_history_idx
  on public.appointments (barbershop_id, client_id, status, date_hour)
  where client_id is not null;

commit;
