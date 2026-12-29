-- Align the already-deployed manual campaign RPC with the Stripe 50% offer.
-- The regular Pro price is EUR 9.90, so the promotional amount is EUR 4.95.
-- Persist New Year 2027 manual campaign entitlement and paid cycles.
alter table public.subscriptions
  add column if not exists new_year_2027_campaign_id text,
  add column if not exists new_year_2027_promotional_cycles_paid integer not null default 0;

alter table public.subscriptions
  drop constraint if exists subscriptions_new_year_2027_cycles_check;
alter table public.subscriptions
  add constraint subscriptions_new_year_2027_cycles_check
  check (
    (new_year_2027_campaign_id is null and new_year_2027_promotional_cycles_paid = 0)
    or (
      new_year_2027_campaign_id is not null
      and new_year_2027_campaign_id = 'new-year-2027-pro'
      and new_year_2027_promotional_cycles_paid between 1 and 3
    )
  );

alter table public.subscription_requests
  add column if not exists campaign_id text,
  add column if not exists campaign_cycle smallint;

alter table public.subscription_requests
  drop constraint if exists subscription_requests_new_year_2027_campaign_check;
alter table public.subscription_requests
  add constraint subscription_requests_new_year_2027_campaign_check
  check (
    (campaign_id is null and campaign_cycle is null)
    or (
      campaign_id is not null
      and campaign_id = 'new-year-2027-pro'
      and campaign_cycle is not null
      and campaign_cycle between 1 and 3
    )
  );

-- Allow a manual renewal to reactivate its own expired/cancelled subscription.
-- A renewal remains restricted to the same tenant-owned MANUAL subscription.
-- Plan changes still require an existing non-free MANUAL subscription.

create or replace function public.activate_manual_subscription_payment(
  p_request_id uuid,
  p_actor_user_id uuid
)
returns table (
  request_id uuid,
  subscription_id uuid,
  user_id uuid,
  barbershop_id uuid,
  plan text,
  billing_interval text,
  price numeric,
  currency text,
  started_at timestamptz,
  expires_at timestamptz,
  already_confirmed boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.subscription_requests;
  v_subscription public.subscriptions;
  v_other_user_subscription public.subscriptions;
  v_start timestamptz;
  v_expires timestamptz;
  v_subscription_id uuid;
  v_requested_plan public.subscription_plan;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception using errcode = '22023', message = 'INVALID_CONFIRMATION_REQUEST';
  end if;

  select *
    into v_request
  from public.subscription_requests as sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'SUBSCRIPTION_REQUEST_NOT_FOUND';
  end if;

  v_requested_plan := v_request.plan::public.subscription_plan;

  if v_request.status = 'PAID' then
    return query
      select
        v_request.id,
        v_request.subscription_id,
        v_request.user_id,
        v_request.barbershop_id,
        v_request.plan,
        v_request.billing_interval,
        v_request.price,
        v_request.currency,
        v_request.started_at,
        v_request.expires_at,
        true;
    return;
  end if;

  if v_request.status <> 'PAYMENT_SENT' then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_READY_FOR_CONFIRMATION';
  end if;

  if v_request.payment_link is null or v_request.payment_sent_at is null then
    raise exception using errcode = 'P0001', message = 'PAYMENT_LINK_NOT_SENT';
  end if;


  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_request.barbershop_id::text, 0)
  );

  select *
    into v_subscription
  from public.subscriptions as s
  where s.barbershop_id = v_request.barbershop_id
  for update;

  if not found then
    select *
      into v_subscription
    from public.subscriptions as s
    where s.user_id = v_request.user_id
      and s.barbershop_id is null
    for update;
  end if;

  if v_subscription.id is null then
    select *
      into v_other_user_subscription
    from public.subscriptions as s
    where s.user_id = v_request.user_id
      and s.barbershop_id is not null
      and s.barbershop_id <> v_request.barbershop_id
    limit 1
    for update;

    if found then
      raise exception using errcode = '23505', message = 'USER_SUBSCRIPTION_TENANT_CONFLICT';
    end if;
  end if;

  -- The New Year offer is stored on the request and only advances after a
  -- successful manual payment confirmation. This keeps the three-cycle grant
  -- atomic and prevents clients from choosing their own campaign price.
  if v_request.campaign_id is not null then
    if v_request.campaign_id <> 'new-year-2027-pro'
       or v_request.plan <> 'pro'
       or v_request.billing_interval <> 'month'
       or v_request.price <> 4.95
       or v_request.original_price <> 9.90
       or v_request.discount_amount <> 4.95
       or v_request.campaign_cycle is null
       or v_request.campaign_cycle not between 1 and 3 then
      raise exception using errcode = 'P0001', message = 'NEW_YEAR_CAMPAIGN_REQUEST_INVALID';
    end if;

    if v_request.campaign_cycle = 1 then
      if v_request.request_type <> 'NEW'
         or coalesce(v_subscription.plan::text, 'free') <> 'free'
         or coalesce(v_subscription.new_year_2027_campaign_id, '') <> ''
         or coalesce(v_subscription.stripe_customer_id::text, '') <> ''
         or coalesce(v_subscription.stripe_subscription_id::text, '') <> ''
         or v_subscription.payment_method = 'STRIPE'
         or exists (
           select 1
           from public.subscriptions as prior_subscription
           where (
             prior_subscription.user_id = v_request.user_id
             or prior_subscription.barbershop_id = v_request.barbershop_id
           )
             and (
               prior_subscription.plan <> 'free'::public.subscription_plan
               or prior_subscription.payment_method = 'STRIPE'
               or prior_subscription.stripe_customer_id is not null
               or prior_subscription.stripe_subscription_id is not null
               or prior_subscription.new_year_2027_campaign_id is not null
             )
         )
         or exists (
           select 1
           from public.subscription_requests as previous_request
           where (
             previous_request.user_id = v_request.user_id
             or previous_request.barbershop_id = v_request.barbershop_id
           )
             and previous_request.status in ('PAID', 'TRIAL', 'EXPIRED')
         )
         or exists (
           select 1
           from public.customers as legacy_customer
           where legacy_customer.user_id = v_request.user_id
         )
         or exists (
           select 1
           from public.barbershop_billing_accounts as billing_account
           where billing_account.billing_owner_user_id = v_request.user_id
              or billing_account.barbershop_id = v_request.barbershop_id
         ) then
        raise exception using errcode = 'P0001', message = 'NEW_YEAR_CAMPAIGN_NOT_ELIGIBLE';
      end if;
    elsif v_request.request_type <> 'RENEWAL'
       or v_subscription.new_year_2027_campaign_id <> v_request.campaign_id
       or v_subscription.new_year_2027_promotional_cycles_paid <> v_request.campaign_cycle - 1 then
      raise exception using errcode = 'P0001', message = 'NEW_YEAR_CAMPAIGN_CYCLE_INVALID';
    end if;
  end if;


  if v_request.request_type = 'NEW'
     and v_subscription.id is not null
     and v_subscription.status in ('active', 'trialing')
     and v_subscription.plan in (
       'pro'::public.subscription_plan,
       'enterprise'::public.subscription_plan
     ) then
    if v_subscription.payment_method = 'STRIPE' then
      raise exception using errcode = '23505', message = 'ACTIVE_STRIPE_SUBSCRIPTION_EXISTS';
    end if;

    if v_subscription.payment_method = 'MANUAL' then
      raise exception using errcode = '23505', message = 'ACTIVE_MANUAL_SUBSCRIPTION_EXISTS';
    end if;
  end if;

  -- A renewal can restore a cancelled/expired MANUAL row whose plan has
  -- already been reset to free. A plan change cannot use this exception.
  if v_request.request_type = 'RENEWAL'
     and (
       v_subscription.id is null
       or v_subscription.payment_method <> 'MANUAL'
     ) then
    raise exception using errcode = 'P0001', message = 'MANUAL_SUBSCRIPTION_NOT_FOUND';
  end if;

  if v_request.request_type = 'CHANGE'
     and (
       v_subscription.id is null
       or v_subscription.payment_method <> 'MANUAL'
       or v_subscription.plan = 'free'::public.subscription_plan
     ) then
    raise exception using errcode = 'P0001', message = 'MANUAL_SUBSCRIPTION_NOT_FOUND';
  end if;

  if v_request.request_type = 'CHANGE'
     and v_subscription.plan = v_requested_plan then
    raise exception using errcode = 'P0001', message = 'PLAN_ALREADY_ACTIVE';
  end if;

  if v_subscription.current_period_end is not null
     and v_subscription.current_period_end > pg_catalog.now()
     and v_request.request_type = 'RENEWAL' then
    v_start := v_subscription.current_period_end;
  else
    v_start := pg_catalog.now();
  end if;

  v_expires :=
    case v_request.billing_interval
      when 'year' then v_start + interval '1 year'
      else v_start + interval '1 month'
    end;

  if v_subscription.id is null then
    insert into public.subscriptions (
      user_id, barbershop_id, stripe_customer_id, stripe_subscription_id,
      stripe_price_id, plan, status, trial_end, current_period_end,
      cancel_at_period_end, payment_method, new_year_2027_campaign_id,
      new_year_2027_promotional_cycles_paid, created_at, updated_at
    )
    values (
      v_request.user_id, v_request.barbershop_id, null, null, null,
      v_requested_plan, 'active', null, v_expires, false, 'MANUAL',
      v_request.campaign_id,
      case when v_request.campaign_id is not null then v_request.campaign_cycle else 0 end,
      pg_catalog.now(), pg_catalog.now()
    )
    returning id into v_subscription_id;
  else
    update public.subscriptions as s
    set user_id = v_request.user_id,
        barbershop_id = v_request.barbershop_id,
        stripe_customer_id = null,
        stripe_subscription_id = null,
        stripe_price_id = null,
        plan = v_requested_plan,
        status = 'active',
        trial_end = null,
        current_period_end = v_expires,
        cancel_at_period_end = false,
        payment_method = 'MANUAL',
        new_year_2027_campaign_id = coalesce(v_request.campaign_id, s.new_year_2027_campaign_id),
        new_year_2027_promotional_cycles_paid = case
          when v_request.campaign_id is not null then v_request.campaign_cycle
          else s.new_year_2027_promotional_cycles_paid
        end,
        updated_at = pg_catalog.now()
    where s.id = v_subscription.id
    returning id into v_subscription_id;
  end if;

  update public.subscription_requests as sr
  set subscription_id = v_subscription_id,
      status = 'PAID',
      paid_at = pg_catalog.now(),
      processed_at = pg_catalog.now(),
      started_at = v_start,
      expires_at = v_expires,
      last_email_error = null,
      updated_at = pg_catalog.now()
  where sr.id = v_request.id;

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata, created_at
  )
  values (
    'SUBSCRIPTION_ACTIVATED',
    'subscription',
    v_subscription_id::text,
    pg_catalog.jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'user_id', v_request.user_id,
      'barbershop_id', v_request.barbershop_id,
      'request_id', v_request.id,
      'plan', v_request.plan,
      'billing_interval', v_request.billing_interval,
      'expires_at', v_expires
    ),
    pg_catalog.now()
  );

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata, created_at
  )
  values (
    'PAYMENT_CONFIRMED',
    'subscription_request',
    v_request.id::text,
    pg_catalog.jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'user_id', v_request.user_id,
      'barbershop_id', v_request.barbershop_id,
      'subscription_id', v_subscription_id,
      'plan', v_request.plan,
      'billing_interval', v_request.billing_interval,
      'price', v_request.price,
      'currency', v_request.currency,
      'request_type', v_request.request_type,
      'campaign_id', v_request.campaign_id,
      'campaign_cycle', v_request.campaign_cycle
    ),
    pg_catalog.now()
  );

  return query
    select
      v_request.id,
      v_subscription_id,
      v_request.user_id,
      v_request.barbershop_id,
      v_request.plan,
      v_request.billing_interval,
      v_request.price,
      v_request.currency,
      v_start,
      v_expires,
      false;
end;
$function$;

revoke all on function public.activate_manual_subscription_payment(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.activate_manual_subscription_payment(uuid, uuid)
  to service_role;

notify pgrst, 'reload schema';
