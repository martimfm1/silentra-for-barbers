-- CRM rows created from public bookings are profile-only customers,
-- not Supabase Auth users. The users.id column has no default because barber
-- profiles use their Auth UUID, so this trigger must supply a profile UUID.
begin;

create or replace function public.sync_appointment_crm_client(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment public.appointments%rowtype;
  v_client public.users%rowtype;
  v_phone_digits text;
  v_email text;
begin
  select *
    into v_appointment
  from public.appointments
  where id = p_appointment_id;

  if not found then
    return;
  end if;

  v_email := nullif(lower(trim(coalesce(v_appointment.manual_email, ''))), '');

  if v_appointment.client_id is not null then
    update public.users as current_client
    set email = coalesce(
      nullif(trim(current_client.email), ''),
      case
        when v_email is not null and not exists (
          select 1
          from public.users other_user
          where other_user.barbershop_id = v_appointment.barbershop_id
            and lower(other_user.email) = v_email
            and other_user.id <> current_client.id
        ) then v_email
        else null
      end
    )
    where current_client.id = v_appointment.client_id
      and current_client.barbershop_id = v_appointment.barbershop_id
      and current_client.role = 'client';
    return;
  end if;

  if nullif(trim(coalesce(v_appointment.manual_name, '')), '') is null then
    return;
  end if;

  v_phone_digits := regexp_replace(coalesce(v_appointment.manual_phone, ''), '[^0-9]', '', 'g');

  -- Do not create unmatchable CRM entries for appointments without a phone.
  if v_phone_digits = '' then
    return;
  end if;

  -- Serialize matching/creation for the same shop and phone to avoid duplicates
  -- when two bookings for the same customer are created concurrently.
  perform pg_advisory_xact_lock(
    hashtextextended(v_appointment.barbershop_id::text || ':' || v_phone_digits, 0)
  );

  select *
    into v_client
  from public.users
  where barbershop_id = v_appointment.barbershop_id
    and role = 'client'
    and regexp_replace(coalesce(num_phone, ''), '[^0-9]', '', 'g') = v_phone_digits
  order by created_at asc
  limit 1;

  -- If a customer changed phone numbers, their unique email can still
  -- reconnect the booking to the existing CRM record.
  if v_client.id is null and v_email is not null then
    select *
      into v_client
    from public.users
    where barbershop_id = v_appointment.barbershop_id
      and role = 'client'
      and lower(email) = v_email
    order by created_at asc
    limit 1;
  end if;

  if v_client.id is null then
    insert into public.users (
      id,
      barbershop_id,
      name_complete,
      num_phone,
      email,
      role
    )
    values (
      gen_random_uuid(),
      v_appointment.barbershop_id,
      trim(v_appointment.manual_name),
      trim(v_appointment.manual_phone),
      case
        when v_email is not null and not exists (
          select 1
          from public.users other_user
          where other_user.barbershop_id = v_appointment.barbershop_id
            and lower(other_user.email) = v_email
        ) then v_email
        else null
      end,
      'client'
    )
    returning * into v_client;
  else
    -- Enrich existing records without replacing information already maintained
    -- by the barber. In particular, a later-supplied email fills an empty email.
    update public.users
    set
      email = coalesce(
        nullif(trim(email), ''),
        case
          when v_email is not null and not exists (
            select 1
            from public.users other_user
            where other_user.barbershop_id = v_appointment.barbershop_id
              and lower(other_user.email) = v_email
              and other_user.id <> v_client.id
          ) then v_email
          else null
        end
      ),
      name_complete = coalesce(nullif(trim(name_complete), ''), trim(v_appointment.manual_name)),
      num_phone = coalesce(nullif(trim(num_phone), ''), trim(v_appointment.manual_phone))
    where id = v_client.id
    returning * into v_client;
  end if;

  update public.appointments
  set client_id = v_client.id
  where id = v_appointment.id
    and client_id is null;
end;
$$;


commit;
