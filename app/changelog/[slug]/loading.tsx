import { cookies } from 'next/headers';

export default async function ChangelogArticleLoading() {
  const isEnglish = (await cookies()).get('locale')?.value === 'en';

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100" aria-busy="true">
      <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
        <span className="sr-only">
          {isEnglish ? 'Loading update…' : 'A carregar a atualização…'}
        </span>
        <div className="flex items-center justify-between">
          <div className="h-10 w-32 animate-pulse rounded-full bg-white/[0.06] motion-reduce:animate-none" />
          <div className="h-10 w-28 animate-pulse rounded-full bg-white/[0.06] motion-reduce:animate-none" />
        </div>
        <header className="mx-auto max-w-4xl pb-12 pt-16 text-center sm:pt-20">
          <div className="mx-auto h-7 w-32 animate-pulse rounded-full bg-emerald-300/[0.08] motion-reduce:animate-none" />
          <div className="mx-auto mt-5 h-3 w-36 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="mx-auto mt-8 h-12 max-w-3xl animate-pulse rounded-xl bg-white/[0.07] motion-reduce:animate-none sm:h-16" />
          <div className="mx-auto mt-5 h-4 max-w-xl animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="mx-auto mt-3 h-4 max-w-md animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="mx-auto mt-8 h-11 w-56 animate-pulse rounded-full bg-white/[0.06] motion-reduce:animate-none" />
        </header>
        <div className="mx-auto mt-8 max-w-[42rem] space-y-5">
          <div className="h-3 w-24 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="h-5 w-2/3 animate-pulse rounded bg-white/[0.07] motion-reduce:animate-none" />
          <div className="h-3 w-full animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
        </div>
      </div>
    </main>
  );
}
