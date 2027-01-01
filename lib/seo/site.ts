export const SITE_URL = 'https://barbers.silentra.me';
export const SITE_NAME = 'Silentra for Barbers';

/** Official profiles, already linked from the footer. */
export const OFFICIAL_PROFILES = [
  'https://www.instagram.com/silentra.barbers',
  'https://discord.gg/PwHWWyrGxe',
] as const;

export function absoluteUrl(path: string): string {
  return SITE_URL + (path.startsWith('/') ? path : `/${path}`);
}
