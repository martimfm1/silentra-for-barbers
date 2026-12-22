import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [ui, api, migration] = await Promise.all([
  readFile('app/silentra-admin/manutencao/maintenance-admin.tsx', 'utf8'),
  readFile('app/api/silentra-admin/maintenance/route.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261215010000_global_platform_maintenance_mode.sql',
    'utf8',
  ),
]);

// Admin can explicitly leave maintenance off, activate immediately, or schedule it.
for (const value of [
  "'off'",
  "'immediate'",
  "'scheduled'",
  'Ativar agora',
  'Agendar',
]) {
  assert.ok(ui.includes(value), `Missing maintenance mode control: ${value}`);
}
assert.match(ui, /type="datetime-local"/);
assert.match(ui, /maintenance-start/);
assert.match(ui, /maintenance-end/);
assert.match(ui, /autoDisable,\s*setAutoDisable/);
assert.match(ui, /setAutoDisable\(current\.auto_disable\)/);
assert.match(ui, /Desativar automaticamente no fim do horário/);
assert.match(ui, /useState\(false\)/); // Auto-shutdown is opt-in, not implicit.
assert.match(ui, /timeZone: TIME_ZONE/);
assert.match(ui, /lisbonInputToIso/);
assert.match(ui, /window\.confirm/);
assert.match(ui, /statusFor\(current\)/);

// The write path remains same-origin and restricted to the configured admin.
assert.match(api, /assertSameOrigin\(request\)/);
assert.match(api, /requirePlatformAdmin\(\)/);
assert.match(api, /admin\.rpc\('set_platform_maintenance'/);
assert.match(
  api,
  /mode === 'scheduled' && startsAt\.getTime\(\) <= Date\.now\(\)/,
);
assert.match(api, /endsAt\.getTime\(\) <= startsAt\.getTime\(\)/);
assert.match(api, /parsedContactUrl\.protocol !== 'https:'/);
assert.match(api, /p_auto_disable: autoDisable/);
assert.match(api, /invalidatePlatformMaintenanceCache\(\)/);

// Automatic activation and optional deactivation are driven by Postgres,
// once per minute, not by a client timer or browser-maintained state.
assert.match(
  migration,
  /create or replace function public\.process_platform_maintenance_schedule/,
);
assert.match(migration, /starts_at <= now\(\) and activated_at is null/);
assert.match(migration, /auto_disable and ends_at <= now\(\)/);
assert.match(migration, /'\* \* \* \* \*'/);
assert.match(migration, /silentra-global-maintenance-scheduler/);
assert.match(
  migration,
  /revoke all on function public\.process_platform_maintenance_schedule\(\) from public, anon, authenticated/,
);

console.log('Global maintenance scheduling contracts passed.');
