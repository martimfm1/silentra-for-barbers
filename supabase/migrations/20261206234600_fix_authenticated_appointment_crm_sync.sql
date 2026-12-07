begin;

-- Appointment CRM synchronization runs from a private SECURITY DEFINER trigger,
-- but the users profile guard still sees the caller's authenticated JWT. Permit
-- that trusted sync to enrich client records without allowing tenant/role/ID
-- changes or weakening normal self-profile updates.
create or replace function public.protect_user_tenant_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if coalesce(current_setting('app.silentra_crm_client_sync', true), 'false') = 'true'
     and old.role = 'client'
     and new.role = old.role
     and new.id = old.id
     and new.barbershop_id is not distinct from old.barbershop_id then
    return new;
  end if;

  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if old.id <> auth.uid() then
    raise exception 'users may only modify their own profile';
  end if;

  if coalesce(current_setting('app.silentra_onboarding_owner_link', true), 'false') = 'true' then
    if old.barbershop_id is not null then raise exception 'user already belongs to a barbershop'; end if;
    if new.barbershop_id is null or new.role <> 'owner' then raise exception 'invalid onboarding owner association'; end if;
    return new;
  end if;

  if coalesce(current_setting('app.silentra_invite_join', true), 'false') = 'true' then
    if old.barbershop_id is not null then raise exception 'user already belongs to a barbershop'; end if;
    if new.barbershop_id is null or new.role <> 'barber' then raise exception 'invalid invite association'; end if;
    return new;
  end if;

  if new.id <> old.id
     or new.barbershop_id is distinct from old.barbershop_id
     or new.role is distinct from old.role then
    raise exception 'protected account fields cannot be changed by the client';
  end if;

  return new;
end;
$$;

-- The CRM sync function is not executable by API roles. Its private trigger
-- path sets a transaction-local context only around narrow client-profile
-- enrichment, then restores the previous value.
create or replace function public.sync_appointment_crm_client(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appointment public.appointments%rowtype;
  v_client public.users%rowtype;
  v_phone_digits text;
  v_email text;
  v_previous_crm_sync_context text :=
    coalesce(pg_catalog.current_setting('app.silentra_crm_client_sync', true), 'false');
begin
  select *
    into v_appointment
  from public.appointments
  where id = p_appointment_id;

  if not found then
    return;
  end if;

  v_email := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(v_appointment.manual_email, ''))), '');

  if v_appointment.client_id is not null then
    perform pg_catalog.set_config('app.silentra_crm_client_sync', 'true', true);
    update public.users as current_client
    set email = coalesce(
      nullif(pg_catalog.btrim(current_client.email), ''),
      case
        when v_email is not null and not exists (
          select 1
          from public.users as other_user
          where other_user.barbershop_id = v_appointment.barbershop_id
            and pg_catalog.lower(other_user.email) = v_email
            and other_user.id <> current_client.id
        ) then v_email
        else null
      end
    )
    where current_client.id = v_appointment.client_id
      and current_client.barbershop_id = v_appointment.barbershop_id
      and current_client.role = 'client';
    perform pg_catalog.set_config(
      'app.silentra_crm_client_sync',
      v_previous_crm_sync_context,
      true
    );
    return;
  end if;

  if nullif(pg_catalog.btrim(coalesce(v_appointment.manual_name, '')), '') is null then
    return;
  end if;

  v_phone_digits := pg_catalog.regexp_replace(
    coalesce(v_appointment.manual_phone, ''),
    '[^0-9]',
    '',
    'g'
  );

  -- Do not create unmatchable CRM entries for appointments without a phone.
  if v_phone_digits = '' then
    return;
  end if;

  -- Serialize matching/creation for the same shop and phone to avoid duplicates
  -- when two bookings for the same customer are created concurrently.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_appointment.barbershop_id::text || ':' || v_phone_digits,
      0
    )
  );

  select *
    into v_client
  from public.users
  where barbershop_id = v_appointment.barbershop_id
    and role = 'client'
    and pg_catalog.regexp_replace(coalesce(num_phone, ''), '[^0-9]', '', 'g') = v_phone_digits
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
      and pg_catalog.lower(email) = v_email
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
      pg_catalog.gen_random_uuid(),
      v_appointment.barbershop_id,
      pg_catalog.btrim(v_appointment.manual_name),
      pg_catalog.btrim(v_appointment.manual_phone),
      case
        when v_email is not null and not exists (
          select 1
          from public.users as other_user
          where other_user.barbershop_id = v_appointment.barbershop_id
            and pg_catalog.lower(other_user.email) = v_email
        ) then v_email
        else null
      end,
      'client'
    )
    returning * into v_client;
  else
    perform pg_catalog.set_config('app.silentra_crm_client_sync', 'true', true);
    update public.users
    set
      email = coalesce(
        nullif(pg_catalog.btrim(email), ''),
        case
          when v_email is not null and not exists (
            select 1
            from public.users as other_user
            where other_user.barbershop_id = v_appointment.barbershop_id
              and pg_catalog.lower(other_user.email) = v_email
              and other_user.id <> v_client.id
          ) then v_email
          else null
        end
      ),
      name_complete = coalesce(
        nullif(pg_catalog.btrim(name_complete), ''),
        pg_catalog.btrim(v_appointment.manual_name)
      ),
      num_phone = coalesce(
        nullif(pg_catalog.btrim(num_phone), ''),
        pg_catalog.btrim(v_appointment.manual_phone)
      )
    where id = v_client.id
    returning * into v_client;
    perform pg_catalog.set_config(
      'app.silentra_crm_client_sync',
      v_previous_crm_sync_context,
      true
    );
  end if;

  -- client_id changes must not recursively invoke this CRM synchronizer. The
  -- trigger below listens only to customer-entered identity fields.
  update public.appointments
  set client_id = v_client.id
  where id = v_appointment.id
    and client_id is null;
end;
$$;

revoke all on function public.sync_appointment_crm_client(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.sync_appointment_crm_client(uuid)
  to postgres;

create or replace function public.trigger_sync_appointment_crm_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_appointment_crm_client(new.id);
  return new;
end;
$$;

revoke all on function public.trigger_sync_appointment_crm_client()
  from public, anon, authenticated, service_role;
grant execute on function public.trigger_sync_appointment_crm_client()
  to postgres;

drop trigger if exists appointments_sync_crm_client on public.appointments;
create trigger appointments_sync_crm_client
after insert or update of manual_name, manual_phone, manual_email
on public.appointments
for each row
execute function public.trigger_sync_appointment_crm_client();

notify pgrst, 'reload schema';

commit;
