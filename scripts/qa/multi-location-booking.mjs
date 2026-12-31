import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const [
  migration,
  locationAuthorization,
  locationsApi,
  locationDirectoryRls,
  assignmentReadMigration,
  securityMigration,
  singleLocationMembershipMigration,
  bookingMembershipHardeningMigration,
  timeZone,
  minimumNotice,
  createBooking,
  availability,
  drawer,
  bookingTypes,
  publicProfile,
  hostedSite,
  locationApi,
  legacyLocationsApi,
  staffReschedule,
  customerPortalReschedule,
  publicIntegrationEmbed,
  publicIntegrationLoader,
  proxy,
  manualBookingForm,
  manualBookingDialog,
  manualBookingHook,
  manualBookingService,
  manualAvailabilityApi,
  manualAppointmentApi,
  agendaPageForManualBooking,
] = await Promise.all([
  read(
    '../../supabase/migrations/20261206203000_enterprise_location_booking_foundation.sql',
  ),
  read('../../services/modules/location-authorization.ts'),
  read('../../app/api/enterprise/locations/route.ts'),
  read(
    '../../supabase/migrations/20261212150000_scope_location_directory_rls.sql',
  ),
  read(
    '../../supabase/migrations/20261211143000_scope_location_assignment_reads.sql',
  ),
  read(
    '../../supabase/migrations/20261211150000_allow_agenda_scoped_catalog_reads.sql',
  ),
  read(
    '../../supabase/migrations/20261211160000_seed_single_location_staff_memberships.sql',
  ),
  read(
    '../../supabase/migrations/20261211173000_harden_location_booking_membership_atomicity.sql',
  ),
  read('../../lib/bookings/time-zone.ts'),
  read('../../lib/bookings/minimum-notice.ts'),
  read('../../app/api/bookings/route.ts'),
  read('../../app/api/shops/[id]/booking-data/route.ts'),
  read('../../app/barbershops/components/booking-drawer-canonical.tsx'),
  read('../../types/marketplace/booking.ts'),
  read('../../app/barbershops/[slug]/page.tsx'),
  read('../../app/site/[slug]/page.tsx'),
  read('../../app/api/enterprise/locations/route.ts'),
  read('../../app/api/barbershops/[barbershopId]/locations/route.ts'),
  read('../../app/api/appointments/[appointmentId]/reschedule/route.ts'),
  read('../../app/api/customer-portal/appointments/[appointmentId]/route.ts'),
  read('../../app/embed/booking/[publicKey]/route.ts'),
  read('../../public/embed/v1.js'),
  read('../../middleware.ts'),
  read('../../app/dashboard/_components/cards/BookingFormCard.tsx'),
  read('../../app/dashboard/_components/DashboardCreateBookingDialog.tsx'),
  read('../../app/state/_hooks/dashboard/useAppointments.ts'),
  read('../../app/dashboard/_services/appointments.service.ts'),
  read(
    '../../app/api/barbershops/[barbershopId]/booking-availability/route.ts',
  ),
  read('../../app/api/appointments/route.ts'),
  read('../../app/dashboard/agenda/page.tsx'),
]);

// Server authorization must ignore revoked location memberships and scope all
// location administration to the caller's assigned locations.
assert.match(
  locationAuthorization,
  /\.eq\('barbershop_id', barbershopId\)[\s\S]*?\.eq\('user_id', userId\)[\s\S]*?\.eq\('active', true\)/,
);
assert.match(locationsApi, /resolveLocationAccessScope/);
assert.match(locationsApi, /scope\.historicalLocationIds/);
assert.match(locationsApi, /canAccessLocation\(scope, locationId\)/);
assert.match(locationsApi, /Only the organization owner can create locations/);
assert.match(
  locationsApi,
  /Only the organization owner can archive locations or change the default location/,
);

// The legacy barbershops location endpoint is still part of the public API
// surface and must enforce the same assigned-location scope.
assert.match(legacyLocationsApi, /resolveLocationAccessScope/);
assert.match(legacyLocationsApi, /canAccessLocation\(scope, id\)/);
assert.match(
  legacyLocationsApi,
  /Apenas o proprietário pode criar localizações/,
);
assert.match(
  legacyLocationsApi,
  /Apenas o proprietário pode arquivar localizações ou alterar a unidade predefinida/,
);
assert.match(
  legacyLocationsApi,
  /Apenas o proprietário pode arquivar localizações/,
);

// Staff appointment mutations must not use organization-wide agenda grants
// as a substitute for access to the appointment's assigned location.
assert.match(staffReschedule, /resolveLocationAccessScope/);
assert.match(
  staffReschedule,
  /canAccessLocation\(locationScope, appointment\.location_id \?\? null\)/,
);
assert.match(
  staffReschedule,
  /!canAccessLocation\(locationScope, appointment\.location_id \?\? null\)/,
);
assert.match(
  staffReschedule,
  /!canAccessLocation\(locationScope, nextLocationId \?\? null\)/,
);

assert.ok(locationDirectoryRls.includes('create policy locations_staff_read'));
assert.ok(locationDirectoryRls.includes('private.has_location_permission('));
assert.ok(
  locationDirectoryRls.includes('create policy location_members_staff_read'),
);
assert.ok(!locationDirectoryRls.includes('private.has_barbershop_permission'));

// Schema, constraints, RPCs, triggers and tenant-scoped database invariants.
assert.match(migration, /add column if not exists location_id uuid/i);
assert.match(
  migration,
  /create table if not exists public\.professional_locations/i,
);
assert.match(
  migration,
  /create table if not exists public\.location_services/i,
);
assert.match(
  migration,
  /create table if not exists public\.location_member_permissions/i,
);
assert.match(migration, /appointments_location_tenant_fkey/i);
assert.match(migration, /schedule_blocks_location_tenant_fkey/i);
assert.match(
  migration,
  /create or replace function public\.create_location_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.update_location_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.create_booking_for_location_atomic/i,
);
assert.match(
  migration,
  /create or replace function private\.has_location_permission/i,
);
assert.match(
  migration,
  /create or replace function private\.backfill_legacy_schedule_to_default_location/i,
);
assert.match(migration, /locations_one_active_default_per_tenant_uidx/i);
assert.match(migration, /hashtextextended\(p_parent_barbershop_id::text, 0\)/i);
assert.match(migration, /hashtextextended\(new\.barbershop_id::text, 0\)/i);
assert.match(migration, /BOOKING_LOCATION_REQUIRED/);
assert.match(migration, /LAST_ACTIVE_LOCATION_REQUIRED/);
assert.match(migration, /create policy appointments_location_read/i);
assert.match(migration, /create policy schedule_blocks_location_read/i);
assert.match(migration, /create policy professionals_location_read/i);
assert.match(migration, /create policy services_public_booking_read/i);

assert.match(
  assignmentReadMigration,
  /create policy professional_locations_member_read/i,
);
assert.match(
  assignmentReadMigration,
  /create policy location_services_member_read/i,
);
assert.match(assignmentReadMigration, /private\.has_location_permission/i);
assert.match(
  assignmentReadMigration,
  /grant select on table[\s\S]*professional_locations[\s\S]*location_services[\s\S]*to authenticated/i,
);
assert.match(
  assignmentReadMigration,
  /revoke insert, update, delete, truncate, references, trigger/i,
);

// Catalog SELECT policies stay strict. Appointment writes use private helpers
// that enforce tenant, location assignment and caller permission checks.
assert.match(securityMigration, /create policy professionals_location_read/i);
assert.match(securityMigration, /create policy services_location_read/i);
assert.match(
  securityMigration,
  /has_barbershop_permission\([\s\S]*?array\['services'\]::text\[\]/i,
);
assert.match(
  securityMigration,
  /has_location_permission\([\s\S]*?array\['services','agenda','appointments'\]::text\[\]/i,
);
assert.doesNotMatch(
  securityMigration,
  /has_barbershop_permission\(\s*barbershop_id,\s*array\['services','agenda','appointments'\]/i,
);
assert.match(
  securityMigration,
  /create or replace function private\.appointment_service_scope_valid/i,
);
assert.match(
  securityMigration,
  /create or replace function private\.appointment_professional_scope_valid/i,
);
assert.match(
  securityMigration,
  /appointments_location_insert[\s\S]*?appointment_service_scope_valid[\s\S]*?appointment_professional_scope_valid/i,
);
assert.match(
  securityMigration,
  /revoke all on function private\.appointment_service_scope_valid\(uuid, uuid, uuid\)[\s\S]*?from public, anon/i,
);
assert.match(
  securityMigration,
  /grant execute on function private\.appointment_service_scope_valid\(uuid, uuid, uuid\)[\s\S]*?to authenticated, service_role/i,
);
assert.match(
  securityMigration,
  /revoke all on function public\.create_location_atomic\(uuid, jsonb\)[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  securityMigration,
  /grant execute on function public\.create_location_atomic\(uuid, jsonb\)[\s\S]*?to service_role/i,
);
assert.match(
  securityMigration,
  /revoke all on function public\.update_location_atomic\(uuid, uuid, jsonb\)[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  securityMigration,
  /grant execute on function public\.update_location_atomic\(uuid, uuid, jsonb\)[\s\S]*?to service_role/i,
);
assert.match(
  migration,
  /revoke all on function public\.create_booking_for_location_atomic[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant execute on function public\.create_booking_for_location_atomic[\s\S]*?to service_role/i,
);

// Staff added after a tenant's sole default location inherit that location;
// multi-location tenants still require explicit assignment.
assert.match(
  singleLocationMembershipMigration,
  /create or replace function private\.seed_user_location_memberships/i,
);
assert.match(
  singleLocationMembershipMigration,
  /create trigger users_seed_location_memberships[\s\S]*after insert or update of barbershop_id, role/i,
);
assert.match(
  singleLocationMembershipMigration,
  /v_active_location_count = 1 and location\.is_default = true/i,
);
assert.match(
  singleLocationMembershipMigration,
  /create or replace function private\.seed_location_owner_memberships/i,
);
assert.match(
  singleLocationMembershipMigration,
  /revoke all on function private\.seed_user_location_memberships\(\)[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  singleLocationMembershipMigration,
  /revoke all on function private\.seed_location_owner_memberships\(\)[\s\S]*?from public, anon, authenticated/i,
);

// Location booking must take the same tenant lock before reading timezone or
// schedule state. Tenant transfers clear memberships and permission grants
// left behind in the previous organization.
const earlyLocationLock = bookingMembershipHardeningMigration.indexOf(
  'perform pg_catalog.pg_advisory_xact_lock',
);
const locationTimezoneRead = bookingMembershipHardeningMigration.indexOf(
  'select location.timezone',
);
assert.ok(
  earlyLocationLock >= 0 && locationTimezoneRead > earlyLocationLock,
  'Location booking must acquire the tenant transaction lock before reading location timezone',
);
assert.match(
  bookingMembershipHardeningMigration,
  /membership\.barbershop_id is distinct from new\.barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /local_permissions\.barbershop_id is distinct from new\.barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /delete from public\.location_members/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /delete from public\.location_member_permissions/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /create trigger users_cleanup_location_memberships_before_transfer[\s\S]*?before update of barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /old\.barbershop_id is distinct from new\.barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /delete from public\.location_members as membership[\s\S]*?membership\.barbershop_id = old\.barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /delete from public\.location_member_permissions as local_permissions[\s\S]*?local_permissions\.barbershop_id = old\.barbershop_id/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /create trigger locations_validate_weekly_schedule[\s\S]*?before insert or update of weekly_schedule/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /not public\.is_valid_weekly_schedule\(new\.weekly_schedule\)/i,
);
assert.match(
  bookingMembershipHardeningMigration,
  /revoke all on function private\.seed_user_location_memberships\(\)[\s\S]*?from public, anon, authenticated/i,
);

// IANA timezone and DST-safe conversion contract.
assert.match(timeZone, /export function isValidTimeZone/);
assert.match(timeZone, /export function toZonedDateTimeUtc/);
assert.match(timeZone, /export function getZonedDayRange/);
assert.match(timeZone, /export function getZonedWeekday/);
assert.match(timeZone, /export function getZonedNow/);
assert.match(minimumNotice, /toZonedDateTimeUtc/);
assert.doesNotMatch(minimumNotice, /LISBON_DATETIME_FORMATTER/);

// Public booking and availability carry location context end to end.
assert.match(createBooking, /locationId\?: unknown/);
assert.match(createBooking, /BOOKING_LOCATION_REQUIRED/);
assert.match(createBooking, /create_multi_service_booking_with_quantities_atomic/);
assert.match(
  createBooking,
  /create_multi_service_booking_for_integration_with_quantities_atomic/,
);
assert.match(createBooking, /professional_locations/);
assert.match(createBooking, /location_services/);
assert.match(createBooking, /toZonedDateTimeUtc/);
assert.match(availability, /requestedLocationId/);
assert.match(availability, /selectedLocation\.public_visibility === false/);
assert.match(availability, /getZonedDayRange/);
assert.match(availability, /getLocalDayIntersection/);
assert.match(availability, /buildBlockedIntervalsForDate/);
assert.match(availability, /location_services/);
assert.match(availability, /professional_locations/);
assert.doesNotMatch(availability, /getLisbonDayRange/);

// UI selection, direct URLs, hosted sites and embed.
assert.match(bookingTypes, /export interface BookingLocation/);
assert.match(bookingTypes, /preselectedLocationId\?/);
assert.match(bookingTypes, /requiresLocationSelection\?/);
assert.match(drawer, /const \[selectedLocationId, setSelectedLocationId\]/);
assert.match(drawer, /locationId/);
assert.match(drawer, /setSelectedLocationId/);
assert.match(drawer, /previousPreselectedLocationIdRef/);
assert.match(drawer, /waitlistAnyProfessional/);
assert.match(publicProfile, /query\.location/);
assert.match(publicProfile, /preselectedLocationId/);
assert.match(hostedSite, /from\('locations'\)/);
assert.match(publicProfile, /embedMode/);
assert.match(publicProfile, /public_visibility/);
assert.ok(publicProfile.includes('query.integration'));
assert.ok(publicProfile.includes('const embedMode = Boolean(integrationKey)'));
assert.match(drawer, /integrationKey/);
assert.match(publicIntegrationEmbed, /booking_integrations/);
assert.match(publicIntegrationEmbed, /consume_public_rate_limit/);
assert.ok(publicIntegrationEmbed.includes('frame-ancestors ${frameAncestors}'));
assert.ok(
  publicIntegrationEmbed.includes(
    'event.source !== bookingFrame.contentWindow',
  ),
);
assert.ok(
  publicIntegrationEmbed.includes('event.origin !== window.location.origin'),
);
assert.ok(publicIntegrationEmbed.includes('allowedOrigins.forEach'));
assert.match(publicIntegrationLoader, /data-integration/);
assert.ok(publicIntegrationLoader.includes("'/embed/booking/'"));
assert.ok(
  publicIntegrationLoader.includes('event.source !== frame.contentWindow'),
);
assert.ok(publicIntegrationLoader.includes('silentra:booking-completed'));
assert.doesNotMatch(proxy, /isEmbeddableBookingPage/);
assert.match(
  proxy,
  /Public booking pages may be framed only by the same-origin embed wrapper/,
);
assert.match(
  proxy,
  /External websites must use \/embed\/booking\/\{publicKey\}/,
);
assert.ok(proxy.includes("frame-ancestors 'self'"));

// All location mutation routes use atomic RPCs; rescheduling remains
// location-aware and validates service/professional assignments server-side.
assert.match(locationApi, /create_location_atomic/);
assert.match(legacyLocationsApi, /create_location_atomic/);
assert.match(legacyLocationsApi, /update_location_atomic/);
assert.doesNotMatch(legacyLocationsApi, /\.delete\(\)/);
assert.match(legacyLocationsApi, /active: false/);
assert.match(staffReschedule, /getZonedDayRange/);
assert.match(staffReschedule, /toZonedDateTimeUtc/);
assert.match(staffReschedule, /location_services/);
assert.match(staffReschedule, /professional_locations/);
assert.match(customerPortalReschedule, /getZonedDayRange/);
assert.match(customerPortalReschedule, /toZonedDateTimeUtc/);
assert.match(customerPortalReschedule, /location_services/);
assert.match(customerPortalReschedule, /professional_locations/);

// Multi-location staff transfers: the new database RPC shares the tenant lock,
// locks the source row, revalidates target assignments and writes audit metadata
// in the same transaction. The API must authorize both locations before calling it.
const [
  atomicRescheduleMigration,
  appointmentActivityApi,
  appointmentDetailDialog,
  appointmentNotifications,
  appointmentsDashboardService,
  scheduleBlocksService,
  scheduleBlockForm,
  agendaPage,
  agendaCalendar,
] = await Promise.all([
  read(
    '../../supabase/migrations/20261212185000_atomic_location_appointment_rescheduling.sql',
  ),
  read('../../app/api/appointments/[appointmentId]/activity/route.ts'),
  read('../../components/dashboard/appointment-detail-dialog.tsx'),
  read('../../lib/email/appointment-change-notifications.ts'),
  read('../../app/dashboard/_services/appointments.service.ts'),
  read('../../app/dashboard/_services/schedule-blocks.service.ts'),
  read('../../app/dashboard/_components/cards/BlockFormCard.tsx'),
  read('../../app/dashboard/agenda/page.tsx'),
  read('../../app/dashboard/agenda/agenda-calendar-view.tsx'),
]);

assert.match(atomicRescheduleMigration, /pg_advisory_xact_lock/);
assert.match(atomicRescheduleMigration, /for update/i);
assert.match(atomicRescheduleMigration, /professional_locations/);
assert.match(atomicRescheduleMigration, /location_services/);
assert.match(atomicRescheduleMigration, /buffer_minutes/);
assert.match(atomicRescheduleMigration, /insert into public\.audit_logs/);
assert.match(atomicRescheduleMigration, /previousTimeZone/);
assert.match(
  atomicRescheduleMigration,
  /grant execute on function public\.reschedule_appointment_for_location_atomic[\s\S]*?to service_role/i,
);
assert.match(
  atomicRescheduleMigration,
  /revoke all on function public\.reschedule_appointment_for_location_atomic[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  atomicRescheduleMigration,
  /block\.location_id is null or block\.location_id = new\.location_id/,
);
assert.match(
  atomicRescheduleMigration,
  /new\.location_id is null or appointment\.location_id = new\.location_id/,
);
assert.match(
  atomicRescheduleMigration,
  /SCHEDULE_BLOCK_PROFESSIONAL_NOT_ASSIGNED/,
);

assert.match(staffReschedule, /reschedule_appointment_for_location_atomic/);
assert.match(staffReschedule, /resolveLocationAccessScope/);
assert.match(
  staffReschedule,
  /canAccessLocation\(locationScope, nextLocationId/,
);
assert.match(staffReschedule, /location_services/);
assert.match(staffReschedule, /professional_locations/);
assert.match(staffReschedule, /reason\.length < 3/);
assert.match(staffReschedule, /targetLocation\?\.timezone/);
assert.match(staffReschedule, /recordAppointmentNotificationDelivery/);
assert.match(
  appointmentActivityApi,
  /canAccessLocation\(locationScope, appointment\.location_id/,
);

assert.match(
  appointmentsDashboardService,
  /locations\(id,name,address,timezone\)/,
);
assert.match(scheduleBlocksService, /location_id: payload\.location_id/);
assert.match(scheduleBlockForm, /blockFormData\.location_id/);
assert.match(agendaPage, /locationFilterId/);
assert.match(agendaPage, /locationConfig=/);
assert.match(agendaCalendar, /block\.location_id === locationFilterId/);
assert.match(agendaCalendar, /appointment\.locations\?\.timezone/);
assert.match(appointmentDetailDialog, /editLocationId/);
assert.match(appointmentDetailDialog, /toZonedDateTimeUtc/);
assert.match(appointmentDetailDialog, /editReason/);
assert.match(appointmentNotifications, /locationAddress/);
assert.match(appointmentNotifications, /previousTimeZone/);

// Manual staff bookings carry the selected branch from both dashboard entry
// points through local-time availability, timezone-aware conversion and the
// server-side atomic location RPC. A missing branch cannot fall back to a
// tenant-wide catalogue when the organization has locations.
assert.match(manualBookingForm, /requiresLocation/);
assert.match(manualBookingForm, /formData\.location_id/);
assert.match(
  manualBookingForm,
  /const requiresLocation = locations\.length > 0/,
);
assert.match(
  manualBookingForm,
  /locationId: selectedLocation\?\.id \|\| formData\.location_id/,
);
assert.match(
  manualBookingForm,
  /getZonedNow\(nextLocation\?\.timezone \|\| 'Europe\/Lisbon'\)/,
);
assert.match(
  manualBookingForm,
  /Choose a location before selecting a service and barber/,
);
assert.match(manualBookingDialog, /fetch\('\/api\/enterprise\/locations'/);
assert.match(manualBookingDialog, /locations=\{locations\}/);
assert.match(manualBookingDialog, /locationId: formData\.location_id/);
assert.match(
  manualBookingHook,
  /const \{[\s\S]*?locationId,[\s\S]*?timeZone,[\s\S]*?\} = bookingFormData/,
);
assert.match(
  manualBookingHook,
  /toZonedDateTimeUtc\(bookingDate, time, timeZone\)/,
);
assert.match(manualBookingHook, /local_date: bookingDate/);
assert.match(manualBookingHook, /time_zone: timeZone/);
assert.match(manualBookingService, /createLocationBookings/);
assert.match(
  manualBookingService,
  /Uma série recorrente não pode misturar marcações com e sem localização/,
);
assert.match(manualAvailabilityApi, /getZonedDayRange/);
assert.match(manualAvailabilityApi, /professional_locations/);
assert.match(manualAvailabilityApi, /location_services/);
assert.match(manualAppointmentApi, /create_booking_series_for_location_atomic/);
assert.match(
  manualAppointmentApi,
  /canAccessLocation\(locationScope, locationId\)/,
);
assert.match(manualAppointmentApi, /isValidTimeZone\(location\.timezone\)/);
assert.match(manualAppointmentApi, /p_location_id: locationId/);
assert.match(
  manualAppointmentApi,
  /p_recurrence_series_id: recurrenceSeriesId/,
);
assert.match(
  manualAppointmentApi,
  /from\('locations'\)[\s\S]*?\.eq\('active', true\)/,
);
assert.match(manualAvailabilityApi, /getZonedWeekday/);
assert.match(manualAvailabilityApi, /toZonedDateTimeUtc/);
assert.match(manualAvailabilityApi, /locationResult\.data\.timezone/);
assert.match(
  manualAvailabilityApi,
  /from\('locations'\)[\s\S]*?\.eq\('active', true\)/,
);

assert.match(agendaPageForManualBooking, /location_id: locations\.find/);

// Inspect the complete atomic RPC bodies, not just their declarations.
const createLocationStart = migration.indexOf(
  'create or replace function public.create_location_atomic',
);
const createLocationRpc = migration.slice(
  createLocationStart,
  migration.indexOf('alter table public.schedule_blocks', createLocationStart),
);
const updateLocationStart = migration.indexOf(
  'create or replace function public.update_location_atomic',
);
const updateLocationRpc = migration.slice(
  updateLocationStart,
  migration.indexOf(
    'create or replace function public.create_booking_for_location_atomic',
    updateLocationStart,
  ),
);
assert.ok(createLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(createLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('for update'));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));
assert.equal(
  (
    migration.match(
      /create or replace function public\.create_location_atomic/g,
    ) ?? []
  ).length,
  1,
);
assert.equal(
  (
    migration.match(
      /create or replace function public\.update_location_atomic/g,
    ) ?? []
  ).length,
  1,
);
assert.equal(
  (
    migration.match(
      /create or replace function public\.create_booking_for_location_atomic/g,
    ) ?? []
  ).length,
  1,
);

console.log(
  '[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI, rescheduling and location lifecycle contracts passed.',
);
