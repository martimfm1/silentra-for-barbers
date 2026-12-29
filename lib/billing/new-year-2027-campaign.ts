/**
 * Server-side configuration for the New Year 2027 Pro campaign.
 *
 * The campaign window is evaluated in the barbershop's operating timezone,
 * Europe/Lisbon, rather than the runtime/server timezone.
 */
export const NEW_YEAR_2027_PROMOTION_CODE = 'NEW2027';

export const NEW_YEAR_2027_PRO_CAMPAIGN = {
  id: 'new-year-2027-pro',
  timezone: 'Europe/Lisbon',
  startsAt: '2027-01-01',
  endsAt: '2027-01-15',
  plan: 'pro',
  interval: 'month',
  promotionalMonthlyPrice: 4.95,
  regularMonthlyPrice: 9.9,
  promotionalCycles: 3,
  currency: 'EUR',
  headline: {
    pt: 'O teu objetivo para 2027? Sair a horas.',
    en: 'Your goal for 2027? Finish work on time.',
  },
  supportingCopy: {
    pt: 'Que sobre mais tempo para ti.',
    en: 'Make more time for yourself.',
  },
} as const;

export type NewYearCampaignStatus = 'scheduled' | 'active' | 'ended';

function dateInCampaignTimezone(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: NEW_YEAR_2027_PRO_CAMPAIGN.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

/**
 * Returns the campaign state for a given instant.
 * The end date is inclusive in Europe/Lisbon.
 */
export function getNewYear2027CampaignStatus(
  now: Date = new Date(),
): NewYearCampaignStatus {
  const date = dateInCampaignTimezone(now);

  if (date < NEW_YEAR_2027_PRO_CAMPAIGN.startsAt) return 'scheduled';
  if (date > NEW_YEAR_2027_PRO_CAMPAIGN.endsAt) return 'ended';
  return 'active';
}

export function isNewYear2027CampaignActive(now: Date = new Date()): boolean {
  return getNewYear2027CampaignStatus(now) === 'active';
}
