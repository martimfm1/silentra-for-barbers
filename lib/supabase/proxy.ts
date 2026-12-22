import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function proxySupabase(
  request: NextRequest,
  securityRequestHeaders?: Headers,
) {
  const createNextResponse = () => {
    const headers = new Headers(request.headers);
    securityRequestHeaders?.forEach((value, key) => headers.set(key, value));
    return NextResponse.next({ request: { headers } });
  };

  let response = createNextResponse();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // The browser Supabase client must read these cookies to refresh its session.
      // The separate customer-portal session cookie remains HttpOnly.
      cookieOptions: {
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = createNextResponse();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getClaims verifies the access-token signature and avoids a separate
  // Auth user lookup on projects using asymmetric JWT signing keys.
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const { pathname } = request.nextUrl;

  // A stale/rotated refresh token can survive an OS or browser upgrade.
  // Remove only Supabase Auth cookies for known invalid-session errors so the
  // next navigation starts a clean login instead of repeatedly crashing.
  const invalidRefreshTokenCodes = new Set([
    'refresh_token_not_found',
    'refresh_token_already_used',
    'session_not_found',
    'invalid_refresh_token',
  ]);
  if (claimsError && invalidRefreshTokenCodes.has(claimsError.code ?? '')) {
    console.warn('[AUTH_PROXY_INVALID_SESSION]', {
      code: claimsError.code,
      path: pathname,
    });
    const authCookieNames = request.cookies
      .getAll()
      .map((cookie) => cookie.name)
      .filter(
        (name) =>
          name.startsWith('sb-') &&
          (name.includes('auth-token') || name.includes('code-verifier')),
      );

    for (const name of authCookieNames) {
      response.cookies.set(name, '', {
        path: '/',
        maxAge: 0,
        expires: new Date(0),
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
    }

    if (
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/silentra-admin')
    ) {
      const loginResponse = NextResponse.redirect(
        new URL('/login', request.url),
      );
      for (const name of authCookieNames) {
        loginResponse.cookies.set(name, '', {
          path: '/',
          maxAge: 0,
          expires: new Date(0),
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
        });
      }
      return loginResponse;
    }
  }

  const claims = claimsError ? null : claimsData?.claims;
  const userId = typeof claims?.sub === 'string' ? claims.sub : null;

  const exactMfaProtectedApiRoutes = new Set([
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
  const mfaProtectedApiPrefixes = [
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
    '/api/notifications/push/',
    '/api/silentra-admin/',
  ];
  const isMarketplaceOrderManagementApi =
    (pathname === '/api/marketplace/orders' && request.method !== 'POST') ||
    (pathname.startsWith('/api/marketplace/orders/') &&
      !pathname.startsWith('/api/marketplace/orders/track'));
  const isMfaProtectedApi =
    exactMfaProtectedApiRoutes.has(pathname) ||
    mfaProtectedApiPrefixes.some((prefix) => pathname.startsWith(prefix)) ||
    isMarketplaceOrderManagementApi;

  if (!userId && pathname.startsWith('/onboarding')) {
    // Preserve invite tokens when an unauthenticated recipient is sent to login.
    // handleLogin validates this as a same-origin relative path before navigating.
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set(
      'redirect',
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(loginUrl);
  }

  if (
    !userId &&
    (pathname.startsWith('/dashboard') ||
      pathname.startsWith('/silentra-admin'))
  ) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (
    userId &&
    (pathname.startsWith('/dashboard') ||
      pathname.startsWith('/onboarding') ||
      pathname.startsWith('/silentra-admin') ||
      isMfaProtectedApi)
  ) {
    const { data: assurance, error: assuranceError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assuranceError) {
      console.error(
        '[AUTH_PROXY_MFA_ASSURANCE_ERROR]',
        assuranceError.code ?? 'UNKNOWN',
      );
      if (isMfaProtectedApi) {
        const denied = NextResponse.json(
          {
            code: 'MFA_CHECK_FAILED',
            error: 'Não foi possível validar a segurança desta sessão.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
        response.cookies
          .getAll()
          .forEach((cookie) => denied.cookies.set(cookie));
        return denied;
      }
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set(
        'error',
        'Não foi possível validar a segurança da sessão.',
      );
      const redirectResponse = NextResponse.redirect(loginUrl);
      response.cookies
        .getAll()
        .forEach((cookie) => redirectResponse.cookies.set(cookie));
      return redirectResponse;
    }

    if (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2') {
      if (isMfaProtectedApi) {
        const denied = NextResponse.json(
          {
            code: 'MFA_REQUIRED',
            error: 'Conclui a verificação de dois fatores antes de continuar.',
          },
          { status: 403, headers: { 'Cache-Control': 'no-store' } },
        );
        response.cookies
          .getAll()
          .forEach((cookie) => denied.cookies.set(cookie));
        return denied;
      }
      const mfaUrl = new URL('/auth/mfa', request.url);
      mfaUrl.searchParams.set('next', pathname + request.nextUrl.search);
      const redirectResponse = NextResponse.redirect(mfaUrl);
      response.cookies
        .getAll()
        .forEach((cookie) => redirectResponse.cookies.set(cookie));
      return redirectResponse;
    }
  }

  if (userId) {
    // Use the authenticated SSR client directly. Do not import browser-only DB
    // helpers into the request proxy because they cannot resolve this session.
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('barbershop_id, role')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      console.error('[AUTH_PROXY_PROFILE_LOOKUP_FAIL]', profileError.message);
    }

    const barbershopId = profile?.barbershop_id ?? null;
    const isCustomerAccount = profile?.role === 'client';

    if (
      isCustomerAccount &&
      (pathname.startsWith('/dashboard') || pathname.startsWith('/onboarding'))
    ) {
      return NextResponse.redirect(new URL('/login', request.url));
    }

    if (barbershopId) {
      response.cookies.set('barbershop_id', barbershopId, {
        path: '/',
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
      });
    } else {
      response.cookies.delete('barbershop_id');
    }

    if (pathname.startsWith('/dashboard') && !barbershopId) {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }

    if (pathname.startsWith('/onboarding') && barbershopId) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return response;
}
