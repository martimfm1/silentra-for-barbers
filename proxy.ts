import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Keep the existing onboarding client contract while routing the legacy
  // endpoint through the server-side, hashed and expiring invite flow.
  if (pathname === '/api/onboarding/join') {
    const target = request.nextUrl.clone();
    target.pathname = '/api/onboarding/join-v2';
    return NextResponse.rewrite(target);
  }

  return await proxySupabase(request);
}

export const config = {
  matcher: [
    '/api/stripe/subscription',
    '/api/support/conversations',
    '/api/modules/access',
    '/api/crm/tags',
    '/api/crm/clients',
    '/api/analytics',
    '/api/appointments',
    '/dashboard/:path*',
    '/silentra-admin/:path*',
    '/onboarding/:path*',
    '/api/barbershops/:path*',
    '/api/billing/:path*',
    '/api/team/:path*',
    '/api/appointments/:path*',
    '/api/analytics/:path*',
    '/api/automations/:path*',
    '/api/enterprise/:path*',
    '/api/dashboard/:path*',
    '/api/_silentra-admin/:path*',
    '/api/crm/clients/:path*',
    '/api/marketplace/manage/:path*',
    '/api/crm/segments',
    '/api/navigation/context',
    '/api/notifications/email',
    '/api/notifications/push/:path*',
    '/api/silentra-admin/:path*',
    '/api/calendar/feed/settings',
    '/api/periodic-reports',
    '/api/messages/birthdays',
    '/api/onboarding/create',
    '/api/onboarding/draft',
    '/api/onboarding/join-v2',
    '/api/stripe/cancel',
    '/api/stripe/resume',
    '/api/stripe/invoices',
    '/api/stripe/update-plan',
    '/api/stripe/setup-intent',
    '/api/stripe/payment-methods',
    '/api/stripe/customer-portal',
    '/api/stripe/trial-eligibility',
    '/api/stripe/checkout-intent',
    '/api/stripe/checkout-promotion',
    '/api/stripe/finalize-plan-change',
    '/api/stripe/billing-summary',
    '/api/stripe/checkout-complete',
    '/api/stripe/embedded-checkout',
    '/api/marketplace/orders',
    '/api/marketplace/orders/:path*',
    '/api/onboarding/join',
  ],
};
