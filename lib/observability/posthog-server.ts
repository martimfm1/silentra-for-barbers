import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

type RequestContext = {
  routerKind?: string;
  routePath?: string;
  routeType?: string;
};

const SENSITIVE_TEXT_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  /(?:\+351[\s.-]?)?(?:2[1-9][0-9]|9[0-9]{2})[\s.-]?[0-9]{3}[\s.-]?[0-9]{3}/g,
];

function redactText(value: string) {
  return SENSITIVE_TEXT_PATTERNS.reduce(
    (safe, pattern) => safe.replace(pattern, '[redacted]'),
    value,
  ).replace(/https?:\\/\\/[^\\s]+/gi, '[redacted-url]').slice(0, 1000);
}

function safePath(value: string | undefined) {
  if (!value) return undefined;
  return value
    .split('?')[0]
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '[id]')
    .replace(/\/\d+(?=\/|$)/g, '/[id]')
    .replace(/\/[a-f0-9]{24,}(?=\/|$)/gi, '/[id]')
    .slice(0, 300);
}

function hasAnalyticsConsent(request: Request) {
  const cookie = request.headers.get('cookie');
  const stored = cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_CONSENT_COOKIE + '='));
  if (!stored) return false;

  try {
    return (
      parseCookieConsent(stored.slice(COOKIE_CONSENT_COOKIE.length + 1))?.analytics === true
    );
  } catch {
    return false;
  }
}

function toException(error: unknown) {
  const value = error instanceof Error ? error : new Error(String(error));
  const frames = (value.stack ?? '')
    .split('\n')
    .slice(1, 21)
    .map((line) => {
      const match = line.match(/at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?$/);
      if (!match) return null;
      return {
        platform: 'custom',
        lang: 'javascript',
        function: (match[1] || '<anonymous>').slice(0, 160),
        filename: redactText(match[2].replace(/^file:\/\//, '')).slice(0, 300),
        lineno: Number(match[3]),
        colno: Number(match[4]),
        in_app: match[2].includes('/app/') || match[2].includes('/lib/'),
      };
    })
    .filter((frame): frame is NonNullable<typeof frame> => frame !== null);

  return {
    type: redactText(value.name || 'Error'),
    value: redactText(value.message || 'Unknown error'),
    mechanism: { handled: true, synthetic: false },
    ...(frames.length ? { stacktrace: { type: 'raw', frames } } : {}),
  };
}

/**
 * Sends server exceptions to PostHog only when the request carries analytics
 * consent. Uses the documented capture API because this project already has
 * a consent-aware PostHog client and does not install a second SDK instance.
 */
export async function capturePostHogServerException(
  error: unknown,
  request: Request | undefined,
  context?: RequestContext,
) {
  if (process.env.NODE_ENV !== 'production' || !request) return;

  const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!projectToken || !host || !hasAnalyticsConsent(request)) return;

  const errorObject = error instanceof Error ? error : new Error(String(error));
  const distinctId =
    request.headers.get('x-posthog-distinct-id') ||
    'server:' + (errorObject.name || 'Error');
  const sessionId = request.headers.get('x-posthog-session-id');
  const url = new URL(request.url);
  const routePath = safePath(context?.routePath || url.pathname);

  const properties: Record<string, unknown> = {
    distinct_id: distinctId.slice(0, 200),
    '$exception_list': [toException(error)],
    '$exception_source': 'nextjs_server',
    '$lib': 'silentra-nextjs-instrumentation',
    ...(routePath ? { '$pathname': routePath } : {}),
    ...(context?.routerKind ? { router_kind: context.routerKind } : {}),
    ...(context?.routeType ? { route_type: context.routeType } : {}),
    ...(sessionId ? { '$session_id': sessionId.slice(0, 200) } : {}),
  };

  try {
    await fetch(host.replace(/\/$/, '') + '/i/v0/e/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: projectToken,
        event: '$exception',
        properties,
      }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Observability must never affect the response or crash the request.
  }
}
