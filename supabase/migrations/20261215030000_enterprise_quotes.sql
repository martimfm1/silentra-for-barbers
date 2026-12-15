begin;

create table if not exists public.enterprise_quotes (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  catalog_id uuid not null references public.enterprise_pricing_catalogs(id) on delete restrict,
  current_version_id uuid,
  quote_number bigint generated always as identity,
  status text not null default 'draft' check (status in (
    'draft','pending_approval','sent','viewed','negotiating','accepted','rejected','expired','cancelled','converted'
  )),
  recipient_name text not null check (char_length(trim(recipient_name)) between 2 and 160),
  recipient_email text not null check (char_length(trim(recipient_email)) between 3 and 254),
  valid_until timestamptz not null,
  contract_duration_months integer check (contract_duration_months is null or contract_duration_months between 1 and 120),
  internal_notes text,
  customer_terms text not null default '',
  public_token_hash text,
  public_token_expires_at timestamptz,
  public_token_revoked_at timestamptz,
  last_viewed_at timestamptz,
  accepted_version_id uuid,
  accepted_at timestamptz,
  accepted_by_name text,
  accepted_by_email text,
  acceptance_metadata jsonb,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barbershop_id, quote_number),
  unique (id, barbershop_id),
  check (valid_until > created_at),
  check (not (status in ('pending_approval','sent','viewed','negotiating','accepted','rejected','expired','cancelled','converted')) or current_version_id is not null)
);

create table if not exists public.enterprise_quote_versions (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  parent_version_id uuid,
  source text not null default 'seller' check (source in ('seller','customer','system')),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  pricing_result jsonb not null check (jsonb_typeof(pricing_result) = 'object'),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  discount_cents bigint not null check (discount_cents >= 0),
  tax_cents bigint not null check (tax_cents >= 0),
  total_cents bigint not null check (total_cents >= 0),
  currency text not null default 'EUR' check (currency = 'EUR'),
  interval text not null check (interval in ('month','year')),
  conditions text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  accepted_at timestamptz,
  unique (quote_id, version_number),
  unique (id, barbershop_id),
  foreign key (quote_id, barbershop_id)
    references public.enterprise_quotes(id, barbershop_id) on delete cascade,
  foreign key (parent_version_id, barbershop_id)
    references public.enterprise_quote_versions(id, barbershop_id) on delete restrict
);

alter table public.enterprise_quotes
  drop constraint if exists enterprise_quotes_current_version_id_fkey;
alter table public.enterprise_quotes
  add constraint enterprise_quotes_current_version_id_fkey
  foreign key (current_version_id, barbershop_id)
  references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred;
alter table public.enterprise_quotes
  drop constraint if exists enterprise_quotes_accepted_version_id_fkey;
alter table public.enterprise_quotes
  add constraint enterprise_quotes_accepted_version_id_fkey
  foreign key (accepted_version_id, barbershop_id)
  references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred;

alter table public.enterprise_quotes
  add constraint enterprise_quotes_current_version_id_fkey
  foreign key (current_version_id, barbershop_id)
  references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred;
alter table public.enterprise_quotes
  add constraint enterprise_quotes_accepted_version_id_fkey
  foreign key (accepted_version_id, barbershop_id)
  references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred;

create table if not exists public.enterprise_quote_events (
  id bigint generated always as identity primary key,
  quote_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_id uuid,
  actor_type text not null check (actor_type in ('seller','customer','system')),
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'created','version_created','approval_requested','approved','approval_rejected',
    'sent','viewed','counterproposal_requested','accepted','rejected','expired','cancelled','converted','conversion_prepared','token_revoked'
  )),
  message text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (quote_id, barbershop_id)
    references public.enterprise_quotes(id, barbershop_id) on delete cascade,
  foreign key (version_id, barbershop_id)
    references public.enterprise_quote_versions(id, barbershop_id) on delete restrict
);
create index if not exists enterprise_quote_events_timeline_idx
  on public.enterprise_quote_events(quote_id, created_at desc);

create table if not exists public.enterprise_quote_approval_rules (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  rule_key text not null check (rule_key in ('discount_bps','minimum_recurring_cents','special_terms','custom_component')),
  threshold bigint not null default 0 check (threshold >= 0),
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (barbershop_id, rule_key)
);
create table if not exists public.enterprise_quote_approvals (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_id uuid not null,
  rule_key text not null,
  threshold bigint not null,
  actual_value bigint not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid references auth.users(id),
  decided_by uuid references auth.users(id),
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (quote_id, barbershop_id) references public.enterprise_quotes(id, barbershop_id) on delete cascade,
  foreign key (version_id, barbershop_id) references public.enterprise_quote_versions(id, barbershop_id) on delete cascade
);
create index if not exists enterprise_quote_approvals_pending_idx
  on public.enterprise_quote_approvals(barbershop_id, status, created_at desc);

create or replace function public.create_enterprise_quote_atomic(
  p_barbershop_id uuid, p_catalog_id uuid, p_user_id uuid,
  p_recipient_name text, p_recipient_email text, p_valid_until timestamptz,
  p_contract_duration_months integer, p_internal_notes text, p_customer_terms text,
  p_snapshot jsonb, p_pricing_result jsonb, p_approvals jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $quote$
declare q public.enterprise_quotes%rowtype;
declare v public.enterprise_quote_versions%rowtype;
declare item jsonb;
declare next_status text := 'draft';
begin
  if not exists(select 1 from public.enterprise_pricing_catalogs c
    where c.id=p_catalog_id and c.barbershop_id=p_barbershop_id and c.status='active') then
    raise exception 'INVALID_PRICING_CATALOG';
  end if;
  if p_valid_until <= now() then raise exception 'QUOTE_VALIDITY_MUST_BE_FUTURE'; end if;
  if jsonb_typeof(coalesce(p_approvals,'[]'::jsonb)) <> 'array' then raise exception 'INVALID_APPROVALS'; end if;
  if jsonb_array_length(coalesce(p_approvals,'[]'::jsonb)) > 20 then raise exception 'TOO_MANY_APPROVALS'; end if;
  if jsonb_array_length(coalesce(p_approvals,'[]'::jsonb)) > 0 then next_status := 'pending_approval'; end if;
  insert into public.enterprise_quotes(
    barbershop_id,catalog_id,status,recipient_name,recipient_email,valid_until,
    contract_duration_months,internal_notes,customer_terms,created_by
  ) values (
    p_barbershop_id,p_catalog_id,'draft',left(trim(p_recipient_name),160),
    lower(trim(p_recipient_email)),p_valid_until,p_contract_duration_months,
    left(coalesce(p_internal_notes,''),5000),left(coalesce(p_customer_terms,''),10000),p_user_id
  ) returning * into q;
  insert into public.enterprise_quote_versions(
    quote_id,barbershop_id,version_number,source,snapshot,pricing_result,
    subtotal_cents,discount_cents,tax_cents,total_cents,interval,conditions,created_by
  ) values (
    q.id,p_barbershop_id,1,'seller',p_snapshot,p_pricing_result,
    (p_pricing_result->>'subtotalCents')::bigint,
    (p_pricing_result->>'discountCents')::bigint,
    (p_pricing_result->>'taxCents')::bigint,
    (p_pricing_result->>'totalCents')::bigint,
    p_pricing_result->>'interval',left(coalesce(p_customer_terms,''),10000),p_user_id
  ) returning * into v;
  update public.enterprise_quotes set current_version_id=v.id,status=next_status where id=q.id;
  for item in select value from jsonb_array_elements(coalesce(p_approvals,'[]'::jsonb)) loop
    insert into public.enterprise_quote_approvals(
      quote_id,barbershop_id,version_id,rule_key,threshold,actual_value,requested_by
    ) values (
      q.id,p_barbershop_id,v.id,item->>'rule_key',
      (item->>'threshold')::bigint,(item->>'actual_value')::bigint,p_user_id
    );
  end loop;
  insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type,metadata)
    values(q.id,p_barbershop_id,v.id,'seller','created',jsonb_build_object('version',1,'approval_count',jsonb_array_length(coalesce(p_approvals,'[]'::jsonb))));
  if next_status='pending_approval' then
    insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type)
      values(q.id,p_barbershop_id,v.id,'seller','approval_requested');
  end if;
  return jsonb_build_object('quote_id',q.id,'version_id',v.id,'quote_number',q.quote_number,'status',next_status);
end;
$quote$;
revoke all on function public.create_enterprise_quote_atomic(uuid,uuid,uuid,text,text,timestamptz,integer,text,text,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.create_enterprise_quote_atomic(uuid,uuid,uuid,text,text,timestamptz,integer,text,text,jsonb,jsonb,jsonb) to service_role;

create or replace function public.create_enterprise_quote_version_atomic(
  p_quote_id uuid,p_barbershop_id uuid,p_expected_current_version_id uuid,p_user_id uuid,p_source text,
  p_snapshot jsonb,p_pricing_result jsonb,p_conditions text,p_approvals jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $quote$
declare q public.enterprise_quotes%rowtype;
declare v public.enterprise_quote_versions%rowtype;
declare next_number integer;
declare item jsonb;
declare next_status text := 'draft';
begin
  select * into q from public.enterprise_quotes
    where id=p_quote_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','NOT_FOUND'); end if;
  if q.current_version_id is distinct from p_expected_current_version_id then
    return jsonb_build_object('ok',false,'code','STALE_VERSION');
  end if;
  if q.status in ('accepted','rejected','expired','cancelled','converted') then
    return jsonb_build_object('ok',false,'code','QUOTE_LOCKED');
  end if;
  if p_source not in ('seller','customer','system') then raise exception 'INVALID_VERSION_SOURCE'; end if;
  if jsonb_typeof(coalesce(p_approvals,'[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_approvals,'[]'::jsonb)) > 20 then
    raise exception 'INVALID_APPROVALS';
  end if;
  if jsonb_array_length(coalesce(p_approvals,'[]'::jsonb)) > 0 then next_status := 'pending_approval'; end if;
  select coalesce(max(version_number),0)+1 into next_number
    from public.enterprise_quote_versions where quote_id=q.id;
  insert into public.enterprise_quote_versions(
    quote_id,barbershop_id,version_number,parent_version_id,source,snapshot,pricing_result,
    subtotal_cents,discount_cents,tax_cents,total_cents,interval,conditions,created_by
  ) values (
    q.id,p_barbershop_id,next_number,q.current_version_id,p_source,p_snapshot,p_pricing_result,
    (p_pricing_result->>'subtotalCents')::bigint,(p_pricing_result->>'discountCents')::bigint,
    (p_pricing_result->>'taxCents')::bigint,(p_pricing_result->>'totalCents')::bigint,
    p_pricing_result->>'interval',left(coalesce(p_conditions,''),10000),p_user_id
  ) returning * into v;
  update public.enterprise_quotes set current_version_id=v.id,status=next_status,
    public_token_hash=null,public_token_expires_at=null,public_token_revoked_at=coalesce(public_token_revoked_at,now()),
    last_viewed_at=null,updated_at=now() where id=q.id;
  for item in select value from jsonb_array_elements(coalesce(p_approvals,'[]'::jsonb)) loop
    insert into public.enterprise_quote_approvals(quote_id,barbershop_id,version_id,rule_key,threshold,actual_value,requested_by)
    values(q.id,p_barbershop_id,v.id,item->>'rule_key',(item->>'threshold')::bigint,(item->>'actual_value')::bigint,p_user_id);
  end loop;
  insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type,metadata)
    values(q.id,p_barbershop_id,v.id,case when p_source='customer' then 'customer' else 'seller' end,
      'version_created',jsonb_build_object('version',next_number,'source',p_source));
  if next_status='pending_approval' then
    insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type)
    values(q.id,p_barbershop_id,v.id,'seller','approval_requested');
  end if;
  return jsonb_build_object('ok',true,'quote_id',q.id,'version_id',v.id,'version_number',next_number,'status',next_status);
end;
$quote$;
revoke all on function public.create_enterprise_quote_version_atomic(uuid,uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb) from public, anon, authenticated;
grant execute on function public.create_enterprise_quote_version_atomic(uuid,uuid,uuid,uuid,text,jsonb,jsonb,text,jsonb) to service_role;

create table if not exists public.enterprise_quote_conversion_intents (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  accepted_version_id uuid not null,
  accepted_snapshot jsonb not null check (jsonb_typeof(accepted_snapshot) = 'object'),
  status text not null default 'pending' check (status in ('pending','completed','cancelled')),
  contract_reference text,
  prepared_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (quote_id),
  foreign key (quote_id, barbershop_id) references public.enterprise_quotes(id, barbershop_id) on delete cascade,
  foreign key (accepted_version_id, barbershop_id) references public.enterprise_quote_versions(id, barbershop_id) on delete restrict
);
create index if not exists enterprise_quote_conversion_intents_status_idx
  on public.enterprise_quote_conversion_intents(barbershop_id, status, created_at desc);

create or replace function private.protect_quote_conversion_snapshot()
returns trigger language plpgsql set search_path = ''
as $quote$
begin
  if old.quote_id is distinct from new.quote_id
    or old.barbershop_id is distinct from new.barbershop_id
    or old.accepted_version_id is distinct from new.accepted_version_id
    or old.accepted_snapshot is distinct from new.accepted_snapshot then
    raise exception 'QUOTE_CONVERSION_SNAPSHOT_IMMUTABLE' using errcode='55000';
  end if;
  return new;
end;
$quote$;
drop trigger if exists enterprise_quote_conversion_snapshot_immutable on public.enterprise_quote_conversion_intents;
create trigger enterprise_quote_conversion_snapshot_immutable
before update on public.enterprise_quote_conversion_intents
for each row execute function private.protect_quote_conversion_snapshot();

create or replace function public.prepare_enterprise_quote_conversion(
  p_quote_id uuid,p_barbershop_id uuid,p_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $quote$
declare q public.enterprise_quotes%rowtype;
declare v public.enterprise_quote_versions%rowtype;
declare intent public.enterprise_quote_conversion_intents%rowtype;
declare was_created boolean := false;
begin
  select * into q from public.enterprise_quotes
    where id=p_quote_id and barbershop_id=p_barbershop_id for update;
  if not found then return jsonb_build_object('ok',false,'code','NOT_FOUND'); end if;
  if q.status not in ('accepted','converted') or q.accepted_version_id is null then
    return jsonb_build_object('ok',false,'code','QUOTE_NOT_ACCEPTED');
  end if;
  select * into v from public.enterprise_quote_versions
    where id=q.accepted_version_id and quote_id=q.id and barbershop_id=q.barbershop_id;
  if not found then return jsonb_build_object('ok',false,'code','ACCEPTED_VERSION_MISSING'); end if;
  insert into public.enterprise_quote_conversion_intents(
    quote_id,barbershop_id,accepted_version_id,accepted_snapshot,prepared_by
  ) values(q.id,p_barbershop_id,v.id,v.snapshot,p_user_id)
  on conflict (quote_id) do nothing returning * into intent;
  was_created := found;
  if not was_created then
    select * into intent from public.enterprise_quote_conversion_intents where quote_id=q.id;
  else
    insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,actor_id,event_type,metadata)
      values(q.id,p_barbershop_id,v.id,'seller',p_user_id,'conversion_prepared',jsonb_build_object('intentId',intent.id));
  end if;
  return jsonb_build_object('ok',true,'created',was_created,'intent',to_jsonb(intent));
end;
$quote$;
revoke all on function public.prepare_enterprise_quote_conversion(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.prepare_enterprise_quote_conversion(uuid,uuid,uuid) to service_role;

create or replace function public.accept_enterprise_quote_atomic(
  p_quote_id uuid, p_token_hash text, p_version_id uuid,
  p_name text, p_email text, p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare q public.enterprise_quotes%rowtype;
declare v public.enterprise_quote_versions%rowtype;
begin
  select * into q from public.enterprise_quotes where id = p_quote_id for update;
  if not found then return jsonb_build_object('ok',false,'code','NOT_FOUND'); end if;
  if lower(trim(p_email)) is distinct from lower(q.recipient_email) then
    return jsonb_build_object('ok',false,'code','EMAIL_MISMATCH');
  end if;
  if q.public_token_hash is distinct from p_token_hash or q.public_token_revoked_at is not null
     or q.public_token_expires_at is null or q.public_token_expires_at <= now() then
    return jsonb_build_object('ok',false,'code','INVALID_TOKEN');
  end if;
  if q.valid_until <= now() then
    update public.enterprise_quotes set status='expired', updated_at=now() where id=q.id;
    insert into public.enterprise_quote_events(quote_id,barbershop_id,actor_type,event_type)
      values(q.id,q.barbershop_id,'system','expired');
    return jsonb_build_object('ok',false,'code','EXPIRED');
  end if;
  if q.status not in ('sent','viewed','negotiating') then
    return jsonb_build_object('ok',false,'code','INVALID_STATE');
  end if;
  if q.current_version_id is distinct from p_version_id then
    return jsonb_build_object('ok',false,'code','STALE_VERSION');
  end if;
  select * into v from public.enterprise_quote_versions
    where id=p_version_id and quote_id=q.id and barbershop_id=q.barbershop_id;
  if not found then return jsonb_build_object('ok',false,'code','INVALID_VERSION'); end if;
  if exists(select 1 from public.enterprise_quote_approvals a
    where a.quote_id=q.id and a.version_id=v.id and a.status <> 'approved') then
    return jsonb_build_object('ok',false,'code','APPROVAL_REQUIRED');
  end if;
  update public.enterprise_quotes set status='accepted', accepted_version_id=v.id,
    accepted_at=now(), accepted_by_name=left(trim(p_name),160),
    accepted_by_email=lower(trim(p_email)), acceptance_metadata=coalesce(p_metadata,'{}'::jsonb),
    public_token_hash=null,public_token_revoked_at=now(),updated_at=now()
    where id=q.id;
  insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type,metadata)
    values(q.id,q.barbershop_id,v.id,'customer','accepted',jsonb_build_object('email',lower(trim(p_email))));
  return jsonb_build_object('ok',true,'quote_id',q.id,'version_id',v.id,'accepted_at',now());
end;
$$;
revoke all on function public.accept_enterprise_quote_atomic(uuid,text,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.accept_enterprise_quote_atomic(uuid,text,uuid,text,text,jsonb) to service_role;

create or replace function private.prevent_enterprise_quote_version_mutation()
returns trigger language plpgsql set search_path = ''
as $quote$
begin
  raise exception 'ENTERPRISE_QUOTE_VERSIONS_ARE_IMMUTABLE' using errcode='55000';
end;
$quote$;
drop trigger if exists enterprise_quote_versions_immutable on public.enterprise_quote_versions;
create trigger enterprise_quote_versions_immutable
before update or delete on public.enterprise_quote_versions
for each row execute function private.prevent_enterprise_quote_version_mutation();

alter table public.enterprise_quotes enable row level security;
alter table public.enterprise_quote_versions enable row level security;
alter table public.enterprise_quote_events enable row level security;
alter table public.enterprise_quote_approval_rules enable row level security;
alter table public.enterprise_quote_approvals enable row level security;
alter table public.enterprise_quote_conversion_intents enable row level security;
revoke all on public.enterprise_quotes, public.enterprise_quote_versions, public.enterprise_quote_events,
  public.enterprise_quote_approval_rules, public.enterprise_quote_approvals, public.enterprise_quote_conversion_intents from anon, authenticated;
grant all on public.enterprise_quotes, public.enterprise_quote_versions, public.enterprise_quote_events,
  public.enterprise_quote_approval_rules, public.enterprise_quote_approvals, public.enterprise_quote_conversion_intents to service_role;

commit;
