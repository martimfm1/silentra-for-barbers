export interface CloudflareCronEnvironment {
  CRON_SECRET?: string;
  ENTERPRISE_REPORTS_CRON_SECRET?: string;
  SENTRY_DSN?: string;
  NEXT_PUBLIC_SENTRY_DSN?: string;
  SENTRY_ENVIRONMENT?: string;
}

export const CLOUDFLARE_CRON_JOBS = {
  '0 0 * * *': {
    path: '/api/cron/publish-changelog',
    secret: 'CRON_SECRET',
    monitorSlug: 'silentra-for-barbers-publish-changelog',
  },
  '10 1 * * *': {
    path: '/api/cron/import-changelog',
    secret: 'CRON_SECRET',
    monitorSlug: 'silentra-for-barbers-import-changelog',
  },
  '15 8 * * *': {
    path: '/api/cron/enterprise-periodic-reports',
    secret: 'ENTERPRISE_REPORTS_CRON_SECRET',
    monitorSlug: 'silentra-for-barbers-enterprise-periodic-reports',
  },
} as const;

export type CloudflareCronJob =
  (typeof CLOUDFLARE_CRON_JOBS)[keyof typeof CLOUDFLARE_CRON_JOBS];

export function resolveCloudflareCronJob(
  expression: string,
): CloudflareCronJob | null {
  return (
    CLOUDFLARE_CRON_JOBS[
      expression as keyof typeof CLOUDFLARE_CRON_JOBS
    ] ?? null
  );
}

export function resolveCloudflareCronSecret(
  job: CloudflareCronJob,
  env: CloudflareCronEnvironment,
): string | null {
  const configuredSecret =
    job.secret === 'ENTERPRISE_REPORTS_CRON_SECRET'
      ? env.ENTERPRISE_REPORTS_CRON_SECRET?.trim() || env.CRON_SECRET?.trim()
      : env.CRON_SECRET?.trim();

  return configuredSecret || null;
}
