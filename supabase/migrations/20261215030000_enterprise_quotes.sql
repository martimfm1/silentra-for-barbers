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
  foreign key (current_version_id, barbershop_id)
    references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred,
  foreign key (accepted_version_id, barbershop_id)
    references public.enterprise_quote_versions(id, barbershop_id) deferrable initially deferred,
  check (valid_until > created_at),
  check ((status in ('sent','viewed','negotiating','accepted','rejected','expired','cancelled','converted'))
    implies (current_version_id is not null))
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

create table if not exists public.enterprise_quote_events (
  id bigint generated always as identity primary key,
  quote_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  version_id uuid,
  actor_type text not null check (actor_type in ('seller','customer','system')),
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'created','version_created','approval_requested','approved','approval_rejected',
    'sent','viewed','counterproposal_requested','accepted','rejected','expired','cancelled','converted','token_revoked'
  )),
  message text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (quote_id, barbershop_id)
    references public.enterprise_quotes(id, barbershop_id) on delete cascade,
  foreign key (version_id, barbershop_id)
    references public.enterprise_quote_versions(id, barbershop_id) on delete set null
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
    updated_at=now()
    where id=q.id;
  update public.enterprise_quote_versions set accepted_at=now() where id=v.id;
  insert into public.enterprise_quote_events(quote_id,barbershop_id,version_id,actor_type,event_type,metadata)
    values(q.id,q.barbershop_id,v.id,'customer','accepted',jsonb_build_object('email',lower(trim(p_email))));
  return jsonb_build_object('ok',true,'quote_id',q.id,'version_id',v.id,'accepted_at',now());
end;
$$;
revoke all on function public.accept_enterprise_quote_atomic(uuid,text,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.accept_enterprise_quote_atomic(uuid,text,uuid,text,text,jsonb) to service_role;

alter table public.enterprise_quotes enable row level security;
alter table public.enterprise_quote_versions enable row level security;
alter table public.enterprise_quote_events enable row level security;
alter table public.enterprise_quote_approval_rules enable row level security;
alter table public.enterprise_quote_approvals enable row level security;
revoke all on public.enterprise_quotes, public.enterprise_quote_versions, public.enterprise_quote_events,
  public.enterprise_quote_approval_rules, public.enterprise_quote_approvals from anon, authenticated;
grant all on public.enterprise_quotes, public.enterprise_quote_versions, public.enterprise_quote_events,
  public.enterprise_quote_approval_rules, public.enterprise_quote_approvals to service_role;

commit;
