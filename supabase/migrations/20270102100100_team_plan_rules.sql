-- Equipa: one barbershop, up to 10 barbers, with commissions, point of sale and
-- stock. Waitlist becomes available from Pro. NEW2027 stays Pro only.

alter table public.subscription_requests
  drop constraint if exists subscription_requests_plan_check;
alter table public.subscription_requests
  add constraint subscription_requests_plan_check
  check (plan in ('pro', 'team', 'enterprise'));

alter table public.subscriptions
  drop constraint if exists subscriptions_plan_override_check;
alter table public.subscriptions
  add constraint subscriptions_plan_override_check
  check (plan_override is null or plan_override in ('free', 'pro', 'team', 'enterprise'));

alter table public.support_conversations
  drop constraint if exists support_conversations_plan_check;
alter table public.support_conversations
  add constraint support_conversations_plan_check
  check (plan in ('free', 'pro', 'team', 'enterprise'));

alter table public.custom_website_access_grants
  drop constraint if exists custom_website_access_grants_plan_at_grant_check;
alter table public.custom_website_access_grants
  add constraint custom_website_access_grants_plan_at_grant_check
  check (plan_at_grant in ('free', 'pro', 'team'));

-- Teach the existing functions about the new tier by editing their current
-- definition. Replacing them keeps owner, grants and every other rule, and does
-- not bring back an older body of functions that changed since.
do $migration$
declare
  v_function record;
  v_definition text;
  v_updated text;
begin
  for v_function in
    select routine.oid
    from pg_catalog.pg_proc as routine
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = routine.pronamespace
    where namespace.nspname in ('public', 'private')
      and routine.prokind = 'f'
      and routine.prosrc ~ '''pro'''
  loop
    v_definition := pg_catalog.pg_get_functiondef(v_function.oid);
    v_updated := v_definition;

    -- Lists of paid plans.
    v_updated := pg_catalog.regexp_replace(
      v_updated,
      '\(\s*''pro''\s*,\s*''enterprise''',
      '(''pro'', ''team'', ''enterprise''',
      'g'
    );
    v_updated := pg_catalog.regexp_replace(
      v_updated,
      '(''pro''::public\.subscription_plan,)(\s*)(''enterprise''::public\.subscription_plan)',
      '\1\2''team''::public.subscription_plan,\2\3',
      'g'
    );

    if v_updated !~ 'when ''team'' then' then
      -- Barbers per plan.
      v_updated := pg_catalog.regexp_replace(
        v_updated, 'when ''pro'' then 5\M', 'when ''pro'' then 5 when ''team'' then 10', 'g'
      );
      -- Open support tickets per plan, the same as Pro.
      v_updated := pg_catalog.regexp_replace(
        v_updated, 'when ''pro'' then 2\M', 'when ''team'' then 2 when ''pro'' then 2', 'g'
      );
      -- Plan suggested when the barber limit is reached.
      v_updated := pg_catalog.replace(
        v_updated, 'when ''pro'' then ''enterprise''', 'when ''pro'' then ''team'''
      );
    end if;

    if v_updated is distinct from v_definition then
      execute v_updated;
    end if;
  end loop;
end;
$migration$;

-- Stop here if a rule still ignores the new tier.
do $verify$
declare
  v_missing text;
begin
  select pg_catalog.string_agg(routine.oid::pg_catalog.regprocedure::text, ', ')
    into v_missing
  from pg_catalog.pg_proc as routine
  join pg_catalog.pg_namespace as namespace
    on namespace.oid = routine.pronamespace
  where namespace.nspname in ('public', 'private')
    and routine.prokind = 'f'
    and (
      routine.prosrc ~ '''pro''(::public\.subscription_plan)?\s*,\s*''enterprise'''
      or (routine.prosrc ~ 'when ''pro'' then [0-9]' and routine.prosrc !~ 'when ''team'' then')
    );

  if v_missing is not null then
    raise exception 'TEAM_PLAN_MISSING_IN: %', v_missing;
  end if;
end;
$verify$;

-- Smallest plan that includes each feature.
update public.platform_feature_catalog
set minimum_tier = 'team', updated_at = now()
where feature_key in ('commissions', 'inventory', 'pos')
  and minimum_tier = 'enterprise';

update public.platform_feature_catalog
set minimum_tier = 'pro', updated_at = now()
where feature_key = 'waitlist'
  and minimum_tier = 'enterprise';

update public.platform_plan_profile_features
set enabled = true, updated_at = now()
where tier = 'pro'
  and feature_key = 'waitlist';

insert into public.platform_plan_profile_features (tier, feature_key, enabled)
select
  'team',
  pro.feature_key,
  pro.enabled or pro.feature_key in ('commissions', 'inventory', 'pos')
from public.platform_plan_profile_features as pro
where pro.tier = 'pro'
on conflict (tier, feature_key) do nothing;

insert into public.platform_plan_profile_limits (tier, limit_key, limit_value)
values ('team', 'barbers', 10), ('team', 'locations', 1)
on conflict (tier, limit_key) do nothing;

insert into public.platform_plan_catalog (
  slug, name, description, tier, pricing_mode, monthly_price_eur,
  yearly_price_eur, currency, is_public, is_active, is_system,
  characteristics_configured, display_order
)
values (
  'team',
  'Barbers Equipa',
  'Para uma barbearia com equipa, que paga comissões e vende produtos.',
  'team', 'manual', 19.90, 199.00, 'EUR', true, true, true, true, 25
)
on conflict (slug) do nothing;

-- The catalogue kept 12 x 9.90 while the published and charged price is 99.
update public.platform_plan_catalog
set yearly_price_eur = 99.00, updated_at = now()
where slug = 'pro'
  and is_system = true
  and yearly_price_eur = 118.80;

update public.platform_plan_characteristics as characteristic
set included = true, updated_at = now()
from public.platform_plan_catalog as plan
where plan.id = characteristic.plan_id
  and plan.slug = 'pro'
  and plan.is_system = true
  and characteristic.feature_key = 'waitlist';

insert into public.platform_plan_characteristics (
  plan_id, label, description, feature_key, included, display_order
)
select
  team.id,
  characteristic.label,
  characteristic.description,
  characteristic.feature_key,
  characteristic.included
    or coalesce(characteristic.feature_key in ('commissions', 'inventory', 'pos'), false),
  characteristic.display_order
from public.platform_plan_catalog as team
join public.platform_plan_catalog as pro
  on pro.slug = 'pro'
 and pro.is_system = true
join public.platform_plan_characteristics as characteristic
  on characteristic.plan_id = pro.id
where team.slug = 'team'
  and team.is_system = true
  and not exists (
    select 1
    from public.platform_plan_characteristics as existing
    where existing.plan_id = team.id
  );
