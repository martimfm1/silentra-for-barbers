import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';

function createHomepageCspRequest(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.googletagmanager.com https://www.google-analytics.com https://t.whop.tw`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net https://*.sentry.io https://*.posthog.com https://t.whop.tw",
    "frame-src 'self' https://www.googletagmanager.com https://td.doubleclick.net https://www.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self' data: blob: https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
    "frame-ancestors 'self'",
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const cspRequest = new NextRequest(request, {
    headers: requestHeaders,
  });

  return { request: cspRequest, csp };
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The main marketing homepage is the only public route with a nonce-based
  // script policy. Booking pages remain embeddable and retain their own policy.
  if (pathname === '/') {
    const { request: cspRequest, csp } = createHomepageCspRequest(request);
    const response = await proxySupabase(cspRequest);

    response.headers.set('Content-Security-Policy', csp);
    response.headers.set(
      'Content-Security-Policy-Report-Only',
      "require-trusted-types-for 'script'; trusted-types nextjs nextjs#bundler",
    );
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }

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
    '/',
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
