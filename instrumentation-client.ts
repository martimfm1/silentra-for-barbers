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

// Keep observability out of the initial client bundle. Both SDKs are loaded
// only after the visitor has explicitly enabled analytics.
const analyticsConsent = hasAnalyticsConsent();
const sentryEnabled =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV === 'true');

if (process.env.NODE_ENV === 'production' && analyticsConsent) {
  void import('@/lib/observability/posthog')
    .then(({ initializePostHog }) => initializePostHog())
    .catch(() => undefined);
}

if (
  sentryEnabled &&
  analyticsConsent &&
  process.env.NEXT_PUBLIC_SENTRY_DSN
) {
  void import('@/lib/observability/sentry')
    .then(({ initializeSentry }) =>
      initializeSentry(process.env.NEXT_PUBLIC_SENTRY_DSN),
    )
    .catch(() => undefined);
}

type RouterTransitionArguments = Parameters<
  typeof import('@sentry/nextjs').captureRouterTransitionStart
>;

export function onRouterTransitionStart(
  ...args: RouterTransitionArguments
) {
  if (
    sentryEnabled &&
    hasAnalyticsConsent() &&
    process.env.NEXT_PUBLIC_SENTRY_DSN
  ) {
    void import('@sentry/nextjs')
      .then(({ captureRouterTransitionStart }) =>
        captureRouterTransitionStart(...args),
      )
      .catch(() => undefined);
  }
}
