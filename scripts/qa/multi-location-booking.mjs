import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const [
  migration,
  assignmentReadMigration,
  agendaCatalogMigration,
  locationRpcPrivilegesMigration,
  singleLocationMembershipMigration,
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
  embedSdk,
  embedMigration,
  embedApi,
  embedSettingsUI,
  settingsPage,
  proxy,
] = await Promise.all([
  read('../../supabase/migrations/20261206203000_enterprise_location_booking_foundation.sql'),
  read('../../supabase/migrations/20261211143000_scope_location_assignment_reads.sql'),
  read('../../supabase/migrations/20261211150000_allow_agenda_scoped_catalog_reads.sql'),
  read('../../supabase/migrations/20261211150000_allow_agenda_scoped_catalog_reads.sql'),
  read('../../supabase/migrations/20261211160000_seed_single_location_staff_memberships.sql'),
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
  read('../../public/silentra-booking.js'),
  read('../../supabase/migrations/20261209191000_enterprise_booking_embed_origins.sql'),
  read('../../app/api/enterprise/booking-embed/route.ts'),
  read('../../app/dashboard/settings/booking-embed/booking-embed-settings.tsx'),
  read('../../app/dashboard/settings/settings-page.tsx'),
  read('../../proxy.ts'),
]);

// Schema and database invariants.
assert.match(migration, /add column if not exists location_id uuid/i);
assert.match(migration, /create table if not exists public\.professional_locations/i);
assert.match(migration, /create table if not exists public\.location_services/i);
assert.match(migration, /create table if not exists public\.location_member_permissions/i);
assert.match(migration, /appointments_location_tenant_fkey/i);
assert.match(migration, /schedule_blocks_location_tenant_fkey/i);
assert.match(migration, /create or replace function public\.create_location_atomic/i);
assert.match(migration, /create or replace function public\.update_location_atomic/i);
assert.match(migration, /create or replace function public\.create_booking_for_location_atomic/i);
assert.match(migration, /create or replace function private\.has_location_permission/i);
assert.match(migration, /create or replace function private\.backfill_legacy_schedule_to_default_location/i);
assert.match(migration, /locations_one_active_default_per_tenant_uidx/i);
assert.match(migration, /hashtextextended\(p_parent_barbershop_id::text, 0\)/i);
assert.match(migration, /hashtextextended\(new\.barbershop_id::text, 0\)/i);
assert.match(migration, /BOOKING_LOCATION_REQUIRED/);
assert.match(migration, /LAST_ACTIVE_LOCATION_REQUIRED/);
assert.match(migration, /create policy appointments_location_read/i);
assert.match(migration, /create policy schedule_blocks_location_read/i);
assert.match(migration, /create policy professionals_location_read/i);
assert.match(migration, /create policy services_public_booking_read/i);
assert.match(assignmentReadMigration, /create policy professional_locations_member_read/i);
assert.match(assignmentReadMigration, /create policy location_services_member_read/i);
assert.match(assignmentReadMigration, /private\.has_location_permission/i);
assert.match(assignmentReadMigration, /grant select on table[\s\S]*professional_locations[\s\S]*location_services[\s\S]*to authenticated/i);
assert.match(assignmentReadMigration, /revoke insert, update, delete, truncate, references, trigger/i);
assert.match(agendaCatalogMigration, /create policy professionals_location_read/i);
assert.match(agendaCatalogMigration, /array\[[\s\S]*?'agenda'[\s\S]*?'appointments'[\s\S]*?\]::text\[\]/i);
assert.match(agendaCatalogMigration, /create policy services_location_read/i);
assert.match(agendaCatalogMigration, /create policy services_location_read[\s\S]*?has_barbershop_permission\([\s\S]*?array\['services'\]::text\[\]/i);
assert.match(agendaCatalogMigration, /create policy services_location_read[\s\S]*?has_location_permission\([\s\S]*?array\['services','agenda','appointments'\]::text\[\]/i);
assert.doesNotMatch(agendaCatalogMigration, /has_barbershop_permission\(\s*barbershop_id,\s*array\['services','agenda','appointments'\]/i);
assert.match(agendaCatalogMigration, /create or replace function private\.appointment_service_scope_valid/i);
assert.match(agendaCatalogMigration, /create or replace function private\.appointment_professional_scope_valid/i);
assert.match(agendaCatalogMigration, /appointments_location_insert[\s\S]*?appointment_service_scope_valid[\s\S]*?appointment_professional_scope_valid/i);
assert.match(agendaCatalogMigration, /revoke all on function private\.appointment_service_scope_valid\(uuid, uuid, uuid\)[\s\S]*?from public, anon/i);
assert.match(agendaCatalogMigration, /grant execute on function private\.appointment_service_scope_valid\(uuid, uuid, uuid\)[\s\S]*?to authenticated, service_role/i);
assert.match(locationRpcPrivilegesMigration, /revoke all on function public\.create_location_atomic\(uuid, jsonb\)[\s\S]*?from public, anon, authenticated/i);
assert.match(locationRpcPrivilegesMigration, /grant execute on function public\.create_location_atomic\(uuid, jsonb\)[\s\S]*?to service_role/i);
assert.match(locationRpcPrivilegesMigration, /revoke all on function public\.update_location_atomic\(uuid, uuid, jsonb\)[\s\S]*?from public, anon, authenticated/i);
assert.match(locationRpcPrivilegesMigration, /grant execute on function public\.update_location_atomic\(uuid, uuid, jsonb\)[\s\S]*?to service_role/i);
assert.match(singleLocationMembershipMigration, /create or replace function private\.seed_user_location_memberships/i);
assert.match(singleLocationMembershipMigration, /create trigger users_seed_location_memberships[\s\S]*after insert or update of barbershop_id, role/i);
assert.match(singleLocationMembershipMigration, /v_active_location_count = 1 and location\.is_default = true/i);
assert.match(singleLocationMembershipMigration, /create or replace function private\.seed_location_owner_memberships/i);
assert.match(singleLocationMembershipMigration, /revoke all on function private\.seed_user_location_memberships\(\)[\s\S]*?from public, anon, authenticated/i);
assert.match(singleLocationMembershipMigration, /revoke all on function private\.seed_location_owner_memberships\(\)[\s\S]*?from public, anon, authenticated/i);
assert.match(migration, /revoke all on function public\.create_booking_for_location_atomic[\s\S]*?from public, anon, authenticated/i);
assert.match(migration, /grant execute on function public\.create_booking_for_location_atomic[\s\S]*?to service_role/i);

// IANA timezone and DST-safe conversion contract.
assert.match(timeZone, /export function isValidTimeZone/);
assert.match(timeZone, /export function toZonedDateTimeUtc/);
assert.match(timeZone, /export function getZonedDayRange/);
assert.match(timeZone, /export function getZonedWeekday/);
assert.match(timeZone, /export function getZonedNow/);
assert.match(minimumNotice, /toZonedDateTimeUtc/);
assert.doesNotMatch(minimumNotice, /LISBON_DATETIME_FORMATTER/);

// Public booking and availability must carry location context end to end.
assert.match(createBooking, /locationId\?: unknown/);
assert.match(createBooking, /BOOKING_LOCATION_REQUIRED/);
assert.match(createBooking, /create_booking_for_location_atomic/);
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

// UI selection, direct URLs, and cache identity.
assert.match(bookingTypes, /export interface BookingLocation/);
assert.match(bookingTypes, /preselectedLocationId\?/);
assert.match(bookingTypes, /requiresLocationSelection\?/);
assert.match(drawer, /const \[selectedLocationId, setSelectedLocationId\]/);
assert.match(drawer, /locationId/);
assert.match(drawer, /setSelectedLocationId/);
assert.match(drawer, /previousPreselectedLocationIdRef/);
assert.match(drawer, /Location-specific waitlists are not available yet/);
assert.match(publicProfile, /query\.location/);
assert.match(publicProfile, /preselectedLocationId/);
assert.match(hostedSite, /from\('locations'\)/);
assert.match(publicProfile, /embedMode/);
assert.match(publicProfile, /public_visibility/);
assert.match(embedSdk, /data-silentra-slug/);
assert.match(embedSdk, /data-silentra-location/);
assert.match(embedSdk, /searchParams\.set\('embed', '1'\)/);
assert.match(embedSdk, /event\.source !== iframe\.contentWindow/);
assert.match(embedSdk, /event\.origin !== base\.origin/);
assert.match(embedSdk, /silentra:booking-completed/);
assert.match(embedMigration, /create table if not exists public\.barbershop_booking_embed_settings/i);
assert.match(embedMigration, /create table if not exists public\.barbershop_booking_embed_settings/i);
assert.match(embedMigration, /create table if not exists public\.barbershop_booking_embed_settings/i);
assert.match(embedApi, /requireModuleContext\('multi_location', 'team'\)/);
assert.match(embedApi, /normalizeAllowedOrigins/);
assert.match(embedApi, /parsed\.protocol !== 'https:'/);
assert.match(publicProfile, /requestHeaders\.get\('referer'\)/);
assert.match(publicProfile, /allowed_origins\.includes\(origin\)/);
assert.match(embedSettingsUI, /api\/enterprise\/booking-embed/);
assert.match(embedSettingsUI, /data-silentra-slug/);
assert.match(embedSettingsUI, /allowedOrigins/);
assert.match(proxy, /BOOKING_EMBED_CSP/);
assert.match(proxy, /frame-ancestors \$\{frameAncestors\}/);
assert.match(proxy, /allowedOrigins\.includes\(refererOrigin\)/);
assert.match(proxy, /request\.nextUrl\.searchParams\.get\('embed'\) === '1'/);
assert.match(settingsPage, /dashboard\/settings\/booking-embed/);
assert.match(hostedSite, /\?location=/);

// Both location-management APIs use transaction-safe create/update paths.
assert.match(locationApi, /create_location_atomic/);
assert.match(legacyLocationsApi, /create_location_atomic/);
assert.match(legacyLocationsApi, /update_location_atomic/);
assert.doesNotMatch(legacyLocationsApi, /\.delete\(\)/);
assert.match(staffReschedule, /getZonedDayRange/);
assert.match(staffReschedule, /toZonedDateTimeUtc/);
assert.match(staffReschedule, /location_services/);
assert.match(staffReschedule, /professional_locations/);
assert.match(customerPortalReschedule, /getZonedDayRange/);
assert.match(customerPortalReschedule, /toZonedDateTimeUtc/);
assert.match(customerPortalReschedule, /location_services/);
assert.match(customerPortalReschedule, /professional_locations/);
assert.match(legacyLocationsApi, /active: false/);

// Guard against incomplete SQL function bodies in the migration.
const createLocationStart = migration.indexOf('create or replace function public.create_location_atomic');
const createLocationRpc = migration.slice(
  createLocationStart,
  migration.indexOf('alter table public.schedule_blocks', createLocationStart),
);
const updateLocationStart = migration.indexOf('create or replace function public.update_location_atomic');
const updateLocationRpc = migration.slice(
  updateLocationStart,
  migration.indexOf('create or replace function public.create_booking_for_location_atomic', updateLocationStart),
);
assert.ok(createLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('for update'));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('for update'));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('for update'));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
"));
assert.ok(createLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('pg_advisory_xact_lock'));
assert.ok(updateLocationRpc.includes('for update'));
assert.ok(createLocationRpc.includes('return v_location;'));
assert.ok(createLocationRpc.includes('$function$;'));
assert.ok(updateLocationRpc.includes("v_slug !~ '^[a-z0-9-]{1,120}$'"));
assert.ok(updateLocationRpc.includes('LAST_ACTIVE_LOCATION_REQUIRED'));
assert.ok(updateLocationRpc.includes('return v_location;'));
assert.ok(updateLocationRpc.includes('$function$;'));

assert.equal((migration.match(/create or replace function public\.create_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.update_location_atomic/g) ?? []).length, 1);
assert.equal((migration.match(/create or replace function public\.create_booking_for_location_atomic/g) ?? []).length, 1);
assert.ok(!migration.includes('commit;\n  then'));

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
