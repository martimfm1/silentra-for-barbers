export type ZonedDateTimeParts = {
  date: string;
  minutes: number;
  hour: number;
  minute: number;
};

type CalendarParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Building an Intl formatter costs far more CPU than using it, and one
// availability request converts hundreds of instants. Only valid IANA zones are
// stored, and the size cap keeps untrusted input from growing the maps.
const MAX_CACHED_TIME_ZONES = 64;
const calendarFormatters = new Map<string, Intl.DateTimeFormat>();
const weekdayFormatters = new Map<string, Intl.DateTimeFormat>();

function getCachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  create: () => Intl.DateTimeFormat,
): Intl.DateTimeFormat {
  const cached = cache.get(timeZone);
  if (cached) return cached;
  // Throws RangeError for an unknown zone, before anything is stored.
  const formatter = create();
  if (cache.size >= MAX_CACHED_TIME_ZONES) cache.clear();
  cache.set(timeZone, formatter);
  return formatter;
}

function getCalendarFormatter(timeZone: string): Intl.DateTimeFormat {
  return getCachedFormatter(
    calendarFormatters,
    timeZone,
    () =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
  );
}

function getCalendarParts(value: Date, timeZone: string): CalendarParts {
  const parts = getCalendarFormatter(timeZone).formatToParts(value);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function formatDate(
  value: Pick<CalendarParts, 'year' | 'month' | 'day'>,
): string {
  return `${value.year}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`;
}

function asUtcMilliseconds(value: CalendarParts): number {
  return Date.UTC(
    value.year,
    value.month - 1,
    value.day,
    value.hour,
    value.minute,
  );
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 64) return false;
  try {
    getCalendarFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts a calendar date and wall-clock time in an IANA timezone to an
 * absolute instant. Nonexistent DST wall-clock times are rejected.
 */
export function toZonedDateTimeUtc(
  date: string,
  time: string,
  timeZone: string,
): Date | null {
  const dateMatch = DATE_PATTERN.exec(date);
  const timeMatch = TIME_PATTERN.exec(time);
  if (!dateMatch || !timeMatch || !isValidTimeZone(timeZone)) return null;

  const target: CalendarParts = {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
  };
  const targetAsUtc = asUtcMilliseconds(target);
  const calendarCheck = new Date(targetAsUtc);
  if (
    calendarCheck.getUTCFullYear() !== target.year ||
    calendarCheck.getUTCMonth() + 1 !== target.month ||
    calendarCheck.getUTCDate() !== target.day
  ) {
    return null;
  }

  let candidate = targetAsUtc;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const localParts = getCalendarParts(new Date(candidate), timeZone);
    const difference = targetAsUtc - asUtcMilliseconds(localParts);
    if (difference === 0) break;
    candidate += difference;
  }

  const result = new Date(candidate);
  const resolved = getCalendarParts(result, timeZone);
  if (
    resolved.year !== target.year ||
    resolved.month !== target.month ||
    resolved.day !== target.day ||
    resolved.hour !== target.hour ||
    resolved.minute !== target.minute
  ) {
    return null;
  }
  return result;
}

/** Returns the UTC half-open interval for one local calendar day. */
export function getZonedDayRange(
  date: string,
  timeZone: string,
): { start: string; end: string } {
  const match = DATE_PATTERN.exec(date);
  if (!match || !isValidTimeZone(timeZone)) {
    throw new RangeError('Invalid calendar date or IANA timezone.');
  }
  const [year, month, day] = match.slice(1).map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (
    calendar.getUTCFullYear() !== year ||
    calendar.getUTCMonth() + 1 !== month ||
    calendar.getUTCDate() !== day
  ) {
    throw new RangeError('Invalid calendar date.');
  }
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDate = formatDate({
    year: nextDay.getUTCFullYear(),
    month: nextDay.getUTCMonth() + 1,
    day: nextDay.getUTCDate(),
  });
  const start = toZonedDateTimeUtc(date, '00:00', timeZone);
  const end = toZonedDateTimeUtc(nextDate, '00:00', timeZone);
  if (!start || !end) {
    throw new RangeError('Unable to resolve local calendar day boundary.');
  }
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Reads an absolute instant as local calendar date and minute-of-day. */
export function getZonedDateTimeParts(
  value: string | null,
  timeZone: string,
): ZonedDateTimeParts | null {
  if (!value || !isValidTimeZone(timeZone)) return null;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = getCalendarParts(instant, timeZone);
  return {
    date: formatDate(parts),
    minutes: parts.hour * 60 + parts.minute,
    hour: parts.hour,
    minute: parts.minute,
  };
}

/** Returns the weekday index (Sunday=0) for a local calendar date. */
export function getZonedWeekday(date: string, timeZone: string): number | null {
  const localNoon = toZonedDateTimeUtc(date, '12:00', timeZone);
  if (!localNoon) return null;
  const weekday = getCachedFormatter(
    weekdayFormatters,
    timeZone,
    () => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }),
  ).format(localNoon);
  return (
    { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[
      weekday as 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'
    ] ?? null
  );
}

/** Returns the current calendar date and local wall-clock time in a timezone. */
export function getZonedNow(
  timeZone: string,
  now = new Date(),
): { date: string; time: string; minutes: number } {
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError('Invalid IANA timezone.');
  }
  const parts = getCalendarParts(now, timeZone);
  return {
    date: formatDate(parts),
    time: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`,
    minutes: parts.hour * 60 + parts.minute,
  };
}
