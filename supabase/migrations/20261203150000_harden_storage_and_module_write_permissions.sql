begin;

-- Replace bucket-wide write access with tenant-bound, authenticated writes.
-- Public reads remain available because these objects are used on public profiles.
drop policy if exists "Permitir leitura publica no bucket avatar" on storage.objects;
drop policy if exists "Permitir leitura publica no bucket banner" on storage.objects;
drop policy if exists "Permitir update no bucket avatar" on storage.objects;
drop policy if exists "Permitir update no bucket banner" on storage.objects;
drop policy if exists "Permitir upload no bucket avatar" on storage.objects;
drop policy if exists "Permitir upload no bucket banner" on storage.objects;

create policy "Public can read barbershop media"
on storage.objects
for select
to public
using (bucket_id in ('avatar', 'banner'));

create policy "Barbershop owners and admins can upload own media"
on storage.objects
for insert
to authenticated
with check (
  bucket_id in ('avatar', 'banner')
  and array_length(storage.foldername(name), 1) = 1
  and (
    (bucket_id = 'avatar' and name = (storage.foldername(name))[1] || '/avatar.webp')
    or (bucket_id = 'banner' and name = (storage.foldername(name))[1] || '/banner.webp')
  )
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (
      select 1
      from public.users as actor
      where actor.id = (select auth.uid())
        and actor.barbershop_id = ((storage.foldername(name))[1])::uuid
        and lower(coalesce(actor.role, '')) in ('owner', 'admin')
    )
    else false
  end
  and private.current_session_meets_mfa_assurance()
);

create policy "Barbershop owners and admins can update own media"
on storage.objects
for update
to authenticated
using (
  bucket_id in ('avatar', 'banner')
  and array_length(storage.foldername(name), 1) = 1
  and (
    (bucket_id = 'avatar' and name = (storage.foldername(name))[1] || '/avatar.webp')
    or (bucket_id = 'banner' and name = (storage.foldername(name))[1] || '/banner.webp')
  )
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (
      select 1
      from public.users as actor
      where actor.id = (select auth.uid())
        and actor.barbershop_id = ((storage.foldername(name))[1])::uuid
        and lower(coalesce(actor.role, '')) in ('owner', 'admin')
    )
    else false
  end
  and private.current_session_meets_mfa_assurance()
)
with check (
  bucket_id in ('avatar', 'banner')
  and array_length(storage.foldername(name), 1) = 1
  and (
    (bucket_id = 'avatar' and name = (storage.foldername(name))[1] || '/avatar.webp')
    or (bucket_id = 'banner' and name = (storage.foldername(name))[1] || '/banner.webp')
  )
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (
      select 1
      from public.users as actor
      where actor.id = (select auth.uid())
        and actor.barbershop_id = ((storage.foldername(name))[1])::uuid
        and lower(coalesce(actor.role, '')) in ('owner', 'admin')
    )
    else false
  end
  and private.current_session_meets_mfa_assurance()
);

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
