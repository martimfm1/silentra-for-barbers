begin;

-- PostgREST upsert(onConflict: 'user_id') requires an inferable, non-partial
-- unique index. PostgreSQL permits multiple NULLs in a normal unique index,
-- so these indexes retain the intended optional-identity behaviour.
drop index if exists public.growth_attributions_user_uidx;
drop index if exists public.growth_attributions_barbershop_uidx;
drop index if exists public.growth_attributions_anonymous_uidx;

create unique index growth_attributions_user_uidx
  on public.growth_attributions (user_id);
create unique index growth_attributions_barbershop_uidx
  on public.growth_attributions (barbershop_id);
create unique index growth_attributions_anonymous_uidx
  on public.growth_attributions (anonymous_id);

commit;
