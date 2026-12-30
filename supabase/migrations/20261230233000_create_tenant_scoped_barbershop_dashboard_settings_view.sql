-- Authenticated dashboard reads use a narrow tenant-scoped view instead of the
-- base barbershops table. PostgREST requires relation-level SELECT privileges;
-- granting that on the base table would expose private/internal columns.
begin;

create or replace view public.barbershop_dashboard_settings
with (security_barrier = true)
as
select
  b.id,
  b.name,
  b.phone,
  b.address,
  b.opening_time,
  b.closing_time,
  b.closed_days,
  b.allow_online_bookings,
  b.auto_reminders,
  b.time_limit_cancellation_hours,
  b.slug,
  b.whatsapp_status,
  b.updated_at,
  b.lunch_start,
  b.lunch_end,
  b.is_public_in_directory,
  b.avatar_url,
  b.auto_confirm_bookings,
  b.auto_complete_bookings,
  b.default_language,
  b.minimum_booking_notice_minutes,
  b.mbway_enabled,
  b.auto_confirm_manual_bookings,
  b.require_birth_date,
  b.weekly_schedule,
  b.periodic_reports_daily_enabled,
  b.periodic_reports_weekly_enabled,
  b.periodic_reports_monthly_enabled,
  b.auto_reminders_two_hours,
  b.customer_reschedule_limit,
  b.allow_special_hour_requests
from public.barbershops b
where
  exists (
    select 1
    from public.users actor
    where actor.id = (select auth.uid())
      and actor.barbershop_id = b.id
      and actor.role = any (
        array[
          'owner',
          'admin',
          'manager',
          'barber',
          'receptionist',
          'staff',
          'professional'
        ]::text[]
      )
  )
  and (select private.current_session_meets_mfa_assurance());

comment on view public.barbershop_dashboard_settings is
  'Authenticated tenant-scoped allowlist of barbershop settings. Does not expose internal ownership, MB WAY destination, QR, calendar feed version, or billing metadata.';

revoke all on table public.barbershop_dashboard_settings from public, anon, authenticated;
grant select on table public.barbershop_dashboard_settings to authenticated;

commit;
