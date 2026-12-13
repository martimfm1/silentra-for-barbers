-- Fix varchar/text return-shape mismatch in the durable waitlist push claim RPC.
-- This is a forward migration so databases that already applied the original
-- smart waitlist migration receive the corrected function as well.
begin;

create or replace function public.claim_booking_waitlist_push_deliveries(p_batch_size integer default 10)
returns table (
  delivery_id uuid,
  vacancy_id uuid,
  waitlist_id uuid,
  shop_id uuid,
  barbershop_id uuid,
  location_id uuid,
  location_name text,
  location_timezone text,
  service_id uuid,
  professional_id uuid,
  preferred_date date,
  offered_time time,
  offer_expires_at timestamptz,
  customer_name text,
  customer_email text,
  service_name text,
  professional_name text,
  shop_name text,
  default_language text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $waitlist_push_claim$
declare
  v_delivery record;
begin
  -- Expired or superseded offers must never generate a delayed push.
  update public.booking_waitlist_push_deliveries d
  set status = 'cancelled', locked_at = null, updated_at = now(),
      last_error = 'Waitlist offer is no longer active'
  where d.status in ('pending', 'processing')
    and exists (
      select 1
      from public.booking_waitlist w
      where w.id = d.waitlist_id
        and (w.status <> 'offered' or w.offer_expires_at <= now())
    );

  update public.booking_waitlist_push_deliveries as delivery
  set status = 'failed', locked_at = null, updated_at = now(),
      last_error = 'Push retry limit reached after worker interruption'
  where delivery.attempts >= 5
    and (
      delivery.status = 'pending'
      or (delivery.status = 'processing' and delivery.locked_at < now() - interval '10 minutes')
    );

  for v_delivery in
    select d.id
    from public.booking_waitlist_push_deliveries d
    join public.booking_waitlist w on w.id = d.waitlist_id
    join public.booking_waitlist_vacancies v
      on v.id = d.vacancy_id and v.waitlist_id = d.waitlist_id
    where d.attempts < 5
      and d.email_accepted_at is not null
      and (
        (d.status = 'pending' and d.available_at <= now())
        or (d.status = 'processing' and d.locked_at < now() - interval '10 minutes')
      )
      and w.status = 'offered'
      and w.offer_expires_at > now()
      and v.status = 'offered'
      and v.offer_expires_at > now()
    order by d.available_at asc, d.created_at asc, d.id asc
    limit greatest(1, least(coalesce(p_batch_size, 10), 50))
    for update of d skip locked
  loop
    update public.booking_waitlist_push_deliveries d
    set status = 'processing',
        attempts = d.attempts + 1,
        locked_at = now(),
        updated_at = now(),
        last_error = case
          when d.status = 'processing' then 'Recovered stale push delivery lease'
          else null
        end
    where d.id = v_delivery.id;

    return query
    select d.id, v.id, w.id, w.shop_id, w.barbershop_id, w.location_id,
      coalesce(l.name, '')::text, coalesce(l.timezone, 'Europe/Lisbon')::text,
      w.service_id, v.professional_id, w.offered_date, w.offered_time,
      w.offer_expires_at, w.customer_name, w.customer_email,
      s.name::text, p.name::text, sh.name::text, coalesce(b.default_language, 'pt')::text,
      d.attempts
    from public.booking_waitlist_push_deliveries d
    join public.booking_waitlist w on w.id = d.waitlist_id
    join public.booking_waitlist_vacancies v
      on v.id = d.vacancy_id and v.waitlist_id = d.waitlist_id
    join public.services s on s.id = w.service_id
    left join public.professionals p on p.id = v.professional_id
    join public.shops sh on sh.id = w.shop_id
    join public.barbershops b on b.id = w.barbershop_id
    left join public.locations l
      on l.id = w.location_id and l.parent_barbershop_id = w.barbershop_id
    where d.id = v_delivery.id;
  end loop;
end;
$waitlist_push_claim$;



notify pgrst, 'reload schema';
commit;
