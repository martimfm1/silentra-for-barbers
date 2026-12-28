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
