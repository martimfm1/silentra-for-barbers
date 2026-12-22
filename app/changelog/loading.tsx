export default function ChangelogLoading() {
  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100" aria-busy="true">
      <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-12">
        <span className="sr-only">A carregar as atualizações da Silentra…</span>
        <div className="h-10 w-36 animate-pulse rounded-full bg-white/[0.06] motion-reduce:animate-none" />
        <header className="mx-auto max-w-3xl pb-14 pt-16 text-center sm:pt-24">
          <div className="mx-auto h-7 w-36 animate-pulse rounded-full bg-emerald-300/[0.08] motion-reduce:animate-none" />
          <div className="mx-auto mt-7 h-12 max-w-xl animate-pulse rounded-xl bg-white/[0.07] motion-reduce:animate-none sm:h-16" />
          <div className="mx-auto mt-5 h-4 max-w-lg animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="mx-auto mt-3 h-4 max-w-md animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
        </header>
        <div className="h-64 animate-pulse rounded-[1.7rem] border border-white/[0.06] bg-white/[0.025] motion-reduce:animate-none" />
        <div className="mt-12 space-y-6">
          <div className="h-8 w-64 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
          {[0, 1, 2].map((item) => (
            <div key={item} className="border-b border-white/[0.06] pb-6">
              <div className="h-3 w-28 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
              <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-white/[0.07] motion-reduce:animate-none" />
              <div className="mt-3 h-3 w-full max-w-2xl animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
