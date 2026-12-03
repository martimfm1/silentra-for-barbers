begin;

-- Keep public reads for profile images, but remove every client-side write path.
-- Uploads now pass through the authenticated Node route, which validates and
-- re-encodes the actual image bytes before using the service role.
drop policy if exists "Permitir leitura publica no bucket avatar" on storage.objects;
drop policy if exists "Permitir leitura publica no bucket banner" on storage.objects;
drop policy if exists "Permitir update no bucket avatar" on storage.objects;
drop policy if exists "Permitir update no bucket banner" on storage.objects;
drop policy if exists "Permitir upload no bucket avatar" on storage.objects;
drop policy if exists "Permitir upload no bucket banner" on storage.objects;
drop policy if exists "Public can read barbershop media" on storage.objects;
drop policy if exists "Barbershop owners and admins can upload own media" on storage.objects;
drop policy if exists "Barbershop owners and admins can update own media" on storage.objects;

create policy "Public can read barbershop media"
on storage.objects
for select
to public
using (bucket_id in ('avatar', 'banner'));

revoke insert, update, delete on table storage.objects from anon, authenticated;

-- Enforce the same module permissions at the database boundary as the
-- dashboard/API. These RESTRICTIVE policies combine with existing tenant
-- policies using AND, so a permissive tenant policy cannot bypass them.
do $permission_guards$
declare
  target record;
  operation text;
  policy_name text;
  permission_expression text;
begin
  for target in
    select * from (values
      ('services', array['services']::text[]),
      ('professionals', array['team', 'manage_professionals', 'team_management', 'manage_team', 'professionals']::text[]),
      ('schedule_blocks', array['agenda', 'appointments']::text[]),
      ('marketing_campaigns', array['marketing']::text[]),
      ('client_plans', array['clients']::text[]),
      ('client_plan_payments', array['clients']::text[]),
      ('client_notes', array['clients']::text[])
    ) as guarded(table_name, permission_keys)
  loop
    foreach operation in array array['INSERT', 'UPDATE', 'DELETE'] loop
      policy_name := 'member_permission_guard_' || lower(operation);
      execute format(
        'drop policy if exists %I on public.%I',
        policy_name,
        target.table_name
      );

      permission_expression := format(
        'private.has_barbershop_permission(barbershop_id, %L::text[])',
        target.permission_keys::text
      );

      if operation = 'INSERT' then
        execute format(
          'create policy %I on public.%I as restrictive for insert to authenticated with check (%s)',
          policy_name,
          target.table_name,
          permission_expression
        );
      elsif operation = 'UPDATE' then
        execute format(
          'create policy %I on public.%I as restrictive for update to authenticated using (%s) with check (%s)',
          policy_name,
          target.table_name,
          permission_expression,
          permission_expression
        );
      else
        execute format(
          'create policy %I on public.%I as restrictive for delete to authenticated using (%s)',
          policy_name,
          target.table_name,
          permission_expression
        );
      end if;
    end loop;
  end loop;
end;
$permission_guards$;

commit;
