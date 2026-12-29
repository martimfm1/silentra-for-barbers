begin;

create or replace function public.platform_admin_update_barbershop_professional(
  p_barbershop_id uuid,
  p_professional_id uuid,
  p_actor_user_id uuid,
  p_name text,
  p_active boolean,
  p_weekly_schedule jsonb,
  p_buffer_minutes smallint,
  p_accepts_multiple_services boolean,
  p_service_ids uuid[],
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_professional public.professionals;
  v_ids uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_count integer := 0;
  v_changed_fields text[] := array[
    'name','active','weekly_schedule','buffer_minutes',
    'accepts_multiple_services','service_assignments'
  ];
  v_actor_name text;
begin
  if p_barbershop_id is null or p_professional_id is null
     or p_actor_user_id is null then
    raise exception 'INVALID_PROFESSIONAL_SCOPE';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 8
     or length(trim(coalesce(p_reason, ''))) > 300 then
    raise exception 'INVALID_ADMIN_REASON';
  end if;
  if length(trim(coalesce(p_name, ''))) < 2
     or length(trim(coalesce(p_name, ''))) > 120 then
    raise exception 'INVALID_PROFESSIONAL_NAME';
  end if;
  if p_active is null or p_accepts_multiple_services is null then
    raise exception 'INVALID_PROFESSIONAL_SETTINGS';
  end if;
  if p_buffer_minutes is not null
     and p_buffer_minutes not between 0 and 120 then
    raise exception 'INVALID_PROFESSIONAL_BUFFER';
  end if;
  if p_weekly_schedule is not null
     and not public.is_valid_weekly_schedule(p_weekly_schedule) then
    raise exception 'INVALID_PROFESSIONAL_SCHEDULE';
  end if;
  if p_service_ids is not null and cardinality(v_ids) > 500 then
    raise exception 'INVALID_PROFESSIONAL_SERVICES';
  end if;
  if cardinality(v_ids) <> (
    select count(distinct service_id) from unnest(v_ids) as selected(service_id)
  ) then
    raise exception 'DUPLICATE_PROFESSIONAL_SERVICES';
  end if;

  select * into v_professional
  from public.professionals
  where id = p_professional_id
    and barbershop_id = p_barbershop_id
  for update;

  if not found then
    raise exception 'PROFESSIONAL_NOT_FOUND';
  end if;

  if p_service_ids is not null then
    select count(*) into v_count
    from public.services
    where barbershop_id = p_barbershop_id
      and id = any(v_ids)
      and is_active = true;

    if v_count <> cardinality(v_ids) then
      raise exception 'INVALID_PROFESSIONAL_SERVICES';
    end if;
  end if;

  update public.professionals
  set name = trim(p_name),
      active = p_active,
      weekly_schedule = p_weekly_schedule,
      buffer_minutes = p_buffer_minutes,
      accepts_multiple_services = p_accepts_multiple_services
  where id = p_professional_id
    and barbershop_id = p_barbershop_id
  returning * into v_professional;

  if p_service_ids is not null then
    delete from public.professional_service_assignments
    where barbershop_id = p_barbershop_id
      and professional_id = p_professional_id;

    if cardinality(v_ids) > 0 then
      insert into public.professional_service_assignments (
        barbershop_id, professional_id, service_id
      )
      select p_barbershop_id, p_professional_id, service_id
      from unnest(v_ids) as selected(service_id);
    end if;
  end if;

  select email
  into v_actor_name
  from public.users
  where id = p_actor_user_id;

  insert into public.audit_logs (
    action, entity_type, entity_id, metadata, created_at,
    barbershop_id, actor_id, actor_type, actor_name
  ) values (
    'platform.admin.professional.updated',
    'professional',
    v_professional.id::text,
    jsonb_build_object(
      'actor_user_id', p_actor_user_id,
      'barbershop_id', p_barbershop_id,
      'shop_name', (select name from public.barbershops where id = p_barbershop_id),
      'professional_name', v_professional.name,
      'changed_fields', to_jsonb(v_changed_fields),
      'reason', trim(p_reason)
    ),
    now(),
    p_barbershop_id,
    p_actor_user_id,
    'admin',
    v_actor_name
  );

  return jsonb_build_object(
    'id', v_professional.id,
    'name', v_professional.name,
    'active', v_professional.active,
    'weekly_schedule', v_professional.weekly_schedule,
    'buffer_minutes', v_professional.buffer_minutes,
    'accepts_multiple_services', v_professional.accepts_multiple_services,
    'service_ids', case
      when p_service_ids is null then (
        select coalesce(jsonb_agg(assignment.service_id), '[]'::jsonb)
        from public.professional_service_assignments assignment
        where assignment.barbershop_id = p_barbershop_id
          and assignment.professional_id = p_professional_id
      )
      else to_jsonb(v_ids)
    end
  );
end;
$$;

revoke all on function public.platform_admin_update_barbershop_professional(
  uuid, uuid, uuid, text, boolean, jsonb, smallint, boolean, uuid[], text
) from public, anon, authenticated;
grant execute on function public.platform_admin_update_barbershop_professional(
  uuid, uuid, uuid, text, boolean, jsonb, smallint, boolean, uuid[], text
) to service_role;

comment on function public.platform_admin_update_barbershop_professional(
  uuid, uuid, uuid, text, boolean, jsonb, smallint, boolean, uuid[], text
) is 'Service-role-only Silentra Admin professional settings editor. Excludes user identity and commission data; updates operational settings and service assignments atomically with an audit record.';

notify pgrst, 'reload schema';

commit;
