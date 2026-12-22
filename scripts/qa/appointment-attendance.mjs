import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');

const migration = read(
  'supabase/migrations/20261206193128_appointment_attendance_audit.sql',
);
assert.match(
  migration,
  /create table if not exists public\.appointment_attendance_records/,
);
assert.match(migration, /outcome in \('no_show', 'late_cancelled'\)/);
assert.match(migration, /enable row level security/i);
assert.match(
  migration,
  /revoke all on table public\.appointment_attendance_records from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant select, insert, update, delete on table public\.appointment_attendance_records to service_role/i,
);
assert.match(migration, /security invoker/i);
assert.match(migration, /set search_path = ''/i);
assert.match(migration, /for update/i);
assert.match(
  migration,
  /v_appointment\.status <> 'scheduled'[\s\S]*v_appointment\.date_hour > pg_catalog\.clock_timestamp\(\)/,
);
assert.match(
  migration,
  /v_appointment\.status <> 'cancelled'[\s\S]*v_appointment\.cancelled_at is null/,
);
assert.match(migration, /appointment\.attendance_classified/);
assert.match(migration, /appointment\.attendance_classification_removed/);
assert.match(migration, /insert into public\.audit_logs/);
assert.match(
  migration,
  /revoke all on function public\.set_appointment_attendance_classification[\s\S]*from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant execute on function public\.set_appointment_attendance_classification[\s\S]*to service_role/i,
);
assert.doesNotMatch(migration, /cron\.schedule|pg_cron/i);

const api = read('app/api/appointments/[appointmentId]/attendance/route.ts');
assert.match(api, /readJsonObject\(request/);
assert.match(api, /allowedKeys: \['outcome', 'note'\]/);
assert.match(api, /requireTenantAuthorization\(request, ROLES\)/);
assert.match(api, /hasAgendaGrant/);
assert.match(api, /resolveAccessPlanForUser/);
assert.match(api, /hasPlanFeature\(plan, 'appointments'\)/);
assert.match(api, /p_barbershop_id: barbershopId/);
assert.match(api, /p_appointment_id: appointmentId/);
assert.match(api, /set_appointment_attendance_classification/);
assert.match(api, /note\.length < 3 \|\| note\.length > 500/);

const activityApi = read(
  'app/api/appointments/[appointmentId]/activity/route.ts',
);
assert.match(activityApi, /from\('appointment_attendance_records'\)/);
assert.match(activityApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(activityApi, /safeMetadata/);
assert.match(activityApi, /'outcome'/);
assert.match(activityApi, /'previousOutcome'/);
assert.match(activityApi, /attendance: attendanceRecord/);

const ui = read('components/dashboard/appointment-detail-dialog.tsx');
assert.match(ui, /appointment\.attendance_classified/);
assert.match(ui, /appointment\.attendance_classification_removed/);
assert.match(
  ui,
  /Silentra nunca regista faltas ou cancelamentos tardios automaticamente/,
);
assert.match(
  ui,
  /appointment\.status === 'scheduled'[\s\S]*appointmentStartHasPassed/,
);
assert.match(
  ui,
  /appointment\.status === 'cancelled'[\s\S]*Boolean\(appointment\.cancelled_at\)/,
);
assert.match(ui, /outcome: attendanceAction/);
assert.match(ui, /Justificação da correção/);
assert.match(ui, /Remover classificação/);
assert.match(ui, /activityRetryKey/);
assert.match(ui, /document\.visibilityState !== 'visible'/);
assert.match(
  ui,
  /document\.addEventListener\('visibilitychange', handleVisibilityChange\)/,
);
assert.match(
  ui,
  /document\.removeEventListener\('visibilitychange', handleVisibilityChange\)/,
);

console.log(
  '[APPOINTMENT_ATTENDANCE_QA] Manual attendance classification, tenant checks, private data access and audit trail are covered.',
);
