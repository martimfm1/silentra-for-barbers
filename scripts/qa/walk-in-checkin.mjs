import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const migration = read(
  'supabase/migrations/20261205153703_walk_in_checkin_queue.sql',
);
const waitEstimateMigration = read(
  'supabase/migrations/20261205153800_walk_in_wait_estimates.sql',
);
const publicApi = read('app/api/check-in/[token]/route.ts');
const qrManagementApi = read('app/api/barbershops/check-in-qr/route.ts');
const queueApi = read('app/api/dashboard/walk-ins/route.ts');
const publicPage = read('app/check-in/[token]/page.tsx');
const dashboardQr = read('app/dashboard/qr-code/page.tsx');
const queuePanel = read('components/dashboard/walk-in-queue-panel.tsx');
const agenda = read('app/dashboard/agenda/page.tsx');
const estimateHelper = read('lib/walk-ins/estimate-wait.ts');

assert.match(
  migration,
  /create table if not exists public\.barbershop_checkin_qr/i,
);
assert.match(migration, /create table if not exists public\.walk_in_queue/i);
assert.match(
  migration,
  /create unique index if not exists walk_in_queue_active_phone_uidx/i,
);
assert.match(
  waitEstimateMigration,
  /wait_time_adjustment_minutes smallint not null default 0/i,
);
assert.match(waitEstimateMigration, /between -180 and 180/i);
assert.match(
  migration,
  /alter table public\.barbershop_checkin_qr enable row level security/i,
);
assert.match(
  migration,
  /alter table public\.walk_in_queue enable row level security/i,
);
assert.match(
  migration,
  /revoke all on table public\.barbershop_checkin_qr from public, anon, authenticated/i,
);
assert.match(
  migration,
  /revoke all on table public\.walk_in_queue from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant select, insert, update, delete on table public\.barbershop_checkin_qr to service_role/i,
);
assert.match(
  migration,
  /grant select, insert, update, delete on table public\.walk_in_queue to service_role/i,
);
assert.doesNotMatch(
  migration,
  /alter table public\.barbershops[\s\S]*?checkin_qr_token/i,
);

assert.match(publicApi, /TOKEN_PATTERN/);
assert.match(publicApi, /barbershop_checkin_qr/);
assert.match(publicApi, /consumePublicRateLimit/);
assert.match(publicApi, /walk-in-checkin/);
assert.match(publicApi, /customerPhone/);
assert.match(publicApi, /professionalId/);
assert.match(publicApi, /\.eq\('barbershop_id', resolved\.barbershop\.id\)/);
assert.match(publicApi, /status: 'waiting'/);
assert.match(
  publicApi,
  /\.in\('status', \['waiting', 'called', 'in_service'\]\)/,
);
assert.match(publicApi, /status: 201/);
assert.match(publicApi, /estimatedWaitMinutes/);
assert.match(publicApi, /estimateWaitMinutes/);
assert.match(publicApi, /Cache-Control/);

assert.match(qrManagementApi, /requireTenantAuthorization/);
assert.match(qrManagementApi, /\['owner', 'admin'\]/);
assert.match(qrManagementApi, /randomBytes\(32\)/);
assert.match(qrManagementApi, /barbershop_checkin_qr/);
assert.doesNotMatch(qrManagementApi, /\.from\('barbershops'\)/);

assert.match(queueApi, /requireTenantAuthorization/);
assert.match(queueApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(queueApi, /TRANSITIONS/);
assert.match(queueApi, /\.eq\('status', currentStatus\)/);
assert.match(queueApi, /no_show/);
assert.match(queueApi, /services\(name, duration\)/);
assert.match(queueApi, /estimateWaitMinutes/);
assert.match(estimateHelper, /export function estimateWaitMinutes/);
assert.match(
  estimateHelper,
  /previous\.professional_id !== current\.professional_id/,
);
assert.match(queueApi, /wait_time_adjustment_minutes/);

assert.match(publicPage, /Não precisas de criar conta|sem criar conta/i);
assert.match(publicPage, /customerPhone/);
assert.match(publicPage, /customerEmail/);
assert.match(publicPage, /serviceId/);
assert.match(publicPage, /estimatedWaitMinutes/);
assert.match(publicPage, /Espera estimada/);
assert.match(dashboardQr, /WalkInCheckInQrCard/);
assert.match(dashboardQr, /Pausar check-in/);
assert.match(dashboardQr, /Gerar novo QR/);
assert.match(dashboardQr, /walk-in-wait-adjustment/);
assert.match(dashboardQr, /waitTimeAdjustmentMinutes/);
assert.match(queuePanel, /Fila de atendimento presencial/);
assert.match(queuePanel, /Chamar/);
assert.match(queuePanel, /Iniciar/);
assert.match(queuePanel, /Concluir/);
assert.match(agenda, /WalkInQueuePanel/);

console.log(
  'Walk-in QR check-in, tenant isolation, rate limiting and queue transition contracts passed.',
);
