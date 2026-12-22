import assert from 'node:assert/strict';
import {
  getLisbonDateTimeParts,
  getLisbonDayRange,
  toLisbonDateTimeUtc,
} from '../../lib/bookings/lisbon-time';
import {
  getZonedDateTimeParts,
  getZonedWeekday,
  toZonedDateTimeUtc,
} from '../../lib/bookings/time-zone';
import { readFileSync } from 'node:fs';
import type { Appointment, Professional } from '../../types/dashboard/entities';
import {
  formatLisbonAppointmentTime,
  getDayOccupancy,
  getLisbonDayKey,
} from '../../lib/agenda/occupancy';
import { getAgendaCapacityDiagnostics } from '../../lib/agenda/capacity-diagnostics';
import {
  appointmentsShareProfessionalCapacity,
  createDefaultWeeklySchedule,
  createWeeklyScheduleFromLegacy,
  getDailySchedule,
  isSlotWithinDailySchedule,
  validateWeeklySchedule,
  type WeeklySchedule,
} from '../../lib/scheduling/weekly-schedule';

// Read-only diagnostics must detect historical active overlaps using duration + buffer,
// ignore cancelled/completed rows, and surface useful free windows inside actual shifts.
const diagnosticsSchedule = createDefaultWeeklySchedule();
diagnosticsSchedule.wednesday = {
  day_off: false,
  work_intervals: [{ start: '09:00', end: '17:00' }],
  break_intervals: [{ start: '12:00', end: '13:00' }],
};
const diagnosticsAppointments = [
  {
    id: 'diag-a',
    date_hour: '2026-12-09T09:00:00.000Z',
    status: 'scheduled',
    duration_minutes: 60,
    buffer_minutes: 15,
    professional_id: 'barber-a',
    manual_name: 'Cliente A',
  },
  {
    id: 'diag-b',
    date_hour: '2026-12-09T10:00:00.000Z',
    status: 'pending',
    duration_minutes: 60,
    buffer_minutes: 0,
    professional_id: 'barber-a',
    manual_name: 'Cliente B',
  },
  {
    id: 'diag-c',
    date_hour: '2026-12-09T14:00:00.000Z',
    status: 'scheduled',
    duration_minutes: 60,
    buffer_minutes: 0,
    professional_id: 'barber-a',
    manual_name: 'Cliente C',
  },
  {
    id: 'diag-cancelled',
    date_hour: '2026-12-09T09:30:00.000Z',
    status: 'cancelled',
    duration_minutes: 90,
    buffer_minutes: 0,
    professional_id: 'barber-a',
  },
  {
    id: 'diag-completed',
    date_hour: '2026-12-09T09:30:00.000Z',
    status: 'completed',
    duration_minutes: 90,
    buffer_minutes: 0,
    professional_id: 'barber-a',
  },
] as Appointment[];
const agendaDiagnostics = getAgendaCapacityDiagnostics({
  date: '2026-12-09',
  appointments: diagnosticsAppointments,
  professionals: [
    { id: 'barber-a', name: 'Barbeiro A', active: true },
  ] as Professional[],
  shopSchedule: diagnosticsSchedule,
  blocks: [],
  minimumFreeMinutes: 60,
});
assert.equal(
  agendaDiagnostics.conflicts.length,
  1,
  'Only the two active overlapping bookings should be reported',
);
assert.deepEqual(
  [agendaDiagnostics.conflicts[0].start, agendaDiagnostics.conflicts[0].end],
  [600, 615],
);
assert.equal(
  agendaDiagnostics.freeWindows.some(
    (window) => window.start === 720 && window.end === 780,
  ),
  false,
  'Breaks must not be suggested as free windows',
);
assert.ok(
  agendaDiagnostics.freeWindows.some(
    (window) => window.start === 780 && window.end === 840,
  ),
  'A free 60-minute window after the break should be surfaced',
);
assert.ok(
  agendaDiagnostics.freeWindows.every((window) => window.duration >= 60),
);

// Unassigned appointments reserve capacity across the entire barbershop.
assert.equal(
  appointmentsShareProfessionalCapacity(null, 'barber-a'),
  true,
  'An unassigned appointment must block a specific barber',
);
assert.equal(
  appointmentsShareProfessionalCapacity('barber-a', null),
  true,
  'A specific appointment must respect an existing unassigned booking',
);
assert.equal(
  appointmentsShareProfessionalCapacity('barber-a', 'barber-a'),
  true,
  'Appointments assigned to the same barber must conflict',
);
assert.equal(
  appointmentsShareProfessionalCapacity('barber-a', 'barber-b'),
  false,
  'Appointments assigned to different barbers may use the same time',
);

const occupancySchedule = createDefaultWeeklySchedule();
occupancySchedule.wednesday = {
  day_off: false,
  work_intervals: [{ start: '09:00', end: '17:00' }],
  break_intervals: [{ start: '13:00', end: '14:00' }],
};
const occupancyProfessionals = [
  { id: 'barber-a', name: 'Barbeiro A', active: true },
  { id: 'barber-b', name: 'Barbeiro B', active: true },
] as Professional[];
const assignedOccupancy = getDayOccupancy({
  date: '2026-07-15',
  appointments: [
    {
      id: 'booking-a',
      date_hour: '2026-07-15T13:00:00.000Z',
      status: 'scheduled',
      duration_minutes: 60,
      buffer_minutes: 15,
      professional_id: 'barber-a',
    },
    {
      id: 'booking-cancelled',
      date_hour: '2026-07-15T14:00:00.000Z',
      status: 'cancelled',
      duration_minutes: 120,
      buffer_minutes: 0,
      professional_id: 'barber-b',
    },
  ] as Appointment[],
  professionals: occupancyProfessionals,
  shopSchedule: occupancySchedule,
  blocks: [],
});
assert.equal(assignedOccupancy.capacityMinutes, 840);
assert.equal(assignedOccupancy.bookedMinutes, 75);
assert.equal(assignedOccupancy.percentage, 9);
assert.equal(assignedOccupancy.availableMinutes, 765);
assert.equal(assignedOccupancy.level, 'light');

const legacyServiceOccupancy = getDayOccupancy({
  date: '2026-07-15',
  appointments: [
    {
      id: 'legacy-booking',
      date_hour: '2026-07-15T13:00:00.000Z',
      status: 'scheduled',
      professional_id: 'barber-a',
      services: { name: 'Corte', price: 15, duration: 90, buffer_minutes: 15 },
    },
  ] as Appointment[],
  professionals: occupancyProfessionals,
  shopSchedule: occupancySchedule,
  blocks: [],
});
assert.equal(legacyServiceOccupancy.bookedMinutes, 105);

const unassignedOccupancy = getDayOccupancy({
  date: '2026-07-15',
  appointments: [
    {
      id: 'booking-unassigned',
      date_hour: '2026-07-15T13:00:00.000Z',
      status: 'pending',
      duration_minutes: 60,
      buffer_minutes: 15,
      professional_id: null,
    },
  ] as Appointment[],
  professionals: occupancyProfessionals,
  shopSchedule: occupancySchedule,
  blocks: [],
});
assert.equal(unassignedOccupancy.bookedMinutes, 150);
assert.equal(unassignedOccupancy.percentage, 18);

const staggeredSchedule = createDefaultWeeklySchedule();
staggeredSchedule.wednesday = {
  day_off: false,
  work_intervals: [{ start: '11:00', end: '19:00' }],
  break_intervals: [{ start: '13:00', end: '14:00' }],
};
const staggeredOccupancy = getDayOccupancy({
  date: '2026-07-15',
  appointments: [
    {
      id: 'unassigned-early-slot',
      date_hour: '2026-07-15T09:00:00.000Z',
      status: 'scheduled',
      duration_minutes: 60,
      buffer_minutes: 0,
      professional_id: null,
    },
  ] as Appointment[],
  professionals: [
    occupancyProfessionals[0],
    { ...occupancyProfessionals[1], weekly_schedule: staggeredSchedule },
  ] as Professional[],
  shopSchedule: occupancySchedule,
  blocks: [],
});
assert.equal(staggeredOccupancy.bookedMinutes, 60);

const blockedCapacity = getDayOccupancy({
  date: '2026-07-15',
  appointments: [],
  professionals: occupancyProfessionals,
  shopSchedule: occupancySchedule,
  blocks: [
    {
      date: '2026-07-15',
      professional_id: 'barber-a',
      start_time: '09:00:00',
      end_time: '10:00:00',
    },
  ],
});
assert.equal(blockedCapacity.capacityMinutes, 780);
assert.equal(getLisbonDayKey('2026-07-15T23:30:00.000Z'), '2026-07-16');
assert.equal(formatLisbonAppointmentTime('2026-07-15T13:00:00.000Z'), '14:00');

const agendaCalendarSource = readFileSync(
  'app/dashboard/agenda/agenda-calendar-view.tsx',
  'utf8',
);
assert.ok(
  agendaCalendarSource.includes(
    'appointmentDayKey(appointment, locationTimeZone)',
  ),
);
assert.ok(
  agendaCalendarSource.includes(
    'formatAppointmentTime(appointment, locale, locationTimeZone)',
  ),
);
assert.ok(agendaCalendarSource.includes('timeZone: locationTimeZone'));
assert.ok(agendaCalendarSource.includes('getDayOccupancy({'));
assert.ok(
  agendaCalendarSource.includes("useState('all')"),
  'The selected-day calendar must default to a consolidated team view',
);
assert.ok(
  agendaCalendarSource.includes(
    'appointment.professional_id === selectedProfessional.id || appointment.professional_id == null',
  ),
  'Individual professional views must include unassigned bookings because they reserve shared team capacity',
);
assert.ok(
  agendaCalendarSource.includes(
    'block.professional_id === selectedProfessional.id || block.professional_id == null',
  ),
  'Individual professional views must include team-wide and own schedule blocks',
);
assert.ok(
  agendaCalendarSource.includes('Filter selected day by professional'),
  'The calendar must expose an accessible individual/consolidated agenda selector',
);
assert.ok(
  agendaCalendarSource.includes('getCalendarDateInTimeZone(locationTimeZone)'),
);
assert.ok(agendaCalendarSource.includes('timeZone: locationTimeZone'));
assert.doesNotMatch(agendaCalendarSource, /isToday\(date\)/);
assert.doesNotMatch(
  agendaCalendarSource,
  /format\(new Date\(appointment\.date_hour\), 'HH:mm'\)/,
  'Agenda calendar times must not depend on the device timezone',
);

const defaultSchedule = createDefaultWeeklySchedule();
assert.equal(
  isSlotWithinDailySchedule(
    getDailySchedule(defaultSchedule, 6),
    9 * 60,
    9 * 60 + 30,
  ),
  true,
  'Saturday should be a working day by default',
);

const saturdayAfternoon = createDefaultWeeklySchedule();
saturdayAfternoon.saturday = {
  day_off: false,
  work_intervals: [{ start: '14:00', end: '19:00' }],
  break_intervals: [],
};
assert.equal(validateWeeklySchedule(saturdayAfternoon), null);
const saturday = getDailySchedule(saturdayAfternoon, 6);
assert.equal(isSlotWithinDailySchedule(saturday, 14 * 60, 14 * 60 + 30), true);
assert.equal(isSlotWithinDailySchedule(saturday, 13 * 60 + 30, 14 * 60), false);
assert.equal(
  isSlotWithinDailySchedule(saturday, 18 * 60 + 45, 19 * 60 + 15),
  false,
);

const splitDay: WeeklySchedule = createDefaultWeeklySchedule();
splitDay.monday = {
  day_off: false,
  work_intervals: [
    { start: '09:00', end: '12:00' },
    { start: '14:00', end: '18:00' },
  ],
  break_intervals: [{ start: '10:30', end: '10:45' }],
};
assert.equal(validateWeeklySchedule(splitDay), null);
const monday = getDailySchedule(splitDay, 1);
assert.equal(isSlotWithinDailySchedule(monday, 10 * 60, 10 * 60 + 30), true);
assert.equal(isSlotWithinDailySchedule(monday, 10 * 60 + 30, 11 * 60), false);
assert.equal(isSlotWithinDailySchedule(monday, 12 * 60, 12 * 60 + 30), false);
assert.equal(isSlotWithinDailySchedule(monday, 14 * 60, 14 * 60 + 30), true);

const dayOff = { ...saturday, day_off: true };
assert.equal(isSlotWithinDailySchedule(dayOff, 14 * 60, 14 * 60 + 30), false);

// Location schedules are evaluated against the location's IANA calendar, not UTC
// or the server/device timezone. Kiritimati is UTC+14, so Tuesday 00:30 local
// is still Monday in UTC; a UTC weekday lookup would select the wrong schedule.
const locationTimezone = 'Pacific/Kiritimati';
const locationSchedule = createDefaultWeeklySchedule();
locationSchedule.monday = {
  day_off: true,
  work_intervals: [],
  break_intervals: [],
};
locationSchedule.tuesday = {
  day_off: false,
  work_intervals: [{ start: '00:00', end: '03:00' }],
  break_intervals: [],
};
assert.equal(validateWeeklySchedule(locationSchedule), null);
const locationBookingInstant = toZonedDateTimeUtc(
  '2026-07-14',
  '00:30',
  locationTimezone,
);
assert.ok(
  locationBookingInstant,
  'A valid local wall-clock slot must convert for the selected location timezone',
);
assert.equal(locationBookingInstant.toISOString(), '2026-07-13T10:30:00.000Z');
assert.equal(
  locationBookingInstant.getUTCDay(),
  1,
  'The same booking instant must be Monday in UTC',
);
assert.equal(
  getZonedWeekday('2026-07-14', locationTimezone),
  2,
  'The location calendar must identify Tuesday',
);
assert.deepEqual(
  getZonedDateTimeParts(locationBookingInstant.toISOString(), locationTimezone),
  { date: '2026-07-14', minutes: 30, hour: 0, minute: 30 },
);
assert.equal(
  isSlotWithinDailySchedule(
    getDailySchedule(
      locationSchedule,
      getZonedWeekday('2026-07-14', locationTimezone)!,
    ),
    30,
    60,
  ),
  true,
  'Weekly schedule validation must use the location-local weekday when UTC falls on the previous day',
);

const legacy = createWeeklyScheduleFromLegacy({
  opening_time: '10:00:00',
  closing_time: '18:00:00',
  lunch_start: '13:00:00',
  lunch_end: '14:00:00',
  closed_days: 'Sunday,Tuesday',
});
assert.equal(getDailySchedule(legacy, 0).day_off, true);
assert.equal(getDailySchedule(legacy, 2).day_off, true);
assert.deepEqual(getDailySchedule(legacy, 6).work_intervals, [
  { start: '10:00', end: '18:00' },
]);
assert.equal(
  isSlotWithinDailySchedule(
    getDailySchedule(legacy, 6),
    13 * 60 + 15,
    13 * 60 + 45,
  ),
  false,
);

const migration = readFileSync(
  'supabase/migrations/20261114002250_weekly_barber_schedules.sql',
  'utf8',
);
const locationBookingMigration = readFileSync(
  'supabase/migrations/20261206203000_enterprise_location_booking_foundation.sql',
  'utf8',
);
assert.match(
  locationBookingMigration,
  /extract\(dow from \(p_date_hour at time zone v_timezone\)\)/i,
  'Atomic booking creation must select the weekly schedule day in the location timezone',
);
assert.match(
  locationBookingMigration,
  /v_day_key := case v_weekday/i,
  'The location-local weekday must map to the corresponding persisted weekly schedule key',
);

assert.ok(migration.includes('set_barbershop_weekly_schedule'));
assert.ok(migration.includes('set_professional_weekly_schedule'));
assert.ok(migration.includes('is_valid_weekly_schedule'));
assert.ok(migration.includes('coalesce(p.weekly_schedule, b.weekly_schedule)'));
assert.ok(migration.includes('BOOKING_OUTSIDE_WORKING_HOURS'));
assert.ok(migration.includes('BOOKING_OVERLAPS_BREAK'));
assert.ok(migration.includes('v_start is null'));
assert.ok(migration.includes('v_end is null'));

const authorizationMigration = readFileSync(
  'supabase/migrations/20261114002436_harden_weekly_schedule_rpc_authorization.sql',
  'utf8',
);
assert.equal(
  authorizationMigration.split("u.role in ('owner', 'admin')").length - 1,
  2,
  'Both schedule RPCs must authorize owners/admins, not every user linked to the tenant',
);
assert.equal(
  (authorizationMigration.match(/set search_path = ''/g) ?? []).length,
  2,
  'SECURITY DEFINER schedule RPCs must pin an empty search_path',
);
assert.ok(authorizationMigration.includes('u.barbershop_id = p_barbershop_id'));
assert.ok(authorizationMigration.includes('u.barbershop_id = v_barbershop_id'));

const files = [
  'app/api/shops/[id]/booking-data/route.ts',
  'app/api/bookings/route.ts',
  'app/api/appointments/[appointmentId]/reschedule/route.ts',
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
  'app/api/shops/[id]/slots/route.ts',
  'app/dashboard/settings/settings-page.tsx',
  'components/dashboard/weekly-schedule-settings.tsx',
];
for (const path of files) {
  const source = readFileSync(path, 'utf8');
  assert.ok(
    source.includes('weekly_schedule') ||
      source.includes('WeeklyScheduleSettings'),
    `Expected weekly schedule integration in ${path}`,
  );
}
const scheduleBlockCapacityMigration = readFileSync(
  'supabase/migrations/20261120173000_enforce_schedule_block_capacity.sql',
  'utf8',
);
assert.ok(
  scheduleBlockCapacityMigration.includes(
    'create trigger b_enforce_appointment_schedule_block_capacity',
  ),
);
assert.ok(
  scheduleBlockCapacityMigration.includes(
    'create trigger b_enforce_schedule_block_no_appointment_overlap',
  ),
);
assert.ok(scheduleBlockCapacityMigration.includes('before insert or update'));
assert.ok(scheduleBlockCapacityMigration.includes('on public.appointments'));
assert.ok(scheduleBlockCapacityMigration.includes('on public.schedule_blocks'));
assert.ok(scheduleBlockCapacityMigration.includes('pg_advisory_xact_lock'));
assert.ok(
  scheduleBlockCapacityMigration.includes(
    'hashtextextended(new.barbershop_id::text, 0)',
  ),
);
assert.ok(
  scheduleBlockCapacityMigration.includes(
    'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT',
  ),
);
assert.ok(scheduleBlockCapacityMigration.includes('BOOKING_CONFLICT'));
assert.ok(
  scheduleBlockCapacityMigration.includes('Rollback: drop the two triggers'),
);

const publicBookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
const publicBookingApi = readFileSync('app/api/bookings/route.ts', 'utf8');
const teamRescheduleApi = readFileSync(
  'app/api/appointments/[appointmentId]/reschedule/route.ts',
  'utf8',
);
const customerPortalAppointmentApi = readFileSync(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
  'utf8',
);
assert.ok(publicBookingData.includes('professionals.every('));
assert.ok(
  publicBookingData.includes('professionalAvailability[professionals[0].id]'),
);
assert.ok(publicBookingApi.includes('normalizedProfessionalId &&'));
assert.ok(teamRescheduleApi.includes('!nextProfessionalId ||'));
assert.ok(customerPortalAppointmentApi.includes('!professionalId ||'));
const appointmentDashboardHook = readFileSync(
  'app/state/_hooks/dashboard/useAppointments.ts',
  'utf8',
);
assert.ok(
  appointmentDashboardHook.includes('SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT'),
);
assert.ok(
  appointmentDashboardHook.includes(
    'Não podes bloquear um horário que já tem uma marcação ativa.',
  ),
);

assert.equal(
  toLisbonDateTimeUtc('2026-07-15', '14:00')?.toISOString(),
  '2026-07-15T13:00:00.000Z',
  'Summer bookings must convert Lisbon time (UTC+1) into the correct instant',
);
assert.equal(
  toLisbonDateTimeUtc('2026-12-15', '14:00')?.toISOString(),
  '2026-12-15T14:00:00.000Z',
  'Winter bookings must retain Lisbon time (UTC+0)',
);
assert.equal(
  toLisbonDateTimeUtc('2026-03-29', '01:30'),
  null,
  'A wall-clock time skipped by the spring DST transition must be rejected',
);
assert.deepEqual(getLisbonDayRange('2026-03-29'), {
  start: '2026-03-29T00:00:00.000Z',
  end: '2026-03-29T23:00:00.000Z',
});
assert.deepEqual(getLisbonDayRange('2026-10-25'), {
  start: '2026-10-24T23:00:00.000Z',
  end: '2026-10-26T00:00:00.000Z',
});
assert.deepEqual(
  getLisbonDayRange('2026-07-15'),
  {
    start: '2026-07-14T23:00:00.000Z',
    end: '2026-07-15T23:00:00.000Z',
  },
  'Summer availability queries must include the first Lisbon hour and exclude the next day',
);
assert.deepEqual(
  getLisbonDateTimeParts('2026-07-15T13:00:00.000Z'),
  { date: '2026-07-15', minutes: 14 * 60 },
  'UTC appointment timestamps must be compared using Lisbon wall-clock time',
);
const publicBookingAvailability = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
assert.ok(
  publicBookingAvailability.includes(
    'getZonedDateTimeParts(new Date(startMs).toISOString(), timeZone)',
  ),
  'Availability must compare appointment instants using the selected location timezone',
);
assert.ok(
  publicBookingAvailability.includes('getZonedDayRange(date, timeZone)'),
  'Availability day boundaries must be resolved in the selected location timezone',
);
assert.ok(
  publicBookingAvailability.includes(
    "const timeZone = selectedLocation?.timezone || 'Europe/Lisbon'",
  ),
  'Legacy tenants must retain Europe/Lisbon while locations use their configured IANA timezone',
);
assert.ok(
  publicBookingAvailability.includes(".gte('date_hour', appointmentsStart)"),
);
assert.ok(
  publicBookingAvailability.includes(".lt('date_hour', appointmentsEnd)"),
);
const publicBookingCreation = readFileSync('app/api/bookings/route.ts', 'utf8');
assert.ok(
  publicBookingCreation.includes(
    'toZonedDateTimeUtc(bookingDate, bookingTime, bookingTimeZone)',
  ),
  'Booking creation must convert local wall-clock time with the selected location timezone',
);
assert.ok(
  publicBookingCreation.includes(
    "const bookingTimeZone = bookingLocation?.timezone || 'Europe/Lisbon'",
  ),
  'Booking creation must preserve the Lisbon fallback for legacy tenants',
);
assert.ok(
  publicBookingCreation.includes('p_date_hour: bookingDateTime.toISOString()'),
);

console.log(
  'Weekly schedule QA passed: split shifts, breaks, duration, day off, shop-wide unassigned capacity and database-enforced schedule blocks.',
);

// Duration-aware public availability must match the atomic booking RPC.
// A booking without an assigned barber reserves the interval for every barber.
const bookingAvailability = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
assert.ok(
  bookingAvailability.includes('appointmentsShareProfessionalCapacity('),
  'Unassigned bookings must block availability for every professional',
);
assert.ok(
  bookingAvailability.includes('appointment.start, appointment.end'),
  'Availability must compare the full appointment interval, not only its start',
);
const appointmentCapacity = readFileSync(
  'lib/bookings/appointment-capacity.ts',
  'utf8',
);
assert.ok(
  bookingAvailability.includes('getReservedAppointmentMinutes(appointment)'),
  'Existing bookings must reserve the effective service duration, not a stale snapshot',
);
assert.ok(
  bookingAvailability.includes('services(duration,buffer_minutes)') &&
    appointmentCapacity.includes('Math.round(serviceDuration)'),
  'Availability must resolve legacy appointment capacity from the linked service',
);
assert.ok(
  bookingAvailability.includes('slotStart + reservedDuration <= periodEnd'),
  'A new service must fit completely inside a working interval',
);
assert.ok(
  bookingAvailability.includes('slotStart += 30'),
  'Candidate start times must retain the existing 30-minute booking grid',
);

const atomicBookingMigration = readFileSync(
  'supabase/migrations/20261114002250_weekly_barber_schedules.sql',
  'utf8',
);
assert.ok(
  atomicBookingMigration.includes(
    'a.date_hour < p_date_hour + make_interval(mins => v_duration)',
  ),
  'Atomic booking creation must reserve the exact requested service duration',
);
assert.ok(
  atomicBookingMigration.includes(
    'a.date_hour + make_interval(\n        mins => greatest(1, least(coalesce(a.duration_minutes, 30), 1440))\n      ) > p_date_hour',
  ),
  'Atomic booking conflict checks must use the existing appointment duration',
);

// Boundary examples: intervals touching at the exact end are valid, while
// any real overlap (including a 45-minute service) is rejected.
const intervalOverlaps = (
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
) => start < otherEnd && end > otherStart;
assert.equal(intervalOverlaps(9 * 60, 9 * 60 + 45, 9 * 60 + 30, 10 * 60), true);
assert.equal(
  intervalOverlaps(9 * 60, 9 * 60 + 45, 9 * 60 + 45, 10 * 60),
  false,
);
assert.equal(
  intervalOverlaps(9 * 60, 10 * 60, 9 * 60 + 30, 10 * 60 + 30),
  true,
);

const teamRescheduleSource = readFileSync(
  'app/api/appointments/[appointmentId]/reschedule/route.ts',
  'utf8',
);
const customerPortalSource = readFileSync(
  'app/api/customer-portal/appointments/[appointmentId]/route.ts',
  'utf8',
);
assert.ok(
  teamRescheduleSource.includes('appointmentsShareProfessionalCapacity('),
  'Team rescheduling must respect unassigned bookings across the barbershop',
);
assert.ok(
  customerPortalSource.includes('appointmentsShareProfessionalCapacity('),
  'Customer portal rescheduling must respect unassigned bookings across the barbershop',
);

const crossLaneCapacityMigration = readFileSync(
  'supabase/migrations/20261119232316_enforce_cross_lane_appointment_capacity.sql',
  'utf8',
);
assert.match(
  crossLaneCapacityMigration,
  /create or replace function public\.enforce_appointment_capacity_overlap\(\)/i,
);
assert.match(
  crossLaneCapacityMigration,
  /returns trigger[\s\S]*language plpgsql[\s\S]*volatile[\s\S]*security definer[\s\S]*set search_path = ''/i,
  'The trigger must use a fresh snapshot and a pinned search_path while seeing all tenant bookings',
);
assert.match(
  crossLaneCapacityMigration,
  /pg_catalog\.pg_advisory_xact_lock\([\s\S]*pg_catalog\.hashtextextended\(new\.barbershop_id::text, 0\)/i,
  'All appointment writes must share the same barbershop transaction lock',
);
assert.match(
  crossLaneCapacityMigration,
  /after insert or update of[\s\S]*professional_id[\s\S]*date_hour[\s\S]*duration_minutes[\s\S]*status[\s\S]*on public\.appointments/i,
  'The final-row guard must cover creation, rescheduling and capacity changes',
);
assert.match(
  crossLaneCapacityMigration,
  /a\.id is distinct from new\.id[\s\S]*a\.date_hour < new\.date_hour[\s\S]*a\.professional_id is null[\s\S]*a\.professional_id = new\.professional_id/i,
  'The conflict check must exclude the row being updated and apply unassigned capacity globally',
);
assert.match(
  crossLaneCapacityMigration,
  /errcode = '23P01'[\s\S]*message = 'BOOKING_CONFLICT'/i,
  'Database overlap failures must use the existing API conflict contract',
);
assert.match(
  crossLaneCapacityMigration,
  /revoke all on function public\.enforce_appointment_capacity_overlap\(\)[\s\S]*from public, anon, authenticated, service_role/i,
  'The SECURITY DEFINER trigger function must not be directly callable by API roles',
);
assert.match(
  crossLaneCapacityMigration,
  /create trigger zz_enforce_appointment_capacity_overlap/i,
  'The cross-lane guard must be attached to appointments',
);
assert.match(
  crossLaneCapacityMigration,
  /rollback[\s\S]*drop trigger if exists zz_enforce_appointment_capacity_overlap[\s\S]*drop function if exists public\.enforce_appointment_capacity_overlap/i,
  'The database guard migration must document its rollback path',
);

const expiredMbwayCapacityMigration = readFileSync(
  'supabase/migrations/20261119233600_ignore_expired_mbway_holds_in_capacity_guard.sql',
  'utf8',
);
assert.match(
  expiredMbwayCapacityMigration,
  /new\.payment_status = 'awaiting_review'[\s\S]*new\.payment_expires_at is not null[\s\S]*new\.payment_expires_at <= (?:pg_catalog\.)?now\(\)/i,
  'An expired MB WAY booking being inserted or updated must no longer reserve capacity',
);
assert.match(
  expiredMbwayCapacityMigration,
  /a\.payment_status = 'awaiting_review'[\s\S]*a\.payment_expires_at is not null[\s\S]*a\.payment_expires_at <= (?:pg_catalog\.)?now\(\)/i,
  'Existing expired MB WAY holds must be ignored by the overlap check',
);
assert.match(
  expiredMbwayCapacityMigration,
  /restore the previous enforce_appointment_capacity_overlap\(\) definition[\s\S]*20261119232316_enforce_cross_lane_appointment_capacity\.sql/i,
  'The expiry-rule migration must document how to restore the prior trigger function',
);
assert.match(
  expiredMbwayCapacityMigration,
  /create trigger a_release_expired_mbway_holds_before_capacity_check[\s\S]*before insert or update[\s\S]*execute function public\.release_expired_mbway_holds_before_capacity_check/i,
  'Expired holds must be released before the appointments exclusion constraint is evaluated',
);
assert.match(
  expiredMbwayCapacityMigration,
  /pg_catalog\.pg_trigger_depth\(\) > 1[\s\S]*return new/i,
  'The expiry cleanup trigger must guard against recursive updates',
);
assert.match(
  expiredMbwayCapacityMigration,
  /status = 'cancelled'[\s\S]*payment_status = 'expired'[\s\S]*cancelled_at = pg_catalog\.now\(\)[\s\S]*cancellation_reason/i,
  'Automatic expiry must preserve the existing cancellation transition and waitlist side effects',
);
assert.match(
  expiredMbwayCapacityMigration,
  /message = 'MBWAY_PREPAYMENT_EXPIRED'/i,
  'An expired MB WAY hold must not be revived by an appointment update',
);
assert.match(
  expiredMbwayCapacityMigration,
  /pg_advisory_xact_lock[\s\S]*hashtextextended\(new\.barbershop_id::text, 0\)/i,
  'Expiry cleanup must serialize with public booking creation per barbershop',
);

assert.match(
  expiredMbwayCapacityMigration,
  /old\.payment_method = 'mbway'[\s\S]*old\.payment_status in \('awaiting_review', 'expired'\)/i,
  'Expired MB WAY holds must not be revived after the cleanup has marked them expired',
);

// Service buffers are configured per service and snapshotted on each booking.
// Every availability and database capacity path must reserve duration + buffer.
const serviceBufferMigration = readFileSync(
  'supabase/migrations/20261121183504_service_buffer_capacity.sql',
  'utf8',
);
assert.ok(
  serviceBufferMigration.includes(
    'add column if not exists buffer_minutes smallint not null default 0',
  ),
);
assert.ok(
  serviceBufferMigration.includes(
    'v_requested_end := v_requested_start + v_duration + v_buffer',
  ),
);
assert.ok(
  serviceBufferMigration.includes(
    'p_date_hour + make_interval(mins => v_duration + v_buffer)',
  ),
);
assert.ok(serviceBufferMigration.includes('coalesce(a.buffer_minutes, 0)'));
assert.ok(serviceBufferMigration.includes('coalesce(new.buffer_minutes, 0)'));
assert.ok(serviceBufferMigration.includes('new.buffer_minutes := v_buffer'));
assert.ok(
  serviceBufferMigration.includes(
    'greatest(0, least(coalesce(service.buffer_minutes, 0), 120))',
  ),
);
assert.ok(
  serviceBufferMigration.includes(
    'update public.booking_waitlist_vacancies as vacancy',
  ),
);
assert.ok(
  serviceBufferMigration.includes(
    'before insert or update of service_id, barbershop_id, buffer_minutes on public.appointments',
  ),
);
assert.ok(
  serviceBufferMigration.includes('duration_minutes, buffer_minutes, status'),
);
assert.ok(
  serviceBufferMigration.includes(
    'appointment.duration_minutes, 30), 1440)) + greatest(0, coalesce(appointment.buffer_minutes, 0))',
  ),
);
assert.ok(
  serviceBufferMigration.includes(
    'duration_minutes = excluded.duration_minutes',
  ),
);

assert.ok(serviceBufferMigration.includes('a_serialize_service_buffer_update'));
assert.ok(
  serviceBufferMigration.includes(
    'appointment.duration_minutes, 30), 1440)) + greatest(0, coalesce(appointment.buffer_minutes, 0))',
  ),
);
assert.ok(serviceBufferMigration.includes('v_vacancy.duration_minutes'));
assert.ok(serviceBufferMigration.includes('coalesce(new.buffer_minutes, 0))'));
assert.ok(
  serviceBufferMigration.includes('Rollback: drop the two new triggers'),
);
assert.ok(
  serviceBufferMigration.includes('public.enqueue_booking_waitlist_vacancy()'),
);
assert.ok(
  serviceBufferMigration.includes('public.sync_booking_waitlist_vacancies()'),
);
assert.ok(
  serviceBufferMigration.includes(
    'public.claim_booking_waitlist_vacancies(integer)',
  ),
);

const professionalBufferMigration = readFileSync(
  'supabase/migrations/20261203010000_professional_buffer_overrides.sql',
  'utf8',
);
assert.match(
  professionalBufferMigration,
  /add column if not exists buffer_minutes smallint/i,
);
assert.match(
  professionalBufferMigration,
  /buffer_minutes is null or buffer_minutes between 0 and 120/i,
);
assert.match(
  professionalBufferMigration,
  /coalesce\(professional\.buffer_minutes, service\.buffer_minutes, 0\)/i,
  'The appointment snapshot trigger must prefer a professional override and otherwise inherit the service buffer.',
);
assert.match(
  professionalBufferMigration,
  /before insert or update of service_id, barbershop_id, professional_id on public\.appointments/i,
  'Changing the assigned professional must recalculate the reservation snapshot without rewriting historical buffers.',
);
assert.doesNotMatch(
  professionalBufferMigration,
  /before insert or update of service_id, barbershop_id, professional_id, buffer_minutes on public\.appointments/i,
  'Updating a stored buffer snapshot directly must not trigger recalculation.',
);

assert.match(
  professionalBufferMigration,
  /coalesce\(professional\.buffer_minutes, s\.buffer_minutes, 0\)/i,
  'The atomic public-booking RPC must enforce the professional override inside the transaction.',
);
assert.match(
  professionalBufferMigration,
  /serialize_professional_buffer_update/,
);
assert.match(
  professionalBufferMigration,
  /a_serialize_professional_buffer_update/,
);

const professionalsTeamPage = readFileSync(
  'app/dashboard/equipa/page.tsx',
  'utf8',
);
const professionalsService = readFileSync(
  'app/dashboard/_services/professionals.service.ts',
  'utf8',
);
const professionalsHook = readFileSync(
  'app/state/_hooks/dashboard/useProfessionals.ts',
  'utf8',
);
const professionalCapacity = readFileSync(
  'lib/bookings/appointment-capacity.ts',
  'utf8',
);
const publicBookingProfessional = readFileSync(
  'app/api/bookings/route.ts',
  'utf8',
);
const manualBookingAvailability = readFileSync(
  'app/api/barbershops/[barbershopId]/booking-availability/route.ts',
  'utf8',
);
assert.ok(
  manualBookingAvailability.includes('getZonedDayRange(fromDate, timeZone)') &&
    manualBookingAvailability.includes(
      'getZonedDayRange(lastDate, timeZone)',
    ) &&
    manualBookingAvailability.includes(
      ".gte('date_hour', appointmentQueryStart)",
    ) &&
    manualBookingAvailability.includes(".lt('date_hour', lastRange.end)"),
  'Manual availability must query appointment timestamps using the selected location IANA day boundaries, including DST.',
);
const completedAppointmentApi = readFileSync(
  'app/api/appointments/register-completed/route.ts',
  'utf8',
);
const customerBookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
assert.ok(professionalsTeamPage.includes('edit-professional-buffer'));
assert.ok(professionalsTeamPage.includes('teamPage.bufferInherit'));
assert.ok(professionalsService.includes('buffer_minutes?: number | null'));
assert.ok(
  professionalsHook.includes(
    'buffer_minutes: editingProfessional.buffer_minutes ?? null',
  ),
);
assert.ok(
  publicBookingProfessional.includes(
    'selectedProfessional?.buffer_minutes == null',
  ),
);
assert.ok(
  manualBookingAvailability.includes('professional.buffer_minutes == null'),
);
assert.ok(completedAppointmentApi.includes("select('id,buffer_minutes')"));
assert.ok(customerBookingData.includes('reservedDurationForProfessional'));
assert.ok(
  professionalCapacity.includes('appointment.buffer_minutes == null'),
  'A persisted zero-minute override must take precedence over a larger current service default.',
);

const serviceEditor = readFileSync(
  'app/dashboard/_components/cards/ServicesListCard.tsx',
  'utf8',
);
const serviceEditPage = readFileSync('app/dashboard/servicos/page.tsx', 'utf8');
const servicesHook = readFileSync(
  'app/state/_hooks/dashboard/useServices.ts',
  'utf8',
);
assert.ok(serviceEditor.includes('new-service-buffer'));
assert.ok(serviceEditor.includes('service.buffer_minutes'));
assert.ok(serviceEditPage.includes('edit-service-buffer'));
assert.ok(servicesHook.includes('buffer_minutes: bufferMinutes'));
assert.ok(publicBookingData.includes('serviceBuffer'));
assert.ok(publicBookingData.includes('reservedDuration'));
assert.ok(
  publicBookingApi.includes('selectedServices.reduce') &&
    publicBookingApi.includes('item.buffer_minutes'),
);
assert.ok(
  teamRescheduleApi.includes(
    'services(id,name,price,duration,buffer_minutes)',
  ) &&
    teamRescheduleApi.includes(
      'Math.max(Number(appointment.duration_minutes ?? 0), Number(selectedService.duration ?? 30))',
    ),
  'Staff rescheduling must preserve legacy service duration when no appointment duration snapshot exists',
);
assert.ok(
  teamRescheduleApi.includes('getReservedAppointmentMinutes(item)'),
  'Staff rescheduling must use the linked service duration for existing conflicts',
);
assert.ok(
  customerPortalAppointmentApi.includes(
    'Math.max(Number(appointment.duration_minutes ?? 0), Number(service.duration ?? 30))',
  ) &&
    customerPortalAppointmentApi.includes(
      'professionalSchedule?.buffer_minutes == null',
    ),
  'Customer portal availability must preserve legacy service duration and apply professional buffer overrides',
);
assert.ok(
  customerPortalAppointmentApi.includes('getReservedAppointmentMinutes(item)'),
  'Customer portal availability must use the linked service duration for existing bookings',
);
assert.ok(
  appointmentDashboardHook.includes('SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT'),
);

// A 60-minute service with a 30-minute buffer reserves 90 minutes.
// A start at minute 60 still overlaps; the exact minute-90 boundary is free.
const reservedInterval = (start: number, duration: number, buffer: number) => ({
  start,
  end: start + duration + buffer,
});
const bufferedAppointment = reservedInterval(9 * 60, 60, 30);
assert.equal(
  intervalOverlaps(
    10 * 60,
    10 * 60 + 30,
    bufferedAppointment.start,
    bufferedAppointment.end,
  ),
  true,
);
assert.equal(
  intervalOverlaps(
    10 * 60 + 30,
    11 * 60,
    bufferedAppointment.start,
    bufferedAppointment.end,
  ),
  false,
);

const professionalServiceMigration = readFileSync(
  'supabase/migrations/20261212140000_professional_service_assignments.sql',
  'utf8',
);
assert.match(
  professionalServiceMigration,
  /create table if not exists public\.professional_service_assignments/i,
);
assert.match(
  professionalServiceMigration,
  /foreign key \(barbershop_id, professional_id\)[\s\S]*references public\.professionals\(barbershop_id, id\)/i,
);
assert.match(
  professionalServiceMigration,
  /foreign key \(barbershop_id, service_id\)[\s\S]*references public\.services\(barbershop_id, id\)/i,
);
assert.match(
  professionalServiceMigration,
  /empty assignment sets preserve legacy behaviour/i,
);
assert.match(professionalServiceMigration, /pg_advisory_xact_lock/i);
assert.equal(
  (professionalServiceMigration.match(/set search_path = ''/g) ?? []).length,
  2,
  'Both SECURITY DEFINER capability functions must pin an empty search_path.',
);
assert.match(professionalServiceMigration, /PROFESSIONAL_SERVICE_NOT_ASSIGNED/);
assert.match(
  professionalServiceMigration,
  /before insert or update of barbershop_id, professional_id, service_id, status/i,
);
assert.match(
  professionalServiceMigration,
  /grant execute on function public\.replace_professional_service_assignments\(uuid, uuid, uuid\[\]\)[\s\S]*to service_role/i,
);

const professionalServicesApi = readFileSync(
  'app/api/professionals/[professionalId]/services/route.ts',
  'utf8',
);
assert.match(
  professionalServicesApi,
  /requireTenantAuthorization\(request, ROLES\)/,
);
assert.match(professionalServicesApi, /const ROLES = \['owner', 'admin'\]/);
assert.match(
  professionalServicesApi,
  /eq\('barbershop_id', tenant\.barbershopId\)/,
);
assert.match(
  professionalServicesApi,
  /replace_professional_service_assignments/,
);
assert.match(professionalServicesApi, /Cache-Control.*private, no-store/);
assert.match(
  professionalServicesApi,
  /\.order\('name'\)/,
  'Service assignments must include inactive rows so owners can clean them up.',
);

const professionalServicesUi = readFileSync(
  'app/dashboard/_components/team/ProfessionalServicesManager.tsx',
  'utf8',
);
assert.match(professionalServicesUi, /Todos os serviços/);
assert.match(
  professionalServicesUi,
  /Limitar este profissional aos serviços selecionados/,
);
assert.match(
  professionalServicesUi,
  /serviceIds: restricted \? activeSelectedIds : \[\]/,
);
assert.match(professionalServicesUi, /!service\.is_active/);
assert.match(professionalServicesUi, /Inactive|Inativo/);
assert.match(professionalServicesUi, /activeSelectedIds\.length === 0/);
assert.match(
  professionalServicesUi,
  /Select at least one active service|Seleciona pelo menos um serviço ativo/,
);

const manualAvailability = readFileSync(
  'app/api/barbershops/[barbershopId]/booking-availability/route.ts',
  'utf8',
);
assert.match(manualAvailability, /location_services/);
assert.match(manualAvailability, /professional_locations/);
assert.match(
  manualAvailability,
  /Este barbeiro não executa o serviço selecionado/,
);

const professionalCapabilityBookingApi = readFileSync(
  'app/api/bookings/route.ts',
  'utf8',
);
assert.match(
  professionalCapabilityBookingApi,
  /BOOKING_SERVICE_NOT_AVAILABLE_AT_LOCATION/,
);
assert.match(
  professionalCapabilityBookingApi,
  /BOOKING_PROFESSIONAL_NOT_AVAILABLE_AT_LOCATION/,
);
assert.match(professionalCapabilityBookingApi, /location_services/);
assert.match(professionalCapabilityBookingApi, /professional_locations/);

const professionalCapabilityBookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
assert.match(
  professionalCapabilityBookingData,
  /professional_service_assignments/,
);
assert.match(professionalCapabilityBookingData, /assignmentsByProfessional/);
assert.match(
  professionalCapabilityBookingData,
  /assignedServices\.has\(serviceId\)/,
);
assert.match(
  professionalCapabilityBookingData,
  /Este barbeiro não executa o serviço selecionado/,
);

const changelogDraftMigration = readFileSync(
  'supabase/migrations/20261212130000_seed_professional_services_changelog_draft.sql',
  'utf8',
);
assert.match(changelogDraftMigration, /gestao-de-servicos-por-profissional/);
assert.match(changelogDraftMigration, /'draft'/);
assert.match(changelogDraftMigration, /on conflict \(slug\) do update/i);
