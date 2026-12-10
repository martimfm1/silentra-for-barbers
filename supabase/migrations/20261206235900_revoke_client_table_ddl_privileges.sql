begin;

-- Client roles never need table-level DDL capabilities through the Data API.
-- In particular, TRUNCATE bypasses row-level security entirely. Preserve all
-- normal SELECT/INSERT/UPDATE/DELETE grants and all service-role privileges.
revoke truncate, references, trigger
  on all tables in schema public
  from public, anon, authenticated;

-- REFERENCES can also be granted at column level; remove those separately.
do $revoke_client_column_references$
declare
  v_grant record;
begin
  for v_grant in
    select table_schema, table_name, column_name, grantee
    from information_schema.column_privileges
    where table_schema = 'public'
      and privilege_type = 'REFERENCES'
      and grantee in ('anon', 'authenticated')
  loop
    execute format(
      'revoke references (%I) on table %I.%I from %I',
      v_grant.column_name,
      v_grant.table_schema,
      v_grant.table_name,
      v_grant.grantee
    );
  end loop;
end;
$revoke_client_column_references$;

-- Prevent future postgres-owned public tables from inheriting these DDL grants.
-- The Supabase-managed supabase_admin default ACL is separately documented:
-- the normal migrations role is not a member of that role and cannot alter it.
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger
  on tables from public, anon, authenticated;

do $client_table_ddl_privilege_check$
declare
  v_table record;
  v_role text;
  v_column record;
  v_privilege text;
begin
  for v_table in
    select c.oid, n.nspname, c.relname
    from pg_catalog.pg_class as c
    join pg_catalog.pg_namespace as n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
  loop
    foreach v_role in array array['anon', 'authenticated'] loop
      foreach v_privilege in array array['TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
        if has_table_privilege(v_role, v_table.oid, v_privilege) then
          raise exception '% must not retain % on %.%',
            v_role, v_privilege, v_table.nspname, v_table.relname;
        end if;
      end loop;

      for v_column in
        select a.attname
        from pg_catalog.pg_attribute as a
        where a.attrelid = v_table.oid
          and a.attnum > 0
          and not a.attisdropped
      loop
        if has_column_privilege(
          v_role,
          v_table.oid,
          v_column.attname,
          'REFERENCES'
        ) then
          raise exception '% must not retain column REFERENCES on %.%.%',
            v_role, v_table.nspname, v_table.relname, v_column.attname;
        end if;
      end loop;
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
      and acl.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')
  ) then
    raise exception 'postgres public table defaults must not grant client DDL privileges';
  end if;
end;
$client_table_ddl_privilege_check$;

notify pgrst, 'reload schema';

commit;
