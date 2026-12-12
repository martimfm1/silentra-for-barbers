import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

type Entry = {
  slug: string;
  title_pt: string;
  excerpt_pt: string;
  content_pt: string;
  category: string;
  published_at: string;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const database = createAdminClient();
  const { data } = await database
    .from('platform_changelog_entries')
    .select('title_pt,excerpt_pt')
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (!data) return { title: 'Atualização não encontrada' };
  return {
    title: data.title_pt,
    description: data.excerpt_pt,
    alternates: { canonical: `https://barbers.silentra.me/changelog/${encodeURIComponent(slug)}` },
    openGraph: { title: data.title_pt, description: data.excerpt_pt, type: 'article' },
  };
}

export default async function ChangelogEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const database = createAdminClient();
  const { data, error } = await database
    .from('platform_changelog_entries')
    .select('slug,title_pt,excerpt_pt,content_pt,category,published_at')
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (error || !data) notFound();
  const entry = data as Entry;
  const date = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date(entry.published_at));

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <article className="mx-auto w-full max-w-3xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <Link href="/changelog" className="text-xs font-semibold text-zinc-500 transition hover:text-emerald-300">← Todas as atualizações</Link>
        <header className="mt-10 border-b border-white/[0.08] pb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">Silentra Updates · {entry.category}</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl">{entry.title_pt}</h1>
          <p className="mt-4 text-base leading-7 text-zinc-400">{entry.excerpt_pt}</p>
          <time dateTime={entry.published_at} className="mt-5 block text-xs text-zinc-600">{date}</time>
        </header>
        <div className="prose prose-invert mt-8 max-w-none whitespace-pre-wrap text-sm leading-7 text-zinc-300">{entry.content_pt}</div>
        <div className="mt-12 border-t border-white/[0.08] pt-6"><Link href="/changelog" className="text-sm font-semibold text-emerald-300 hover:text-emerald-200">← Voltar ao histórico</Link></div>
      </article>
    </main>
  );
}
