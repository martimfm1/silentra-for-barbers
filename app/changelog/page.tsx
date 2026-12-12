import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Novidades e atualizações',
  description: 'Acompanha as novas funcionalidades, melhorias, correções e anúncios da Silentra for Barbers.',
  alternates: { canonical: 'https://barbers.silentra.me/changelog' },
  openGraph: {
    title: 'Novidades da Silentra for Barbers',
    description: 'Todas as novidades, melhorias e correções da plataforma num só lugar.',
    url: 'https://barbers.silentra.me/changelog',
    type: 'website',
  },
};

const categories = {
  feature: { pt: 'Nova funcionalidade', en: 'New feature', tone: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200' },
  improvement: { pt: 'Melhoria', en: 'Improvement', tone: 'border-sky-400/20 bg-sky-400/[0.08] text-sky-200' },
  fix: { pt: 'Correção', en: 'Fix', tone: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200' },
  security: { pt: 'Segurança', en: 'Security', tone: 'border-violet-400/20 bg-violet-400/[0.08] text-violet-200' },
  announcement: { pt: 'Anúncio', en: 'Announcement', tone: 'border-white/10 bg-white/[0.05] text-zinc-300' },
} as const;

type Entry = {
  id: string;
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  category: keyof typeof categories;
  featured: boolean;
  published_at: string;
};

function dateLabel(value: string, isEnglish: boolean) {
  return new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));
}

export default async function ChangelogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const selectedCategory = params.category && params.category in categories
    ? params.category as keyof typeof categories
    : null;
  const database = createAdminClient();
  let query = database
    .from('platform_changelog_entries')
    .select('id,slug,title_pt,title_en,excerpt_pt,excerpt_en,category,featured,published_at')
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('featured', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(60);
  if (selectedCategory) query = query.eq('category', selectedCategory);
  const { data, error } = await query;
  const entries = (error ? [] : data ?? []) as Entry[];

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <div className="mx-auto w-full max-w-5xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <Link href="/" className="text-xs font-semibold tracking-wide text-zinc-500 transition hover:text-emerald-300">← Silentra for Barbers</Link>
        <header className="mt-8 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">Silentra Updates</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-6xl">{isEnglish ? 'Silentra keeps moving forward.' : 'A Silentra está sempre a evoluir.'}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400">{isEnglish ? 'New features, improvements and important fixes for everyone using Silentra every day. Clear explanations, without commits or technical jargon.' : 'Novas funcionalidades, melhorias e correções importantes para quem utiliza a Silentra no dia a dia. Tudo explicado de forma clara, sem commits nem linguagem técnica.'}</p>
        </header>

        <nav aria-label="Filtrar atualizações" className="mt-10 flex gap-2 overflow-x-auto pb-2">
          <Link href="/changelog" aria-current={!selectedCategory ? 'page' : undefined} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium ${!selectedCategory ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-zinc-500 hover:text-white'}`}>{isEnglish ? 'All' : 'Todas'}</Link>
          {Object.entries(categories).map(([key, category]) => (
            <Link key={key} href={`/changelog?category=${key}`} aria-current={selectedCategory === key ? 'page' : undefined} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium ${selectedCategory === key ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-zinc-500 hover:text-white'}`}>{isEnglish ? category.en : category.pt}</Link>
          ))}
        </nav>

        <section className="mt-8 space-y-4" aria-label="Histórico de atualizações">
          {entries.map((entry) => {
            const category = categories[entry.category];
            return (
              <article key={entry.id} className={`rounded-3xl border p-5 transition sm:p-7 ${entry.featured ? 'border-emerald-400/20 bg-gradient-to-br from-emerald-400/[0.07] to-white/[0.015]' : 'border-white/[0.08] bg-white/[0.025]'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${category.tone}`}>{isEnglish ? category.en : category.pt}</span>
                  {entry.featured ? <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-zinc-400">{isEnglish ? 'Featured' : 'Em destaque'}</span> : null}
                  <time dateTime={entry.published_at} className="text-[11px] text-zinc-600">{dateLabel(entry.published_at, isEnglish)}</time>
                </div>
                <h2 className="mt-4 text-xl font-semibold tracking-tight text-white sm:text-2xl">{isEnglish ? entry.title_en || entry.title_pt : entry.title_pt}</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">{isEnglish ? entry.excerpt_en || entry.excerpt_pt : entry.excerpt_pt}</p>
                <Link href={`/changelog/${encodeURIComponent(entry.slug)}`} className="mt-5 inline-flex min-h-10 items-center text-xs font-semibold text-emerald-300 transition hover:text-emerald-200">{isEnglish ? 'Read update' : 'Ler atualização'} <span aria-hidden="true" className="ml-2">↗</span></Link>
              </article>
            );
          })}
          {entries.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/10 px-6 py-16 text-center">
              <p className="text-sm font-medium text-zinc-300">{isEnglish ? 'There are no published updates in this category yet.' : 'Ainda não existem atualizações publicadas nesta categoria.'}</p>
              <p className="mt-2 text-xs text-zinc-600">{isEnglish ? 'Relevant updates will appear here as they are released.' : 'Quando houver novidades relevantes, serão apresentadas aqui.'}</p>
            </div>
          ) : null}
        </section>
        <footer className="mt-16 border-t border-white/[0.07] pt-6 text-xs text-zinc-600">Silentra for Barbers · Transparência sobre a evolução da plataforma.</footer>
      </div>
    </main>
  );
}
