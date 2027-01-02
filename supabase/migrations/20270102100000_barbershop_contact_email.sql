-- Email that customers see and reply to, chosen by the barbershop in Settings.
-- No column grant on purpose: it is read and written only by the server.
alter table public.barbershops
  add column if not exists contact_email text;

alter table public.barbershops
  drop constraint if exists barbershops_contact_email_check;

alter table public.barbershops
  add constraint barbershops_contact_email_check check (
    contact_email is null
    or (
      char_length(contact_email) <= 254
      and contact_email ~ '^[^[:space:]@<>",;]+@[^[:space:]@<>",;]+\.[^[:space:]@<>",;]+$'
    )
  );

comment on column public.barbershops.contact_email is
  'Reply-to of the emails sent to customers. Null sends replies to Silentra support.';
