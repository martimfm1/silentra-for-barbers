import assert from 'node:assert/strict';
import {
  getPlatformMaintenanceState,
  invalidatePlatformMaintenanceCache,
} from '../../lib/internal/platform-maintenance';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const originalNodeEnv = process.env.NODE_ENV;

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

async function run() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://maintenance-test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-placeholder';
  Reflect.set(process.env, 'NODE_ENV', 'production');

  let fetchCalls = 0;
  let receivedSignal: AbortSignal | undefined;
  globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls += 1;
    receivedSignal = (init?.signal as AbortSignal | undefined) ?? undefined;
    return new Response('upstream unavailable', { status: 521 });
  };

  invalidatePlatformMaintenanceCache();
  const unavailable = await getPlatformMaintenanceState(true);
  assert.equal(unavailable.unavailable, true);
  assert.equal(unavailable.active, false);
  assert.equal(unavailable.notice, null);
  assert.ok(receivedSignal, 'lookup must have an abort timeout');

  const cachedUnavailable = await getPlatformMaintenanceState();
  assert.equal(cachedUnavailable.unavailable, true);
  assert.equal(fetchCalls, 1, 'unavailable result must be cached briefly');

  const notice = {
    id: 'synthetic-notice',
    enabled: true,
    title: 'Test',
    message: 'Test',
    starts_at: '2026-01-01T00:00:00.000Z',
    ends_at: '2030-01-01T00:00:00.000Z',
    contact_url: null,
    auto_disable: false,
    updated_at: '2026-01-01T00:00:00.000Z',
    updated_by: null,
    activated_at: null,
    activated_by: null,
    deactivated_at: null,
    deactivated_by: null,
  };

  globalThis.fetch = async () =>
    new Response(JSON.stringify([notice]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const healthy = await getPlatformMaintenanceState(true);
  assert.equal(healthy.unavailable, false);
  assert.equal(healthy.active, true);
  assert.equal(healthy.notice?.id, 'synthetic-notice');

  globalThis.fetch = async () => {
    throw new TypeError('simulated network failure');
  };
  const networkFailure = await getPlatformMaintenanceState(true);
  assert.equal(networkFailure.unavailable, true);
  assert.equal(networkFailure.active, false);
  assert.equal(networkFailure.notice, null);
}

try {
  await run();
  console.log('Platform maintenance timeout and fail-open contracts passed.');
} finally {
  invalidatePlatformMaintenanceCache();
  globalThis.fetch = originalFetch;
  restoreEnv('NEXT_PUBLIC_SUPABASE_URL', originalUrl);
  restoreEnv('SUPABASE_SERVICE_ROLE_KEY', originalServiceKey);
  restoreEnv('NODE_ENV', originalNodeEnv);
}
