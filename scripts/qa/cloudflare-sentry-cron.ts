import assert from 'node:assert/strict';
import {
  createCronMonitorSchedule,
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
      return checkIn.status === 'in_progress' ? 'check-in-1' : undefined;
    },
    flush: async (timeout) => {
      flushes.push(timeout);
      return true;
    },
  };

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
  assert.equal(calls[1]?.checkIn.checkInId, 'check-in-1');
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
  assert.equal(calls[1]?.checkIn.checkInId, 'check-in-1');
  assert.deepEqual(flushes, [2000]);

  calls.length = 0;
  flushes.length = 0;
  await runWithCronMonitor(
    client,
    'silentra-for-barbers-enterprise-periodic-reports',
    '15 8 * * *',
    async () => new Response(null, { status: 207 }),
  );
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'error'],
    'A 207 multi-status response is a partial failure by default.',
  );

  calls.length = 0;
  await runWithCronMonitor(
    client,
    'silentra-for-barbers-enterprise-periodic-reports',
    '15 8 * * *',
    async () => new Response(null, { status: 207 }),
    { isSuccessful: (response) => response.status !== 207 },
  );
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'error'],
  );

  console.log('Sentry cron monitor lifecycle contracts passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
