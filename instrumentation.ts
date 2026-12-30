import * as Sentry from '@sentry/nextjs';
import { productionLogger } from '@/lib/observability/logger';
import { isSentryEnabled } from '@/lib/observability/sentry';
import { capturePostHogServerException } from '@/lib/observability/posthog-server';
import {
  COOKIE_CONSENT_COOKIE,
  parseCookieConsent,
} from '@/lib/privacy/cookie-consent';

let handlersRegistered = false;

async function configurePostHogLogCapture() {
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.SILENTRA_DISABLE_POSTHOG_LOG_EXPORT === 'true') return;

  const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

  if (!projectToken) {
    return;
  }

  if (!posthogHost) {
    return;
  }

  const [logsSdk, otlpHttpExporter, resources] = await Promise.all([
    import('@opentelemetry/sdk-logs'),
    import('@opentelemetry/exporter-logs-otlp-http'),
    import('@opentelemetry/resources'),
  ]);
  const loggerProvider = new logsSdk.LoggerProvider({
    resource: resources.resourceFromAttributes({
      'service.name': 'barbershop-web',
      'deployment.environment': process.env.NODE_ENV ?? 'development',
    }),
    processors: [
      new logsSdk.BatchLogRecordProcessor({
        exporter: new otlpHttpExporter.OTLPLogExporter({
          url: `${posthogHost.replace(/\/$/, '')}/i/v1/logs`,
          headers: {
            Authorization: `Bearer ${projectToken}`,
            'Content-Type': 'application/json',
          },
        }),
      }),
    ],
  });
  const posthogLog = loggerProvider.getLogger('silentra-posthog-log-capture');

  posthogLog.emit({
    severityText: 'INFO',
    body: 'PostHog log export initialized',
    attributes: {
      event: 'posthog_log_export_initialized',
      runtime: 'nodejs',
    },
  });
  posthogLog.emit({
    severityText: 'INFO',
    body: 'Server instrumentation registered',
    attributes: {
      event: 'server_instrumentation_registered',
      runtime: 'nodejs',
    },
  });
}

export async function register() {
  if (handlersRegistered) return;
  handlersRegistered = true;

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await configurePostHogLogCapture();

    if (isSentryEnabled()) {
      await import('./sentry.server.config');

      if (process.env.NODE_ENV === 'production') {
        process.on('uncaughtException', (error) => {
          productionLogger.exception('server.uncaught_exception', error);
        });

        process.on('unhandledRejection', (reason) => {
          productionLogger.exception('server.unhandled_rejection', reason);
        });

        const noop = () => undefined;
        console.log = noop;
        console.info = noop;
        console.debug = noop;
      }
    }
  }

  if (process.env.NEXT_RUNTIME === 'edge' && isSentryEnabled()) {
    await import('./sentry.edge.config');
  }
}

function requestHasAnalyticsConsent(request: Request | undefined) {
  if (!request) return false;
  const stored = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_CONSENT_COOKIE}=`));
  return (
    parseCookieConsent(stored?.slice(COOKIE_CONSENT_COOKIE.length + 1))
      ?.analytics === true
  );
}

// Next.js 15+ surfaces caught request errors through this instrumentation hook.
export function onRequestError(
  ...args: Parameters<typeof Sentry.captureRequestError>
) {
  const request = args[1] instanceof Request ? args[1] : undefined;
  if (isSentryEnabled() && requestHasAnalyticsConsent(request)) {
    Sentry.captureRequestError(...args);
  }

  const context = args[2] as
    | { routerKind?: string; routePath?: string; routeType?: string }
    | undefined;
  void capturePostHogServerException(args[0], request, context);
}
