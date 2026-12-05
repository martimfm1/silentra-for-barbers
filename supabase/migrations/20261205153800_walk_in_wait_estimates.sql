alter table public.barbershop_checkin_qr
  add column if not exists wait_time_adjustment_minutes smallint not null default 0
  check (wait_time_adjustment_minutes between -180 and 180);

comment on column public.barbershop_checkin_qr.wait_time_adjustment_minutes is
  'Manual minute adjustment applied to calculated walk-in wait estimates for this barbershop.';

notify pgrst, 'reload schema';
