'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { Toaster } from '@/components/ui/sonner';
import { HapticsProvider } from '@/components/haptics-provider';
import { COOKIE_CONSENT_COOKIE, parseCookieConsent } from '@/lib/privacy/cookie-consent';
import { hasSupabaseBrowserSession } from '@/lib/supabase/has-browser-session';

const QueryProvider = dynamic(
  () =>
    import('@/components/providers/query-provider').then(
      (module) => module.QueryProvider,
    ),
);

const CookieConsentManager = dynamic(
  () =>
    import('@/components/privacy/cookie-consent-manager').then(
      (module) => module.CookieConsentManager,
    ),
);

const CursorFollowHint = dynamic(
  () =>
    import('@/components/ui/cursor-follow-hint').then(
      (module) => module.CursorFollowHint,
    ),
  { ssr: false },
);

const dashboardRoutePrefixes = [
  '/dashboard',
  '/silentra-admin',
  '/_silentra-admin',
  '/silentra_admin',
] as const;

function isDashboardRoute(pathname: string | null) {
  return Boolean(
    pathname &&
      dashboardRoutePrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      ),
  );
}

function hasAnalyticsConsent() {
  const storedCookie = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_CONSENT_COOKIE}=`));

  return parseCookieConsent(
    storedCookie?.slice(COOKIE_CONSENT_COOKIE.length + 1),
  )?.analytics === true;
}

function PostHogUserIdentification() {
  const identifiedUserId = useRef<string | null>(null);

  useEffect(() => {
    // Identification is only useful for authenticated analytics sessions.
    // Avoid loading Supabase or PostHog for anonymous/consentless visitors.
    if (
      process.env.NODE_ENV !== 'production' ||
      !hasAnalyticsConsent() ||
      !hasSupabaseBrowserSession()
    ) {
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    const initialize = async () => {
      try {
        const [{ createClient }, posthog] = await Promise.all([
          import('@/lib/supabase/client'),
          import('@/lib/observability/posthog'),
        ]);

        if (!active) return;

        posthog.initializePostHog();
        const supabase = createClient();

        const identifySession = (session: Session | null) => {
          const user = session?.user;
          if (!user || identifiedUserId.current === user.id) return;

          if (identifiedUserId.current) posthog.resetProductUser();

          posthog.identifyProductUser({ id: user.id });
          identifiedUserId.current = user.id;
        };

        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange(
          (event: AuthChangeEvent, session: Session | null) => {
            if (session?.user) {
              identifySession(session);
            } else if (event === 'SIGNED_OUT') {
              posthog.resetProductUser();
              identifiedUserId.current = null;
            }
          },
        );

        unsubscribe = () => subscription.unsubscribe();

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (active) identifySession(session);
      } catch {
        // Observability must never prevent the application shell from loading.
      }
    };

    void initialize();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return null;
}

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboard = isDashboardRoute(pathname);
  const showCookieConsent = !isDashboard && pathname !== '/';
  const needsQueryClient =
    isDashboard ||
    pathname === '/plans' ||
    pathname === '/checkout' ||
    pathname.startsWith('/checkout/');

  return (
    <HapticsProvider>
      <PostHogUserIdentification />
      <div className="min-h-screen text-zinc-50">
        {needsQueryClient ? (
          <QueryProvider>{children}</QueryProvider>
        ) : (
          children
        )}
        {isDashboard ? <CursorFollowHint /> : null}
        <Toaster />
        {showCookieConsent ? <CookieConsentManager /> : null}
      </div>
    </HapticsProvider>
  );
}
