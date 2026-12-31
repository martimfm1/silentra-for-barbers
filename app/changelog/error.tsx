'use client';

export default function ChangelogError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#101010] px-5 py-16 text-zinc-100">
      <section className="w-full max-w-md text-center">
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
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-[#101010] transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]"
        >
          Tentar novamente
        </button>
      </section>
    </main>
  );
}
