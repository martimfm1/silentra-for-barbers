import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const [
  migration,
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
  embedSdk,
  embedMigration,
  embedApi,
  embedSettingsUI,
  settingsPage,
  proxy,
] = await Promise.all([
  read('../../supabase/migrations/20261206203000_enterprise_location_booking_foundation.sql'),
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
const createLocationRpc = migration.slice(
  migration.indexOf('create or replace function public.create_location_atomic'),
  migration.indexOf('alter table public.schedule_blocks'),
);
const updateLocationStart = migration.indexOf('create or replace function public.update_location_atomic');
const updateLocationRpc = migration.slice(
  updateLocationStart,
  migration.indexOf('create or replace function public.create_booking_for_location_atomic', updateLocationStart),
);
assert.match(createLocationRpc, /v_slug !~ '\^\[a-z0-9-\]\{1,120\}\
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
assert.match(legacyLocationsApi, /active: false/);

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
/);
assert.match(createLocationRpc, /return v_location;[\s\S]*?\$function\$;/);
assert.match(updateLocationRpc, /v_slug !~ '\^\[a-z0-9-\]\{1,120\}\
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
assert.match(legacyLocationsApi, /active: false/);

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
/);
assert.match(updateLocationRpc, /LAST_ACTIVE_LOCATION_REQUIRED/);
assert.match(updateLocationRpc, /return v_location;[\s\S]*?\$function\$;/);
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
assert.match(legacyLocationsApi, /active: false/);

console.log('[MULTI_LOCATION_BOOKING_QA] SQL, RLS, timezone, API, UI and location lifecycle contracts passed.');
