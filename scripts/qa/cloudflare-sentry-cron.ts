import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createCronMonitorSchedule,
  resolveCronMonitorSlug,
  runWithCronMonitor,
  type CronMonitorClient,
} from '../../lib/observability/cron-monitor';

async function main() {
  const calls: {
    checkIn: Parameters<CronMonitorClient['captureCheckIn']>[0];
    config: Parameters<CronMonitorClient['captureCheckIn']>[1];
  }[] = [];
  const flushes: number[] = [];
  const client: CronMonitorClient = {
    captureCheckIn: (checkIn, config) => {
      calls.push({ checkIn, config });
      return checkIn.status === 'in_progress' ? 'test-check-in-id' : undefined;
    },
    flush: async (timeout) => {
      flushes.push(timeout);
      return true;
    },
  };

  assert.equal(
    resolveCronMonitorSlug(
      'silentra-for-barbers-publish-changelog',
      'production',
    ),
    'silentra-for-barbers-publish-changelog',
  );
  assert.equal(
    resolveCronMonitorSlug(
      'silentra-for-barbers-publish-changelog',
      'staging',
    ),
    'silentra-for-barbers-staging-publish-changelog',
  );
  assert.equal(
    resolveCronMonitorSlug(
      'silentra-for-barbers-import-changelog',
      ' Preview / 124 ',
    ),
    'silentra-for-barbers-preview-124-import-changelog',
  );

  assert.deepEqual(createCronMonitorSchedule('0 0 * * *'), {
    schedule: { type: 'crontab', value: '0 0 * * *' },
    timezone: 'UTC',
    checkinMargin: 15,
    maxRuntime: 14,
  });

  let disabledOperationRan = false;
  const disabledResult = await runWithCronMonitor(
    client,
    'silentra-for-barbers-disabled',
    '0 0 * * *',
    async () => {
      disabledOperationRan = true;
      return 'local';
    },
    { enabled: false },
  );
  assert.equal(disabledResult, 'local');
  assert.equal(disabledOperationRan, true);
  assert.equal(calls.length, 0);

  const successResult = await runWithCronMonitor(
    client,
    'silentra-for-barbers-publish-changelog',
    '0 0 * * *',
    async () => 'published',
  );
  assert.equal(successResult, 'published');
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'ok'],
  );
  assert.equal(calls[0]?.checkIn.monitorSlug, 'silentra-for-barbers-publish-changelog');
  assert.equal(calls[1]?.checkIn.checkInId, 'test-check-in-id');
  assert.equal(calls[0]?.config.timezone, 'UTC');
  assert.deepEqual(flushes, [2000]);

  calls.length = 0;
  flushes.length = 0;
  const expectedError = new Error('scheduled operation failed');
  await assert.rejects(
    runWithCronMonitor(
      client,
      'silentra-for-barbers-import-changelog',
      '10 1 * * *',
      async () => {
        throw expectedError;
      },
    ),
    (error) => error === expectedError,
  );
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'error'],
  );
  assert.equal(calls[1]?.checkIn.checkInId, 'test-check-in-id');
  assert.deepEqual(flushes, [2000]);

  calls.length = 0;
  flushes.length = 0;
  await runWithCronMonitor(
    client,
    'silentra-for-barbers-enterprise-periodic-reports',
    '15 8 * * *',
    async () => new Response(null, { status: 207 }),
    {
      // The Enterprise endpoint intentionally returns 207 when any report
      // delivery is partial; the route config marks anything other than 200
      // as a failed scheduled run without changing its public HTTP contract.
      isSuccessful: (response) => response.status === 200,
    },
  );
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'error'],
    'A 207 multi-status response must be reported as a partial failure.',
  );

  const sentryServerModule = readFileSync(
    'lib/observability/sentry-cron.ts',
    'utf8',
  );
  assert.match(sentryServerModule, /^import 'server-only';/);
  for (const [file, slug, schedule] of [
    [
      'app/api/cron/publish-changelog/route.ts',
      'silentra-for-barbers-publish-changelog',
      '0 0 * * *',
    ],
    [
      'app/api/cron/import-changelog/route.ts',
      'silentra-for-barbers-import-changelog',
      '10 1 * * *',
    ],
    [
      'app/api/cron/enterprise-periodic-reports/route.ts',
      'silentra-for-barbers-enterprise-periodic-reports',
      '15 8 * * *',
    ],
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /withSentryCronMonitor/);
    assert.ok(source.includes(slug), `${file} must use its stable Sentry monitor slug`);
    assert.ok(source.includes(schedule), `${file} must preserve its UTC schedule`);
    const authorizationIndex = Math.max(
      source.lastIndexOf('if (!hasValidCronSecret(request'),
      source.lastIndexOf('if (!authorized(request))'),
    );
    const monitorIndex = source.indexOf('withSentryCronMonitor(');
    assert.ok(authorizationIndex >= 0 && monitorIndex > authorizationIndex);
  }
  assert.match(sentryServerModule, /Sentry\.getClient\(\)/);
  assert.match(sentryServerModule, /runWithCronMonitor/);

  console.log('Sentry cron monitor lifecycle contracts passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
