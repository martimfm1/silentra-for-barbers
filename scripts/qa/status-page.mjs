import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('app/status/page.tsx', 'utf8');
const databaseHealth = fs.readFileSync('app/api/health/database/route.ts', 'utf8');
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
assert.match(databaseHealth, /rest\/v1\/barbershops/);
assert.match(databaseHealth, /AbortSignal\.timeout\(4500\)/);
assert.match(databaseHealth, /healthy.*unhealthy|healthy.*'healthy'/s);
assert.match(databaseHealth, /status: 'unhealthy'/);
assert.match(databaseHealth, /status: 503/);
assert.match(databaseHealth, /Cache-Control/);
assert.doesNotMatch(databaseHealth, /serviceRoleKey|error\.message/);
assert.match(endpoint, /id: 'api'/);
assert.match(endpoint, /id: 'database'/);
assert.match(smoke, /'\/api\/health\/database'/);
assert.match(smoke, /'\/status'/);

console.log('Phare status integration contracts passed.');
