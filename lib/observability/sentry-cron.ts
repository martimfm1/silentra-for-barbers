import 'server-only';

import * as Sentry from '@sentry/nextjs';
import { isSentryEnabled } from './sentry';
import {
  resolveCronMonitorSlug,
  runWithCronMonitor,
  type CronMonitorClient,
  type CronMonitorOptions,
} from './cron-monitor';

/**
 * Schedules Sentry check-ins from the existing Next.js server client.
 * Keep this module server-only: shared consent components also import
 * lib/observability/sentry.ts and must not pull cron instrumentation into
 * the browser bundle.
 */
export function withSentryCronMonitor<T>(
  monitorSlug: string,
  cronExpression: string,
  operation: () => Promise<T>,
  options: Omit<CronMonitorOptions<T>, 'enabled'> = {},
): Promise<T> {
  const enabled = isSentryEnabled() && Boolean(Sentry.getClient());
  const environment =
    process.env.SENTRY_ENVIRONMENT?.trim() ||
    (process.env.NODE_ENV === 'production' ? 'production' : 'development');
  const resolvedMonitorSlug = resolveCronMonitorSlug(
    monitorSlug,
    environment,
  );

  return runWithCronMonitor(
    Sentry as unknown as CronMonitorClient,
    resolvedMonitorSlug,
    cronExpression,
    operation,
    { ...options, enabled },
  );
}
