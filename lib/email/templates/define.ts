import type { EmailDocument, EmailLanguage } from '@/lib/email/design';

export type EmailSender = 'transactional' | 'security' | 'support' | 'billing' | 'marketing';
export type EmailValues = Record<string, string>;
/** Picks the copy for the language of the email. */
export type Translate = (pt: string, en: string) => string;

export type EmailTemplate = {
  /** Name shown in Resend. Renaming it there changes the alias. */
  name: string;
  sender: EmailSender;
  /** `null` is required when sending; a string is the fallback in Resend. */
  variables: Record<string, string | null>;
  /**
   * Values still sent by older deployments but no longer shown. They stay
   * declared so those sends are not rejected.
   */
  unused?: string[];
  subject: (v: EmailValues, t: Translate) => string;
  document: (
    v: EmailValues,
    t: Translate,
  ) => Omit<EmailDocument, 'language'> & { language?: EmailLanguage };
};

export const defineTemplates = <T extends Record<string, EmailTemplate>>(
  templates: T,
) => templates;

/** Optional rows, built with renderPanelRows. Older deployments do not send them. */
export const NO_ROWS = '';

export const SITE_URL = 'https://barbers.silentra.me';
export const PORTAL_URL = `${SITE_URL}/my-bookings`;
export const SHOPS_URL = `${SITE_URL}/barbershops`;
