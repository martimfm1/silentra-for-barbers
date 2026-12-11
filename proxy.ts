import { type NextRequest, NextResponse } from 'next/server';
import { proxySupabase } from '@/lib/supabase/proxy';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfileBySlug } from '@/lib/barbershops/public-profile';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Keep the existing onboarding client contract while routing the legacy
  // endpoint through the server-side, hashed and expiring invite flow.
  if (pathname === '/api/onboarding/join') {
    const target = request.nextUrl.clone();
    target.pathname = '/api/onboarding/join-v2';
    return NextResponse.rewrite(target);
  }

  const isBookingEmbedRequest =
    pathname.startsWith('/barbershops/') &&
    request.nextUrl.searchParams.get('embed') === '1';
  const response = isBookingEmbedRequest
    ? NextResponse.next({ request })
    : await proxySupabase(request);

  // The public booking embed is the only public page allowed to opt into
  // cross-origin framing. Resolve the tenant allowlist here so CSP is emitted
  // on the actual HTTP response (a Server Component cannot set response headers).
  if (isBookingEmbedRequest) {
    const slug = pathname.slice('/barbershops/'.length).split('/')[0];
    let frameAncestors = "'none'";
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
    response.headers.set('Content-Security-Policy', `object-src 'none'; base-uri 'self'; frame-ancestors ${frameAncestors};`);
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Vary', 'Referer');
  }

  return response;
}

export const config = {
  matcher: [
    '/barbershops/:path*',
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
