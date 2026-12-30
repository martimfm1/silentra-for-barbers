-- The special-hours setting is read by the authenticated dashboard settings query.
-- Keep this column-level grant narrow; writes remain guarded by the owner/admin RPC.
grant select (allow_special_hour_requests)
on table public.barbershops
to authenticated;
