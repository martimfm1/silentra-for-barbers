import 'server-only';

import * as Sentry from '@sentry/nextjs';
import { isSentryEnabled } from './sentry';
import {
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

  return runWithCronMonitor(
    Sentry as unknown as CronMonitorClient,
    monitorSlug,
    cronExpression,
    operation,
    { ...options, enabled },
  );
}
