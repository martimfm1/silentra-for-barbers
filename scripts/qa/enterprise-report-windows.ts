import assert from 'node:assert/strict';
import { getEnterpriseReportWindow } from '../../lib/analytics/enterprise-report-window';

assert.deepEqual(
  getEnterpriseReportWindow(
    new Date('2026-12-14T08:00:00.000Z'),
    'daily',
    'Europe/Lisbon',
  ),
  {
    frequency: 'daily',
    periodStart: '2026-12-13',
    periodEnd: '2026-12-13',
    previousStart: '2026-12-12',
    previousEnd: '2026-12-12',
  },
);
assert.deepEqual(
  getEnterpriseReportWindow(
    new Date('2026-12-14T08:00:00.000Z'),
    'weekly',
    'Europe/Lisbon',
  ),
  {
    frequency: 'weekly',
    periodStart: '2026-12-07',
    periodEnd: '2026-12-13',
    previousStart: '2026-11-30',
    previousEnd: '2026-12-06',
  },
);
assert.deepEqual(
  getEnterpriseReportWindow(
    new Date('2026-12-01T08:00:00.000Z'),
    'monthly',
    'Europe/Lisbon',
  ),
  {
    frequency: 'monthly',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    previousStart: '2026-10-02',
    previousEnd: '2026-10-31',
  },
);
assert.equal(
  getEnterpriseReportWindow(
    new Date('2026-12-13T08:00:00.000Z'),
    'weekly',
    'Europe/Lisbon',
  ),
  null,
);
assert.equal(
  getEnterpriseReportWindow(
    new Date('2026-11-15T08:00:00.000Z'),
    'monthly',
    'Europe/Lisbon',
  ),
  null,
);
assert.equal(
  getEnterpriseReportWindow(
    new Date('2026-03-30T07:00:00.000Z'),
    'daily',
    'Europe/Lisbon',
  )?.periodStart,
  '2026-03-29',
);
console.log(
  '[ENTERPRISE_REPORT_WINDOWS_QA] Daily, weekly, monthly and timezone date boundaries passed.',
);
