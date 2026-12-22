'use client';

export default function ChangelogError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#09090b] px-5 py-16 text-zinc-100">
      <section className="w-full max-w-md text-center">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
          SILENTRA JOURNAL
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          Não foi possível abrir o histórico.
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          Ocorreu um problema inesperado. Tenta novamente — as atualizações
          continuam guardadas.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-300 px-5 text-sm font-semibold text-[#07120d] transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
        >
          Tentar novamente
        </button>
      </section>
    </main>
  );
}
