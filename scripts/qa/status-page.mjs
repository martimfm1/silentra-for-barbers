import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('app/status/page.tsx', 'utf8');
const databaseHealth = fs.readFileSync('app/api/health/database/route.ts', 'utf8');
const cpuMigration = fs.readFileSync('supabase/migrations/20261231150000_active_cpu_optimizations.sql', 'utf8');
const apiHealth = fs.readFileSync('app/api/health/route.ts', 'utf8');
const endpoint = fs.readFileSync('app/api/public/status/route.ts', 'utf8');
const footer = fs.readFileSync('components/hero/footer-section.tsx', 'utf8');
const docs = fs.readFileSync('docs/STATUS_PAGE.md', 'utf8');
const smoke = fs.readFileSync('scripts/qa/smoke.mjs', 'utf8');

assert.match(page, /redirect\('https:\/\/status\.silentra\.me'\)/);
assert.match(footer, /https:\/\/status\.silentra\.me/);
assert.match(docs, /api\/health\/database/);
assert.match(docs, /Phare/);
assert.match(apiHealth, /status: 'healthy'/);
assert.match(databaseHealth, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(databaseHealth, /rest\/v1\/rpc\/silentra_database_health_check/);
assert.match(databaseHealth, /method: 'POST'/);
assert.match(databaseHealth, /payload === true/);
assert.match(cpuMigration, /function public\.silentra_database_health_check/);
assert.match(cpuMigration, /function public\.claim_barbershop_period_report_generation/);
assert.match(cpuMigration, /function public\.release_barbershop_period_report_generation/);
assert.match(cpuMigration, /enable row level security/);
assert.match(cpuMigration, /to service_role/);
assert.equal((cpuMigration.match(/security invoker/g) ?? []).length, 3);
assert.doesNotMatch(cpuMigration, /security definer|auth\\.role\\(\\)/i);
assert.match(databaseHealth, /AbortSignal\.timeout\(2500\)/);
assert.match(databaseHealth, /healthy.*unhealthy|healthy.*'healthy'/s);
assert.match(databaseHealth, /status: 'unhealthy'/);
assert.match(databaseHealth, /status: 503/);
assert.match(databaseHealth, /Cache-Control/);
assert.match(endpoint, /id: 'api'/);
assert.match(endpoint, /id: 'database'/);
assert.match(smoke, /'\/api\/health\/database'/);
assert.match(smoke, /'\/status'/);

console.log('Phare status integration contracts passed.');
