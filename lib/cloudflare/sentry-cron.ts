export type SentryCronMonitorConfig = {
  monitorSlug: string;
  schedule: string;
  environment: string;
  dsn?: string | null;
};

export type SentryCronCheckInStatus = 'in_progress' | 'ok' | 'error';

export type SentryCronSdk = {
  getClient(): unknown | null;
  init(options: {
    dsn: string;
    environment: string;
    defaultIntegrations: false;
    integrations: [];
    sendDefaultPii: false;
    tracesSampleRate: 0;
    maxBreadcrumbs: 0;
    autoSessionTracking: false;
  }): void;
  captureCheckIn(
    checkIn: {
      monitorSlug: string;
      status: SentryCronCheckInStatus;
      checkInId?: string;
    },
    monitorConfig: {
      schedule: { type: 'crontab'; value: string };
      timezone: 'UTC';
      checkinMargin: number;
      maxRuntime: number;
    },
  ): string | undefined;
  flush(timeout: number): Promise<boolean>;
};

export type SentryCronSdkLoader = () => Promise<SentryCronSdk>;

const CHECK_IN_FLUSH_TIMEOUT_MS = 2_000;

function createMonitorConfig(schedule: string) {
  return {
    schedule: { type: 'crontab' as const, value: schedule },
    timezone: 'UTC' as const,
    checkinMargin: 15,
    maxRuntime: 14,
  };
}

async function loadSentryCronSdk(): Promise<SentryCronSdk> {
  const sdk = await import('@sentry/nextjs');
  return sdk as unknown as SentryCronSdk;
}

function logSentryCronUnavailable(
  monitorSlug: string,
  phase: 'start' | 'finish',
  error: unknown,
): void {
  console.warn('[CLOUDFLARE_SENTRY_CRON_CHECKIN_UNAVAILABLE]', {
    monitorSlug,
    phase,
    errorName: error instanceof Error ? error.name : 'UNKNOWN',
  });
}

/**
 * Sends Sentry Cron check-ins without allowing observability failures to
 * interrupt the scheduled business operation. The payload contains only the
 * monitor slug and status; no request, customer, report or secret data.
 *
 * The monitor is created/updated by Sentry from monitorConfig on its first
 * check-in. A missing DSN intentionally disables check-ins for local preview.
 */
export async function withSentryCronCheckIn<T>(
  options: SentryCronMonitorConfig,
  operation: () => Promise<T>,
  loadSdk: SentryCronSdkLoader = loadSentryCronSdk,
): Promise<T> {
  const dsn = options.dsn?.trim();
  if (!dsn) return operation();

  let sdk: SentryCronSdk;
  let checkInId: string | undefined;
  const monitorConfig = createMonitorConfig(options.schedule);

  try {
    sdk = await loadSdk();
    if (!sdk.getClient()) {
      sdk.init({
        dsn,
        environment: options.environment,
        defaultIntegrations: false,
        integrations: [],
        sendDefaultPii: false,
        tracesSampleRate: 0,
        maxBreadcrumbs: 0,
        autoSessionTracking: false,
      });
    }

    if (!sdk.getClient()) {
      throw new Error('Sentry did not initialise a cron monitoring client.');
    }

    checkInId = sdk.captureCheckIn(
      {
        monitorSlug: options.monitorSlug,
        status: 'in_progress',
      },
      monitorConfig,
    );
    if (!checkInId) {
      throw new Error('Sentry did not return a cron check-in ID.');
    }
  } catch (error) {
    logSentryCronUnavailable(options.monitorSlug, 'start', error);
    return operation();
  }

  const finishCheckIn = async (status: 'ok' | 'error') => {
    try {
      sdk.captureCheckIn(
        {
          monitorSlug: options.monitorSlug,
          status,
          checkInId,
        },
        monitorConfig,
      );
      await sdk.flush(CHECK_IN_FLUSH_TIMEOUT_MS);
    } catch (error) {
      logSentryCronUnavailable(options.monitorSlug, 'finish', error);
    }
  };

  try {
    const result = await operation();
    await finishCheckIn('ok');
    return result;
  } catch (error) {
    await finishCheckIn('error');
    throw error;
  }
}
