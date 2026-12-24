begin;

alter table public.appointments
  add column if not exists customer_note text;

alter table public.appointments
  drop constraint if exists appointments_customer_note_length_check;

alter table public.appointments
  add constraint appointments_customer_note_length_check
  check (customer_note is null or char_length(customer_note) <= 500);

comment on column public.appointments.customer_note is
  'Optional note provided by the customer during public booking.';

notify pgrst, 'reload schema';

commit;
