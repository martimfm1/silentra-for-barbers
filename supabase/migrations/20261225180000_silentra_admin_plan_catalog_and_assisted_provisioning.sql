begin;

create table if not exists public.platform_plan_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  tier public.subscription_plan not null,
  pricing_mode text not null default 'manual'
    check (pricing_mode in ('free','manual','quote')),
  monthly_price_eur numeric(10,2),
  yearly_price_eur numeric(10,2),
  currency text not null default 'EUR' check (currency = 'EUR'),
  is_public boolean not null default true,
  is_active boolean not null default true,
  is_system boolean not null default false,
  characteristics_configured boolean not null default false,
  display_order integer not null default 100,
  archived_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_plan_catalog_name_check check (length(btrim(name)) between 2 and 80),
  constraint platform_plan_catalog_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint platform_plan_catalog_price_check check (
    (monthly_price_eur is null or monthly_price_eur >= 0)
    and (yearly_price_eur is null or yearly_price_eur >= 0)
  ),
  constraint platform_plan_catalog_free_price_check check (
    pricing_mode <> 'free' or (monthly_price_eur = 0 and yearly_price_eur = 0 and tier = 'free')
  )
);

create table if not exists public.platform_feature_catalog (
  feature_key text primary key,
  label text not null,
  category text not null,
  minimum_tier public.subscription_plan not null default 'free',
  is_enforced boolean not null default true,
  is_active boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_feature_key_check check (feature_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  constraint platform_feature_label_check check (length(btrim(label)) between 2 and 120)
);

create table if not exists public.platform_plan_profile_features (
  tier public.subscription_plan not null,
  feature_key text not null references public.platform_feature_catalog(feature_key) on delete cascade,
  enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (tier, feature_key)
);

create table if not exists public.platform_plan_profile_limits (
  tier public.subscription_plan not null,
  limit_key text not null check (limit_key in ('barbers','locations')),
  limit_value integer,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (tier, limit_key),
  constraint platform_plan_profile_limit_nonnegative check (limit_value is null or limit_value >= 0)
);

create table if not exists public.platform_plan_characteristics (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.platform_plan_catalog(id) on delete cascade,
  label text not null,
  description text not null default '',
  feature_key text references public.platform_feature_catalog(feature_key) on delete set null,
  included boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_plan_characteristic_label_check check (length(btrim(label)) between 2 and 120),
  constraint platform_plan_characteristic_description_check check (length(description) <= 500)
);

alter table public.barbershop_plan_assignments
  add column if not exists plan_catalog_id uuid
  references public.platform_plan_catalog(id) on delete set null;

create index if not exists platform_plan_catalog_public_idx
  on public.platform_plan_catalog (is_public, is_active, display_order)
  where archived_at is null;
create index if not exists platform_plan_characteristics_plan_idx
  on public.platform_plan_characteristics (plan_id, display_order);
create index if not exists platform_plan_features_tier_enabled_idx
  on public.platform_plan_profile_features (tier, enabled);

insert into public.platform_plan_catalog
  (slug,name,description,tier,pricing_mode,monthly_price_eur,yearly_price_eur,is_public,is_active,is_system,display_order)
values
  ('free','Barbers Free','Para uma barbearia começar a gerir marcações sem custos.','free','free',0,0,true,true,true,10),
  ('pro','Barbers Pro','Para equipas em crescimento que querem automatizar e fidelizar clientes.','pro','manual',9.90,118.80,true,true,true,20),
  ('enterprise','Barbers Enterprise','Para operações maiores, com multi-localização e necessidades avançadas.','enterprise','quote',null,null,true,true,true,30)
on conflict (slug) do update set
  name=excluded.name,
  description=excluded.description,
  tier=excluded.tier,
  pricing_mode=excluded.pricing_mode,
  monthly_price_eur=excluded.monthly_price_eur,
  yearly_price_eur=excluded.yearly_price_eur,
  is_system=true,
  updated_at=now();

insert into public.platform_feature_catalog
  (feature_key,label,category,minimum_tier,is_enforced,display_order)
values
  ('agenda','Agenda completa','Gestão da barbearia','free',true,10),
  ('appointments','Marcações ilimitadas','Gestão da barbearia','free',true,20),
  ('clients','Clientes ilimitados','Gestão da barbearia','free',true,30),
  ('services','Serviços ilimitados','Gestão da barbearia','free',true,40),
  ('online_booking','Reservas online','Reservas','free',true,50),
  ('booking_page','Página de reservas','Reservas','free',true,60),
  ('qr_booking','Reservas por QR code','Reservas','free',true,70),
  ('basic_dashboard','Dashboard básico','Relatórios','free',true,80),
  ('basic_revenue','Receita básica','Relatórios','free',true,90),
  ('basic_client_history','Histórico do cliente','Gestão da barbearia','free',true,100),
  ('basic_notifications','Notificações essenciais','Comunicação','free',true,110),
  ('team_management','Gestão de equipa','Equipa','free',true,120),
  ('directory_visibility','Controlo de visibilidade no diretório','Presença online','pro',true,130),
  ('manual_mbway_prepayment','Pré-pagamento MB WAY','Pagamentos','pro',true,140),
  ('advanced_crm','CRM avançado','Relacionamento','pro',true,150),
  ('advanced_analytics','Analytics avançado','Relatórios','pro',true,160),
  ('automated_reminders','Lembretes automáticos por email','Automações','pro',true,170),
  ('automated_followups','Follow-ups automáticos','Automações','pro',true,180),
  ('marketing_campaigns','Automações de email','Automações','pro',true,190),
  ('customer_segments','Segmentos de clientes','Relacionamento','pro',true,200),
  ('loyalty','Programa de fidelização','Relacionamento','pro',true,210),
  ('advanced_reports','Relatórios avançados','Relatórios','pro',true,220),
  ('advanced_notifications','Notificações avançadas','Comunicação','pro',true,230),
  ('multi_location','Multi-localização','Operação','enterprise',true,240),
  ('global_dashboard','Dashboard global','Operação','enterprise',true,250),
  ('advanced_permissions','Permissões avançadas','Equipa','enterprise',true,260),
  ('commissions','Comissões','Operação','enterprise',true,270),
  ('inventory','Gestão de stock','Operação','enterprise',true,280),
  ('pos','Ponto de venda (POS)','Operação','enterprise',true,290),
  ('enterprise_reports','Relatórios empresariais','Relatórios','enterprise',true,300),
  ('landing_page','Landing page profissional incluída','Presença online','enterprise',true,310),
  ('custom_website','Site próprio no domínio Silentra','Presença online','enterprise',true,320),
  ('waitlist','Lista de espera e recuperação de vagas','Relacionamento','enterprise',true,330)
on conflict (feature_key) do update set
  label=excluded.label,
  category=excluded.category,
  minimum_tier=excluded.minimum_tier,
  is_enforced=true,
  updated_at=now();

insert into public.platform_plan_profile_features (tier, feature_key, enabled)
select tiers.tier, feature.feature_key,
  case tiers.tier
    when 'free' then feature.minimum_tier = 'free'
    when 'pro' then feature.minimum_tier in ('free','pro')
    when 'enterprise' then true
  end
from (values
  ('free'::public.subscription_plan),
  ('pro'::public.subscription_plan),
  ('enterprise'::public.subscription_plan)
) tiers(tier)
cross join public.platform_feature_catalog feature
where feature.is_enforced=true
on conflict (tier, feature_key) do nothing;

insert into public.platform_plan_profile_limits (tier, limit_key, limit_value)
values
  ('free','barbers',1),('free','locations',1),
  ('pro','barbers',5),('pro','locations',1),
  ('enterprise','barbers',null),('enterprise','locations',null)
on conflict (tier,limit_key) do nothing;

insert into public.platform_plan_characteristics (plan_id,label,description,feature_key,included,display_order)
select plan.id, feature.label, '', feature.feature_key,
  profile.enabled,
  feature.display_order
from public.platform_plan_catalog plan
join public.platform_feature_catalog feature on feature.is_enforced=true
join public.platform_plan_profile_features profile
  on profile.tier=plan.tier and profile.feature_key=feature.feature_key
where plan.is_system=true
on conflict do nothing;

update public.platform_plan_catalog
set characteristics_configured=true, updated_at=now()
where is_system=true;

create or replace function public.platform_plan_has_feature(
  p_barbershop_id uuid,
  p_feature_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select profile.enabled
    from public.platform_plan_profile_features profile
    where profile.tier = coalesce(
      public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
      'free'::text
    )::public.subscription_plan
      and profile.feature_key = p_feature_key
  ), false);
$function$;

create or replace function public.platform_plan_get_limit(
  p_barbershop_id uuid,
  p_limit_key text
)
returns integer
language sql
stable
security definer
set search_path = ''
as $function$
  select profile.limit_value
  from public.platform_plan_profile_limits profile
  where profile.tier = coalesce(
    public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
    'free'::text
  )::public.subscription_plan
    and profile.limit_key = p_limit_key;
$function$;

revoke all on function public.platform_plan_has_feature(uuid,text) from public,anon,authenticated;
revoke all on function public.platform_plan_get_limit(uuid,text) from public,anon,authenticated;
grant execute on function public.platform_plan_has_feature(uuid,text) to service_role;
grant execute on function public.platform_plan_get_limit(uuid,text) to service_role;

create or replace function public.platform_admin_create_barbershop_for_owner(
  p_owner_user_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_address text,
  p_city text,
  p_phone text,
  p_plan public.subscription_plan,
  p_service_name text default null,
  p_service_price numeric default null,
  p_service_duration integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner public.users%rowtype;
  v_barbershop_id uuid;
  v_slug text;
  v_service_id uuid := null;
  v_professional_id uuid;
  v_service_name text := nullif(btrim(coalesce(p_service_name,'')),'');
  v_service_price numeric := coalesce(p_service_price,0);
begin
  if p_owner_user_id is null or p_actor_user_id is null then
    raise exception using errcode='22023', message='OWNER_AND_ACTOR_REQUIRED';
  end if;
  if nullif(btrim(coalesce(p_name,'')),'') is null
    or length(btrim(p_name)) > 120
    or nullif(btrim(coalesce(p_city,'')),'') is null
    or length(btrim(p_city)) > 100
    or length(coalesce(p_address,'')) > 240
    or length(coalesce(p_phone,'')) > 40
  then
    raise exception using errcode='22023', message='INVALID_BARBERSHOP_DETAILS';
  end if;
  if v_service_name is not null and (
    length(v_service_name) > 100
    or p_service_duration is null
    or p_service_duration < 1
    or p_service_duration > 1440
    or p_service_price is null
    or p_service_price < 0
    or p_service_price > 10000
  ) then
    raise exception using errcode='22023', message='INVALID_INITIAL_SERVICE';
  end if;

  select * into v_owner
  from public.users
  where id = p_owner_user_id
  for update;

  if not found then
    raise exception using errcode='P0002', message='OWNER_PROFILE_NOT_FOUND';
  end if;
  if v_owner.barbershop_id is not null then
    raise exception using errcode='23505', message='OWNER_ALREADY_LINKED';
  end if;

  v_slug := regexp_replace(lower(btrim(p_name)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  v_slug := left(coalesce(nullif(v_slug,''),'barbearia'), 60)
    || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);

  insert into public.barbershops (
    name,address,phone,created_by,default_language
  ) values (
    btrim(p_name),
    nullif(btrim(coalesce(p_address,'')),''),
    nullif(btrim(coalesce(p_phone,'')),''),
    p_owner_user_id,
    'pt'
  ) returning id into v_barbershop_id;

  insert into public.shops (
    barbershop_id,slug,city,price,tags,lat,lng,is_active,name,phone,address
  ) values (
    v_barbershop_id,v_slug,btrim(p_city),v_service_price,'{}'::text[],
    null,null,true,btrim(p_name),
    nullif(btrim(coalesce(p_phone,'')),''),
    nullif(btrim(coalesce(p_address,'')),'')
  );

  perform set_config('app.silentra_onboarding_owner_link','true',true);
  update public.users
  set barbershop_id=v_barbershop_id, role='owner',
      name_complete=coalesce(nullif(btrim(name_complete),''),btrim(p_name)),
      num_phone=coalesce(nullif(btrim(num_phone),''),nullif(btrim(coalesce(p_phone,'')),''))
  where id=p_owner_user_id and barbershop_id is null;
  if not found then
    raise exception using errcode='23505', message='OWNER_ALREADY_LINKED';
  end if;
  perform set_config('app.silentra_onboarding_owner_link','false',true);

  insert into public.professionals (
    barbershop_id,user_id,name,commission_percentage,active
  ) values (
    v_barbershop_id,p_owner_user_id,
    coalesce(nullif(btrim(v_owner.name_complete),''),nullif(btrim(v_owner.name),''),'Responsável'),
    50,true
  ) returning id into v_professional_id;

  if v_service_name is not null then
    insert into public.services (
      barbershop_id,name,price,duration,is_active
    ) values (
      v_barbershop_id,v_service_name,round(v_service_price,2),p_service_duration,true
    ) returning id into v_service_id;

    update public.shops
    set popular_service_id=v_service_id, updated_at=now()
    where barbershop_id=v_barbershop_id;
  end if;

  insert into public.barbershop_plan_assignments (
    barbershop_id,plan,reason,assigned_by,expires_at,assigned_at,updated_at
  ) values (
    v_barbershop_id,p_plan,'Criado através do provisionamento assistido da Silentra Admin',
    p_actor_user_id,null,now(),now()
  )
  on conflict (barbershop_id) do update set
    plan=excluded.plan,
    reason=excluded.reason,
    assigned_by=excluded.assigned_by,
    expires_at=null,
    updated_at=now();

  insert into public.audit_logs (
    action,entity_type,entity_id,metadata,barbershop_id,actor_id,actor_type,actor_name,created_at
  ) values (
    'platform.client_provisioned','barbershop',v_barbershop_id::text,
    jsonb_build_object(
      'owner_user_id',p_owner_user_id,'owner_email',v_owner.email,
      'shop_name',btrim(p_name),'plan',p_plan,'service_id',v_service_id
    ),
    v_barbershop_id,p_actor_user_id,'admin',coalesce(v_owner.name_complete,v_owner.email),now()
  );

  return jsonb_build_object(
    'barbershop_id',v_barbershop_id,
    'owner_user_id',p_owner_user_id,
    'professional_id',v_professional_id,
    'service_id',v_service_id,
    'slug',v_slug,
    'plan',p_plan
  );
end;
$function$;

revoke all on function public.platform_admin_create_barbershop_for_owner(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer
) from public,anon,authenticated;
grant execute on function public.platform_admin_create_barbershop_for_owner(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer
) to service_role;

alter table public.platform_plan_catalog enable row level security;
alter table public.platform_feature_catalog enable row level security;
alter table public.platform_plan_profile_features enable row level security;
alter table public.platform_plan_profile_limits enable row level security;
alter table public.platform_plan_characteristics enable row level security;
revoke all on public.platform_plan_catalog from public,anon,authenticated;
revoke all on public.platform_feature_catalog from public,anon,authenticated;
revoke all on public.platform_plan_profile_features from public,anon,authenticated;
revoke all on public.platform_plan_profile_limits from public,anon,authenticated;
revoke all on public.platform_plan_characteristics from public,anon,authenticated;
grant all on public.platform_plan_catalog to service_role;
grant all on public.platform_feature_catalog to service_role;
grant all on public.platform_plan_profile_features to service_role;
grant all on public.platform_plan_profile_limits to service_role;
grant all on public.platform_plan_characteristics to service_role;

commit;
