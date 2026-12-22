import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const migration = read(
  'supabase/migrations/20261129143000_broadcast_appointment_changes.sql',
);
const maintenanceMigration = read(
  'supabase/migrations/20261218195950_broadcast_platform_maintenance_notice.sql',
);
const maintenanceBanner = read('components/platform-maintenance-banner.tsx');
const bookingEmbed = read('app/embed/booking/[publicKey]/route.ts');
const forwardMigration = read(
  'supabase/migrations/20261210195500_realtime_public_availability_forward_fix.sql',
);
assert.match(
  forwardMigration,
  /event => 'availability\.changed'[\s\S]*?private => false/,
);
assert.match(
  forwardMigration,
  /event => 'appointment\.changed'[\s\S]*?private => true/,
);
assert.match(
  forwardMigration,
  /drop policy if exists barbershop_public_availability_broadcast_read/i,
);
assert.match(
  forwardMigration,
  /drop function if exists private\.is_public_booking_tenant\(uuid\)/i,
);
const schema = read('supabase/schema.sql');
const appointmentTable = schema.match(
  /CREATE TABLE IF NOT EXISTS "public"\."appointments" \(([\s\S]*?)\n\);/,
)?.[1];
assert.ok(
  appointmentTable,
  'appointments table schema must be present in the schema snapshot',
);
for (const column of [
  'id',
  'barbershop_id',
  'date_hour',
  'status',
  'professional_id',
  'service_id',
]) {
  assert.match(
    appointmentTable,
    new RegExp(`"${column}"\\s`),
    `appointments.${column} must exist`,
  );
}
const durationMigration = read(
  'supabase/migrations/20260813161000_appointment_overlap_guard.sql',
);
const bufferMigration = read(
  'supabase/migrations/20261121183504_service_buffer_capacity.sql',
);
const prepaymentMigration = read(
  'supabase/migrations/20261031112123_manual_mbway_prepayment.sql',
);
for (const [column, source] of [
  ['duration_minutes', durationMigration],
  ['buffer_minutes', bufferMigration],
  ['payment_status', prepaymentMigration],
  ['payment_expires_at', prepaymentMigration],
]) {
  assert.match(
    source,
    new RegExp(`add column if not exists ${column}\\b`, 'i'),
  );
  assert.match(
    migration,
    new RegExp(`old\\.${column} is distinct from new\\.${column}`, 'i'),
    `Realtime trigger must invalidate availability when appointments.${column} changes`,
  );
}

assert.match(
  maintenanceMigration,
  /event => 'maintenance\.changed'[\s\S]*topic => 'platform:maintenance'[\s\S]*private => false/,
  'Maintenance notice changes should emit a public Broadcast invalidation.',
);
assert.match(
  maintenanceMigration,
  /jsonb_build_object\(\s*'changedAt'/,
  'Maintenance broadcasts must contain only an opaque timestamp, never notice content.',
);
assert.match(
  maintenanceMigration,
  /after insert or update[\s\S]*on public\.platform_maintenance_notice/i,
  'Maintenance Broadcast should be triggered by database changes.',
);
assert.match(
  maintenanceMigration,
  /when others then[\s\S]*raise warning/i,
  'Realtime failures must not roll back maintenance configuration changes.',
);
assert.match(
  maintenanceBanner,
  /import\('@\/lib\/supabase\/client'\)/,
  'Maintenance banner should load the Supabase client only when needed.',
);
assert.match(
  maintenanceBanner,
  /channel\('platform:maintenance'[\s\S]*event: 'maintenance\.changed'[\s\S]*void load\(true\)/,
  'Maintenance banner should refresh from database Broadcast events.',
);
assert.match(
  maintenanceBanner,
  /if \(!notice\) return;[\s\S]*setInterval/,
  'The countdown timer should only run while a maintenance notice is visible.',
);

assert.match(
  bookingEmbed,
  /new ResizeObserver\(reportHeight\)/,
  'Booking embed height tracking should use ResizeObserver in modern browsers.',
);
assert.match(
  bookingEmbed,
  /else \{[\s\S]*resizeFallback = window\.setInterval\(reportHeight, 1000\)/,
  'One-second embed polling should be a legacy-browser fallback only.',
);
assert.match(
  bookingEmbed,
  /stopResizeMonitoring\(\)[\s\S]*resizeObserver\.disconnect\(\)[\s\S]*window\.clearInterval\(resizeFallback\)/,
  'Embed resize observers and fallback timers must be cleaned up on iframe reload.',
);

const topicHelper = read('lib/realtime/topics.ts');
const subscriptionHelper = read('lib/realtime/appointments.ts');
const availabilityHelper = read('lib/realtime/availability.ts');
const publicBookingDrawer = read(
  'app/barbershops/components/booking-drawer-canonical.tsx',
);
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
assert.doesNotMatch(migration, /for insert\s+to anon/i);
assert.match(migration, /after insert or update or delete/i);
assert.match(migration, /realtime\.send\(/);
assert.match(migration, /private => true/);
assert.match(migration, /'appointmentId'/);
assert.match(migration, /'operation'/);
assert.match(migration, /'occurredAt'/);
assert.doesNotMatch(migration, /to_jsonb\(new\)|row_to_json\(new\)/i);
assert.match(migration, /set search_path = ''/);
assert.match(
  migration,
  /revoke all on function public\.broadcast_appointment_invalidation\(\)/i,
);
assert.match(migration, /when others then[\s\S]*raise warning/i);
assert.match(topicHelper, /barbershop:\$\{barbershopId\}:appointments/);
assert.match(subscriptionHelper, /config: \{ private: true \}/);
assert.match(subscriptionHelper, /appointment\.changed/);
assert.match(subscriptionHelper, /isAppointmentRealtimeEvent/);
assert.match(availabilityHelper, /config: \{ private: false \}/);
assert.match(
  availabilityHelper,
  /allowedKeys = new Set\(\['changedAt', 'id'\]\)/,
);
assert.match(availabilityHelper, /typeof payload\.id !== 'string'/);
assert.match(
  availabilityHelper,
  /onEvent\(\{ changedAt: payload\.changedAt \}\)/,
);
assert.match(availabilityHelper, /availability\.changed/);
assert.match(availabilityHelper, /changedAt/);
assert.match(publicBookingDrawer, /subscribeToBarbershopAvailabilityChanges/);
assert.match(publicBookingDrawer, /cacheRef\.current\.clear\(\)/);
assert.match(architecture, /PostgreSQL remains the source of truth/i);
assert.match(architecture, /Realtime events are invalidation hints/i);
assert.match(dashboardShell, /DashboardRealtimeBridge/);
assert.match(dashboardShell, /subscribeToBarbershopAppointmentChanges/);
assert.match(dashboardShell, /silentra:appointments-updated/);
assert.match(dashboardShell, /setTimeout\(/);
assert.match(dashboardShell, /clearTimeout\(refreshTimer\)/);
assert.doesNotMatch(dashboardShell, /silentra:realtime-status/);
assert.doesNotMatch(
  dashboardTopBar,
  /silentra:realtime-status|RealtimeConnectionStatus|realtimeStatusCopy/,
);
assert.match(dashboardShell, /subscribeToBarbershopAppointmentChanges/);
assert.doesNotMatch(dashboardShell, /realtimeConnected|setInterval\(/);
assert.match(dashboardShell, /scheduleAgendaRefresh/);
const agendaPage = read('app/dashboard/agenda/page.tsx');
assert.match(agendaPage, /fetchInitialData\(\{ silent: true \}\)/);
assert.match(agendaPage, /requestSequenceRef/);
assert.match(agendaPage, /requestId !== requestSequenceRef\.current/);

console.log(
  '[REALTIME_QA] private tenant authorization and minimal appointment broadcasts verified',
);
