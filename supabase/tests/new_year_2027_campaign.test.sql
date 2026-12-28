begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

select has_column(
  'public', 'subscriptions', 'new_year_2027_campaign_id',
  'Subscriptions persist the New Year campaign entitlement.'
);
select has_column(
  'public', 'subscriptions', 'new_year_2027_promotional_cycles_paid',
  'Subscriptions persist the number of paid promotional cycles.'
);
select has_column(
  'public', 'subscription_requests', 'campaign_id',
  'Manual payment requests persist their campaign snapshot.'
);
select has_column(
  'public', 'subscription_requests', 'campaign_cycle',
  'Manual payment requests persist the intended promotional cycle.'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.subscriptions'::regclass
      and conname = 'subscriptions_new_year_2027_cycles_check'
      and contype = 'c'
  ),
  'Subscription campaign entitlement and paid-cycle state are constrained.'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.subscription_requests'::regclass
      and conname = 'subscription_requests_new_year_2027_campaign_check'
      and contype = 'c'
  ),
  'Request campaign ID and cycle must be stored together and within range.'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.subscription_requests'::regclass
      and conname = 'subscription_requests_new_year_2027_requires_code'
      and contype = 'c'
  ),
  'Every New Year campaign request must carry the NEW2027 code.'
);
select ok(
  exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.subscription_requests'::regclass
      and tgname = 'trg_guard_new_year_2027_first_cycle_assignment'
      and not tgisinternal
  )
    and pg_get_functiondef(
      'public.guard_new_year_2027_first_cycle_assignment()'::regprocedure
    ) ilike '%barbershop_plan_assignments%',
  'Payment confirmation rejects tenants with an active paid admin plan assignment.'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.activate_manual_subscription_payment(uuid, uuid)',
    'EXECUTE'
  ),
  'Anonymous clients cannot confirm manual campaign payments.'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.activate_manual_subscription_payment(uuid, uuid)',
    'EXECUTE'
  ),
  'Authenticated clients cannot confirm manual campaign payments.'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.activate_manual_subscription_payment(uuid, uuid)',
    'EXECUTE'
  ),
  'Only the service role can execute the payment confirmation procedure.'
);

select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%NEW_YEAR_CAMPAIGN_REQUEST_INVALID%'
    and pg_get_functiondef(
      'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
    ) ilike '%NEW_YEAR_CAMPAIGN_CYCLE_INVALID%',
  'Payment confirmation validates campaign amount, plan, interval and cycle order.'
);
select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%previous_request.status in (''PAID'', ''TRIAL'', ''EXPIRED'')%',
  'Payment confirmation rejects accounts with previous paid or trial requests.'
);
select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%v_subscription.plan::text, ''free''%',
  'Payment confirmation rejects any existing paid-plan subscription, including cancelled records.'
);
select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%prior_subscription.user_id = v_request.user_id%',
  'Payment confirmation checks all subscription rows for the user and barbershop.'
);
select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%legacy_customer.user_id%'
    and pg_get_functiondef(
      'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
    ) ilike '%billing_account.billing_owner_user_id%',
  'Payment confirmation rejects legacy Stripe customers and existing billing accounts.'
);
select ok(
  pg_get_functiondef(
    'public.activate_manual_subscription_payment(uuid, uuid)'::regprocedure
  ) ilike '%new_year_2027_promotional_cycles_paid <> v_request.campaign_cycle - 1%',
  'A renewal can only confirm the next unpaid promotional cycle.'
);

select * from finish();

rollback;
