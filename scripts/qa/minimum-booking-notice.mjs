import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  settings,
  weeklySettings,
  service,
  booking,
  availability,
  legacySlots,
  portal,
  helper,
  migration,
  birthDateMigration,
  pt,
  en,
  pkg,
  workflow,
] = await Promise.all([
  readFile('app/dashboard/settings/settings-page.tsx', 'utf8'),
  readFile('components/dashboard/weekly-schedule-settings.tsx', 'utf8'),
  readFile('app/dashboard/_services/barbershop.service.ts', 'utf8'),
  readFile('app/api/bookings/route.ts', 'utf8'),
  readFile('app/api/shops/[id]/booking-data/route.ts', 'utf8'),
  readFile('app/api/shops/[id]/slots/route.ts', 'utf8'),
  readFile(
    'app/api/customer-portal/appointments/[appointmentId]/route.ts',
    'utf8',
  ),
  readFile('lib/bookings/minimum-notice.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261029190459_minimum_booking_notice_minutes.sql',
    'utf8',
  ),
  readFile(
    'supabase/migrations/20261109130000_configurable_booking_birth_date.sql',
    'utf8',
  ),
  readFile('app/locales/pt.ts', 'utf8'),
  readFile('app/locales/en.ts', 'utf8'),
  readFile('package.json', 'utf8').then(JSON.parse),
  readFile('.github/workflows/ci.yml', 'utf8'),
]);
assert.match(settings, /<WeeklyScheduleSettings/);
assert.doesNotMatch(settings, /settings-closing-time/);
assert.match(weeklySettings, /work_intervals/);
assert.match(weeklySettings, /break_intervals/);
assert.match(weeklySettings, /day_off/);
assert.match(weeklySettings, /updateWeeklySchedule/);
assert.match(weeklySettings, /Horário semanal/);
assert.match(settings, /settingsPage\.minimumBookingNotice/);
const configLoadStart = settings.indexOf('const load = useCallback');
const configLoadEnd = settings.indexOf('  useEffect(() => {', configLoadStart);
assert.ok(configLoadStart >= 0 && configLoadEnd > configLoadStart);
const configLoader = settings.slice(configLoadStart, configLoadEnd);
assert.ok(
  configLoader.includes('loadedBarbershopIdRef.current === barbershopId'),
);
assert.ok(
  configLoader.includes('loadingBarbershopIdRef.current === barbershopId'),
);
assert.ok(configLoader.includes('}, [barbershopId, t]);'));
assert.match(settings, /settingsPage\.allowOnline/);
assert.match(settings, /settingsPage\.autoConfirm/);
assert.match(settings, /settingsPage\.autoComplete/);
assert.doesNotMatch(settings, /settingsPage\.cancellationWindow/);
assert.match(service, /minimum_booking_notice_minutes/);
assert.ok(settings.includes('settingsPage.requireBirthDate'));
assert.match(service, /require_birth_date/);
assert.ok(booking.includes('bookingRelation?.require_birth_date !== false'));
assert.match(
  birthDateMigration,
  /add column if not exists require_birth_date boolean not null default true/i,
);
assert.ok(birthDateMigration.includes('require_birth_date = case'));
assert.ok(birthDateMigration.includes("p_config ? 'require_birth_date'"));
assert.match(
  migration,
  /add column if not exists minimum_booking_notice_minutes integer not null default 0/i,
);
assert.match(
  migration,
  /minimum_booking_notice_minutes = case[\s\S]*?v_booking_notice_minutes/,
);
assert.match(helper, /timeZone = 'Europe\/Lisbon'/);
assert.match(
  booking,
  /isBeforeMinimumBookingNotice\(\s*bookingDate,\s*bookingTime,\s*minimumNoticeMinutes,\s*new Date\(\),\s*bookingTimeZone,?\s*\)/,
);
assert.match(availability, /isBeforeMinimumBookingNotice\(/);
assert.match(legacySlots, /isBeforeMinimumBookingNotice\(/);
assert.match(portal, /isBeforeMinimumBookingNotice\(/);
assert.match(portal, /currentAppointmentTime - minimumNoticeMinutes \* 60_000/);
for (const key of [
  'lunchBreak:',
  'daysOffInHours:',
  'minimumBookingNotice:',
  'minimumBookingNoticeDescription:',
  'minimumBookingNoticeInvalid:',
  'noticeUnit:',
  'noticeMinutes:',
  'noticeHours:',
  'requireBirthDate:',
  'requireBirthDateDescription:',
]) {
  assert.ok(pt.includes(key), `Portuguese locale is missing ${key}`);
  assert.ok(en.includes(key), `English locale is missing ${key}`);
}
assert.equal(
  pkg.scripts['qa:minimum-booking-notice'],
  'node scripts/qa/minimum-booking-notice.mjs',
);
assert.match(pkg.scripts.qa, /pnpm qa:minimum-booking-notice/);
assert.match(
  workflow,
  /name: Minimum booking notice contracts\s+run: pnpm qa:minimum-booking-notice/,
);
console.log('Minimum booking notice contracts passed.');
