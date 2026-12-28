import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [maintenance, homepage, proxy, migration, rlsTest] = await Promise.all([
  readFile('lib/internal/platform-maintenance.ts', 'utf8'),
  readFile('app/page.tsx', 'utf8'),
  readFile('proxy.ts', 'utf8'),
  readFile('supabase/migrations/20261228101200_fix_public_booking_services_visibility.sql', 'utf8'),
  readFile('supabase/tests/public_booking_services_security.test.sql', 'utf8'),
]);

assert.match(
  migration,
  /create or replace function private\.is_public_booking_service\([\s\S]*?security definer[\s\S]*?set search_path = ''/i,
  'The public booking helper must be a SECURITY DEFINER function with a pinned empty search_path.',
);
assert.match(migration, /grant execute on function private\.is_public_booking_service\(uuid, uuid\)\s+to anon/i);
assert.match(migration, /drop policy if exists services_public_booking_read/i);
assert.match(migration, /private\.is_public_booking_service\(id, barbershop_id\)/i);
assert.match(
  rlsTest,
  /not has_table_privilege\('anon', 'public\.locations', 'SELECT'\)/i,
  'The pgTAP contract must retain no direct anonymous access to location tables.',
);
assert.match(maintenance, /PLATFORM_MAINTENANCE_LOOKUP_UNAVAILABLE/);
assert.match(
  maintenance,
  /cachedState = unavailable;\s*cachedAt = Date\.now\(\);[\s\S]*?return unavailable;/,
  'An upstream maintenance lookup failure must be cached briefly as unavailable and fail open.',
);
assert.match(homepage, /const maintenance = await getPlatformMaintenanceState\(\)/);
assert.match(proxy, /catch \(error\)[\s\S]*?PLATFORM_MAINTENANCE_PROXY/);

console.log('PASS public booking visibility and maintenance fail-open contracts');
