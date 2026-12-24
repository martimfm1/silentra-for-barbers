'use client';

import { useEffect } from 'react';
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
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h2 className="text-xl font-semibold">Ocorreu um erro inesperado</h2>
      <p className="max-w-md text-sm text-muted-foreground">
        Não foi possível carregar esta parte da aplicação. Podes tentar novamente.
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium transition hover:bg-muted"
      >
        Tentar novamente
      </button>
    </main>
  );
}
