begin;

update public.enterprise_roles r
set permissions = r.permissions || jsonb_build_object(
  'appointments', coalesce((r.permissions->>'appointments.read')::boolean,false),
  'clients', coalesce((r.permissions->>'clients.read')::boolean,false),
  'services', coalesce((r.permissions->>'services.manage')::boolean,false),
  'analytics', coalesce((r.permissions->>'reports.read')::boolean,false),
  'inventory', coalesce((r.permissions->>'inventory.manage')::boolean,false),
  'pos', coalesce((r.permissions->>'pos.manage')::boolean,false),
  'commissions', coalesce((r.permissions->>'commissions.manage')::boolean,false),
  'team', coalesce((r.permissions->>'team.manage')::boolean,false)
);

insert into public.enterprise_permission_overrides
  (barbershop_id,user_id,location_id,permission,allowed,created_at,updated_at)
select sp.barbershop_id,sp.user_id,null,sp.permission,sp.allowed,now(),now()
from public.staff_permissions sp
where not exists (
  select 1 from public.enterprise_permission_overrides e
  where e.barbershop_id=sp.barbershop_id and e.user_id=sp.user_id
    and e.location_id is null and e.permission=sp.permission
);

notify pgrst,'reload schema';
commit;
