import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261208240000_location_booking_availability.sql',
  'utf8',
);
const primaryLocationMigration = readFileSync(
  'supabase/migrations/20261212192000_sync_professional_primary_location.sql',
  'utf8',
);
const locationArchiveMigration = readFileSync(
  'supabase/migrations/20261212193000_fix_location_default_archive_promotion_order.sql',
  'utf8',
);
const bookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
const bookingRoute = readFileSync('app/api/bookings/route.ts', 'utf8');
const waitlistRoute = readFileSync(
  'app/api/shops/[id]/waitlist/route.ts',
  'utf8',
);
const managementRoute = readFileSync(
  'app/api/enterprise/locations/[locationId]/booking-availability/route.ts',
  'utf8',
);
const settingsPage = readFileSync(
  'app/dashboard/settings/locations/page.tsx',
  'utf8',
);
const mainSettingsPage = readFileSync(
  'app/dashboard/settings/settings-page.tsx',
  'utf8',
);
const drawer = readFileSync(
  'app/barbershops/components/booking-drawer-canonical.tsx',
  'utf8',
);
const bookingTypes = readFileSync('types/marketplace/booking.ts', 'utf8');
const bookingE2E = readFileSync(
  'scripts/e2e/booking-tenant-isolation.mjs',
  'utf8',
);

// The active default location and professional primary assignments stay in sync.
assert.match(
  primaryLocationMigration,
  /create or replace function private\.sync_professional_primary_location_assignments/i,
);
assert.match(
  primaryLocationMigration,
  /after insert or update of is_default, active/i,
);
assert.match(primaryLocationMigration, /set is_primary = false/i);
assert.match(primaryLocationMigration, /set is_primary = true/i);
assert.match(primaryLocationMigration, /pg_advisory_xact_lock/i);
const archiveDemotionPosition = locationArchiveMigration.indexOf(
  'set is_default = false, updated_at = pg_catalog.now()',
);
const archivePromotionPosition = locationArchiveMigration.indexOf(
  'set is_default = true, updated_at = pg_catalog.now()',
  archiveDemotionPosition + 1,
);
assert.ok(
  archiveDemotionPosition >= 0 &&
    archivePromotionPosition > archiveDemotionPosition,
  'Archiving a default location must demote it before promoting the replacement.',
);
assert.match(
  locationArchiveMigration.slice(
    archiveDemotionPosition,
    archivePromotionPosition,
  ),
  /where id = p_location_id[\s\S]*?and is_default = true/i,
);

assert.match(bookingE2E, /activeLocationsBeforeFinalArchive/);
assert.match(
  bookingE2E,
  /for \(const location of activeLocationsBeforeFinalArchive \?\? \[\]\)/,
);
assert.match(bookingE2E, /if \(location\.id === lisbonLocation\.id\) continue/);
assert.match(bookingE2E, /remainingActiveLocations/);
assert.match(bookingE2E, /exactly one active location/);
assert.match(bookingE2E, /The last active location must not be archived/);

// Tenant-bound location assignments and historical booking location.
assert.match(
  migration,
  /alter table public\.appointments[\s\S]*?add column if not exists location_id uuid/i,
);
assert.match(
  migration,
  /appointments_location_tenant_fkey[\s\S]*?foreign key \(barbershop_id, location_id\)[\s\S]*?references public\.locations\(parent_barbershop_id, id\)/i,
);
assert.match(
  migration,
  /alter table public\.booking_waitlist[\s\S]*?add column if not exists location_id uuid/i,
);
assert.match(
  migration,
  /booking_waitlist_location_tenant_fkey[\s\S]*?references public\.locations\(parent_barbershop_id, id\)/i,
);
assert.match(
  migration,
  /create table if not exists public\.location_booking_settings/i,
);
assert.match(migration, /restrict_services boolean not null default false/i);
assert.match(
  migration,
  /restrict_professionals boolean not null default false/i,
);
assert.match(
  migration,
  /create table if not exists public\.location_booking_services/i,
);
assert.match(
  migration,
  /create table if not exists public\.location_booking_professionals/i,
);
assert.match(migration, /references public\.services\(barbershop_id, id\)/i);
assert.match(
  migration,
  /references public\.professionals\(barbershop_id, id\)/i,
);
assert.match(
  migration,
  /booking_waitlist_active_duplicate_uidx[\s\S]*?coalesce\(location_id,[\s\S]*?professional_id/i,
);

// Mappings are readable by the server only and mutations are RPC-only.
assert.match(
  migration,
  /alter table public\.location_booking_settings enable row level security/i,
);
assert.match(
  migration,
  /alter table public\.location_booking_services enable row level security/i,
);
assert.match(
  migration,
  /alter table public\.location_booking_professionals enable row level security/i,
);
assert.match(
  migration,
  /revoke all on table public\.location_booking_settings,[\s\S]*?from public, anon, authenticated, service_role/i,
);
assert.match(
  migration,
  /grant select on table public\.location_booking_settings,[\s\S]*?to service_role/i,
);
assert.match(
  migration,
  /create or replace function public\.update_location_booking_availability_atomic/i,
);
assert.match(
  migration,
  /create or replace function public\.create_booking_atomic_for_location/i,
);
assert.match(migration, /v_has_settings := found/i);
assert.match(migration, /if v_has_settings and v_settings\.restrict_services/i);
assert.match(
  migration,
  /if v_has_settings and v_settings\.restrict_professionals/i,
);
assert.match(migration, /BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION/i);
assert.match(migration, /BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION/i);
assert.match(migration, /BOOKING_NO_PROFESSIONALS_AT_LOCATION/i);
assert.match(migration, /public\.create_booking_atomic\(/i);
assert.match(migration, /set location_id = p_location_id/i);
assert.match(
  migration,
  /grant execute on function public\.create_booking_atomic_for_location[\s\S]*?to service_role/i,
);

// Staff management is tenant and location authorized and uses a strict body contract.
assert.match(
  managementRoute,
  /requireModuleContext\('multi_location', 'team', request\)/,
);
assert.match(managementRoute, /resolveLocationAccessScope/);
assert.match(managementRoute, /canAccessLocation\(scope, locationId\)/);
assert.match(
  managementRoute,
  /allowedKeys:[\s\S]*?'restrictServices'[\s\S]*?'restrictProfessionals'[\s\S]*?'serviceIds'[\s\S]*?'professionalIds'/,
);
assert.match(managementRoute, /update_location_booking_availability_atomic/);
assert.match(managementRoute, /private, no-store/);
assert.match(settingsPage, /Booking by location|Marcações por localização/);
assert.match(settingsPage, /restrictServices/);
assert.match(settingsPage, /restrictProfessionals/);
assert.match(settingsPage, /booking-availability/);
assert.match(settingsPage, /serviceIds/);
assert.match(settingsPage, /professionalIds/);
assert.match(mainSettingsPage, /\/dashboard\/settings\/locations/);

// The public catalogue and availability endpoint filter both services and professionals.
assert.match(bookingData, /searchParams\.get\('locationId'\)/);
assert.match(bookingData, /\.from\('locations'\)/);
assert.match(bookingData, /\.eq\('parent_barbershop_id', barbershopId\)/);
assert.match(bookingData, /assignedServiceIds\?\.size === 0/);
assert.match(bookingData, /assignedProfessionalIds\?\.size === 0/);
assert.match(bookingData, /const timeZone = selectedLocation\?\.timezone/);
assert.match(bookingData, /bookingSettings\?\.data\?\.restrict_services/);
assert.match(bookingData, /bookingSettings\?\.data\?\.restrict_professionals/);
assert.match(bookingData, /let assignedServiceIds/);
assert.match(bookingData, /let assignedProfessionalIds/);
assert.match(
  bookingData,
  /selectedLocationId: selectedLocation\?\.id \?\? null/,
);
assert.match(bookingData, /locations:\s*publicLocations\.map/);
assert.match(bookingData, /locations:\s*\(drawerLocations \?\? \[\]\)\.map/);
assert.match(
  bookingData,
  /requestedProfessionalId &&[\s\S]*?professionals\.some/,
);

// New reservations require an explicit location when multiple active locations exist.
// One location is inferred, and shops with no locations retain null/legacy behavior.
assert.match(bookingRoute, /locationId\?: unknown/);
assert.match(bookingRoute, /'locationId'/);
assert.match(bookingRoute, /create_multi_service_booking_with_quantities_atomic/);
assert.match(
  bookingRoute,
  /create_multi_service_booking_for_integration_with_quantities_atomic/,
);
assert.match(bookingRoute, /p_location_id: bookingLocation\?\.id \?\? null/);
assert.match(bookingRoute, /eligibleLocations\.length === 1/);
assert.match(bookingRoute, /publicLocations\.length === 1/);
assert.match(bookingRoute, /publicLocations\.length > 1/);
assert.match(bookingRoute, /BOOKING_LOCATION_REQUIRED/);
assert.match(bookingRoute, /BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION/);
assert.match(bookingRoute, /BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION/);

// Waitlist entries retain location and reject services/professionals not assigned there.
assert.match(waitlistRoute, /locationId\?: unknown/);
assert.match(waitlistRoute, /'locationId'/);
assert.match(waitlistRoute, /locationSettings\?\.restrict_services/);
assert.match(waitlistRoute, /locationSettings\?\.restrict_professionals/);
assert.match(waitlistRoute, /location_id: resolvedLocationId/);
assert.match(
  waitlistRoute,
  /duplicateQuery\.eq\('location_id', resolvedLocationId\)/,
);

// Public drawer requires a location when multiple branches exist and passes it
// through the initial catalogue, day overview, slot request, booking and waitlist.
assert.match(drawer, /const \[locations, setLocations\]/);
assert.match(drawer, /const \[selectedLocationId, setSelectedLocationId\]/);
assert.match(drawer, /bookingQuery\.set\('locationId', selectedLocationId\)/);
assert.match(drawer, /query\.set\('locationId', selectedLocationId\)/);
assert.match(drawer, /slotQuery\.set\('locationId', selectedLocationId\)/);
assert.match(drawer, /locationId: selectedLocationId/);
assert.match(drawer, /locations\.length > 1 && !selectedLocationId/);
assert.match(
  drawer,
  /locations\.length === 0 \|\| Boolean\(selectedLocationId\)/,
);
assert.match(drawer, /Choose a location first/);
assert.match(drawer, /Escolhe primeiro a localização/);
assert.match(drawer, /locations\.length > 1 && !selectedLocationId/);
assert.match(bookingTypes, /export interface MarketplaceBookingLocation/);
assert.match(bookingTypes, /locations\?: MarketplaceBookingLocation\[\]/);
assert.match(bookingTypes, /selectedLocationId\?: string \| null/);

console.log(
  'Enterprise location booking contracts passed: tenant-scoped service/professional assignments, public availability filters, booking location persistence, waitlist location, and legacy compatibility.',
);
