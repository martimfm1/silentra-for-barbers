import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';

export const PROFESSIONAL_ACCOUNT_ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

export type ProfessionalAccountRole =
  (typeof PROFESSIONAL_ACCOUNT_ROLES)[number];

export function isProfessionalAccountRole(
  role: unknown,
): role is ProfessionalAccountRole {
  return (
    typeof role === 'string' &&
    (PROFESSIONAL_ACCOUNT_ROLES as readonly string[]).includes(role)
  );
}

/**
 * Customer identities may enter the professional area only to complete a
 * valid, same-origin team invitation. Ordinary customer access stays on
 * /my-bookings and never becomes a professional session.
 */
export function isProfessionalInviteRedirect(value: unknown): boolean {
  const destination = sanitizeInviteRedirect(value);
  return (
    destination === '/team-invite/accept' ||
    Boolean(destination?.startsWith('/onboarding?invite='))
  );
}
