begin;

create or replace function public.platform_admin_upsert_barbershop_service(
  p_barbershop_id uuid,
  p_service_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_description text,
  p_category text,
  p_color text,
  p_price numeric,
  p_duration integer,
  p_buffer_minutes smallint,
  p_is_active boolean,
  p_popular boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service public.services;
  v_action text;
begin
  if p_barbershop_id is null or p_actor_user_id is null then
    raise exception 'INVALID_SERVICE_SCOPE';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 8
     or length(trim(coalesce(p_reason, ''))) > 300 then
    raise exception 'INVALID_ADMIN_REASON';
  end if;
  if length(trim(coalesce(p_name, ''))) < 2
     or length(trim(coalesce(p_name, ''))) > 255 then
    raise exception 'INVALID_SERVICE_NAME';
  end if;
  if length(coalesce(p_description, '')) > 500 then
    raise exception 'INVALID_SERVICE_DESCRIPTION';
  end if;
  if length(coalesce(p_category, '')) > 80 then
    raise exception 'INVALID_SERVICE_CATEGORY';
  end if;
  if coalesce(p_color, '') !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'INVALID_SERVICE_COLOR';
  end if;
  if p_price is null or p_price < 0 or p_price > 99999.99 then
    raise exception 'INVALID_SERVICE_PRICE';
  end if;
  if p_duration is null or p_duration < 1 or p_duration > 1440 then
    raise exception 'INVALID_SERVICE_DURATION';
  end if;
  if p_buffer_minutes is null or p_buffer_minutes < 0 or p_buffer_minutes > 120 then
    raise exception 'INVALID_SERVICE_BUFFER';
  end if;
  if p_is_active is null or p_popular is null then
    raise exception 'INVALID_SERVICE_STATE';
  end if;

  if p_service_id is null then
    insert into public.services (
      barbershop_id, name, description, category, color, price,
      duration, buffer_minutes, is_active, popular
    ) values (
      p_barbershop_id, trim(p_name), nullif(trim(coalesce(p_description, '')), ''),
      nullif(trim(coalesce(p_category, '')), ''), p_color, p_price,
      p_duration, p_buffer_minutes, p_is_active, p_popular
    )
    returning * into v_service;
    v_action := 'platform.admin.service.created';
  else
    select * into v_service
    from public.services
    where id = p_service_id
      and barbershop_id = p_barbershop_id
    for update;

    if not found then
      raise exception 'SERVICE_NOT_FOUND';
    end if;

    update public.services
    set name = trim(p_name),
        description = nullif(trim(coalesce(p_description, '')), ''),
        category = nullif(trim(coalesce(p_category, '')), ''),
        color = p_color,
        price = p_price,
        duration = p_duration,
        buffer_minutes = p_buffer_minutes,
        is_active = p_is_active,
        popular = p_popular
    where id = p_service_id
      and barbershop_id = p_barbershop_id
    returning * into v_service;
    v_action := 'platform.admin.service.updated';
  end if;

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata
  ) values (
    v_action,
    'service',
    v_service.id::text,
    jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'barbershop_id', p_barbershop_id,
      'shop_name', (select name from public.barbershops where id = p_barbershop_id),
      'service_name', v_service.name,
      'changed_fields', jsonb_build_array(
        'name','description','category','color','price','duration',
        'buffer_minutes','is_active','popular'
      ),
      'reason', trim(p_reason)
    )
  );

  return jsonb_build_object(
    'id', v_service.id,
    'name', v_service.name,
    'description', v_service.description,
    'category', v_service.category,
    'color', v_service.color,
    'price', v_service.price,
    'duration', v_service.duration,
    'buffer_minutes', v_service.buffer_minutes,
    'is_active', v_service.is_active,
    'popular', v_service.popular
  );
end;
$$;

revoke all on function public.platform_admin_upsert_barbershop_service(
  uuid, uuid, uuid, text, text, text, text, numeric, integer, smallint, boolean, boolean, text
) from public, anon, authenticated;
grant execute on function public.platform_admin_upsert_barbershop_service(
  uuid, uuid, uuid, text, text, text, text, numeric, integer, smallint, boolean, boolean, text
) to service_role;

comment on function public.platform_admin_upsert_barbershop_service(
  uuid, uuid, uuid, text, text, text, text, numeric, integer, smallint, boolean, boolean, text
) is 'Service-role-only Silentra Admin service catalogue editor. Allows public service configuration only, preserves appointment history by archiving instead of deleting, and records the actor and reason.';

notify pgrst, 'reload schema';

commit;
