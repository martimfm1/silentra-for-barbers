-- The account owner manages every barbershop, but only owners that existed when
-- Enterprise roles were introduced have a membership scope row. Without one,
-- filtering clients by barbershop failed with 'team_scope_required'.
-- Owners now count as global scope; every other check is unchanged.
begin;

create or replace function public.get_crm_clients_count_scoped(p_barbershop_id uuid, p_location_ids uuid[], p_actor_user_id uuid, p_search text DEFAULT ''::text)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_scope_id uuid;
  v_scope_type text;
  v_count bigint;
begin
  select s.id,s.scope_type into v_scope_id,v_scope_type
  from public.enterprise_member_scopes s
  where s.barbershop_id=p_barbershop_id and s.user_id=p_actor_user_id;
  if v_scope_id is null and exists(
    select 1 from public.users owner_user
    where owner_user.id=p_actor_user_id and owner_user.barbershop_id=p_barbershop_id
      and lower(coalesce(owner_user.role::text,''))='owner'
  ) then v_scope_type:='global'; end if;
  if v_scope_type is null or coalesce(cardinality(p_location_ids),0)=0 then raise exception 'team_scope_required' using errcode='42501'; end if;
  if exists(select 1 from unnest(p_location_ids) requested(location_id) where not exists(
    select 1 from public.locations l where l.id=requested.location_id and l.parent_barbershop_id=p_barbershop_id and l.active=true
  )) then raise exception 'invalid_location_scope' using errcode='42501'; end if;
  if v_scope_type='locations' and exists(
    select 1 from unnest(p_location_ids) requested(location_id) where not exists(
      select 1 from public.enterprise_member_scope_locations sl
      where sl.membership_scope_id=v_scope_id and sl.barbershop_id=p_barbershop_id and sl.location_id=requested.location_id
    )
  ) then raise exception 'cannot_access_unassigned_location' using errcode='42501'; end if;

  select count(*)::bigint into v_count
  from public.users u
  where u.barbershop_id=p_barbershop_id and u.role='client'
    and exists(select 1 from public.appointments a where a.barbershop_id=p_barbershop_id and a.client_id=u.id and a.location_id=any(p_location_ids))
    and (
      coalesce(trim(p_search),'')=''
      or position(lower(trim(p_search)) in lower(concat_ws(' ',u.name_complete,u.name,u.email,u.num_phone)))>0
    );
  return coalesce(v_count,0);
end;
$function$;

create or replace function public.get_crm_clients_page_scoped(p_barbershop_id uuid, p_location_ids uuid[], p_actor_user_id uuid, p_search text DEFAULT ''::text, p_sort text DEFAULT 'recent'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(client_id uuid, name_complete text, name text, email text, num_phone text, birth_date text, style_notes text, created_at timestamp with time zone, appointment_count bigint, total_spent numeric, last_visit timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_scope_id uuid;
  v_scope_type text;
begin
  select s.id,s.scope_type into v_scope_id,v_scope_type
  from public.enterprise_member_scopes s
  where s.barbershop_id=p_barbershop_id and s.user_id=p_actor_user_id;
  if v_scope_id is null and exists(
    select 1 from public.users owner_user
    where owner_user.id=p_actor_user_id and owner_user.barbershop_id=p_barbershop_id
      and lower(coalesce(owner_user.role::text,''))='owner'
  ) then v_scope_type:='global'; end if;
  if v_scope_type is null or coalesce(cardinality(p_location_ids),0)=0 then raise exception 'team_scope_required' using errcode='42501'; end if;
  if exists(select 1 from unnest(p_location_ids) requested(location_id) where not exists(
    select 1 from public.locations l where l.id=requested.location_id and l.parent_barbershop_id=p_barbershop_id and l.active=true
  )) then raise exception 'invalid_location_scope' using errcode='42501'; end if;
  if v_scope_type='locations' and exists(
    select 1 from unnest(p_location_ids) requested(location_id) where not exists(
      select 1 from public.enterprise_member_scope_locations sl
      where sl.membership_scope_id=v_scope_id and sl.barbershop_id=p_barbershop_id and sl.location_id=requested.location_id
    )
  ) then raise exception 'cannot_access_unassigned_location' using errcode='42501'; end if;

  return query
  with client_rows as (
    select u.id,u.name_complete::text,u.name::text,u.email::text,u.num_phone::text,
      u.birth_date::text,u.style_notes::text,u.created_at
    from public.users u
    where u.barbershop_id=p_barbershop_id and u.role='client'
      and exists(select 1 from public.appointments a where a.barbershop_id=p_barbershop_id and a.client_id=u.id and a.location_id=any(p_location_ids))
      and (
        coalesce(trim(p_search),'')=''
        or position(lower(trim(p_search)) in lower(concat_ws(' ',u.name_complete,u.name,u.email,u.num_phone)))>0
      )
  ),
  metrics as (
    select a.client_id,count(*)::bigint as appointment_count,
      coalesce(sum(coalesce(a.service_price,0)+coalesce(a.value_products,0)),0)::numeric(12,2) as total_spent,
      max(a.date_hour) as last_visit
    from public.appointments a
    where a.barbershop_id=p_barbershop_id and a.location_id=any(p_location_ids)
      and a.status='completed' and a.client_id in (select id from client_rows)
    group by a.client_id
  )
  select c.id,c.name_complete,c.name,c.email,c.num_phone,c.birth_date,c.style_notes,c.created_at,
    coalesce(m.appointment_count,0)::bigint,coalesce(m.total_spent,0)::numeric(12,2),m.last_visit
  from client_rows c
  left join metrics m on m.client_id=c.id
  order by
    case when p_sort='visits' then coalesce(m.appointment_count,0) end desc nulls last,
    case when p_sort='spent' then coalesce(m.total_spent,0) end desc nulls last,
    case when p_sort='name' then lower(c.name_complete) end asc nulls last,
    case when p_sort='recent' or p_sort not in ('name','visits','spent') then c.created_at end desc nulls last,
    c.id
  limit greatest(1,least(coalesce(p_limit,50),100))
  offset greatest(0,coalesce(p_offset,0));
end;
$function$;

commit;
