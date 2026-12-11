import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfileBySlug } from '@/lib/barbershops/public-profile';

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
  return (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/silentra-admin' ||
    pathname.startsWith('/silentra-admin/') ||
    pathname === '/onboarding' ||
    pathname.startsWith('/onboarding/') ||
    PROTECTED_API_EXACT.has(pathname) ||
    PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname === '/api/marketplace/orders'
  );
}

function isLocalSupabaseOrigin() {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;

  try {
    const url = new URL(configuredUrl);
    return (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

function getEmbeddableBookingSlug(pathname: string): string | null {
  const iframeRoute = /^\\/booking-embed\\/([a-z0-9-]{1,120})\\/?$/.exec(pathname);
  if (iframeRoute) return iframeRoute[1];

  if (/^\\/barbershops\\/[^/]+\\/review\\/claim(?:\\/|$)/.test(pathname)) {
    return null;
  }

  return /^\\/barbershops\\/([^/]+)(?:\\/.*)?$/.exec(pathname)?.[1] ?? null;
}

function isEmbeddableBookingPage(pathname: string) {
  return getEmbeddableBookingSlug(pathname) !== null;
}

function requiresNoFraming(pathname: string) {
  const protectedPrefixes = [
    '/login',
    '/forgot-password',
    '/reset-password',
    '/registo',
    '/confirm-email',
    '/email-confirmed',
    '/email-confirmation-error',
    '/my-bookings',
    '/onboarding',
    '/checkout',
    '/dashboard',
    '/mensagens',
    '/silentra-admin',
    '/_silentra-admin',
  ];

  return (
    protectedPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
    ) ||
    /^\/barbershops\/[^/]+\/review\/claim(?:\/|$)/.test(pathname)
  );
}

async function resolveBookingEmbedFrameAncestors(
  request: NextRequest,
  pathname: string,
): Promise<string | null> {
  if (
    !isEmbeddableBookingPage(pathname) ||
    request.nextUrl.searchParams.get('embed') !== '1'
  ) {
    return null;
  }

  let frameAncestors = "'none'";
  const slug = getEmbeddableBookingSlug(pathname);
  if (!slug) return "'none'";

  try {
    const profile = await getPublicProfileBySlug(decodeURIComponent(slug));
    const barbershopId = profile?.barbershop_id ?? profile?.id;

    if (barbershopId) {
      const database = createAdminClient();
      const { data, error } = await database
        .from('barbershop_booking_embed_settings')
        .select('enabled,allowed_origins')
        .eq('barbershop_id', barbershopId)
        .maybeSingle();

      if (error) throw error;

      const referer = request.headers.get('referer');
      const refererOrigin = referer ? new URL(referer).origin : null;
      const allowedOrigins = Array.isArray(data?.allowed_origins)
        ? data.allowed_origins.filter(
            (origin: unknown): origin is string =>
              typeof origin === 'string' &&
              /^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(origin),
          )
        : [];

      if (
        data?.enabled === true &&
        refererOrigin &&
        allowedOrigins.includes(refererOrigin)
      ) {
        frameAncestors = ["'self'", ...allowedOrigins].join(' ');
      }
    }
  } catch (error) {
    console.error('[BOOKING_EMBED_CSP]', {
      event: 'frame_ancestors_lookup_failed',
      message: error instanceof Error ? error.message : 'UNKNOWN',
    });
  }

  return frameAncestors;
}

function buildContentSecurityPolicy(nonce: string, pathname: string, frameAncestors: string | null = null) {
  const allowLocalSupabase = isLocalSupabaseOrigin();
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https:`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https:",
    allowLocalSupabase
      ? "img-src 'self' data: blob: https: http:"
      : "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    allowLocalSupabase
      ? "connect-src 'self' https: wss: http: ws:"
      : "connect-src 'self' https: wss:",
    allowLocalSupabase
      ? "media-src 'self' data: blob: https: http:"
      : "media-src 'self' data: blob: https:",
    "worker-src 'self' blob:",
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
  ];

  if (frameAncestors !== null) {
    directives.push(`frame-ancestors ${frameAncestors}`);
  } else if (requiresNoFraming(pathname)) {
    directives.push("frame-ancestors 'none'");
  } else if (!isEmbeddableBookingPage(pathname)) {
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

  // APIs keep their existing authentication/MFA behavior and do not need a
  // document nonce. The nonce policy below applies only to HTML navigation.
  if (pathname.startsWith('/api/')) {
    return await proxySupabase(request);
  }

  if (pathname.startsWith('/booking-embed/')) {
    // This Route Handler proxies an already rendered public App Page so it can
    // attach Vary: Referer after Next.js has finished rendering. The inner
    // /barbershops request applies the full nonce + tenant-specific CSP. Do not
    // add a second, incompatible nonce/CSP policy to the outer iframe response.
    const headers = new Headers(request.headers);
    const response = NextResponse.next({ request: { headers } });
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const frameAncestors = await resolveBookingEmbedFrameAncestors(request, pathname);
  const contentSecurityPolicy = buildContentSecurityPolicy(
    nonce,
    pathname,
    frameAncestors,
  );
  const securityRequestHeaders = new Headers();
  securityRequestHeaders.set('x-nonce', nonce);
  securityRequestHeaders.set('Content-Security-Policy', contentSecurityPolicy);

  let response: NextResponse;
  if (requiresSupabaseProxy(pathname)) {
    response = await proxySupabase(request, securityRequestHeaders);
  } else {
    const headers = new Headers(request.headers);
    securityRequestHeaders.forEach((value, key) => headers.set(key, value));
    response = NextResponse.next({ request: { headers } });
  }

  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  if (frameAncestors !== null) {
    response.headers.set('Vary', 'Referer');
  }
  // A nonce is unique per request and must never be stored in a shared cache.
  response.headers.set('Cache-Control', 'private, no-store');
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
