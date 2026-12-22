const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type DateRange = {
  from: string;
  to: string;
};

export function isValidDateOnly(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function addDateOnlyDays(value: string, amount: number): string {
  if (!isValidDateOnly(value) || !Number.isInteger(amount)) {
    throw new Error('Invalid calendar date');
  }
  const parsed = new Date(value + 'T00:00:00.000Z');
  parsed.setUTCDate(parsed.getUTCDate() + amount);
  return parsed.toISOString().slice(0, 10);
}

export function getInclusiveDateRangeDays(range: DateRange): number {
  if (
    !isValidDateOnly(range.from) ||
    !isValidDateOnly(range.to) ||
    range.to < range.from
  ) {
    return 0;
  }
  const start = new Date(range.from + 'T00:00:00.000Z').getTime();
  const end = new Date(range.to + 'T00:00:00.000Z').getTime();
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function getPreviousDateRange(range: DateRange): DateRange {
  const days = getInclusiveDateRangeDays(range);
  if (!days) throw new Error('Invalid calendar date range');
  return {
    from: addDateOnlyDays(range.from, -days),
    to: addDateOnlyDays(range.from, -1),
  };
}

export function getTodayInTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return (
    String(values.year) + '-' + String(values.month) + '-' + String(values.day)
  );
}
