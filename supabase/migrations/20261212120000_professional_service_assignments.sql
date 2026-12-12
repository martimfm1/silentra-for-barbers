-- Optional professional-to-service capability assignments.
-- Empty assignment sets preserve legacy behaviour (all active shop services).
begin;

create table if not exists public.professional_service_assignments (
  barbershop_id uuid not null,
  professional_id uuid not null,
  service_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (barbershop_id, professional_id, service_id),
  constraint professional_service_assignments_professional_fkey
    foreign key (barbershop_id, professional_id)
    references public.professionals(barbershop_id, id) on delete cascade,
  constraint professional_service_assignments_service_fkey
    foreign key (barbershop_id, service_id)
    references public.services(barbershop_id, id) on delete cascade
);

create index if not exists professional_service_assignments_service_idx
  on public.professional_service_assignments (barbershop_id, service_id);

alter table public.professional_service_assignments enable row level security;
revoke all on table public.professional_service_assignments
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.professional_service_assignments
  to service_role;

create or replace function public.replace_professional_service_assignments(
  p_barbershop_id uuid,
  p_professional_id uuid,
  p_service_ids uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_count integer := 0;
begin
  if p_barbershop_id is null or p_professional_id is null
    or cardinality(v_ids) > 500 then
    raise exception using errcode = '22023', message = 'Invalid professional service assignment payload';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('professional-service:' || p_barbershop_id::text || ':' || p_professional_id::text, 0)
  );

  perform 1 from public.professionals
  where barbershop_id = p_barbershop_id
    and id = p_professional_id
    and active = true
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'Professional is inactive or belongs to another barbershop';
  end if;

  if cardinality(v_ids) <> (
    select count(distinct service_id) from unnest(v_ids) as selected(service_id)
  ) then
    raise exception using errcode = '22023', message = 'Duplicate service assignments are not allowed';
  end if;

  select count(*) into v_count
  from public.services
  where barbershop_id = p_barbershop_id
    and id = any(v_ids)
    and is_active = true;
  if v_count <> cardinality(v_ids) then
    raise exception using errcode = '22023', message = 'One or more services are inactive or belong to another barbershop';
  end if;

  delete from public.professional_service_assignments
  where barbershop_id = p_barbershop_id
    and professional_id = p_professional_id;

  if cardinality(v_ids) > 0 then
    insert into public.professional_service_assignments (
      barbershop_id, professional_id, service_id
    )
    select p_barbershop_id, p_professional_id, service_id
    from unnest(v_ids) as selected(service_id);
  end if;

  return jsonb_build_object(
    'professionalId', p_professional_id,
    'restricted', cardinality(v_ids) > 0,
    'serviceIds', to_jsonb(v_ids)
  );
end;
$$;

revoke all on function public.replace_professional_service_assignments(uuid, uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.replace_professional_service_assignments(uuid, uuid, uuid[])
  to service_role;

create or replace function public.enforce_professional_service_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status not in ('pending', 'scheduled') or new.professional_id is null
    or new.service_id is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('professional-service:' || new.barbershop_id::text || ':' || new.professional_id::text, 0)
  );

  if exists (
    select 1
    from public.professional_service_assignments assignment
    where assignment.barbershop_id = new.barbershop_id
      and assignment.professional_id = new.professional_id
  ) and not exists (
    select 1
    from public.professional_service_assignments assignment
    where assignment.barbershop_id = new.barbershop_id
      and assignment.professional_id = new.professional_id
      and assignment.service_id = new.service_id
  ) then
    raise exception using
      errcode = '23514',
      message = 'PROFESSIONAL_SERVICE_NOT_ASSIGNED';
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_professional_service_assignment
  on public.appointments;
create trigger appointments_professional_service_assignment
before insert or update of barbershop_id, professional_id, service_id, status
on public.appointments
for each row execute function public.enforce_professional_service_assignment();

revoke all on function public.enforce_professional_service_assignment()
  from public, anon, authenticated;

commit;
