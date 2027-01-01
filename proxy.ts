import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';
import {
  getPlatformMaintenanceState,
  isPlatformAdminRequest,
} from '@/lib/internal/platform-maintenance';
import {
  PUBLIC_PAGE_CACHE_PREFIX,
  PUBLIC_PAGE_RENDER_HEADER,
  isPublicPageCacheEnabled,
  isPublicPageCacheable,
  servesDefaultPublicPage,
} from '@/lib/public-page-cache';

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
    ) || /^\/barbershops\/[^/]+\/review\/claim(?:\/|$)/.test(pathname)
  );
}

function buildContentSecurityPolicy(nonce: string, pathname: string) {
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
    "worker-src 'self' blob: data:",
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
  ];

  if (requiresNoFraming(pathname)) {
    directives.push("frame-ancestors 'none'");
  } else {
    // Public booking pages may be framed only by the same-origin embed wrapper.
    // External websites must use /embed/booking/{publicKey}, which has a per-integration allowlist.
    directives.push("frame-ancestors 'self'");
  }

  if (process.env.NODE_ENV === 'production') {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Next.js trailing-slash redirects are disabled so PostHog can preserve its
  // ingestion endpoint paths. Keep the platform's existing canonical URL behavior
  // for normal document routes.
  if (pathname.length > 1 && pathname.endsWith('/')) {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.pathname = pathname.replace(/\/+$/, '');
    return NextResponse.redirect(canonicalUrl, 308);
  }

  // The embed route emits a per-integration frame-ancestors policy itself.
  // Do not replace it with the generic document CSP in this proxy.
  if (/^\/embed\/booking\/[0-9a-f-]+$/i.test(pathname)) {
    return NextResponse.next();
  }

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

  // The cache route is internal. Send direct visits to the canonical page.
  if (
    pathname === PUBLIC_PAGE_CACHE_PREFIX ||
    pathname.startsWith(`${PUBLIC_PAGE_CACHE_PREFIX}/`)
  ) {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.pathname =
      pathname.slice(PUBLIC_PAGE_CACHE_PREFIX.length) || '/';
    return NextResponse.redirect(canonicalUrl, 308);
  }

  const publicPageCacheable =
    isPublicPageCacheEnabled() && isPublicPageCacheable(pathname);

  // The cache route renders the page once, without a nonce: it replaces the
  // per-request nonce with the hashes of the exact inline scripts it stored.
  // This branch exposes nothing private, so the header needs no secret.
  if (
    publicPageCacheable &&
    request.headers.get(PUBLIC_PAGE_RENDER_HEADER) === '1'
  ) {
    const headers = new Headers(request.headers);
    headers.delete('cookie');
    headers.delete('x-nonce');
    headers.delete('content-security-policy');
    headers.set('x-silentra-maintenance-bypass', 'false');
    const renderResponse = NextResponse.next({ request: { headers } });
    renderResponse.headers.set('Cache-Control', 'private, no-store');
    renderResponse.headers.set(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'",
    );
    return renderResponse;
  }

  let maintenanceActive = false;
  let platformAdmin = false;
  try {
    const maintenance = await getPlatformMaintenanceState();
    maintenanceActive = maintenance.active;
    if (maintenanceActive) {
      platformAdmin = await isPlatformAdminRequest(request);
    }
  } catch (error) {
    // Maintenance lookup must not take the whole platform offline if Supabase
    // is temporarily unavailable. The admin setting remains server-controlled.
    console.error('[PLATFORM_MAINTENANCE_PROXY]', error);
  }

  const maintenanceExemptPaths = new Set([
    '/login',
    '/forgot-password',
    '/reset-password',
    '/confirm-email',
    '/email-confirmed',
    '/email-confirmation-error',
  ]);
  if (
    maintenanceActive &&
    !platformAdmin &&
    pathname !== '/' &&
    !maintenanceExemptPaths.has(pathname)
  ) {
    const maintenanceUrl = request.nextUrl.clone();
    maintenanceUrl.pathname = '/';
    maintenanceUrl.search = '';
    const maintenanceNonce = Buffer.from(crypto.randomUUID()).toString(
      'base64',
    );
    const maintenanceCsp = buildContentSecurityPolicy(maintenanceNonce, '/');
    const maintenanceRequestHeaders = new Headers(request.headers);
    maintenanceRequestHeaders.set('x-nonce', maintenanceNonce);
    maintenanceRequestHeaders.set('Content-Security-Policy', maintenanceCsp);
    maintenanceRequestHeaders.set('x-silentra-maintenance-bypass', 'false');
    const maintenanceResponse = NextResponse.rewrite(maintenanceUrl, {
      request: { headers: maintenanceRequestHeaders },
    });
    maintenanceResponse.headers.set('Content-Security-Policy', maintenanceCsp);
    maintenanceResponse.headers.set('Cache-Control', 'private, no-store');
    maintenanceResponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return maintenanceResponse;
  }

  // Visitors without a session, English locale or optional tracking all get the
  // same HTML, so it comes from the cache instead of a new render.
  if (
    publicPageCacheable &&
    !maintenanceActive &&
    servesDefaultPublicPage(request)
  ) {
    const cachedUrl = request.nextUrl.clone();
    cachedUrl.pathname =
      PUBLIC_PAGE_CACHE_PREFIX + (pathname === '/' ? '' : pathname);
    cachedUrl.search = '';
    return NextResponse.rewrite(cachedUrl);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce, pathname);
  const securityRequestHeaders = new Headers();
  securityRequestHeaders.set('x-nonce', nonce);
  // Overwrite any client-supplied value. The root page uses this only to let
  // an authenticated platform administrator preview the normal homepage.
  securityRequestHeaders.set(
    'x-silentra-maintenance-bypass',
    platformAdmin ? 'true' : 'false',
  );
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
  if (maintenanceActive && !platformAdmin) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  // A nonce is unique per request and must never be stored in a shared cache.
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api/|_ph/|monitoring(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.).*)',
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
