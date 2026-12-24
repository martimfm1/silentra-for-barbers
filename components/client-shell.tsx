'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { Toaster } from '@/components/ui/sonner';
import { QueryProvider } from '@/components/providers/query-provider';
import { CookieConsentManager } from '@/components/privacy/cookie-consent-manager';
import { CursorFollowHint } from '@/components/ui/cursor-follow-hint';
import { HapticsProvider } from '@/components/haptics-provider';
import { createClient } from '@/lib/supabase/client';
import {
  identifyProductUser,
  resetProductUser,
} from '@/lib/observability/posthog';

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

function PostHogUserIdentification() {
  const identifiedUserId = useRef<string | null>(null);

  useEffect(() => {
    const supabase = createClient();

    const identifyUser = (user: User | null) => {
      if (!user || identifiedUserId.current === user.id) return;

      if (identifiedUserId.current) resetProductUser();

      identifyProductUser({ id: user.id });
      identifiedUserId.current = user.id;
    };

    const syncCurrentUser = () => {
      void supabase.auth
        .getUser()
        .then(({ data: { user } }) => identifyUser(user));
    };

    syncCurrentUser();
    const handleConsentChange = (event: Event) => {
      const consent = (event as CustomEvent<{ analytics?: boolean }>).detail;
      if (consent?.analytics === true) {
        identifiedUserId.current = null;
        syncCurrentUser();
      } else if (consent?.analytics === false) {
        resetProductUser();
        identifiedUserId.current = null;
      }
    };
    window.addEventListener(
      'silentra:analytics-consent-changed',
      handleConsentChange,
    );

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        if (session?.user) {
          identifyUser(session.user);
        } else if (event === 'SIGNED_OUT') {
          resetProductUser();
          identifiedUserId.current = null;
        }
      },
    );

    return () => {
      window.removeEventListener(
        'silentra:analytics-consent-changed',
        handleConsentChange,
      );
      subscription.unsubscribe();
    };
  }, []);

  return null;
}

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Consent must remain available on every route, including direct homepage/dashboard visits.
  const showCookieConsent = true;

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
