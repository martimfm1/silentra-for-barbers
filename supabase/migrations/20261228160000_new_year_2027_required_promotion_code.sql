-- Every New Year campaign entitlement must originate from the required NEW2027 code.
-- The atomic payment-confirmation procedure already rechecks first-time eligibility;
-- this constraint prevents malformed campaign requests from bypassing the code.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'subscription_requests_new_year_2027_requires_code'
      and conrelid = 'public.subscription_requests'::regclass
  ) then
    alter table public.subscription_requests
      add constraint subscription_requests_new_year_2027_requires_code
      check (
        campaign_id is null
        or (
          campaign_id = 'new-year-2027-pro'
          and upper(btrim(coalesce(promotion_code, ''))) = 'NEW2027'
        )
      );
  end if;
end;
$$;

comment on constraint subscription_requests_new_year_2027_requires_code
  on public.subscription_requests is
  'New Year 2027 manual campaign requests must include the NEW2027 promotion code.';


-- A paid plan assigned manually by a platform admin also means the tenant is
-- not a first-time customer. Recheck this at payment confirmation time.
create or replace function public.guard_new_year_2027_first_cycle_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.campaign_id = 'new-year-2027-pro'
     and new.campaign_cycle = 1
     and new.status = 'PAID'
     and old.status <> 'PAID'
     and exists (
       select 1
       from public.barbershop_plan_assignments as assignment
       where assignment.barbershop_id = new.barbershop_id
         and assignment.plan <> 'free'
         and (assignment.expires_at is null or assignment.expires_at > pg_catalog.now())
     ) then
    raise exception using errcode = 'P0001', message = 'NEW_YEAR_CAMPAIGN_NOT_ELIGIBLE';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_new_year_2027_first_cycle_assignment
  on public.subscription_requests;
create trigger trg_guard_new_year_2027_first_cycle_assignment
before update of status on public.subscription_requests
for each row
execute function public.guard_new_year_2027_first_cycle_assignment();

revoke all on function public.guard_new_year_2027_first_cycle_assignment()
  from public, anon, authenticated;

-- Pre-activate the campaign in the admin setting when this migration is deployed.
-- Keep an existing explicit admin choice (including a deliberate disable).
insert into public.platform_settings (key, value, updated_at)
values ('new_year_2027_campaign', 'enabled', pg_catalog.now())
on conflict (key) do nothing;
