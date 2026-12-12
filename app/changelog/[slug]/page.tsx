import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const categoryLabels: Record<string, { pt: string; en: string }> = {
  feature: { pt: 'Nova funcionalidade', en: 'New feature' },
  improvement: { pt: 'Melhoria', en: 'Improvement' },
  fix: { pt: 'Correção', en: 'Fix' },
  security: { pt: 'Segurança', en: 'Security' },
  announcement: { pt: 'Anúncio', en: 'Announcement' },
};

type Entry = {
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  content_pt: string;
  content_en: string | null;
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
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const database = createAdminClient();
  const { data, error } = await database
    .from('platform_changelog_entries')
    .select('slug,title_pt,title_en,excerpt_pt,excerpt_en,content_pt,content_en,category,published_at')
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (error || !data) notFound();
  const entry = data as Entry;
  const date = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', { dateStyle: 'long' }).format(new Date(entry.published_at));
  const title = isEnglish ? entry.title_en || entry.title_pt : entry.title_pt;
  const excerpt = isEnglish ? entry.excerpt_en || entry.excerpt_pt : entry.excerpt_pt;
  const content = isEnglish ? entry.content_en || entry.content_pt : entry.content_pt;
  const categoryLabel = categoryLabels[entry.category]?.[isEnglish ? 'en' : 'pt'] ?? entry.category;

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <article className="mx-auto w-full max-w-3xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <Link href="/changelog" className="text-xs font-semibold text-zinc-500 transition hover:text-emerald-300">{isEnglish ? '← All updates' : '← Todas as atualizações'}</Link>
        <header className="mt-10 border-b border-white/[0.08] pb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">Silentra Updates · {categoryLabel}</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl">{title}</h1>
          <p className="mt-4 text-base leading-7 text-zinc-400">{excerpt}</p>
          <time dateTime={entry.published_at} className="mt-5 block text-xs text-zinc-600">{date}</time>
        </header>
        <div className="prose prose-invert mt-8 max-w-none whitespace-pre-wrap text-sm leading-7 text-zinc-300">{content}</div>
        <div className="mt-12 border-t border-white/[0.08] pt-6"><Link href="/changelog" className="text-sm font-semibold text-emerald-300 hover:text-emerald-200">{isEnglish ? '← Back to updates' : '← Voltar ao histórico'}</Link></div>
      </article>
    </main>
  );
}
