import { toZonedDateTimeUtc } from '@/lib/bookings/time-zone';

export function isBeforeMinimumBookingNotice(
  date: string,
  time: string,
  minimumNoticeMinutes: number,
  now = new Date(),
  timeZone = 'Europe/Lisbon',
): boolean {
  const configuredMinutes = Number(minimumNoticeMinutes);
  const noticeMinutes = Number.isFinite(configuredMinutes)
    ? Math.max(0, Math.min(43200, Math.trunc(configuredMinutes)))
    : 0;
  const cutoff = now.getTime() + noticeMinutes * 60_000;
  const requested = toZonedDateTimeUtc(date, time.slice(0, 5), timeZone);
  return !requested || requested.getTime() < cutoff;
}
