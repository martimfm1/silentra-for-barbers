import { cookies } from 'next/headers';

export default async function ChangelogArticleLoading() {
  const isEnglish = (await cookies()).get('locale')?.value === 'en';

  return (
    <main className="min-h-screen bg-[#101010]" aria-busy="true">
      <div className="mx-auto w-full max-w-7xl px-4 pt-32 sm:px-6 sm:pt-40 lg:px-8">
        <span className="sr-only">
          {isEnglish ? 'Loading update…' : 'A carregar a atualização…'}
        </span>
        <div className="h-16 max-w-3xl animate-pulse rounded-lg bg-[#191919] motion-reduce:animate-none sm:h-20" />
        <div className="mt-6 h-6 max-w-xl animate-pulse rounded-lg bg-[#191919] motion-reduce:animate-none" />
        <div className="mt-16 h-72 rounded-3xl animate-pulse bg-[#191919] motion-reduce:animate-none" />
      </div>
    </main>
  );
}
