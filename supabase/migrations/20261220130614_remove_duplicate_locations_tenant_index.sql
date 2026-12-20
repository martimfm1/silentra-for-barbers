begin;

-- Keep locations_tenant_id_uidx: it is the referenced unique index for the
-- composite tenant/location foreign keys. This older index has the same
-- definition but backs no constraint and is redundant.
drop index if exists public.locations_parent_barbershop_id_id_uidx;

commit;
