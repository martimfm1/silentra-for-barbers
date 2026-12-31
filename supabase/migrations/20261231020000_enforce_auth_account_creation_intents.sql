begin;

create schema if not exists private;

-- Every new Auth identity must be created by an approved server-side flow.
-- The flow stores only a hash; the raw one-time token travels through
-- user_metadata and is consumed before auth.users is inserted.
create table if not exists public.auth_account_creation_intents (
  token_hash text primary key
    check (token_hash ~ '^[0-9a-f]{64}$'),
  role text not null
    check (role in ('owner', 'client', 'barber')),
  expires_at timestamptz not null,
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists auth_account_creation_intents_expiry_idx
  on public.auth_account_creation_intents (expires_at);

alter table public.auth_account_creation_intents enable row level security;
revoke all on table public.auth_account_creation_intents
  from public, anon, authenticated;
grant all on table public.auth_account_creation_intents to service_role;

comment on table public.auth_account_creation_intents is
  'Short-lived, single-use role grants for trusted server-side Auth account creation. Raw tokens are never stored.';

create or replace function private.apply_auth_account_creation_intent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_token text;
  v_token_hash text;
  v_role text;
begin
  -- Never accept a role marker supplied directly by a caller.
  new.raw_app_meta_data :=
    coalesce(new.raw_app_meta_data, '{}'::jsonb) - 'silentra_initial_role';

  v_token := new.raw_user_meta_data ->> '_silentra_account_creation_token';
  new.raw_user_meta_data :=
    coalesce(new.raw_user_meta_data, '{}'::jsonb)
    - '_silentra_account_creation_token';

  if v_token is null
     or pg_catalog.length(v_token) <> 43
     or v_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'AUTH_ACCOUNT_CREATION_INTENT_REQUIRED'
      using errcode = '42501';
  end if;

  v_token_hash := pg_catalog.encode(
    extensions.digest(v_token, 'sha256'),
    'hex'
  );

  -- DELETE both validates and consumes the grant atomically. Concurrent
  -- attempts with the same token cannot both create an identity.
  delete from public.auth_account_creation_intents
  where token_hash = v_token_hash
    and expires_at > pg_catalog.clock_timestamp()
  returning role into v_role;

  if v_role is null then
    raise exception 'AUTH_ACCOUNT_CREATION_INTENT_INVALID_OR_EXPIRED'
      using errcode = '42501';
  end if;

  -- app_metadata is not user-editable. The AFTER INSERT profile trigger
  -- reads only this marker, which is written after the hashed grant is used.
  new.raw_app_meta_data :=
    coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || pg_catalog.jsonb_build_object('silentra_initial_role', v_role);

  return new;
end;
$function$;

revoke all on function private.apply_auth_account_creation_intent()
  from public, anon, authenticated, service_role;

drop trigger if exists auth_users_apply_account_creation_intent
  on auth.users;

create trigger auth_users_apply_account_creation_intent
before insert on auth.users
for each row
execute function private.apply_auth_account_creation_intent();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := new.raw_app_meta_data ->> 'silentra_initial_role';
begin
  if v_role is null or v_role not in ('owner', 'client', 'barber') then
    raise exception 'AUTH_ACCOUNT_CREATION_ROLE_MISSING'
      using errcode = '42501';
  end if;

  insert into public.users (id, email, name_complete, num_phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name_complete', 'Utilizador'),
    coalesce(new.raw_user_meta_data ->> 'num_phone', ''),
    v_role
  );

  return new;
exception
  when unique_violation then
    return new;
  when others then
    raise log 'Erro no Trigger handle_new_user: %', sqlerrm;
    return new;
end;
$function$;

comment on function public.handle_new_user() is
  'Creates the initial profile role only from trusted app_metadata stamped by the single-use Auth account creation intent trigger.';

commit;
