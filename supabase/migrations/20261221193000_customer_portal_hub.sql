begin;

-- Customer Hub profile: preferences are private to the verified portal identity.
create table if not exists public.customer_portal_profiles (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  favorite_barbershop_id uuid references public.barbershops(id) on delete set null,
  favorite_professional_id uuid references public.professionals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_portal_profile_favorite_pair_check
    check ((favorite_barbershop_id is null) = (favorite_professional_id is null))
);

alter table public.customer_portal_profiles enable row level security;
revoke all on public.customer_portal_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.customer_portal_profiles to service_role;

create policy "Customers can read their own portal profile"
  on public.customer_portal_profiles for select to authenticated
  using ((select auth.uid()) = auth_user_id);
create policy "Customers can insert their own portal profile"
  on public.customer_portal_profiles for insert to authenticated
  with check ((select auth.uid()) = auth_user_id);
create policy "Customers can update their own portal profile"
  on public.customer_portal_profiles for update to authenticated
  using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);

create index if not exists customer_portal_profiles_favorite_professional_idx
  on public.customer_portal_profiles (favorite_professional_id)
  where favorite_professional_id is not null;

-- Link reviews to the completed appointment that authorized their submission.
alter table public.reviews
  add column if not exists appointment_id uuid
    references public.appointments(id) on delete set null,
  add column if not exists professional_id uuid
    references public.professionals(id) on delete set null;

create unique index if not exists reviews_appointment_id_unique
  on public.reviews (appointment_id)
  where appointment_id is not null;

create index if not exists reviews_professional_created_idx
  on public.reviews (professional_id, created_at desc)
  where professional_id is not null;

-- Legacy public reviews belong to the sole active professional when a shop has
-- exactly one. Do not guess ownership for shops with multiple professionals.
update public.reviews r
set professional_id = p.id
from public.shops s
join public.professionals p
  on p.barbershop_id = s.barbershop_id
where r.barbershop_id = s.id
  and r.professional_id is null
  and p.active = true
  and (
    select count(*)
    from public.professionals only_professional
    where only_professional.barbershop_id = s.barbershop_id
      and only_professional.active = true
  ) = 1;


create or replace function public.submit_public_review_with_token(
  p_shop_id uuid,
  p_token_hash text,
  p_client_name text,
  p_rating integer,
  p_comment text default null
)
returns public.reviews
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_review public.reviews;
  v_token_id uuid;
  v_appointment_id uuid;
  v_professional_id uuid;
  v_client_name text;
  v_comment text := nullif(left(trim(coalesce(p_comment, '')), 2000), '');
begin
  if p_shop_id is null
     or p_token_hash is null
     or length(p_token_hash) <> 64
     or translate(p_token_hash, '0123456789abcdef', '') <> '' then
    raise exception using errcode = '22023', message = 'REVIEW_TOKEN_REQUIRED';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception using errcode = '22023', message = 'REVIEW_RATING_INVALID';
  end if;

  select
    t.id,
    a.id,
    a.professional_id,
    coalesce(
      nullif(left(trim(coalesce(a.manual_name, '')), 120), ''),
      nullif(left(trim(coalesce(u.name_complete, '')), 120), ''),
      'Cliente'
    )
  into v_token_id, v_appointment_id, v_professional_id, v_client_name
  from public.review_submission_tokens t
  join public.appointments a
    on a.id = t.appointment_id
   and a.status = 'completed'::public.appointment_status
  join public.shops s
    on s.id = t.shop_id
   and s.barbershop_id = a.barbershop_id
   and s.id = p_shop_id
   and s.is_active = true
   and coalesce(s.public_profile_enabled, true) = true
  left join public.users u
    on u.id = a.client_id
   and u.barbershop_id = a.barbershop_id
  where t.shop_id = p_shop_id
    and t.token_hash = p_token_hash
    and t.consumed_at is null
    and t.expires_at > now()
  for update of t;

  if not found then
    raise exception using errcode = '42501', message = 'REVIEW_TOKEN_INVALID_OR_EXPIRED';
  end if;

  insert into public.reviews (
    barbershop_id, client_name, rating, comment, appointment_id, professional_id
  )
  values (
    p_shop_id, v_client_name, p_rating, v_comment, v_appointment_id, v_professional_id
  )
  returning * into v_review;

  update public.review_submission_tokens
    set consumed_at = now()
  where id = v_token_id
    and consumed_at is null;

  if not found then
    raise exception using errcode = '42501', message = 'REVIEW_TOKEN_ALREADY_USED';
  end if;

  return v_review;
end;
$$;

revoke all on function public.submit_public_review_with_token(uuid, text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.submit_public_review_with_token(uuid, text, text, integer, text)
  to service_role;

comment on table public.customer_portal_profiles is
  'Private customer portal preferences keyed by verified Supabase Auth identity.';
comment on column public.reviews.appointment_id is
  'Completed appointment that authorized the review; null for legacy reviews.';
comment on column public.reviews.professional_id is
  'Professional associated with the reviewed appointment, when available.';


-- Private inspiration photos uploaded by the customer for future appointments.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-reference-photos',
  'customer-reference-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create table if not exists public.customer_reference_photos (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  display_name text not null default '',
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size integer not null check (file_size between 1 and 5242880),
  created_at timestamptz not null default now()
);

create index if not exists customer_reference_photos_owner_created_idx
  on public.customer_reference_photos (auth_user_id, created_at desc);

alter table public.customer_reference_photos enable row level security;
revoke all on public.customer_reference_photos from public, anon, authenticated;
grant select, insert, delete on public.customer_reference_photos to service_role;

comment on table public.customer_reference_photos is
  'Private customer hairstyle inspiration photos. Storage objects are private and accessed only through verified customer portal APIs.';

notify pgrst, 'reload schema';

commit;
