begin;

-- Keep the existing RPC quota guard in sync with the editable admin profile.
create or replace function public.get_effective_team_limit(p_barbershop_id uuid)
returns integer
language sql
stable
security definer
set search_path = 'public'
as $function$
  select case
    when exists (
      select 1
      from public.platform_plan_profile_limits configured
      where configured.tier = coalesce(
        public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
        'free'::text
      )::public.subscription_plan
        and configured.limit_key = 'barbers'
    ) then coalesce((
      select configured.limit_value
      from public.platform_plan_profile_limits configured
      where configured.tier = coalesce(
        public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
        'free'::text
      )::public.subscription_plan
        and configured.limit_key = 'barbers'
    ), 2147483647)
    else case coalesce(
      public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
      'free'::text
    )
      when 'free' then 1
      when 'pro' then 5
      else 2147483647
    end
  end;
$function$;

-- Keep professional creation on the same effective, administrator-configurable
-- per-barbershop quota as the application and the compatibility path. The
-- advisory transaction lock makes the read-count-insert sequence atomic.
create or replace function public.create_professional_with_plan_quota(
  p_actor_user_id uuid,
  p_barbershop_id uuid,
  p_name varchar,
  p_commission_percentage integer default null,
  p_active boolean default true
)
returns public.professionals
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_barbershop_id uuid;
  v_role text;
  v_plan text := 'free';
  v_limit integer;
  v_count integer;
  v_professional public.professionals;
begin
  if p_actor_user_id is null or p_barbershop_id is null then
    raise exception using errcode = '22023', message = 'PROFESSIONAL_CONTEXT_REQUIRED';
  end if;
  if p_name is null or length(btrim(p_name)) = 0 or length(p_name) > 120 then
    raise exception using errcode = '22023', message = 'INVALID_NAME';
  end if;
  if p_commission_percentage is not null
    and (p_commission_percentage < 0 or p_commission_percentage > 100)
  then
    raise exception using errcode = '22023', message = 'INVALID_COMMISSION';
  end if;

  select u.barbershop_id, lower(coalesce(u.role::text, ''))
    into v_user_barbershop_id, v_role
  from public.users u
  where u.id = p_actor_user_id;

  if v_user_barbershop_id is null or v_user_barbershop_id <> p_barbershop_id then
    raise exception using errcode = '42501', message = 'BARBERSHOP_ACCESS_DENIED';
  end if;
  if v_role not in ('admin', 'owner') then
    raise exception using errcode = '42501', message = 'PROFESSIONAL_MANAGEMENT_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_barbershop_id::text, 0)
  );

  select coalesce(
    public.get_effective_billing_plan_for_barbershop(p_barbershop_id),
    'free'::text
  )
    into v_plan;
  v_limit := public.get_effective_team_limit(p_barbershop_id);

  select count(*)::integer
    into v_count
  from public.professionals
  where barbershop_id = p_barbershop_id;

  if v_count >= v_limit then
    raise exception using errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  end if;

  insert into public.professionals (
    barbershop_id,
    name,
    commission_percentage,
    active
  )
  values (
    p_barbershop_id,
    btrim(p_name),
    p_commission_percentage,
    coalesce(p_active, true)
  )
  returning * into v_professional;

  insert into public.audit_logs (action, entity_type, entity_id, metadata, created_at)
  values (
    'professional.created',
    'professional',
    v_professional.id::text,
    jsonb_build_object(
      'barbershop_id', p_barbershop_id,
      'plan', v_plan,
      'barber_limit', v_limit,
      'actor_user_id', p_actor_user_id
    ),
    now()
  );

  return v_professional;
end;
$function$;

revoke all on function public.create_professional_with_plan_quota(
  uuid, uuid, varchar, integer, boolean
) from public, anon, authenticated;
grant execute on function public.create_professional_with_plan_quota(
  uuid, uuid, varchar, integer, boolean
) to service_role;

-- Atomically assign a built-in entitlement tier and, optionally, the matching
-- commercial catalogue offer used to explain the assignment to administrators.
create or replace function public.set_barbershop_plan_catalog_assignment(
  p_barbershop_id uuid,
  p_plan public.subscription_plan,
  p_reason text,
  p_assigned_by uuid,
  p_expires_at timestamptz,
  p_plan_catalog_id uuid default null
)
returns public.barbershop_plan_assignments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_assignment public.barbershop_plan_assignments;
begin
  if p_barbershop_id is null or p_assigned_by is null then
    raise exception using errcode='22023', message='PLAN_ASSIGNMENT_CONTEXT_REQUIRED';
  end if;
  if p_reason is not null and char_length(p_reason) > 500 then
    raise exception using errcode='22023', message='PLAN_ASSIGNMENT_REASON_TOO_LONG';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception using errcode='22023', message='PLAN_ASSIGNMENT_EXPIRY_INVALID';
  end if;
  if p_plan_catalog_id is not null and not exists (
    select 1
    from public.platform_plan_catalog catalogue
    where catalogue.id=p_plan_catalog_id
      and catalogue.tier=p_plan
      and catalogue.is_active=true
      and catalogue.archived_at is null
  ) then
    raise exception using errcode='22023', message='PLAN_CATALOG_OFFER_INVALID';
  end if;

  insert into public.barbershop_plan_assignments (
    barbershop_id,plan,reason,assigned_by,assigned_at,expires_at,updated_at,plan_catalog_id
  ) values (
    p_barbershop_id,p_plan,nullif(btrim(p_reason),''),p_assigned_by,now(),p_expires_at,now(),p_plan_catalog_id
  )
  on conflict (barbershop_id) do update set
    plan=excluded.plan,
    reason=excluded.reason,
    assigned_by=excluded.assigned_by,
    assigned_at=excluded.assigned_at,
    expires_at=excluded.expires_at,
    plan_catalog_id=excluded.plan_catalog_id,
    updated_at=now()
  returning * into v_assignment;

  return v_assignment;
end;
$function$;

revoke all on function public.set_barbershop_plan_catalog_assignment(
  uuid,public.subscription_plan,text,uuid,timestamptz,uuid
) from public,anon,authenticated;
grant execute on function public.set_barbershop_plan_catalog_assignment(
  uuid,public.subscription_plan,text,uuid,timestamptz,uuid
) to service_role;

-- Replace commercial characteristics as a single transaction and leave an audit trail.
create or replace function public.platform_admin_replace_plan_characteristics(
  p_plan_id uuid,
  p_items jsonb,
  p_actor_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item jsonb;
  v_count integer := 0;
  v_label text;
  v_description text;
  v_feature_key text;
  v_included boolean;
  v_order integer;
begin
  if p_actor_id is null or p_plan_id is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) > 40 then
    raise exception using errcode='22023', message='PLAN_CHARACTERISTICS_INVALID';
  end if;
  if not exists (
    select 1 from public.platform_plan_catalog
    where id=p_plan_id and archived_at is null
  ) then
    raise exception using errcode='P0002', message='PLAN_NOT_FOUND';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_label := btrim(coalesce(v_item->>'label',''));
    v_description := btrim(coalesce(v_item->>'description',''));
    v_feature_key := nullif(btrim(coalesce(v_item->>'feature_key','')),'');
    v_included := coalesce((v_item->>'included')::boolean,true);
    v_order := coalesce((v_item->>'display_order')::integer, v_count * 10);

    if length(v_label) < 2 or length(v_label) > 120 or length(v_description) > 500
      or v_order < 0 or v_order > 10000 then
      raise exception using errcode='22023', message='PLAN_CHARACTERISTIC_INVALID';
    end if;
    if v_feature_key is not null and not exists (
      select 1 from public.platform_feature_catalog
      where feature_key=v_feature_key and is_enforced=true
    ) then
      raise exception using errcode='22023', message='PLAN_CHARACTERISTIC_FEATURE_INVALID';
    end if;

    v_count := v_count + 1;
  end loop;

  delete from public.platform_plan_characteristics
  where plan_id=p_plan_id;

  v_count := 0;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_count := v_count + 1;
    insert into public.platform_plan_characteristics (
      plan_id,label,description,feature_key,included,display_order
    ) values (
      p_plan_id,
      btrim(v_item->>'label'),
      btrim(coalesce(v_item->>'description','')),
      nullif(btrim(coalesce(v_item->>'feature_key','')),''),
      coalesce((v_item->>'included')::boolean,true),
      coalesce((v_item->>'display_order')::integer,(v_count - 1) * 10)
    );
  end loop;

  update public.platform_plan_catalog
  set characteristics_configured=true, updated_at=now()
  where id=p_plan_id;

  insert into public.audit_logs (
    action,entity_type,entity_id,metadata,actor_id,actor_type,created_at
  ) values (
    'platform.plan_characteristics.updated',
    'platform_plan',
    p_plan_id::text,
    jsonb_build_object('count',v_count),
    p_actor_id,
    'admin',
    now()
  );

  return v_count;
end;
$function$;

revoke all on function public.platform_admin_replace_plan_characteristics(uuid,jsonb,uuid)
  from public,anon,authenticated;
grant execute on function public.platform_admin_replace_plan_characteristics(uuid,jsonb,uuid)
  to service_role;

-- Repair the Auth trigger's deliberately fail-soft profile creation if a new
-- invited user has an Auth identity but no public.users row.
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
  v_auth_user auth.users%rowtype;
  v_barbershop_id uuid;
  v_slug text;
  v_service_id uuid := null;
  v_professional_id uuid;
  v_plan_catalog_id uuid;
  v_service_name text := nullif(btrim(coalesce(p_service_name,'')),'');
  v_service_price numeric := coalesce(p_service_price,0);
  v_owner_name text;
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
  where id=p_owner_user_id
  for update;

  if not found then
    select * into v_auth_user from auth.users where id=p_owner_user_id;
    if not found then
      raise exception using errcode='P0002', message='AUTH_OWNER_NOT_FOUND';
    end if;

    insert into public.users (id,email,name_complete,num_phone,role,name)
    values (
      v_auth_user.id,
      v_auth_user.email,
      coalesce(
        nullif(btrim(v_auth_user.raw_user_meta_data->>'name_complete'),''),
        nullif(btrim(v_auth_user.raw_user_meta_data->>'name'),''),
        'Utilizador'
      ),
      nullif(btrim(coalesce(v_auth_user.raw_user_meta_data->>'num_phone','')),''),
      'client',
      coalesce(nullif(btrim(v_auth_user.raw_user_meta_data->>'name'),''),'user')
    )
    on conflict (id) do nothing;

    select * into v_owner from public.users where id=p_owner_user_id for update;
    if not found then
      raise exception using errcode='P0002', message='OWNER_PROFILE_NOT_FOUND';
    end if;
  end if;

  if v_owner.barbershop_id is not null then
    raise exception using errcode='23505', message='OWNER_ALREADY_LINKED';
  end if;
  if lower(coalesce(v_owner.role,'client')) not in ('client','owner') then
    raise exception using errcode='42501', message='OWNER_ROLE_NOT_ELIGIBLE';
  end if;

  v_owner_name := coalesce(
    nullif(btrim(v_owner.name_complete),''),
    nullif(btrim(v_owner.name),''),
    'Responsável'
  );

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
  set barbershop_id=v_barbershop_id,
      role='owner',
      name_complete=coalesce(nullif(btrim(name_complete),''),btrim(p_name)),
      name=coalesce(nullif(btrim(name),''),btrim(p_name)),
      num_phone=coalesce(nullif(btrim(num_phone),''),nullif(btrim(coalesce(p_phone,'')),''))
  where id=p_owner_user_id and barbershop_id is null;
  if not found then
    raise exception using errcode='23505', message='OWNER_ALREADY_LINKED';
  end if;
  perform set_config('app.silentra_onboarding_owner_link','false',true);

  insert into public.professionals (
    barbershop_id,user_id,name,commission_percentage,active
  ) values (
    v_barbershop_id,p_owner_user_id,v_owner_name,50,true
  ) returning id into v_professional_id;

  if v_service_name is not null then
    insert into public.services (
      barbershop_id,name,price,duration,is_active
    ) values (
      v_barbershop_id,v_service_name,round(v_service_price,2),p_service_duration,true
    ) returning id into v_service_id;

    update public.shops
    set popular_service_id=v_service_id,updated_at=now()
    where barbershop_id=v_barbershop_id;
  end if;

  select id into v_plan_catalog_id
  from public.platform_plan_catalog
  where is_system=true and tier=p_plan and is_active=true and archived_at is null
  order by display_order
  limit 1;

  insert into public.barbershop_plan_assignments (
    barbershop_id,plan,reason,assigned_by,expires_at,assigned_at,updated_at,plan_catalog_id
  ) values (
    v_barbershop_id,p_plan,
    'Criado através do provisionamento assistido da Silentra Admin',
    p_actor_user_id,null,now(),now(),v_plan_catalog_id
  )
  on conflict (barbershop_id) do update set
    plan=excluded.plan,
    reason=excluded.reason,
    assigned_by=excluded.assigned_by,
    expires_at=null,
    plan_catalog_id=excluded.plan_catalog_id,
    updated_at=now();

  insert into public.audit_logs (
    action,entity_type,entity_id,metadata,barbershop_id,actor_id,actor_type,actor_name,created_at
  ) values (
    'platform.client_provisioned','barbershop',v_barbershop_id::text,
    jsonb_build_object(
      'owner_user_id',p_owner_user_id,
      'owner_email',v_owner.email,
      'shop_name',btrim(p_name),
      'plan',p_plan,
      'plan_catalog_id',v_plan_catalog_id,
      'service_id',v_service_id
    ),
    v_barbershop_id,
    p_actor_user_id,
    'admin',
    coalesce(
      (
        select coalesce(nullif(btrim(actor.name_complete),''),actor.email)
        from public.users actor
        where actor.id=p_actor_user_id
      ),
      'Administrador'
    ),
    now()
  );

  return jsonb_build_object(
    'barbershop_id',v_barbershop_id,
    'owner_user_id',p_owner_user_id,
    'professional_id',v_professional_id,
    'service_id',v_service_id,
    'slug',v_slug,
    'plan',p_plan,
    'plan_catalog_id',v_plan_catalog_id
  );
end;
$function$;

revoke all on function public.platform_admin_create_barbershop_for_owner(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer
) from public,anon,authenticated;
grant execute on function public.platform_admin_create_barbershop_for_owner(
  uuid,uuid,text,text,text,text,public.subscription_plan,text,numeric,integer
) to service_role;

notify pgrst,'reload schema';
commit;
