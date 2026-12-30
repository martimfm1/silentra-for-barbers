import assert from 'node:assert/strict';
import {
  withSentryCronCheckIn,
  type SentryCronSdk,
} from '../../lib/cloudflare/sentry-cron';

async function main() {
  const calls: {
    checkIn: Parameters<SentryCronSdk['captureCheckIn']>[0];
    config: Parameters<SentryCronSdk['captureCheckIn']>[1];
  }[] = [];
  const flushes: number[] = [];
  let initialized = false;

  const sdk: SentryCronSdk = {
    getClient: () => (initialized ? {} : null),
    init: (options) => {
      assert.equal(options.sendDefaultPii, false);
      assert.equal(options.tracesSampleRate, 0);
      assert.equal(options.defaultIntegrations, false);
      initialized = true;
    },
    captureCheckIn: (checkIn, config) => {
      calls.push({ checkIn, config });
      return checkIn.status === 'in_progress' ? 'test-check-in-id' : undefined;
    },
    flush: async (timeout) => {
      flushes.push(timeout);
      return true;
    },
  };

  let invokedWithoutDsn = false;
  const localResult = await withSentryCronCheckIn(
    {
      dsn: '',
      monitorSlug: 'silentra-for-barbers-test-job',
      schedule: '0 0 * * *',
      environment: 'staging',
    },
    async () => {
      invokedWithoutDsn = true;
      return 'local';
    },
    async () => {
      throw new Error('Sentry must not be loaded without a DSN.');
    },
  );
  assert.equal(localResult, 'local');
  assert.equal(invokedWithoutDsn, true);

  const successResult = await withSentryCronCheckIn(
    {
      dsn: 'https://public@example.ingest.sentry.io/123',
      monitorSlug: 'silentra-for-barbers-publish-changelog',
      schedule: '0 0 * * *',
      environment: 'staging',
    },
    async () => 'published',
    async () => sdk,
  );
  assert.equal(successResult, 'published');
  assert.deepEqual(
    calls.map((item) => item.checkIn.status),
    ['in_progress', 'ok'],
  );
  assert.equal(calls[0]?.checkIn.monitorSlug, 'silentra-for-barbers-publish-changelog');
  assert.equal(calls[1]?.checkIn.checkInId, 'test-check-in-id');
  assert.deepEqual(calls[0]?.config, {
    schedule: { type: 'crontab', value: '0 0 * * *' },
    timezone: 'UTC',
    checkinMargin: 15,
    maxRuntime: 14,
  });
  assert.equal(calls[0]?.config.timezone, 'UTC');
  assert.deepEqual(flushes, [2000]);

  calls.length = 0;
  flushes.length = 0;
  const expectedError = new Error('scheduled operation failed');
  await assert.rejects(
    withSentryCronCheckIn(
      {
        dsn: 'https://public@example.ingest.sentry.io/123',
        monitorSlug: 'silentra-for-barbers-import-changelog',
        schedule: '10 1 * * *',
        environment: 'staging',
      },
      async () => {
        throw expectedError;
      },
      async () => sdk,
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
  await withSentryCronCheckIn(
    {
      dsn: 'https://public@example.ingest.sentry.io/123',
      monitorSlug: 'silentra-for-barbers-enterprise-periodic-reports',
      schedule: '15 8 * * *',
      environment: 'staging',
    },
    async () => 'reported',
    async () => sdk,
  );
  assert.equal(calls[0]?.checkIn.monitorSlug, 'silentra-for-barbers-enterprise-periodic-reports');
  assert.equal(calls[0]?.config.schedule.value, '15 8 * * *');

  console.log('Cloudflare Sentry cron check-in lifecycle contracts passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
