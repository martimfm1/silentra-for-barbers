export type CronMonitorSchedule = {
  schedule: { type: 'crontab'; value: string };
  timezone: 'UTC';
  checkinMargin: number;
  maxRuntime: number;
};

export type CronMonitorStatus = 'in_progress' | 'ok' | 'error';

export type CronMonitorClient = {
  captureCheckIn(
    checkIn: {
      monitorSlug: string;
      status: CronMonitorStatus;
      checkInId?: string;
    },
    monitorConfig: CronMonitorSchedule,
  ): string | undefined;
  flush(timeout: number): Promise<boolean>;
};

export type CronMonitorOptions<T> = {
  enabled?: boolean;
  isSuccessful?: (result: T) => boolean;
};

const CHECK_IN_FLUSH_TIMEOUT_MS = 2_000;

export function resolveCronMonitorSlug(
  baseSlug: string,
  environment: string,
): string {
  const normalizedEnvironment =
    environment
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'development';

  if (normalizedEnvironment === 'production') return baseSlug;

  const prefix = 'silentra-for-barbers-';
  if (baseSlug.startsWith(prefix)) {
    return `${prefix}${normalizedEnvironment}-${baseSlug.slice(prefix.length)}`;
  }

  return `${baseSlug}-${normalizedEnvironment}`;
}

export function createCronMonitorSchedule(
  cronExpression: string,
): CronMonitorSchedule {
  return {
    schedule: { type: 'crontab', value: cronExpression },
    timezone: 'UTC',
    checkinMargin: 15,
    maxRuntime: 14,
  };
}

function defaultIsSuccessful<T>(result: T): boolean {
  return !(result instanceof Response) || result.ok;
}

/**
 * Wraps one scheduled operation in Sentry's two-step check-in lifecycle.
 * Only monitor metadata is sent: never request data, customer details, report
 * contents, secrets or response bodies. Monitoring failures never break jobs.
 */
export async function runWithCronMonitor<T>(
  client: CronMonitorClient,
  monitorSlug: string,
  cronExpression: string,
  operation: () => Promise<T>,
  options: CronMonitorOptions<T> = {},
): Promise<T> {
  if (options.enabled === false) return operation();

  const monitorConfig = createCronMonitorSchedule(cronExpression);
  let checkInId: string | undefined;

  try {
    checkInId = client.captureCheckIn(
      {
        monitorSlug,
        status: 'in_progress',
      },
      monitorConfig,
    );
    if (!checkInId) {
      throw new Error('Sentry did not return a cron check-in ID.');
    }
  } catch (error) {
    console.warn('[SENTRY_CRON_CHECKIN_START_FAILED]', {
      monitorSlug,
      errorName: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return operation();
  }

  const finish = async (status: 'ok' | 'error') => {
    try {
      client.captureCheckIn(
        {
          monitorSlug,
          status,
          checkInId,
        },
        monitorConfig,
      );
      await client.flush(CHECK_IN_FLUSH_TIMEOUT_MS);
    } catch (error) {
      console.warn('[SENTRY_CRON_CHECKIN_FINISH_FAILED]', {
        monitorSlug,
        status,
        errorName: error instanceof Error ? error.name : 'UNKNOWN',
      });
    }
  };

  let result: T;
  try {
    result = await operation();
  } catch (error) {
    await finish('error');
    throw error;
  }

  const successful = options.isSuccessful
    ? options.isSuccessful(result)
    : defaultIsSuccessful(result);
  await finish(successful ? 'ok' : 'error');
  return result;
}
