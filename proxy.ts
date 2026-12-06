import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';

const PROTECTED_API_EXACT = new Set([
  '/api/stripe/subscription',
  '/api/support/conversations',
  '/api/modules/access',
  '/api/crm/tags',
  '/api/crm/clients',
  '/api/analytics',
  '/api/appointments',
  '/api/crm/segments',
  '/api/navigation/context',
  '/api/notifications/email',
  '/api/notifications/push',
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
]);

const PROTECTED_API_PREFIXES = [
  '/api/barbershops/',
  '/api/billing/',
  '/api/team/',
  '/api/appointments/',
  '/api/analytics/',
  '/api/automations/',
  '/api/enterprise/',
  '/api/dashboard/',
  '/api/_silentra-admin/',
  '/api/crm/clients/',
  '/api/marketplace/manage/',
  '/api/crm/segments/',
  '/api/notifications/push/',
  '/api/silentra-admin/',
  '/api/marketplace/orders/',
];

function requiresSupabaseProxy(pathname: string) {
  if (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/silentra-admin' ||
    pathname.startsWith('/silentra-admin/') ||
    pathname === '/onboarding' ||
    pathname.startsWith('/onboarding/')
  ) {
    return true;
  }

  return (
    PROTECTED_API_EXACT.has(pathname) ||
    PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    (pathname === '/api/marketplace/orders')
  );
}

function isEmbeddableBookingPage(pathname: string) {
  return /^\/barbershops\/[^/]+(?:\/.*)?$/.test(pathname);
}

function buildContentSecurityPolicy(nonce: string, pathname: string) {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https:`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https:",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https: wss:",
    "media-src 'self' data: blob: https:",
    "worker-src 'self' blob:",
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
  ];

  // Public barbershop pages are intentionally embeddable by partner websites.
  // All other HTML routes are protected against cross-origin framing.
  if (!isEmbeddableBookingPage(pathname)) {
    directives.push("frame-ancestors 'self'");
  }

  if (process.env.NODE_ENV === 'production') {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Keep the existing onboarding client contract while routing the legacy
  // endpoint through the server-side, hashed and expiring invite flow.
  if (pathname === '/api/onboarding/join') {
    const target = request.nextUrl.clone();
    target.pathname = '/api/onboarding/join-v2';
    return NextResponse.rewrite(target);
  }

  // Existing protected API endpoints retain their Supabase/MFA proxy flow.
  // API responses do not need a document CSP nonce.
  if (pathname.startsWith('/api/')) {
    return await proxySupabase(request);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce, pathname);
  const securityRequestHeaders = new Headers();
  securityRequestHeaders.set('x-nonce', nonce);
  securityRequestHeaders.set('Content-Security-Policy', contentSecurityPolicy);

  const response = requiresSupabaseProxy(pathname)
    ? await proxySupabase(request, securityRequestHeaders)
    : (() => {
        const headers = new Headers(request.headers);
        securityRequestHeaders.forEach((value, key) => headers.set(key, value));
        return NextResponse.next({ request: { headers } });
      })();

  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api/|_next/static|_next/image|favicon.ico|.*\\.).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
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
