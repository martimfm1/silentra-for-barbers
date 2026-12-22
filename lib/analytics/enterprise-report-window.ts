export type EnterpriseReportFrequency = 'daily' | 'weekly' | 'monthly';

export type EnterpriseReportWindow = {
  frequency: EnterpriseReportFrequency;
  periodStart: string;
  periodEnd: string;
  previousStart: string;
  previousEnd: string;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function dateKeyInZone(date: Date, timeZone: string): string {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );
  return (
    String(values.year) + '-' + String(values.month) + '-' + String(values.day)
  );
}

function addDays(value: string, days: number): string {
  if (!DATE_PATTERN.test(value) || !Number.isInteger(days)) {
    throw new Error('Invalid Enterprise report date');
  }
  const date = new Date(value + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monthStart(value: string): string {
  return value.slice(0, 7) + '-01';
}

export function getEnterpriseReportWindow(
  now: Date,
  frequency: EnterpriseReportFrequency,
  timeZone: string,
): EnterpriseReportWindow | null {
  const today = dateKeyInZone(now, timeZone);
  const weekday = new Date(today + 'T00:00:00.000Z').getUTCDay();

  if (frequency === 'daily') {
    const periodStart = addDays(today, -1);
    return {
      frequency,
      periodStart,
      periodEnd: periodStart,
      previousStart: addDays(periodStart, -1),
      previousEnd: addDays(periodStart, -1),
    };
  }

  if (frequency === 'weekly') {
    if (weekday !== 1) return null;
    const currentWeekStart = addDays(today, -((weekday + 6) % 7));
    const periodStart = addDays(currentWeekStart, -7);
    const periodEnd = addDays(periodStart, 6);
    return {
      frequency,
      periodStart,
      periodEnd,
      previousStart: addDays(periodStart, -7),
      previousEnd: addDays(periodStart, -1),
    };
  }

  if (frequency === 'monthly') {
    if (today.slice(8, 10) !== '01') return null;
    const currentMonthStart = monthStart(today);
    const periodEnd = addDays(currentMonthStart, -1);
    const periodStart = monthStart(periodEnd);
    const periodDays =
      Math.floor(
        (Date.parse(periodEnd + 'T00:00:00.000Z') -
          Date.parse(periodStart + 'T00:00:00.000Z')) /
          86_400_000,
      ) + 1;
    return {
      frequency,
      periodStart,
      periodEnd,
      // The aggregation contract compares equal-length periods. This is the
      // immediately preceding window, even when calendar months differ in length.
      previousStart: addDays(periodStart, -periodDays),
      previousEnd: addDays(periodStart, -1),
    };
  }

  return null;
}
