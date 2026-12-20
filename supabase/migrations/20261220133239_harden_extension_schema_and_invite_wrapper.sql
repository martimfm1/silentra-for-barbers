begin;

-- btree_gist is relocatable; move its extension-owned objects out of public.
-- Indexes and exclusion constraints retain their object dependencies by OID.
do $$
begin
  if exists (
    select 1
    from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'btree_gist'
      and n.nspname = 'public'
  ) then
    execute 'alter extension btree_gist set schema extensions';
  end if;
end
$$;

-- This compatibility wrapper only delegates to the v2 RPC, which performs
-- the auth.uid() and tenant/role checks itself. It does not need definer rights.
alter function public.create_barbershop_invite_code(text) security invoker;
alter function public.create_barbershop_invite_code(text) set search_path = '';

commit;
