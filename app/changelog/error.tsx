'use client';

import { publicPrimary } from '@/components/marketing/public-ui';
export default function ChangelogError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-[#101010] text-[var(--text-primary)]">
      <section className="mx-auto w-full max-w-7xl px-4 py-32 sm:px-6 lg:px-8">
        <h1 className="max-w-4xl text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
          Não foi possível abrir o histórico.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--text-secondary)]">
          Ocorreu um problema inesperado. Tenta novamente.
        </p>
        <button
          type="button"
          onClick={reset}
          className={`${publicPrimary} mt-8`}
        >
          Tentar novamente
        </button>
      </section>
    </main>
  );
}
