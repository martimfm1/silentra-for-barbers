import assert from 'node:assert/strict';
import {
  getZonedDateTimeParts,
  getZonedDayRange,
  toZonedDateTimeUtc,
} from '../../lib/bookings/time-zone';

const conversions = [
  ['Europe/Lisbon', '2026-07-15', '09:00', '2026-07-15T08:00:00.000Z'],
  ['America/New_York', '2026-07-15', '09:00', '2026-07-15T13:00:00.000Z'],
  ['Asia/Tokyo', '2026-07-15', '09:00', '2026-07-15T00:00:00.000Z'],
] as const;

for (const [timeZone, date, time, expected] of conversions) {
  const instant = toZonedDateTimeUtc(date, time, timeZone);
  assert.ok(instant, `Expected a valid booking time in ${timeZone}`);
  assert.equal(instant.toISOString(), expected);
  assert.deepEqual(getZonedDateTimeParts(expected, timeZone), {
    date,
    minutes: 9 * 60,
    hour: 9,
    minute: 0,
  });
}

assert.equal(
  toZonedDateTimeUtc('2026-03-08', '02:30', 'America/New_York'),
  null,
  'Nonexistent spring-forward wall-clock times must be rejected',
);

assert.deepEqual(
  getZonedDayRange('2026-03-08', 'America/New_York'),
  {
    start: '2026-03-08T05:00:00.000Z',
    end: '2026-03-09T04:00:00.000Z',
  },
  'Spring DST day must span 23 absolute hours',
);

assert.deepEqual(
  getZonedDayRange('2026-11-01', 'America/New_York'),
  {
    start: '2026-11-01T04:00:00.000Z',
    end: '2026-11-02T05:00:00.000Z',
  },
  'Autumn DST day must span 25 absolute hours',
);

console.log(
  '[MULTI_LOCATION_TIMEZONE_QA] Lisbon, New York, Tokyo and DST boundary conversions passed.',
);
