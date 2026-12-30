import assert from 'node:assert/strict';
import {
  CLOUDFLARE_CRON_JOBS,
  resolveCloudflareCronJob,
  resolveCloudflareCronSecret,
} from '../../lib/cloudflare/cron-routing';

assert.deepEqual(Object.keys(CLOUDFLARE_CRON_JOBS), [
  '0 0 * * *',
  '10 1 * * *',
  '15 8 * * *',
]);

assert.deepEqual(resolveCloudflareCronJob('0 0 * * *'), {
  path: '/api/cron/publish-changelog',
  secret: 'CRON_SECRET',
  monitorSlug: 'silentra-for-barbers-publish-changelog',
});
assert.deepEqual(resolveCloudflareCronJob('10 1 * * *'), {
  path: '/api/cron/import-changelog',
  secret: 'CRON_SECRET',
  monitorSlug: 'silentra-for-barbers-import-changelog',
});
const enterpriseJob = resolveCloudflareCronJob('15 8 * * *');
assert.deepEqual(enterpriseJob, {
  path: '/api/cron/enterprise-periodic-reports',
  secret: 'ENTERPRISE_REPORTS_CRON_SECRET',
  monitorSlug: 'silentra-for-barbers-enterprise-periodic-reports',
});
assert.equal(resolveCloudflareCronJob('* * * * *'), null);

const standardJob = resolveCloudflareCronJob('0 0 * * *');
assert.ok(standardJob);
assert.equal(
  resolveCloudflareCronSecret(standardJob, { CRON_SECRET: '  shared-secret  ' }),
  'shared-secret',
);
assert.equal(resolveCloudflareCronSecret(standardJob, {}), null);

assert.ok(enterpriseJob);
assert.equal(
  resolveCloudflareCronSecret(enterpriseJob, {
    CRON_SECRET: 'fallback-secret',
    ENTERPRISE_REPORTS_CRON_SECRET: 'enterprise-secret',
  }),
  'enterprise-secret',
);
assert.equal(
  resolveCloudflareCronSecret(enterpriseJob, {
    CRON_SECRET: 'fallback-secret',
  }),
  'fallback-secret',
);
assert.equal(resolveCloudflareCronSecret(enterpriseJob, {}), null);

console.log('Cloudflare cron routing and secret fallback contracts passed.');
