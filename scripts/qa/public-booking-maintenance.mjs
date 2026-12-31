import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [maintenance, homepage, proxy, migration, rlsTest] = await Promise.all([
  readFile('lib/internal/platform-maintenance.ts', 'utf8'),
  readFile('app/page.tsx', 'utf8'),
  readFile('middleware.ts', 'utf8'),
  readFile('supabase/migrations/20261229000100_fix_public_booking_location_read_policies.sql', 'utf8'),
  readFile('supabase/tests/public_booking_services_security.test.sql', 'utf8'),
]);

assert.match(migration, /drop policy if exists services_public_booking_read/i);
assert.match(migration, /create policy services_public_booking_read[\s\S]*?to anon[\s\S]*?public\.locations[\s\S]*?public\.location_services/i);
assert.match(migration, /drop function if exists private\.is_public_booking_service\(uuid, uuid\)/i);
assert.doesNotMatch(migration, /private\.is_public_booking_service\(id, barbershop_id\)/i);
assert.match(rlsTest, /to_regprocedure\('private\.is_public_booking_service\(uuid, uuid\)'\) is null/i);
assert.match(maintenance, /PLATFORM_MAINTENANCE_LOOKUP_UNAVAILABLE/);
assert.match(
  maintenance,
  /cachedState = unavailable;\s*cachedAt = Date\.now\(\);[\s\S]*?return unavailable;/,
  'An upstream maintenance lookup failure must be cached briefly as unavailable and fail open.',
);
assert.match(
  homepage,
  /let maintenanceActive = false;[\s\S]*?try \{[\s\S]*?const maintenance = await getPlatformMaintenanceState\(\);[\s\S]*?maintenanceActive = maintenance\.active;[\s\S]*?catch \{[\s\S]*?PLATFORM_MAINTENANCE_HOMEPAGE_UNAVAILABLE/,
  'The homepage must fail open when the maintenance control plane throws.',
);
assert.match(homepage, /if \(maintenanceActive\)/);
const maintenanceLookupTry = homepage.match(/try \{([\s\S]*?)\} catch \{/);
assert.ok(maintenanceLookupTry, 'The homepage maintenance lookup must handle unexpected failures.');
assert.doesNotMatch(
  maintenanceLookupTry[1],
  /<\s*[A-Z]/,
  'Do not construct JSX inside the maintenance lookup try block.',
);
assert.match(proxy, /catch \(error\)[\s\S]*?PLATFORM_MAINTENANCE_PROXY/);

console.log('PASS public booking visibility and maintenance fail-open contracts');
