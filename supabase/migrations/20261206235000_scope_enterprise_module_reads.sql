begin;

-- Keep database reads aligned with the same module permissions enforced by
-- requireModuleContext in the server APIs. Tenant membership alone must not
-- expose POS, inventory, commissions or Marketplace data.
drop policy if exists pos_transactions_staff_read on public.pos_transactions;
create policy pos_transactions_staff_read
  on public.pos_transactions
  for select to authenticated
  using (
    private.has_barbershop_permission(
      barbershop_id,
      array['pos']::text[]
    )
  );

drop policy if exists pos_transaction_items_staff_read on public.pos_transaction_items;
create policy pos_transaction_items_staff_read
  on public.pos_transaction_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.pos_transactions as transaction
      where transaction.id = pos_transaction_items.transaction_id
        and private.has_barbershop_permission(
          transaction.barbershop_id,
          array['pos']::text[]
        )
    )
  );

drop policy if exists inventory_products_staff_read on public.inventory_products;
create policy inventory_products_staff_read
  on public.inventory_products
  for select to authenticated
  using (
    private.has_barbershop_permission(
      barbershop_id,
      array['pos', 'inventory']::text[]
    )
  );

drop policy if exists inventory_movements_staff_read on public.inventory_movements;
create policy inventory_movements_staff_read
  on public.inventory_movements
  for select to authenticated
  using (
    private.has_barbershop_permission(
      barbershop_id,
      array['inventory']::text[]
    )
  );

drop policy if exists commissions_staff_read on public.commissions;
create policy commissions_staff_read
  on public.commissions
  for select to authenticated
  using (
    private.has_barbershop_permission(
      barbershop_id,
      array['commissions']::text[]
    )
  );

drop policy if exists marketplace_orders_staff_read on public.marketplace_orders;
create policy marketplace_orders_staff_read
  on public.marketplace_orders
  for select to authenticated
  using (
    private.has_barbershop_permission(
      barbershop_id,
      array['pos']::text[]
    )
  );

drop policy if exists marketplace_order_items_staff_read on public.marketplace_order_items;
create policy marketplace_order_items_staff_read
  on public.marketplace_order_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.marketplace_orders as marketplace_order
      where marketplace_order.id = marketplace_order_items.order_id
        and private.has_barbershop_permission(
          marketplace_order.barbershop_id,
          array['pos']::text[]
        )
    )
  );

drop policy if exists locations_staff_read on public.locations;
create policy locations_staff_read
  on public.locations
  for select to authenticated
  using (
    private.has_barbershop_permission(
      parent_barbershop_id,
      array['team']::text[]
    )
  );

drop policy if exists location_members_staff_read on public.location_members;
create policy location_members_staff_read
  on public.location_members
  for select to authenticated
  using (
    exists (
      select 1
      from public.locations as location
      where location.id = location_members.location_id
        and private.has_barbershop_permission(
          location.parent_barbershop_id,
          array['team']::text[]
        )
    )
  );

-- These tables are read-only through the authenticated Data API. All mutations
-- use server routes / SECURITY DEFINER RPCs with their own module checks.
-- The POS catalog is the only direct browser table read; authenticated staff
-- retain SELECT, now limited to members with POS or inventory permission.
revoke all privileges on table
  public.pos_transactions,
  public.pos_transaction_items,
  public.inventory_products,
  public.inventory_movements,
  public.commissions,
  public.marketplace_orders,
  public.marketplace_order_items,
  public.locations,
  public.location_members
from public, anon, authenticated;

grant select on table
  public.pos_transactions,
  public.pos_transaction_items,
  public.inventory_products,
  public.inventory_movements,
  public.commissions,
  public.marketplace_orders,
  public.marketplace_order_items,
  public.locations,
  public.location_members
to authenticated;

-- Fail closed for future public tables and sequences created by the
-- migration owners. New API-facing tables must declare their GRANTs explicitly
-- in the migration that owns them instead of inheriting Supabase-wide defaults.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role supabase_admin in schema public
  revoke all on tables from public, anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from public, anon, authenticated;

do $enterprise_module_privilege_check$
declare
  v_table text;
  v_role text;
  v_privilege text;
  v_tables constant text[] := array[
    'pos_transactions',
    'pos_transaction_items',
    'inventory_products',
    'inventory_movements',
    'commissions',
    'marketplace_orders',
    'marketplace_order_items',
    'locations',
    'location_members'
  ];
  v_client_roles constant text[] := array['anon', 'authenticated'];
  v_write_privileges constant text[] := array[
    'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
  ];
begin
  foreach v_table in array v_tables loop
    foreach v_role in array v_client_roles loop
      if has_table_privilege(v_role, format('public.%I', v_table), 'SELECT')
         and v_role = 'anon' then
        raise exception '% must not retain SELECT on public.%', v_role, v_table;
      end if;

      foreach v_privilege in array v_write_privileges loop
        if has_table_privilege(
          v_role,
          format('public.%I', v_table),
          v_privilege
        ) then
          raise exception '% must not retain % on public.%', v_role, v_privilege, v_table;
        end if;
      end loop;

      if exists (
        select 1
        from pg_catalog.pg_attribute as attribute
        where attribute.attrelid = format('public.%I', v_table)::regclass
          and attribute.attnum > 0
          and not attribute.attisdropped
          and (
            has_column_privilege(
              v_role,
              format('public.%I', v_table),
              attribute.attname,
              'INSERT'
            )
            or has_column_privilege(
              v_role,
              format('public.%I', v_table),
              attribute.attname,
              'UPDATE'
            )
            or has_column_privilege(
              v_role,
              format('public.%I', v_table),
              attribute.attname,
              'REFERENCES'
            )
          )
      ) then
        raise exception '% must not retain column-level write privileges on public.%', v_role, v_table;
      end if;
    end loop;

    if not has_table_privilege(
      'authenticated',
      format('public.%I', v_table),
      'SELECT'
    ) then
      raise exception 'authenticated must retain module-scoped SELECT on public.%', v_table;
    end if;

    if not has_table_privilege(
      'service_role',
      format('public.%I', v_table),
      'SELECT'
    ) then
      raise exception 'service_role must retain SELECT on public.%', v_table;
    end if;

    foreach v_privilege in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if not has_table_privilege(
        'service_role',
        format('public.%I', v_table),
        v_privilege
      ) then
        raise exception 'service_role must retain % on public.%', v_privilege, v_table;
      end if;
    end loop;
  end loop;

  if exists (
    select 1
    from pg_default_acl as defaults
    cross join lateral aclexplode(defaults.defaclacl) as acl
    where defaults.defaclrole in (
      'postgres'::regrole,
      'supabase_admin'::regrole
    )
      and defaults.defaclnamespace = 'public'::regnamespace
      and defaults.defaclobjtype in ('r', 'S')
      and acl.grantee in ('anon'::regrole, 'authenticated'::regrole, 0)
  ) then
    raise exception 'public table/sequence default privileges must not grant client access';
  end if;
end;
$enterprise_module_privilege_check$;

notify pgrst, 'reload schema';

commit;
