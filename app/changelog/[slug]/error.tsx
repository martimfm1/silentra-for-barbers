'use client';

import { publicOutline, publicPrimary } from '@/components/marketing/public-ui';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function ChangelogArticleError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isEnglish, setIsEnglish] = useState(false);

  useEffect(() => {
    setIsEnglish(
      document.cookie.split(';').some((item) => item.trim() === 'locale=en'),
    );
  }, []);

  return (
    <main className="min-h-screen bg-[#101010] text-[var(--text-primary)]">
      <section className="mx-auto w-full max-w-7xl px-4 py-32 sm:px-6 lg:px-8">
        <h1 className="max-w-4xl text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
          {isEnglish
            ? 'This update could not be opened.'
            : 'Não foi possível abrir esta atualização.'}
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--text-secondary)]">
          {isEnglish
            ? 'Something unexpected happened while loading the article. Try again or return to the update history.'
            : 'Ocorreu um problema inesperado ao carregar o artigo. Tenta novamente ou regressa ao histórico.'}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className={publicPrimary}>
            {isEnglish ? 'Try again' : 'Tentar novamente'}
          </button>
          <Link href="/changelog" className={publicOutline}>
            {isEnglish ? 'Back to all updates' : 'Voltar às atualizações'}
          </Link>
        </div>
      </section>
    </main>
  );
}
