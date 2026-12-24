begin;

-- A Free workspace can open the Team section to edit its own professional
-- profile, but it must never issue an invite that could add another person.
-- Enforce this in the SECURITY DEFINER RPC as well as the HTTP route so a
-- signed-in client cannot bypass the plan restriction with a direct RPC call.
create or replace function public.create_barbershop_invite_v2(
  p_method text default 'code'::text,
  p_expires_in_hours integer default 168,
  p_role text default 'barber'::text
)
returns table(
  invite_id uuid,
  invite_value text,
  expires_at timestamptz,
  role text,
  method text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_barbershop_id uuid;
  v_value text;
  v_suffix text;
  v_hash text;
  v_invite_id uuid;
  v_expires timestamptz;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_random_byte integer;
  v_index integer;
  v_plan text := 'free';
  v_professional_limit integer := 1;
  v_professional_count integer := 0;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if p_method is null or p_method not in ('code', 'link', 'qr') then
    raise exception 'invalid_invite_method' using errcode = '22023';
  end if;

  if p_expires_in_hours is null or p_expires_in_hours not in (24, 72, 168) then
    raise exception 'invalid_invite_expiry' using errcode = '22023';
  end if;

  if p_role is null or p_role not in ('admin', 'manager', 'barber', 'receptionist') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;

  select u.barbershop_id
    into v_barbershop_id
  from public.users as u
  where u.id = v_user
    and u.role in ('owner', 'admin');

  if v_barbershop_id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Only the shop owner may issue administrator invitations.
  if p_role = 'admin' and not exists (
    select 1
    from public.users as owner_profile
    where owner_profile.id = v_user
      and owner_profile.barbershop_id = v_barbershop_id
      and owner_profile.role = 'owner'
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select coalesce(
    public.get_effective_billing_plan_for_barbershop(v_barbershop_id),
    'free'
  )
  into v_plan;

  if v_plan = 'free' then
    raise exception 'TEAM_INVITES_REQUIRE_PAID_PLAN' using errcode = '42501';
  end if;

  v_professional_limit := case v_plan
    when 'free' then 1
    when 'pro' then 5
    when 'enterprise' then 2147483647
    else 1
  end;

  select count(*)::integer
    into v_professional_count
  from public.professionals as professional
  where professional.barbershop_id = v_barbershop_id
    and professional.active = true;

  if v_professional_count >= v_professional_limit then
    raise exception using errcode = 'P0001', message = 'PROFESSIONAL_LIMIT_REACHED';
  end if;

  v_expires := now() + make_interval(hours => p_expires_in_hours);

  loop
    if p_method = 'code' then
      v_suffix := '';
      for v_index in 1..12 loop
        v_random_byte := get_byte(extensions.gen_random_bytes(1), 0);
        v_suffix := v_suffix || substr(
          v_alphabet,
          (v_random_byte % length(v_alphabet)) + 1,
          1
        );
      end loop;
      v_value := 'BARB-' ||
        substr(v_suffix, 1, 4) || '-' ||
        substr(v_suffix, 5, 4) || '-' ||
        substr(v_suffix, 9, 4);
    else
      v_value := 'SIL-' || upper(encode(extensions.gen_random_bytes(16), 'hex'));
    end if;

    v_hash := encode(extensions.digest(v_value, 'sha256'), 'hex');
    exit when not exists (
      select 1
      from public.barbershop_invite_codes as existing_invite
      where existing_invite.code_hash = v_hash
    );
  end loop;

  insert into public.barbershop_invite_codes (
    barbershop_id,
    code_hash,
    role,
    expires_at,
    created_by,
    invite_method
  )
  values (
    v_barbershop_id,
    v_hash,
    p_role,
    v_expires,
    v_user,
    p_method
  )
  returning id into v_invite_id;

  return query
    select v_invite_id, v_value, v_expires, p_role, p_method;
end;
$function$;

notify pgrst, 'reload schema';
commit;
