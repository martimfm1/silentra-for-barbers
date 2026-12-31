'use client';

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
    <main className="grid min-h-screen place-items-center bg-[#101010] px-5 py-16 text-zinc-100">
      <section className="w-full max-w-md text-center">
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          {isEnglish
            ? 'This update could not be opened.'
            : 'Não foi possível abrir esta atualização.'}
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          {isEnglish
            ? 'Something unexpected happened while loading the article. Try again or return to the update history.'
            : 'Ocorreu um problema inesperado ao carregar o artigo. Tenta novamente ou regressa ao histórico.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-[#101010] transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]"
          >
            {isEnglish ? 'Try again' : 'Tentar novamente'}
          </button>
          <Link
            href="/changelog"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/10 px-5 text-sm font-semibold text-zinc-300 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {isEnglish ? 'Back to Changelog' : 'Voltar ao Changelog'}
          </Link>
        </div>
      </section>
    </main>
  );
}
