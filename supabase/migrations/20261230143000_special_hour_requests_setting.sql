begin;

alter table public.barbershops
  add column if not exists allow_special_hour_requests boolean not null default false;

create or replace function public.set_special_hour_requests_enabled(
  p_barbershop_id uuid,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_barbershop_id is null or p_enabled is null then
    raise exception 'invalid special hour request setting';
  end if;

  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.barbershop_id = p_barbershop_id
      and u.role in ('owner', 'admin')
  ) then
    raise exception 'barbershop update not permitted';
  end if;

  update public.barbershops
  set allow_special_hour_requests = p_enabled,
      updated_at = now()
  where id = p_barbershop_id;

  if not found then
    raise exception 'barbershop not found';
  end if;
end;
$$;

revoke all on function public.set_special_hour_requests_enabled(uuid, boolean) from public, anon;
grant execute on function public.set_special_hour_requests_enabled(uuid, boolean) to authenticated;

commit;
