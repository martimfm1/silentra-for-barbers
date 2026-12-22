const TIME_ZONE = 'Europe/Lisbon';

type ZonedDateTimeParts = {
  date: string;
  minutes: number;
};

function getParts(value: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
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

function formatDate(parts: {
  year: number;
  month: number;
  day: number;
}): string {
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/** Converts a Lisbon wall-clock date/time into an absolute UTC instant. */
export function toLisbonDateTimeUtc(date: string, time: string): Date | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  ) {
    return null;
  }
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const calendarCheck = new Date(targetAsUtc);
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() + 1 !== month ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  let candidate = targetAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = getParts(new Date(candidate));
    const representedAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
    );
    const difference = targetAsUtc - representedAsUtc;
    if (difference === 0) break;
    candidate += difference;
  }

  const result = new Date(candidate);
  const resolved = getParts(result);
  if (
    resolved.year !== year ||
    resolved.month !== month ||
    resolved.day !== day ||
    resolved.hour !== hour ||
    resolved.minute !== minute
  ) {
    // Reject wall-clock times skipped by the spring DST transition.
    return null;
  }
  return result;
}

/** Returns the UTC half-open interval covering one Lisbon calendar day. */
export function getLisbonDayRange(date: string): {
  start: string;
  end: string;
} {
  const [year, month, day] = date.split('-').map(Number);
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDate = formatDate({
    year: nextDay.getUTCFullYear(),
    month: nextDay.getUTCMonth() + 1,
    day: nextDay.getUTCDate(),
  });
  const start = toLisbonDateTimeUtc(date, '00:00');
  const end = toLisbonDateTimeUtc(nextDate, '00:00');
  if (!start || !end) throw new RangeError('Invalid Lisbon calendar date.');
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Reads an absolute database timestamp as Lisbon calendar date and wall-clock minutes. */
export function getLisbonDateTimeParts(
  value: string | null,
): ZonedDateTimeParts | null {
  if (!value) return null;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = getParts(instant);
  return {
    date: formatDate(parts),
    minutes: parts.hour * 60 + parts.minute,
  };
}
