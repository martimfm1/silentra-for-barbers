import type { EmailLanguage } from '@/lib/email/design';

const LISBON = 'Europe/Lisbon';

/** 1234.5 as "1234,50 €" in Portuguese and "€1,234.50" in English. */
export function formatEmailMoney(value: unknown, language: EmailLanguage = 'pt') {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat(language === 'en' ? 'en-IE' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number.isFinite(amount) ? amount : 0);
}

/** Full date of a calendar day stored as YYYY-MM-DD. */
export function formatEmailDay(day: string, language: EmailLanguage = 'pt') {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`));
}

/** Full date and time in the time zone of the barbershop. */
export function formatEmailDateTime(
  value: string | number | Date,
  options: { language?: EmailLanguage; timeZone?: string | null } = {},
) {
  return new Intl.DateTimeFormat(options.language === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: options.timeZone || LISBON,
  }).format(new Date(value));
}
