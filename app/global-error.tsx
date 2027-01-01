'use client';

import { useEffect } from 'react';
import { captureException } from '@/lib/observability/sentry';
import { capturePostHogException } from '@/lib/observability/posthog';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureException(error, {
      area: 'nextjs',
      action: 'global_error_boundary',
    });
    capturePostHogException(error);
  }, [error]);

  return (
    <html lang="pt-PT">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          background: '#101010',
          color: '#F5F5F5',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        {/* The stylesheet may not have loaded here, so styles are inline. */}
        <main
          style={{
            boxSizing: 'border-box',
            minHeight: '100vh',
            maxWidth: '80rem',
            margin: '0 auto',
            padding: '4rem 1.5rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            justifyContent: 'center',
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(2.25rem, 6vw, 4rem)',
              fontWeight: 600,
              lineHeight: 1.04,
              letterSpacing: '-0.05em',
            }}
          >
            Isto não correu bem
          </h1>
          <p
            style={{
              margin: '1.25rem 0 2rem',
              maxWidth: '36rem',
              fontSize: '1.125rem',
              lineHeight: 1.6,
              color: '#A3A3A3',
            }}
          >
            A aplicação encontrou um problema. Tenta carregar novamente; se
            continuar, escreve para support@silentra.me.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: '3rem',
              padding: '0 1.25rem',
              border: 0,
              borderRadius: '0.75rem',
              background: '#36E6A0',
              color: '#101010',
              font: 'inherit',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}
