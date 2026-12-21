-- Optional public profile photo for each professional.
alter table public.professionals
  add column if not exists avatar_url text;

comment on column public.professionals.avatar_url is
  'Public WebP portrait shown in the professional selector during online booking.';
