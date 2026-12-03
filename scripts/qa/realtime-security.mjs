import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const migration = read(
  'supabase/migrations/20261129143000_broadcast_appointment_changes.sql',
);
const forwardMigration = read(
  'supabase/migrations/20261203020000_realtime_public_availability_forward_fix.sql',
);
assert.match(
  forwardMigration,
  /event => 'availability\\.changed'[\\s\\S]*?private => false/,
  'A forward-only migration must correct the already-deployed public availability Broadcast mode.',
);
assert.match(
  forwardMigration,
  /event => 'appointment\\.changed'[\\s\\S]*?private => true/,
  'Staff appointment Broadcasts must remain private in the forward-only migration.',
);
const schema = read('supabase/schema.sql');
const appointmentTable = schema.match(
  /CREATE TABLE IF NOT EXISTS "public"\."appointments" \(([\s\S]*?)\n\);/,
)?.[1];
assert.ok(appointmentTable, 'appointments table schema must be present in the schema snapshot');
for (const column of ['id', 'barbershop_id', 'date_hour', 'status', 'professional_id', 'service_id']) {
  assert.match(appointmentTable, new RegExp(`"${column}"\\s`), `appointments.${column} must exist`);
}
const durationMigration = read('supabase/migrations/20260813161000_appointment_overlap_guard.sql');
const bufferMigration = read('supabase/migrations/20261121183504_service_buffer_capacity.sql');
const prepaymentMigration = read('supabase/migrations/20261031112123_manual_mbway_prepayment.sql');
for (const [column, source] of [
  ['duration_minutes', durationMigration],
  ['buffer_minutes', bufferMigration],
  ['payment_status', prepaymentMigration],
  ['payment_expires_at', prepaymentMigration],
]) {
  assert.match(source, new RegExp(`add column if not exists ${column}\\b`, 'i'));
  assert.match(
    migration,
    new RegExp(`old\\.${column} is distinct from new\\.${column}`, 'i'),
    `Realtime trigger must invalidate availability when appointments.${column} changes`,
  );
}

const topicHelper = read('lib/realtime/topics.ts');
const subscriptionHelper = read('lib/realtime/appointments.ts');
const availabilityHelper = read('lib/realtime/availability.ts');
const publicBookingDrawer = read('app/barbershops/components/booking-drawer-canonical.tsx');
const architecture = read('docs/architecture/realtime.md');
const dashboardShell = read('app/dashboard/dashboard-content.tsx');
const dashboardTopBar = read('app/dashboard/_components/DashboardTopBar.tsx');

assert.match(migration, /on realtime\.messages/i);
assert.match(migration, /for select\s+to authenticated/i);
assert.match(migration, /private\.has_barbershop_permission\(/);
assert.match(migration, /array\['agenda', 'appointments'\]::text\[\]/);
assert.match(migration, /extension = 'broadcast'/);
assert.match(migration, /realtime\.topic\(\)/);
assert.match(migration, /case\s+when extension = 'broadcast'/i);
assert.doesNotMatch(migration, /is_public_booking_tenant/i);
assert.doesNotMatch(migration, /for insert\s+to anon/i);
assert.match(migration, /after insert or update or delete/i);
assert.match(migration, /realtime\.send\(/);
assert.match(migration, /private => true/, 'Staff appointment broadcasts must remain private.');
const publicAvailabilitySend = migration.match(/realtime\.send\([\s\S]*?event => 'availability\.changed'[\s\S]*?\);/)?.[0] ?? '';
assert.match(publicAvailabilitySend, /private => false/, 'Anonymous availability invalidations must use public Broadcast channels.');
assert.match(migration, /'appointmentId'/);
assert.match(migration, /'operation'/);
assert.match(migration, /'occurredAt'/);
assert.doesNotMatch(migration, /to_jsonb\(new\)|row_to_json\(new\)/i);
assert.match(migration, /set search_path = ''/);
assert.match(migration, /revoke all on function public\.broadcast_appointment_invalidation\(\)/i);
assert.match(migration, /when others then[\s\S]*raise warning/i);
assert.match(topicHelper, /barbershop:\$\{barbershopId\}:appointments/);
assert.match(subscriptionHelper, /config: \{ private: true \}/);
assert.match(subscriptionHelper, /appointment\.changed/);
assert.match(subscriptionHelper, /isAppointmentRealtimeEvent/);
assert.match(availabilityHelper, /config: \{ private: false \}/);
assert.doesNotMatch(availabilityHelper, /realtime\s*\.setAuth\(\)/, 'Anonymous public-booking Broadcast subscriptions must not require an Auth JWT.');
assert.match(availabilityHelper, /availability\.changed/);
assert.match(availabilityHelper, /changedAt/);
assert.match(availabilityHelper, /allowedKeys = new Set\(\['changedAt', 'id'\]\)/);
assert.match(availabilityHelper, /onEvent\(\{ changedAt: payload\.changedAt \}\)/);
assert.match(availabilityHelper, /internal realtime\.messages\.id/);
assert.match(publicBookingDrawer, /subscribeToBarbershopAvailabilityChanges/);
assert.match(publicBookingDrawer, /cacheRef\.current\.clear\(\)/);
assert.match(architecture, /PostgreSQL remains the source of truth/i);
assert.match(architecture, /Realtime events are invalidation hints/i);
assert.match(dashboardShell, /DashboardRealtimeBridge/);
assert.match(dashboardShell, /subscribeToBarbershopAppointmentChanges/);
assert.match(dashboardShell, /silentra:appointments-updated/);
assert.match(dashboardShell, /setTimeout\(/);
assert.match(dashboardShell, /clearTimeout\(refreshTimer\)/);
assert.match(dashboardShell, /silentra:realtime-status/);
assert.match(dashboardTopBar, /silentra:realtime-status/);
assert.match(dashboardTopBar, /'connected'/);
assert.match(dashboardTopBar, /'reconnecting'/);
assert.match(dashboardTopBar, /'offline'/);
const agendaPage = read('app/dashboard/agenda/page.tsx');
assert.match(agendaPage, /fetchInitialData\(\{ silent: true \}\)/);
assert.match(agendaPage, /requestSequenceRef/);
assert.match(agendaPage, /requestId !== requestSequenceRef\.current/);

console.log('[REALTIME_QA] private tenant authorization and minimal appointment broadcasts verified');
