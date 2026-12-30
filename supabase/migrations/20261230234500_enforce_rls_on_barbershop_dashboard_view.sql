-- The authenticated view must execute with the caller's privileges so the
-- underlying barbershops RLS policies and column grants are enforced as well.
alter view public.barbershop_dashboard_settings set (security_invoker = true);
