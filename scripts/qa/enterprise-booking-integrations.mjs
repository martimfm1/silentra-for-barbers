import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration = readFileSync(
  'supabase/migrations/20261212100000_enterprise_booking_integrations.sql',
  'utf8',
);
const idempotencyMigration = readFileSync(
  'supabase/migrations/20261213181000_enterprise_booking_idempotency.sql',
  'utf8',
);
const waitlistIdempotencyMigration = readFileSync(
  'supabase/migrations/20261213190000_enterprise_waitlist_idempotency.sql',
  'utf8',
);
const route = readFileSync(
  'app/api/enterprise/booking-integrations/route.ts',
  'utf8',
);
const embed = readFileSync('app/embed/booking/[publicKey]/route.ts', 'utf8');
const loader = readFileSync('public/embed/v1.js', 'utf8');
const bookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
const bookingCreate = readFileSync('app/api/bookings/route.ts', 'utf8');
const bookingDrawer = readFileSync(
  'app/barbershops/components/booking-drawer-canonical.tsx',
  'utf8',
);
const sessionHelper = readFileSync(
  'lib/bookings/enterprise-integration-session.ts',
  'utf8',
);
const bookingDataRoute = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
const waitlistRoute = readFileSync(
  'app/api/shops/[id]/waitlist/route.ts',
  'utf8',
);
const v1Availability = readFileSync(
  'app/api/v1/booking-integrations/[publicKey]/availability/route.ts',
  'utf8',
);
const v1Bookings = readFileSync(
  'app/api/v1/booking-integrations/[publicKey]/bookings/route.ts',
  'utf8',
);
const v1Waitlist = readFileSync(
  'app/api/v1/booking-integrations/[publicKey]/waitlist/route.ts',
  'utf8',
);
const versionedResponse = readFileSync(
  'lib/bookings/versioned-api-response.ts',
  'utf8',
);
const waitlist = readFileSync('app/api/shops/[id]/waitlist/route.ts', 'utf8');
const proxy = readFileSync('middleware.ts', 'utf8');
const nextConfig = readFileSync('next.config.ts', 'utf8');
const settingsUi = readFileSync(
  'app/dashboard/settings/booking-integrations/page.tsx',
  'utf8',
);
const integrationTestRoute = readFileSync(
  'app/api/enterprise/booking-integrations/test/route.ts',
  'utf8',
);
const settingsPage = readFileSync(
  'app/dashboard/settings/settings-page.tsx',
  'utf8',
);
const publicBookingPage = readFileSync(
  'app/barbershops/[slug]/page.tsx',
  'utf8',
);
const proBookingPage = readFileSync(
  'app/barbershops/[slug]/pro-booking-page.tsx',
  'utf8',
);
assert.match(
  migration,
  /create table if not exists public\.booking_integrations/i,
);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /foreign key \(barbershop_id, shop_id\) references public\.shops\(barbershop_id, id\)/i,
);
assert.match(
  migration,
  /revoke all on table public\.booking_integrations from public, anon, authenticated, service_role/i,
);
assert.match(
  route,
  /requireModuleContext\('multi_location', 'team', request\)/,
);
assert.match(route, /plan !== 'enterprise'/);
assert.equal(
  (route.match(/Organization owner or admin required/g) ?? []).length,
  3,
);
assert.match(route, /normalizeOrigin/);
assert.match(route, /url\.protocol !== 'https:'/);
assert.match(route, /allowedKeys:/);
assert.match(route, /parent_barbershop_id/);
assert.doesNotMatch(route, /NEXT_PUBLIC_SUPABASE|SERVICE_ROLE_KEY/);
assert.ok(embed.includes('frame-ancestors ${frameAncestors}'));
assert.match(embed, /request\.headers\.get\('referer'\)/);
assert.match(embed, /if \(referer\) \{/);
assert.match(embed, /allowedOrigins\.includes\(refererOrigin\)/);
assert.ok(embed.includes("Vary: 'Referer'"));
assert.ok(loader.includes('event.source !== frame.contentWindow'));
assert.ok(loader.includes('event.origin !== base.origin'));
assert.ok(embed.includes('allowedOrigins.forEach'));
assert.ok(embed.includes("script-src 'nonce-${nonce}'"));
assert.match(embed, /consume_public_rate_limit/);
assert.match(embed, /getPublicProfileById/);
assert.match(loader, /data-integration/);
assert.ok(loader.includes('event.source !== frame.contentWindow'));
assert.match(loader, /silentra:booking-completed/);
assert.match(loader, /data-mode/);
assert.match(loader, /silentra:ready/);
assert.match(loader, /silentra:error/);
assert.match(loader, /silentra:resize/);
assert.match(loader, /embed_timeout/);
assert.match(loader, /aria-modal/);
assert.match(embed, /ResizeObserver/);
assert.match(embed, /silentra:ready/);
assert.match(embed, /silentra:resize/);
assert.match(embed, /integration\.appearance/);
assert.match(embed, /frame-ancestors \$\{frameAncestors\}/);
assert.ok(loader.includes("createElement('iframe')"));
assert.match(bookingData, /integrationLocationIds/);
assert.ok(bookingData.includes("eq('shop_id', shopId)"));
assert.match(bookingCreate, /integrationKey/);
assert.match(bookingCreate, /integrationLocationIds/);
assert.match(waitlist, /integrationLocationIds/);
assert.match(waitlist, /integrationKey/);
assert.ok(proxy.includes('/embed/booking/'));
const genericHeaderStart = nextConfig.indexOf("source: '/:path*'");
const genericHeaderEnd = nextConfig.indexOf(
  "source: '/marketplace/track/:path*'",
  genericHeaderStart,
);
assert.ok(genericHeaderStart >= 0 && genericHeaderEnd > genericHeaderStart);
assert.doesNotMatch(
  nextConfig.slice(genericHeaderStart, genericHeaderEnd),
  /Content-Security-Policy/,
  'Generic static headers must not overwrite route-owned dynamic CSP policies.',
);
assert.ok(proxy.includes("frame-ancestors 'self'"));
assert.ok(settingsUi.includes('/api/enterprise/booking-integrations'));
assert.match(settingsUi, /saveAppearance/);
assert.match(settingsUi, /appearanceMode/);
assert.match(settingsUi, /accentColor/);
assert.match(publicBookingPage, /embedAppearance/);
assert.match(publicBookingPage, /embedTheme/);
assert.match(proBookingPage, /prefers-color-scheme/);
assert.match(
  idempotencyMigration,
  /create table if not exists public\.booking_integration_idempotency/i,
);
assert.match(
  idempotencyMigration,
  /create_booking_for_integration_idempotent_atomic/,
);
assert.match(idempotencyMigration, /pg_advisory_xact_lock/i);
assert.match(
  idempotencyMigration,
  /IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST/,
);
assert.match(idempotencyMigration, /'replayed', true/i);
assert.match(idempotencyMigration, /'replayed', false/i);
assert.match(idempotencyMigration, /create_booking_for_location_atomic/);
assert.match(idempotencyMigration, /create_booking_atomic\(/);
assert.match(idempotencyMigration, /booking_integration_events/);
assert.match(idempotencyMigration, /booking\.failed/);
assert.match(bookingCreate, /booking\.failed/);
assert.match(
  idempotencyMigration,
  /revoke all on function public\.create_booking_for_integration_idempotent_atomic[\s\S]*?from public, anon, authenticated/i,
);
assert.match(
  idempotencyMigration,
  /grant execute on function public\.create_booking_for_integration_idempotent_atomic[\s\S]*?to service_role/i,
);
assert.match(bookingCreate, /idempotency-key/i);
assert.match(
  bookingCreate,
  /create_multi_service_booking_for_integration_with_quantities_atomic/,
);
assert.match(bookingCreate, /Idempotency-Replayed/);
assert.match(bookingCreate, /requestFingerprint/);
assert.match(bookingDrawer, /bookingIdempotencyRef/);
assert.match(bookingDrawer, /crypto\.randomUUID\(\)/);
assert.match(bookingDrawer, /crypto\.subtle\.digest\('SHA-256'/);
assert.match(bookingDrawer, /sessionStorage\.setItem/);
assert.match(bookingDrawer, /sessionStorage\.removeItem/);
assert.match(bookingDrawer, /Idempotency-Key/);
assert.match(route, /eventsFor/);
assert.match(settingsUi, /Recent activity|Atividade recente/);
assert.match(settingsUi, /saveConfiguration/);
assert.match(settingsUi, /testIntegration/);
assert.match(integrationTestRoute, /requireModuleContext/);
assert.match(integrationTestRoute, /plan !== 'enterprise'/);
assert.match(integrationTestRoute, /CONFIGURATION_CHECK_FAILED/);
assert.match(integrationTestRoute, /getPublicProfileById/);
assert.match(settingsUi, /draftLocationIds/);
assert.match(embed, /ORIGIN_NOT_ALLOWED/);
assert.match(embed, /createEnterpriseBookingSessionToken/);
assert.doesNotMatch(embed, /embedToken=/);
assert.match(embed, /referrerpolicy=\"strict-origin-when-cross-origin\"/);
assert.match(sessionHelper, /createHmac/);
assert.match(sessionHelper, /timingSafeEqual/);
assert.match(sessionHelper, /expiresAt/);
assert.match(sessionHelper, /allowlistHash/);
assert.match(sessionHelper, /createHash\('sha256'\)/);
assert.match(embed, /silentra:handshake/);
assert.match(embed, /silentra:child-ready/);
assert.match(embed, /silentra:session-ready/);
assert.match(loader, /silentra:handshake/);
assert.match(sessionHelper, /requestOrigin === input\.expectedRequestOrigin/);
assert.match(sessionHelper, /getEnterpriseBookingRequestOrigin/);
assert.match(sessionHelper, /sec-fetch-site/);
assert.match(idempotencyMigration, /'booking\.failed'/);
assert.match(bookingCreate, /event_type: 'booking\.failed'/);
assert.match(bookingCreate, /verifyEnterpriseBookingSessionToken/);
assert.match(bookingDataRoute, /verifyEnterpriseBookingSessionToken/);
assert.match(waitlistRoute, /verifyEnterpriseBookingSessionToken/);
assert.match(waitlistRoute, /IDEMPOTENCY_KEY_REQUIRED/);
assert.match(waitlistRoute, /integration_idempotency_key/);
assert.match(waitlistRoute, /IDEMPOTENCY_KEY_CONFLICT/);
assert.match(
  waitlistIdempotencyMigration,
  /booking_waitlist_integration_idempotency_uidx/,
);
assert.match(waitlistIdempotencyMigration, /integration_request_hash/);
assert.match(bookingDrawer, /X-Silentra-Embed-Session/);
assert.match(proBookingPage, /silentra:child-ready/);
assert.match(proBookingPage, /silentra:session-ready/);
assert.match(proBookingPage, /silentra:session/);
assert.doesNotMatch(publicBookingPage, /embedToken/);
assert.doesNotMatch(embed, /embedToken=/);
assert.doesNotMatch(publicBookingPage, /integrationToken/);
assert.match(proBookingPage, /integrationToken/);
assert.match(proBookingPage, /embedSessionReady/);
assert.match(v1Availability, /consumePublicRateLimit/);
assert.match(v1Availability, /getSharedBookingAvailability/);
assert.match(v1Bookings, /createSharedBooking/);
assert.match(bookingDrawer, /Idempotency-Key/);
assert.match(v1Waitlist, /joinSharedWaitlist/);
assert.match(versionedResponse, /success: false/);
assert.match(versionedResponse, /STATUS_CODES/);
assert.match(bookingDrawer, /api\/v1\/booking-integrations/);
assert.match(bookingDrawer, /\/availability\?/);
assert.match(bookingDrawer, /'waitlist' : 'bookings'/);
assert.match(proBookingPage, /--radius/);
assert.match(proBookingPage, /--primary-foreground/);
assert.match(proBookingPage, /prefers-color-scheme/);
assert.match(settingsUi, /data-integration/);
assert.ok(settingsPage.includes('/dashboard/settings/booking-integrations'));
console.log(
  'Enterprise booking integration registry security contracts passed.',
);
