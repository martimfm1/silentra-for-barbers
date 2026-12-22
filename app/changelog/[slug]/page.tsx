import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { SiteNavbar } from '@/components/site-navbar';
import { ChangelogArticleContent } from './article-content';
import { ChangelogArticleShare } from './article-share';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://barbers.silentra.me';

const CATEGORY_META: Record<string, { pt: string; en: string; tone: string }> =
  {
    feature: {
      pt: 'Novidade',
      en: 'New feature',
      tone: 'border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200',
    },
    improvement: {
      pt: 'Melhoria',
      en: 'Improvement',
      tone: 'border-sky-300/20 bg-sky-300/[0.08] text-sky-200',
    },
    fix: {
      pt: 'Correção',
      en: 'Fix',
      tone: 'border-amber-300/20 bg-amber-300/[0.08] text-amber-200',
    },
    security: {
      pt: 'Segurança',
      en: 'Security',
      tone: 'border-violet-300/20 bg-violet-300/[0.08] text-violet-200',
    },
    announcement: {
      pt: 'Anúncio',
      en: 'Announcement',
      tone: 'border-white/10 bg-white/[0.045] text-zinc-300',
    },
  };

type Entry = {
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  content_pt: string | null;
  content_en: string | null;
  category: string;
  published_at: string;
  updated_at: string | null;
};

type Neighbor = Pick<
  Entry,
  | 'slug'
  | 'title_pt'
  | 'title_en'
  | 'excerpt_pt'
  | 'excerpt_en'
  | 'category'
  | 'published_at'
>;

function dateLabel(value: string, isEnglish: boolean) {
  return new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function categoryLabel(category: string, isEnglish: boolean) {
  const meta = CATEGORY_META[category];
  return meta
    ? isEnglish
      ? meta.en
      : meta.pt
    : isEnglish
      ? 'Update'
      : 'Atualização';
}

function localizedTitle(
  entry: Pick<Entry, 'title_pt' | 'title_en'>,
  isEnglish: boolean,
) {
  return isEnglish ? entry.title_en || entry.title_pt : entry.title_pt;
}

function localizedExcerpt(
  entry: Pick<Entry, 'excerpt_pt' | 'excerpt_en'>,
  isEnglish: boolean,
) {
  return isEnglish ? entry.excerpt_en || entry.excerpt_pt : entry.excerpt_pt;
}

async function getPublishedEntry(slug: string) {
  const database = createAdminClient();
  return database
    .from('platform_changelog_entries')
    .select(
      'slug,title_pt,title_en,excerpt_pt,excerpt_en,content_pt,content_en,category,published_at,updated_at',
    )
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const { data, error } = await getPublishedEntry(slug);

  if (error) throw error;
  if (!data) {
    return {
      title: isEnglish ? 'Update not found' : 'Atualização não encontrada',
      robots: { index: false, follow: false },
    };
  }

  const title = localizedTitle(data as Entry, isEnglish);
  const description = localizedExcerpt(data as Entry, isEnglish);
  const canonical = SITE_URL + '/changelog/' + encodeURIComponent(slug);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: 'article',
      siteName: 'Silentra for Barbers',
      locale: isEnglish ? 'en_GB' : 'pt_PT',
      publishedTime: data.published_at,
      modifiedTime: data.updated_at || data.published_at,
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

function ArticleCategory({
  category,
  isEnglish,
}: {
  category: string;
  isEnglish: boolean;
}) {
  const meta = CATEGORY_META[category];
  return (
    <span
      className={
        'inline-flex min-h-7 items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ' +
        (meta?.tone ?? 'border-white/10 bg-white/[0.045] text-zinc-300')
      }
    >
      <span
        aria-hidden="true"
        className={
          'size-1.5 rounded-full ' +
          (category === 'feature'
            ? 'bg-emerald-300'
            : category === 'improvement'
              ? 'bg-sky-300'
              : category === 'fix'
                ? 'bg-amber-300'
                : category === 'security'
                  ? 'bg-violet-300'
                  : 'bg-zinc-400')
        }
      />
      {categoryLabel(category, isEnglish)}
    </span>
  );
}

function UpdateNavigation({
  entry,
  label,
  direction,
  isEnglish,
}: {
  entry: Neighbor;
  label: string;
  direction: 'previous' | 'next';
  isEnglish: boolean;
}) {
  const isPrevious = direction === 'previous';

  return (
    <Link
      href={'/changelog/' + encodeURIComponent(entry.slug)}
      className="group flex min-h-36 flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition-colors duration-100 hover:border-emerald-300/20 hover:bg-emerald-300/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] sm:p-6"
    >
      <div
        className={
          'flex items-center justify-between gap-3 text-xs text-zinc-400'
        }
      >
        <span className="inline-flex items-center gap-2">
          {isPrevious ? <ArrowLeft aria-hidden="true" size={14} /> : null}
          {label}
          {!isPrevious ? <ArrowRight aria-hidden="true" size={14} /> : null}
        </span>
        <span className="text-[10px] text-zinc-400">
          {dateLabel(entry.published_at, isEnglish)}
        </span>
      </div>

      <div className="mt-5">
        <div className="flex items-center gap-2">
          <ArticleCategory category={entry.category} isEnglish={isEnglish} />
        </div>
        <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-emerald-100">
          {localizedTitle(entry, isEnglish)}
        </h3>
        <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-400">
          {localizedExcerpt(entry, isEnglish)}
        </p>
      </div>
    </Link>
  );
}

export default async function ChangelogEntryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const database = createAdminClient();
  const { data, error } = await getPublishedEntry(slug);

  if (error) throw error;
  if (!data) notFound();

  const entry = data as Entry;
  const title = localizedTitle(entry, isEnglish);
  const excerpt = localizedExcerpt(entry, isEnglish);
  const content = isEnglish
    ? entry.content_en || entry.content_pt || ''
    : entry.content_pt || '';
  const category = categoryLabel(entry.category, isEnglish);
  const canonical = SITE_URL + '/changelog/' + encodeURIComponent(entry.slug);
  const contentIsDistinct = content.trim() && content.trim() !== excerpt.trim();

  const neighborFilter = 'published_at.eq.' + entry.published_at;
  const [previousResult, nextResult] = await Promise.all([
    database
      .from('platform_changelog_entries')
      .select(
        'slug,title_pt,title_en,excerpt_pt,excerpt_en,category,published_at',
      )
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .or(
        'published_at.lt.' +
          entry.published_at +
          ',and(' +
          neighborFilter +
          ',slug.gt.' +
          entry.slug +
          ')',
      )
      .order('published_at', { ascending: false })
      .order('slug', { ascending: true })
      .limit(1)
      .maybeSingle(),
    database
      .from('platform_changelog_entries')
      .select(
        'slug,title_pt,title_en,excerpt_pt,excerpt_en,category,published_at',
      )
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .or(
        'published_at.gt.' +
          entry.published_at +
          ',and(' +
          neighborFilter +
          ',slug.lt.' +
          entry.slug +
          ')',
      )
      .order('published_at', { ascending: true })
      .order('slug', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (previousResult.error) throw previousResult.error;
  if (nextResult.error) throw nextResult.error;

  const previousEntry = previousResult.data as Neighbor | null;
  const nextEntry = nextResult.data as Neighbor | null;
  const isLatest = !nextEntry;
  const modifiedAt = entry.updated_at || entry.published_at;

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': canonical + '#article',
        headline: title,
        description: excerpt,
        datePublished: entry.published_at,
        dateModified: modifiedAt,
        articleSection: category,
        inLanguage: isEnglish ? 'en-GB' : 'pt-PT',
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        author: { '@type': 'Organization', name: 'Silentra' },
        publisher: { '@type': 'Organization', name: 'Silentra for Barbers' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Silentra',
            item: SITE_URL + '/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Changelog',
            item: SITE_URL + '/changelog',
          },
          { '@type': 'ListItem', position: 3, name: title, item: canonical },
        ],
      },
    ],
  };

  const serializedStructuredData = JSON.stringify(structuredData).replace(
    /</g,
    '\\u003c',
  );

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#09090b] text-zinc-100">
      <SiteNavbar />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[34rem] bg-[radial-gradient(ellipse_at_50%_0%,rgba(16,185,129,0.095),transparent_65%)]"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializedStructuredData }}
      />

      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-20 pt-28 sm:px-6 sm:pt-32">
        <nav
          aria-label={isEnglish ? 'Breadcrumb' : 'Navegação estrutural'}
          className="mt-7 border-t border-white/[0.06] pt-5"
        >
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-5 text-zinc-400">
            <li>
              <Link
                href="/changelog"
                className="inline-flex min-h-8 items-center transition-colors hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                Changelog
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-zinc-400">{category}</li>
            <li aria-hidden="true">/</li>
            <li
              aria-current="page"
              className="max-w-full truncate text-zinc-400"
            >
              {title}
            </li>
          </ol>
        </nav>

        <article className="pb-4">
          <header className="mx-auto max-w-4xl pb-10 pt-12 text-center sm:pb-14 sm:pt-16">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <ArticleCategory
                category={entry.category}
                isEnglish={isEnglish}
              />
              {isLatest ? (
                <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1 text-[10px] font-medium text-zinc-300">
                  <Sparkles
                    aria-hidden="true"
                    size={12}
                    className="text-emerald-300"
                  />
                  {isEnglish ? 'Latest update' : 'Atualização recente'}
                </span>
              ) : null}
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <CalendarDays
                aria-hidden="true"
                size={14}
                className="text-emerald-300/75"
              />
              <time dateTime={entry.published_at}>
                {dateLabel(entry.published_at, isEnglish)}
              </time>
            </div>

            <h1 className="mx-auto mt-6 max-w-4xl text-balance text-[2.4rem] font-semibold leading-[1.08] tracking-[-0.05em] text-white sm:text-6xl sm:leading-[1.04]">
              {title}
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
              {excerpt}
            </p>

            <div
              className="mx-auto mt-8 flex max-w-[15rem] items-center justify-center gap-2"
              aria-hidden="true"
            >
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/15" />
              <span className="size-1.5 rounded-full border border-emerald-300/70" />
              <span className="size-2 rounded-full bg-emerald-300/80" />
              <span className="size-1.5 rounded-full border border-white/25" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/15" />
            </div>

            <div className="mt-7 flex justify-center">
              <ChangelogArticleShare
                title={title}
                text={excerpt}
                url={canonical}
                isEnglish={isEnglish}
              />
            </div>
          </header>

          {contentIsDistinct ? (
            <ChangelogArticleContent content={content} isEnglish={isEnglish} />
          ) : null}
        </article>

        <section
          aria-labelledby="more-updates-heading"
          className="mx-auto mt-14 max-w-4xl border-t border-white/[0.08] pt-10 sm:mt-16 sm:pt-12"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">
                {isEnglish ? 'Keep exploring' : 'Continua a descobrir'}
              </p>
              <h2
                id="more-updates-heading"
                className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white"
              >
                {isEnglish
                  ? 'More from the journal.'
                  : 'Mais capítulos do Journal.'}
              </h2>
            </div>
            <Link
              href="/changelog"
              className="inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-emerald-300 transition-colors duration-100 hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {isEnglish
                ? 'Explore all updates'
                : 'Explorar todas as atualizações'}
              <ArrowUpRight aria-hidden="true" size={14} />
            </Link>
          </div>

          {previousEntry || nextEntry ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {previousEntry ? (
                <UpdateNavigation
                  entry={previousEntry}
                  label={isEnglish ? 'Previous update' : 'Atualização anterior'}
                  direction="previous"
                  isEnglish={isEnglish}
                />
              ) : null}
              {nextEntry ? (
                <UpdateNavigation
                  entry={nextEntry}
                  label={isEnglish ? 'Next update' : 'Próxima atualização'}
                  direction="next"
                  isEnglish={isEnglish}
                />
              ) : null}
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-white/10 px-5 py-7 text-sm leading-6 text-zinc-400">
              {isEnglish
                ? 'This is the first published chapter. More updates will appear here as Silentra evolves.'
                : 'Este é o primeiro capítulo publicado. As próximas novidades serão acrescentadas à medida que a Silentra evolui.'}
            </p>
          )}
        </section>

        <footer className="mx-auto mt-16 max-w-4xl border-t border-white/[0.06] pt-6 text-center sm:mt-20">
          <Link
            href="/changelog"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-4 text-sm font-semibold text-zinc-300 transition-colors duration-100 hover:border-emerald-300/20 hover:bg-emerald-300/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <ArrowLeft aria-hidden="true" size={14} />
            {isEnglish
              ? 'Back to all updates'
              : 'Voltar a todas as atualizações'}
          </Link>
          <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">
            SILENTRA JOURNAL ·{' '}
            {isEnglish
              ? 'A clearer view of what is changing.'
              : 'Uma visão clara do que está a mudar.'}
          </p>
        </footer>
      </div>
    </main>
  );
}
