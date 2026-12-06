import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

function hasAnalyticsConsent() {
  if (typeof document === 'undefined') return false;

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

function isSentryAllowed() {
  return (
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV === 'true')
  );
}

// Keep observability SDKs out of the initial client bundle. Their own modules
// are downloaded only after the visitor has explicitly enabled analytics.
if (hasAnalyticsConsent()) {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN &&
    process.env.NEXT_PUBLIC_POSTHOG_HOST
  ) {
    void import('@/lib/observability/posthog').then(({ initializePostHog }) => {
      initializePostHog();
    });
  }

  if (isSentryAllowed() && process.env.NEXT_PUBLIC_SENTRY_DSN) {
    void import('@/lib/observability/sentry').then(({ initializeSentry }) => {
      initializeSentry(process.env.NEXT_PUBLIC_SENTRY_DSN);
    });
  }
}

export function onRouterTransitionStart(
  ...args: Parameters<
    typeof import('@sentry/nextjs').captureRouterTransitionStart
  >
) {
  if (
    isSentryAllowed() &&
    hasAnalyticsConsent() &&
    process.env.NEXT_PUBLIC_SENTRY_DSN
  ) {
    void import('@sentry/nextjs').then(({ captureRouterTransitionStart }) => {
      captureRouterTransitionStart(...args);
    });
  }
}
