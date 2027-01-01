'use client';

import { useEffect } from 'react';
import { publicPrimary } from '@/components/marketing/public-ui';
import { captureException } from '@/lib/observability/sentry';
import { capturePostHogException } from '@/lib/observability/posthog';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureException(error, {
      area: 'nextjs',
      action: 'route_error_boundary',
    });
    capturePostHogException(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-7xl! flex-col items-start justify-center px-4 py-24 sm:px-6 lg:px-8">
      <h1 className="text-balance text-[clamp(2.25rem,6vw,4rem)] font-semibold leading-[1.04] tracking-[-0.05em]">
        Isto não correu bem
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">
        Não foi possível carregar esta página. Tenta novamente; se continuar,
        escreve para support@silentra.me.
      </p>
      <button type="button" onClick={reset} className={publicPrimary + ' mt-8'}>
        Tentar novamente
      </button>
    </main>
  );
}
