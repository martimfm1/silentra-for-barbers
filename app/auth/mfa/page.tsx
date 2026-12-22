import { MfaChallenge } from '@/components/auth/mfa-challenge';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';

function sanitizeMfaDestination(value: string | undefined): string {
  if (!value) return '/dashboard';
  if (value.startsWith('/onboarding')) {
    return sanitizeInviteRedirect(value) ?? '/dashboard';
  }
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return '/dashboard';
  }
  try {
    const target = new URL(value, 'https://silentra.invalid');
    const isLoyaltyDestination =
      /^\/barbershops\/[a-z0-9][a-z0-9-]*\/loyalty\/?$/i.test(target.pathname);
    if (
      target.origin !== 'https://silentra.invalid' ||
      (target.pathname !== '/dashboard' &&
        !target.pathname.startsWith('/dashboard/') &&
        target.pathname !== '/my-bookings' &&
        target.pathname !== '/silentra-admin' &&
        !target.pathname.startsWith('/silentra-admin/') &&
        !isLoyaltyDestination)
    ) {
      return '/dashboard';
    }
    return target.pathname + target.search + target.hash;
  } catch {
    return '/dashboard';
  }
}

export default async function MfaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const requested = Array.isArray(params.next) ? params.next[0] : params.next;
  return <MfaChallenge nextPath={sanitizeMfaDestination(requested)} />;
}
