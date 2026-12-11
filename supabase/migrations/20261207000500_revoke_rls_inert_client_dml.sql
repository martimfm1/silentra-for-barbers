begin;

-- These tables currently have RLS enabled and no permissive INSERT/UPDATE/
-- DELETE policy for anon or authenticated. Their broad DML grants are inert
-- today, but become active if a future policy is added accidentally. Remove
-- only those unused direct client writes; keep SELECT and service_role intact.
do $client_dml_preflight$
declare
  v_table text;
  v_tables constant text[] := array[
    'advanced_report_configs',
    'automation_rules',
    'automation_runs',
    'barbershop_billing_accounts',
    'commissions',
    'customer_segments',
    'customer_tag_assignments',
    'customer_tags',
    'customers',
    'inventory_movements',
    'inventory_products',
    'location_members',
    'locations',
    'marketing_campaign_recipients',
    'marketing_delivery_events',
    'marketplace_order_events',
    'marketplace_order_items',
    'marketplace_orders',
    'pos_transaction_items',
    'pos_transactions',
    'staff_permissions',
    'subscription_requests',
    'subscriptions'
  ];
begin
  foreach v_table in array v_tables loop
    if not coalesce((
      select c.relrowsecurity
      from pg_catalog.pg_class as c
      join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = v_table
        and c.relkind in ('r', 'p')
    ), false) then
      raise exception 'RLS must remain enabled on public.% before removing inert DML grants', v_table;
    end if;

    if exists (
      select 1
      from pg_catalog.pg_policy as policy
      join pg_catalog.pg_class as relation on relation.oid = policy.polrelid
      join pg_catalog.pg_namespace as schema on schema.oid = relation.relnamespace
      where schema.nspname = 'public'
        and relation.relname = v_table
        and policy.polpermissive
        and policy.polcmd in ('*', 'a', 'w', 'd')
        and (
          policy.polroles @> array['anon'::regrole::oid]
          or policy.polroles @> array['authenticated'::regrole::oid]
          or policy.polroles @> array[0::oid]
        )
    ) then
      raise exception 'A permissive client write policy now exists on public.%; review before revoking DML grants', v_table;
    end if;
  end loop;
end;
$client_dml_preflight$;

revoke insert, update, delete on table
  public.advanced_report_configs,
  public.automation_rules,
  public.automation_runs,
  public.barbershop_billing_accounts,
  public.commissions,
  public.customer_segments,
  public.customer_tag_assignments,
  public.customer_tags,
  public.customers,
  public.inventory_movements,
  public.inventory_products,
  public.location_members,
  public.locations,
  public.marketing_campaign_recipients,
  public.marketing_delivery_events,
  public.marketplace_order_events,
  public.marketplace_order_items,
  public.marketplace_orders,
  public.pos_transaction_items,
  public.pos_transactions,
  public.staff_permissions,
  public.subscription_requests,
  public.subscriptions
from public, anon, authenticated;

-- Table-level REVOKE does not remove separately granted column-level INSERT
-- or UPDATE privileges. Revoke those explicitly, preserving all other columns
-- and all service-role access.
do $client_column_dml_revoke$
declare
  v_grant record;
  v_grantee_clause text;
begin
  for v_grant in
    select table_schema, table_name, column_name, grantee, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public'
      and table_name = any(array[
        'advanced_report_configs',
        'automation_rules',
        'automation_runs',
        'barbershop_billing_accounts',
        'commissions',
        'customer_segments',
        'customer_tag_assignments',
        'customer_tags',
        'customers',
        'inventory_movements',
        'inventory_products',
        'location_members',
        'locations',
        'marketing_campaign_recipients',
        'marketing_delivery_events',
        'marketplace_order_events',
        'marketplace_order_items',
        'marketplace_orders',
        'pos_transaction_items',
        'pos_transactions',
        'staff_permissions',
        'subscription_requests',
        'subscriptions'
      ])
      and privilege_type in ('INSERT', 'UPDATE')
      and grantee in ('anon', 'authenticated', 'PUBLIC')
  loop
    v_grantee_clause := case
      when v_grant.grantee = 'PUBLIC' then 'PUBLIC'
      else pg_catalog.quote_ident(v_grant.grantee)
    end;

    execute pg_catalog.format(
      'revoke %s (%I) on table %I.%I from %s',
      v_grant.privilege_type,
      v_grant.column_name,
      v_grant.table_schema,
      v_grant.table_name,
      v_grantee_clause
    );
  end loop;
end;
$client_column_dml_revoke$;

-- New postgres-owned public tables must not inherit client-side DML grants.
-- Any future direct client write needs an explicit GRANT and an accompanying
-- permissive RLS policy, both in the migration that owns that table.
alter default privileges for role postgres in schema public
  revoke insert, update, delete
  on tables from public, anon, authenticated;

do $client_dml_privilege_check$
declare
  v_table text;
  v_role text;
  v_privilege text;
  v_tables constant text[] := array[
    'advanced_report_configs',
    'automation_rules',
    'automation_runs',
    'barbershop_billing_accounts',
    'commissions',
    'customer_segments',
    'customer_tag_assignments',
    'customer_tags',
    'customers',
    'inventory_movements',
    'inventory_products',
    'location_members',
    'locations',
    'marketing_campaign_recipients',
    'marketing_delivery_events',
    'marketplace_order_events',
    'marketplace_order_items',
    'marketplace_orders',
    'pos_transaction_items',
    'pos_transactions',
    'staff_permissions',
    'subscription_requests',
    'subscriptions'
  ];
begin
  foreach v_table in array v_tables loop
    foreach v_role in array array['anon', 'authenticated'] loop
      foreach v_privilege in array array['INSERT', 'UPDATE', 'DELETE'] loop
        if has_table_privilege(
          v_role,
          pg_catalog.format('public.%I', v_table),
          v_privilege
        ) then
          raise exception '% must not retain % on public.%', v_role, v_privilege, v_table;
        end if;
      end loop;

      if exists (
        select 1
        from pg_catalog.pg_attribute as attribute
        where attribute.attrelid = pg_catalog.to_regclass(
          pg_catalog.format('public.%I', v_table)
        )
          and attribute.attnum > 0
          and not attribute.attisdropped
          and (
            has_column_privilege(
              v_role,
              pg_catalog.format('public.%I', v_table),
              attribute.attname,
              'INSERT'
            )
            or has_column_privilege(
              v_role,
              pg_catalog.format('public.%I', v_table),
              attribute.attname,
              'UPDATE'
            )
          )
      ) then
        raise exception '% must not retain column-level INSERT/UPDATE on public.%', v_role, v_table;
      end if;
    end loop;

    foreach v_privilege in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if not has_table_privilege(
        'service_role',
        pg_catalog.format('public.%I', v_table),
        v_privilege
      ) then
        raise exception 'service_role must retain % on public.%', v_privilege, v_table;
      end if;
    end loop;
  end loop;

  if exists (
    select 1
    from pg_catalog.pg_default_acl as defaults
    cross join lateral aclexplode(defaults.defaclacl) as acl
    where defaults.defaclrole = 'postgres'::regrole
      and defaults.defaclnamespace = 'public'::regnamespace
      and defaults.defaclobjtype = 'r'
      and acl.grantee in (
        'anon'::regrole,
        'authenticated'::regrole,
        0
      )
      and acl.privilege_type in ('INSERT', 'UPDATE', 'DELETE')
  ) then
    raise exception 'postgres public table defaults must not grant client DML';
  end if;
end;
$client_dml_privilege_check$;

notify pgrst, 'reload schema';

commit;
