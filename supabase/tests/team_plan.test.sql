begin;

create extension if not exists pgtap with schema extensions;

select plan(15);

select is(
  enum_range(null::public.subscription_plan)::text[],
  array['free', 'pro', 'team', 'enterprise'],
  'Equipa sits between Pro and Enterprise.'
);

select results_eq(
  $$ select limit_key, limit_value from public.platform_plan_profile_limits
     where tier = 'team' order by limit_key $$,
  $$ values ('barbers'::text, 10), ('locations'::text, 1) $$,
  'Equipa includes 10 barbers and one location.'
);

select results_eq(
  $$ select team.feature_key
     from public.platform_plan_profile_features team
     join public.platform_plan_profile_features pro
       on pro.tier = 'pro' and pro.feature_key = team.feature_key
     where team.tier = 'team' and team.enabled and not pro.enabled
     order by 1 $$,
  $$ values ('commissions'::text), ('inventory'::text), ('pos'::text) $$,
  'Equipa adds commissions, stock and point of sale to Pro.'
);

select is_empty(
  $$ select pro.feature_key
     from public.platform_plan_profile_features pro
     left join public.platform_plan_profile_features team
       on team.tier = 'team' and team.feature_key = pro.feature_key and team.enabled
     where pro.tier = 'pro' and pro.enabled and team.feature_key is null $$,
  'Equipa keeps everything Pro has.'
);

select is(
  (select enabled from public.platform_plan_profile_features
    where tier = 'pro' and feature_key = 'waitlist'),
  true,
  'Pro includes the waitlist.'
);

select is(
  (select enabled from public.platform_plan_profile_features
    where tier = 'free' and feature_key = 'waitlist'),
  false,
  'Free does not include the waitlist.'
);

select results_eq(
  $$ select monthly_price_eur, yearly_price_eur, pricing_mode
     from public.platform_plan_catalog where slug = 'team' $$,
  $$ values (19.90::numeric, 199.00::numeric, 'manual'::text) $$,
  'The catalogue sells Equipa for 19.90 a month or 199 a year.'
);

select is(
  (select yearly_price_eur from public.platform_plan_catalog where slug = 'pro'),
  99.00::numeric,
  'The catalogue yearly price of Pro matches the published price.'
);

select is(
  (select count(*) from public.platform_plan_characteristics characteristic
    join public.platform_plan_catalog catalogue on catalogue.id = characteristic.plan_id
   where catalogue.slug = 'team'),
  (select count(*) from public.platform_plan_characteristics characteristic
    join public.platform_plan_catalog catalogue on catalogue.id = characteristic.plan_id
   where catalogue.slug = 'pro'),
  'Equipa has the same characteristic list as the other plans.'
);

insert into public.barbershops (id, name)
values ('7ea70000-0000-4000-8000-000000000001', 'Equipa test');
insert into public.barbershop_plan_assignments (barbershop_id, plan, reason)
values ('7ea70000-0000-4000-8000-000000000001', 'team', 'pgTAP');

select is(
  public.get_effective_billing_plan_for_barbershop('7ea70000-0000-4000-8000-000000000001'),
  'team',
  'An assigned Equipa plan is the effective plan.'
);
select is(
  public.get_effective_team_limit('7ea70000-0000-4000-8000-000000000001'),
  10,
  'An Equipa barbershop has 10 barber seats.'
);
select ok(
  public.platform_plan_has_feature('7ea70000-0000-4000-8000-000000000001', 'pos'),
  'An Equipa barbershop can use the point of sale.'
);
select ok(
  not public.platform_plan_has_feature('7ea70000-0000-4000-8000-000000000001', 'multi_location'),
  'An Equipa barbershop cannot use several locations.'
);

select is_empty(
  $$ select routine.oid::regprocedure::text
     from pg_proc routine
     join pg_namespace namespace on namespace.oid = routine.pronamespace
     where namespace.nspname in ('public', 'private')
       and routine.prokind = 'f'
       and routine.prosrc ~ '''pro''(::public\.subscription_plan)?\s*,\s*''enterprise''' $$,
  'No database rule lists paid plans without Equipa.'
);

select ok(
  (select prosrc from pg_proc
    where oid = 'public.activate_manual_subscription_payment(uuid,uuid)'::regprocedure)
    ~ 'v_request\.plan <> ''pro''',
  'The NEW2027 offer stays Pro only.'
);

select * from finish();
rollback;
