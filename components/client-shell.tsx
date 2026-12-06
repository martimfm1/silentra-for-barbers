'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { Toaster } from '@/components/ui/sonner';
import { QueryProvider } from '@/components/providers/query-provider';
import { CookieConsentManager } from '@/components/privacy/cookie-consent-manager';
import { CursorFollowHint } from '@/components/ui/cursor-follow-hint';
import { HapticsProvider } from '@/components/haptics-provider';
import { createClient } from '@/lib/supabase/client';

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
    .find((part) => part.startsWith('silentra_cookie_consent='));

  if (!storedCookie) return false;

  try {
    const parsed = JSON.parse(
      decodeURIComponent(storedCookie.slice('silentra_cookie_consent='.length)),
    );
    return parsed?.analytics === true;
  } catch {
    return false;
  }
}

function PostHogUserIdentification() {
  const identifiedUserId = useRef<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const loadPostHog = async () => {
      if (
        process.env.NODE_ENV !== 'production' ||
        !hasAnalyticsConsent()
      ) {
        return null;
      }

      try {
        const posthog = await import('@/lib/observability/posthog');
        if (!active) return null;
        posthog.initializePostHog();
        return posthog;
      } catch {
        return null;
      }
    };

    const identifySession = async (session: Session | null) => {
      const user = session?.user;
      if (!user || identifiedUserId.current === user.id) return;

      const posthog = await loadPostHog();
      if (!posthog || !active) return;

      if (identifiedUserId.current) posthog.resetProductUser();

      posthog.identifyProductUser({ id: user.id });
      identifiedUserId.current = user.id;
    };

    void supabase.auth
      .getSession()
      .then(({ data: { session } }) => identifySession(session));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        if (session?.user) {
          void identifySession(session);
        } else if (event === 'SIGNED_OUT') {
          identifiedUserId.current = null;
          if (hasAnalyticsConsent()) {
            void import('@/lib/observability/posthog')
              .then(({ resetProductUser }) => resetProductUser())
              .catch(() => undefined);
          }
        }
      },
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return null;
}

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Keep the landing page visually clean; consent is presented on the deeper public pages.
  const showCookieConsent = !isDashboardRoute(pathname) && pathname !== '/';

  return (
    <HapticsProvider>
      <PostHogUserIdentification />
      <div className="min-h-screen text-zinc-50">
        <QueryProvider>{children}</QueryProvider>
        {isDashboardRoute(pathname) ? <CursorFollowHint /> : null}
        <Toaster />
        {showCookieConsent ? <CookieConsentManager /> : null}
      </div>
    </HapticsProvider>
  );
}
