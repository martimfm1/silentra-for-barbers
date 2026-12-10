'use client';

import dynamic from 'next/dynamic';
import { GOOGLE_TAG_MANAGER_ID } from '@/lib/analytics/config';

const GoogleTagManager = dynamic(
  () =>
    import('@next/third-parties/google').then(
      (module) => module.GoogleTagManager,
    ),
  { ssr: false },
);

const Analytics = dynamic(
  () =>
    import('@vercel/analytics/next').then((module) => module.Analytics),
  { ssr: false },
);

const SpeedInsights = dynamic(
  () =>
    import('@vercel/speed-insights/next').then(
      (module) => module.SpeedInsights,
    ),
  { ssr: false },
);

export function ConsentedAnalytics({
  enableGoogleTagManager,
  enableVercelTelemetry,
}: {
  enableGoogleTagManager: boolean;
  enableVercelTelemetry: boolean;
}) {
  return (
    <>
      {enableGoogleTagManager ? (
        <GoogleTagManager gtmId={GOOGLE_TAG_MANAGER_ID} />
      ) : null}
      {enableVercelTelemetry ? (
        <>
          <SpeedInsights />
          <Analytics />
        </>
      ) : null}
    </>
  );
}
