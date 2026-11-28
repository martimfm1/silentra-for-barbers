begin;

-- Keep the configured points-per-euro conversion useful as the default earning
-- rule. An active service-specific rule still overrides the base conversion.
create or replace function public.award_loyalty_points_for_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.loyalty_settings;
  v_rule public.loyalty_earning_rules;
  v_member public.loyalty_members;
  v_email text;
  v_points integer := 0;
  v_existing boolean := false;
  v_client_id uuid;
  v_service_price numeric;
begin
  -- Award only once, when an appointment transitions into completed.
  if new.status <> 'completed' or old.status = 'completed' then
    return new;
  end if;

  select ls.*
    into v_settings
    from public.loyalty_settings ls
   where ls.barbershop_id = new.barbershop_id
     and ls.enabled = true;
  if not found then
    return new;
  end if;

  -- Support both guest/manual bookings and bookings linked to a client account.
  v_email := lower(trim(coalesce(new.manual_email, '')));
  v_client_id := new.client_id;
  if v_email = '' and v_client_id is not null then
    select lower(trim(u.email))
      into v_email
      from public.users u
     where u.id = v_client_id
       and u.barbershop_id = new.barbershop_id;
  end if;
  if v_email is null or v_email = '' then
    return new;
  end if;

  -- Lock the member so simultaneous appointment completions cannot double-award.
  select lm.*
    into v_member
    from public.loyalty_members lm
   where lm.barbershop_id = new.barbershop_id
     and lower(lm.email) = v_email
     and lm.status = 'active'
   for update;
  if not found then
    return new;
  end if;

  -- Service-specific rules take precedence over the general points-per-euro rate.
  select er.*
    into v_rule
    from public.loyalty_earning_rules er
   where er.barbershop_id = new.barbershop_id
     and er.service_id = new.service_id
     and er.active = true
   order by er.updated_at desc, er.created_at desc
   limit 1;

  if found then
    v_points := v_rule.points;
  else
    select s.price
      into v_service_price
      from public.services s
     where s.id = new.service_id
       and s.barbershop_id = new.barbershop_id;
    v_points := floor(greatest(coalesce(v_service_price, 0), 0) * v_settings.points_per_euro)::integer;
  end if;

  if coalesce(v_points, 0) <= 0 then
    return new;
  end if;

  -- Keep the award idempotent per member + appointment.
  select exists (
    select 1
      from public.loyalty_member_transactions lmt
     where lmt.member_id = v_member.id
       and lmt.reference_id = new.id
       and lmt.type = 'booking'
  ) into v_existing;
  if v_existing then
    return new;
  end if;

  insert into public.loyalty_member_transactions (
    barbershop_id, member_id, points, type, reference_id, description
  ) values (
    new.barbershop_id,
    v_member.id,
    v_points,
    'booking',
    new.id,
    case when v_rule.id is not null then v_rule.name else 'Pontos da marcação' end
  );

  update public.loyalty_members
     set points_balance = points_balance + v_points,
         updated_at = now()
   where id = v_member.id;

  perform public.sync_loyalty_legacy_account(v_member.id);
  return new;
exception
  when unique_violation then
    -- Another transaction inserted this booking's award concurrently.
    return new;
end;
$$;

drop trigger if exists loyalty_award_points_on_appointment on public.appointments;
create trigger loyalty_award_points_on_appointment
after update of status on public.appointments
for each row
execute function public.award_loyalty_points_for_appointment();

revoke all on function public.award_loyalty_points_for_appointment() from public, anon, authenticated;
grant execute on function public.award_loyalty_points_for_appointment() to service_role;

commit;
