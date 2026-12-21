begin;

-- Keep appointment/professional ownership on every verified review. The
-- customer-hub migration uses IF NOT EXISTS for these same two columns.
alter table public.reviews
  add column if not exists appointment_id uuid
    references public.appointments(id) on delete set null,
  add column if not exists professional_id uuid
    references public.professionals(id) on delete set null,
  add column if not exists owner_reply text,
  add column if not exists owner_replied_at timestamptz,
  add column if not exists moderation_status text not null default 'published';

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.reviews'::regclass
      and conname = 'reviews_moderation_status_check'
  ) then
    alter table public.reviews
      add constraint reviews_moderation_status_check
      check (moderation_status in ('published', 'hidden'));
  end if;
end;
$migration$;

create unique index if not exists reviews_appointment_id_unique
  on public.reviews (appointment_id)
  where appointment_id is not null;

create index if not exists reviews_professional_created_idx
  on public.reviews (professional_id, created_at desc)
  where professional_id is not null;

create index if not exists reviews_public_shop_created_idx
  on public.reviews (barbershop_id, created_at desc)
  where moderation_status = 'published';

alter table public.reviews
  add constraint reviews_owner_reply_length_check
  check (owner_reply is null or char_length(owner_reply) <= 1500);

-- A hidden review must not remain readable through the direct Supabase Data API.
drop policy if exists "Leitura pública de avaliações" on public.reviews;
drop policy if exists reviews_public_read on public.reviews;
create policy reviews_public_read
  on public.reviews for select to anon, authenticated
  using (moderation_status = 'published');

-- Legacy reviews are attributed to the oldest active professional in their
-- barbershop. This is deterministic and follows the explicitly approved
-- historical assignment; reviews with no active professional remain unlinked.
update public.reviews as review
set professional_id = selected_professional.id
from public.shops as shop
cross join lateral (
  select professional.id
  from public.professionals as professional
  where professional.barbershop_id = shop.barbershop_id
    and professional.active = true
  order by professional.created_at asc nulls last, professional.id asc
  limit 1
) as selected_professional
where review.barbershop_id = shop.id
  and review.professional_id is null;

-- Public rating aggregates must exclude reviews hidden by the barbershop.
create or replace function public.sync_shop_review_stats()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_shop_id uuid;
begin
  v_shop_id := coalesce(new.barbershop_id, old.barbershop_id);

  update public.shops as shop
  set rating = coalesce(stats.rating_avg, 0),
      reviews_count = coalesce(stats.review_count, 0),
      updated_at = now()
  from (
    select
      review.barbershop_id,
      round(avg(review.rating)::numeric, 1) as rating_avg,
      count(*)::integer as review_count
    from public.reviews as review
    where review.barbershop_id = v_shop_id
      and review.moderation_status = 'published'
    group by review.barbershop_id
  ) as stats
  where shop.id = v_shop_id;

  if not found then
    update public.shops
    set rating = 0,
        reviews_count = 0,
        updated_at = now()
    where id = v_shop_id;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_shop_review_stats on public.reviews;
create trigger trg_sync_shop_review_stats
after insert or update or delete on public.reviews
for each row execute function public.sync_shop_review_stats();

-- Review notifications must store the parent barbershop id, not shops.id.
-- The old trigger compared these different identifiers and silently returned
-- no recipients. Assigned professionals receive their own notification even
-- if they do not have the general CRM permission.
create or replace function private.can_read_dashboard_notification(
  p_barbershop_id uuid,
  p_type text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  with current_profile as (
    select profile.id
    from public.users as profile
    where profile.auth_user_id = (select auth.uid())
      and profile.barbershop_id = p_barbershop_id
    limit 1
  )
  select case
    when (select auth.uid()) is null or p_barbershop_id is null then false
    when p_type like 'appointment.%' then
      private.user_has_barbershop_permission(
        (select id from current_profile),
        p_barbershop_id,
        array['agenda', 'appointments']::text[]
      )
    when p_type = 'review.received' then
      private.user_has_barbershop_permission(
        (select id from current_profile),
        p_barbershop_id,
        array['clients']::text[]
      )
      or exists (
        select 1
        from public.professionals as professional
        join public.users as professional_user
          on professional_user.id = professional.user_id
        where professional_user.auth_user_id = (select auth.uid())
          and professional.barbershop_id = p_barbershop_id
      )
    when p_type in ('payment.received', 'payment.refunded', 'payment.voided') then
      private.user_has_barbershop_permission(
        (select id from current_profile),
        p_barbershop_id,
        array['pos']::text[]
      )
    when p_type in ('payment.updated', 'subscription.updated') then
      private.user_has_barbershop_permission(
        (select id from current_profile),
        p_barbershop_id,
        array['billing']::text[]
      )
    else false
  end;
$function$;

revoke all on function private.can_read_dashboard_notification(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.can_read_dashboard_notification(uuid, text)
  to authenticated;

create or replace function private.create_review_dashboard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_barbershop_id uuid;
begin
  select shop.barbershop_id
    into v_barbershop_id
  from public.shops as shop
  where shop.id = new.barbershop_id;

  if v_barbershop_id is null then
    return new;
  end if;

  insert into public.dashboard_notifications (
    barbershop_id, recipient_user_id, type, entity_id, metadata
  )
  select
    v_barbershop_id,
    recipients.user_id,
    'review.received',
    new.id,
    pg_catalog.jsonb_build_object(
      'rating', new.rating,
      'professionalId', new.professional_id
    )
  from (
    select profile.auth_user_id as user_id
    from public.users as profile
    where profile.barbershop_id = v_barbershop_id
      and profile.auth_user_id is not null
      and private.user_has_barbershop_permission(
        profile.id,
        v_barbershop_id,
        array['clients']::text[]
      )
    union
    select professional_user.auth_user_id
    from public.professionals as professional
    join public.users as professional_user
      on professional_user.id = professional.user_id
    where professional.id = new.professional_id
      and professional.barbershop_id = v_barbershop_id
      and professional_user.auth_user_id is not null
  ) as recipients;

  return new;
end;
$function$;

revoke all on function private.create_review_dashboard_notifications()
  from public, anon, authenticated, service_role;


-- Recalculate public aggregates after applying moderation visibility rules.
update public.shops as shop
set rating = coalesce(stats.rating_avg, 0),
    reviews_count = coalesce(stats.review_count, 0),
    updated_at = now()
from (
  select
    review.barbershop_id,
    round(avg(review.rating)::numeric, 1) as rating_avg,
    count(*)::integer as review_count
  from public.reviews as review
  where review.moderation_status = 'published'
  group by review.barbershop_id
) as stats
where shop.id = stats.barbershop_id;

update public.shops as shop
set rating = 0, reviews_count = 0, updated_at = now()
where not exists (
  select 1 from public.reviews as review
  where review.barbershop_id = shop.id
    and review.moderation_status = 'published'
);

drop trigger if exists reviews_dashboard_notifications on public.reviews;
create trigger reviews_dashboard_notifications
after insert on public.reviews
for each row
execute function private.create_review_dashboard_notifications();

comment on column public.reviews.owner_reply is
  'Optional public response written by barbershop staff with CRM permission.';
comment on column public.reviews.moderation_status is
  'Controls public visibility; supported values are published and hidden.';

commit;
