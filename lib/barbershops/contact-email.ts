/** Same rule as the check on public.barbershops.contact_email. */
const CONTACT_EMAIL_PATTERN = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

export type ContactEmailInput =
  | { ok: true; email: string | null }
  | { ok: false };

/** Empty clears the contact email. */
export function parseContactEmail(value: unknown): ContactEmailInput {
  if (value === null) return { ok: true, email: null };
  if (typeof value !== 'string') return { ok: false };
  const email = value.trim().toLowerCase();
  if (!email) return { ok: true, email: null };
  return email.length <= 254 && CONTACT_EMAIL_PATTERN.test(email)
    ? { ok: true, email }
    : { ok: false };
}
