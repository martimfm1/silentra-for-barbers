'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
const Toaster = dynamic(
  () =>
    import('@/components/ui/sonner').then((module) => module.Toaster),
  { ssr: false, loading: () => null },
);
const CookieConsentManager = dynamic(
  () =>
    import('@/components/privacy/cookie-consent-manager').then(
      (module) => module.CookieConsentManager,
    ),
  { ssr: false, loading: () => null },
);
import { HapticsProvider } from '@/components/haptics-provider';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

const QueryProvider = dynamic(
  () =>
    import('@/components/providers/query-provider').then(
      (module) => module.QueryProvider,
    ),
);
const CursorFollowHint = dynamic(
  () =>
    import('@/components/ui/cursor-follow-hint').then(
      (module) => module.CursorFollowHint,
    ),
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

  if (!storedCookie) return false;

  return (
    parseCookieConsent(storedCookie.slice(COOKIE_CONSENT_COOKIE.length + 1))
      ?.analytics === true
  );
}

function PostHogUserIdentification() {
  const identifiedUserId = useRef<string | null>(null);
  const latestSessionUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!hasAnalyticsConsent()) return;

    let active = true;
    let posthogModule: typeof import('@/lib/observability/posthog') | null = null;
    let posthogModulePromise:
      | Promise<typeof import('@/lib/observability/posthog')>
      | null = null;

    const loadPostHog = () => {
      if (!posthogModulePromise) {
        posthogModulePromise = import('@/lib/observability/posthog').then(
          (module) => {
            posthogModule = module;
            return module;
          },
        );
      }
      return posthogModulePromise;
    };

    const identifySession = (session: Session | null) => {
      const user = session?.user;
      latestSessionUserId.current = user?.id ?? null;
      if (!user || identifiedUserId.current === user.id) return;

      void loadPostHog().then(({ identifyProductUser, resetProductUser }) => {
        if (
          !active ||
          latestSessionUserId.current !== user.id ||
          identifiedUserId.current === user.id
        ) return;

        if (identifiedUserId.current) resetProductUser();
        identifyProductUser({ id: user.id });
        identifiedUserId.current = user.id;
      });
    };

    let unsubscribe = () => {};

    void import('@/lib/supabase/client')
      .then(({ createClient }) => {
        if (!active) return;
        const supabase = createClient();

        void supabase.auth
          .getSession()
          .then(({ data: { session } }) => identifySession(session));

        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange(
          (event: AuthChangeEvent, session: Session | null) => {
            if (session?.user) {
              identifySession(session);
            } else if (event === 'SIGNED_OUT') {
              latestSessionUserId.current = null;
              posthogModule?.resetProductUser();
              identifiedUserId.current = null;
            }
          },
        );
        unsubscribe = () => subscription.unsubscribe();
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return null;
}

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dashboardRoute = isDashboardRoute(pathname);
  // Keep the landing page visually clean; consent is presented on the deeper public pages.
  const showCookieConsent = !dashboardRoute && pathname !== '/';

  return (
    <HapticsProvider>
      <PostHogUserIdentification />
      <div className="min-h-screen text-zinc-50">
        {pathname === '/' ? (
          children
        ) : (
          <QueryProvider>{children}</QueryProvider>
        )}
        {dashboardRoute ? <CursorFollowHint /> : null}
        <Toaster />
        {showCookieConsent ? <CookieConsentManager /> : null}
      </div>
    </HapticsProvider>
  );
}
