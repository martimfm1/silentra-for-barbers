begin;

-- Keep RLS enabled, but remove anonymous write grants that had no valid
-- anonymous write path. Public shop discovery remains read-only.
revoke insert, update, delete on table
  public.loyalty_accounts,
  public.loyalty_redemptions,
  public.loyalty_settings,
  public.marketing_campaigns,
  public.schedule_blocks,
  public.shops
from anon;

-- Replace overlapping users UPDATE policies with one explicit self-or-
-- authorized-client policy. The separate MFA restrictive policy is preserved.
drop policy if exists users_update_clients_by_location on public.users;
drop policy if exists users_update_self on public.users;

create policy users_update_self_or_authorized_clients
on public.users
for update
to authenticated
using (
  id = (select auth.uid())
  or (
    role = 'client'
    and private.client_has_location_permission(
      id,
      barbershop_id,
      array['clients.manage']::text[]
    )
  )
)
with check (
  id = (select auth.uid())
  or (
    role = 'client'
    and private.client_has_location_permission(
      id,
      barbershop_id,
      array['clients.manage']::text[]
    )
  )
);

-- Fail closed if anonymous DML privileges remain on any target table.
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'loyalty_accounts',
    'loyalty_redemptions',
    'loyalty_settings',
    'marketing_campaigns',
    'schedule_blocks',
    'shops'
  ]
  loop
    if has_table_privilege('anon', format('public.%I', v_table), 'INSERT')
      or has_table_privilege('anon', format('public.%I', v_table), 'UPDATE')
      or has_table_privilege('anon', format('public.%I', v_table), 'DELETE')
    then
      raise exception 'Anonymous DML privilege remains on public.%', v_table;
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';

commit;
