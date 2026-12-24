begin;
create table if not exists public.service_bundles (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name varchar(80) not null,
  service_ids uuid[] not null,
  price numeric(10,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_bundles_name_check check (char_length(btrim(name)) between 1 and 80),
  constraint service_bundles_services_count_check check (cardinality(service_ids) between 2 and 10)
);
create index if not exists service_bundles_tenant_active_idx on public.service_bundles (barbershop_id, is_active);
create unique index if not exists service_bundles_tenant_services_unique_idx
  on public.service_bundles (barbershop_id, service_ids);
create or replace function private.normalize_and_validate_service_bundle()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_count integer; v_total numeric(10,2);
begin
  if cardinality(new.service_ids) <> (select count(distinct item) from unnest(new.service_ids) item) then
    raise exception using errcode = '22023', message = 'SERVICE_BUNDLE_SERVICES_INVALID';
  end if;
  select array_agg(item order by item) into v_ids from unnest(new.service_ids) item;
  select count(*)::integer, coalesce(sum(service.price), 0)::numeric(10,2)
    into v_count, v_total
  from public.services service
  where service.barbershop_id = new.barbershop_id and service.id = any(v_ids) and service.is_active = true;
  if v_count <> cardinality(v_ids) then
    raise exception using errcode = '23503', message = 'SERVICE_BUNDLE_SERVICE_UNAVAILABLE';
  end if;
  if new.price >= v_total then
    raise exception using errcode = '23514', message = 'SERVICE_BUNDLE_PRICE_NOT_DISCOUNTED';
  end if;
  new.service_ids := v_ids; new.updated_at := now(); return new;
end; $$;
drop trigger if exists service_bundles_validate on public.service_bundles;
create trigger service_bundles_validate before insert or update on public.service_bundles
for each row execute function private.normalize_and_validate_service_bundle();
revoke all on function private.normalize_and_validate_service_bundle() from public, anon, authenticated;
alter table public.service_bundles enable row level security;
revoke all on table public.service_bundles from public, anon, authenticated;
grant select, insert, update, delete on table public.service_bundles to authenticated;
grant all on table public.service_bundles to service_role;
drop policy if exists service_bundles_tenant_read on public.service_bundles;
create policy service_bundles_tenant_read on public.service_bundles
  for select to authenticated
  using (
    barbershop_id = (select public.get_my_barbershop_id())::uuid
    and private.has_barbershop_permission(barbershop_id, array['services']::text[])
  );
drop policy if exists service_bundles_tenant_insert on public.service_bundles;
create policy service_bundles_tenant_insert on public.service_bundles for insert to authenticated with check (barbershop_id = (select public.get_my_barbershop_id())::uuid);
drop policy if exists service_bundles_tenant_update on public.service_bundles;
create policy service_bundles_tenant_update on public.service_bundles for update to authenticated using (barbershop_id = (select public.get_my_barbershop_id())::uuid) with check (barbershop_id = (select public.get_my_barbershop_id())::uuid);
drop policy if exists service_bundles_tenant_delete on public.service_bundles;
create policy service_bundles_tenant_delete on public.service_bundles for delete to authenticated
  using (
    barbershop_id = (select public.get_my_barbershop_id())::uuid
    and private.has_barbershop_permission(barbershop_id, array['services']::text[])
  );

-- Restrictive policies prevent a permissive tenant policy from bypassing the
-- existing module-level write authorization model.
drop policy if exists service_bundles_member_insert_guard on public.service_bundles;
create policy service_bundles_member_insert_guard on public.service_bundles
  as restrictive for insert to authenticated
  with check (private.has_barbershop_permission(barbershop_id, array['services']::text[]));
drop policy if exists service_bundles_member_update_guard on public.service_bundles;
create policy service_bundles_member_update_guard on public.service_bundles
  as restrictive for update to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['services']::text[]))
  with check (private.has_barbershop_permission(barbershop_id, array['services']::text[]));
drop policy if exists service_bundles_member_delete_guard on public.service_bundles;
create policy service_bundles_member_delete_guard on public.service_bundles
  as restrictive for delete to authenticated
  using (private.has_barbershop_permission(barbershop_id, array['services']::text[]));
commit;
