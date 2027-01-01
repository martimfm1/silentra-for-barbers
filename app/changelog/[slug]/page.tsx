import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { SiteNavbar } from '@/components/site-navbar';
import {
  PublicHero,
  publicH2,
  publicLink,
  publicMain,
} from '@/components/marketing/public-ui';
import { ChangelogArticleContent } from './article-content';
import { ChangelogArticleShare } from './article-share';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://barbers.silentra.me';

const CATEGORY_META: Record<string, { pt: string; en: string }> = {
  feature: { pt: 'Novidade', en: 'New feature' },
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

function UpdateNavigation({
  entry,
  label,
  isEnglish,
}: {
  entry: Neighbor;
  label: string;
  isEnglish: boolean;
}) {
  return (
    <Link
      href={'/changelog/' + encodeURIComponent(entry.slug)}
      className="group block rounded-sm py-6 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] sm:grid sm:grid-cols-[14rem_1fr] sm:gap-8"
    >
      <p className="text-base leading-relaxed text-[var(--text-secondary)]">
        {label}
        <br />
        {dateLabel(entry.published_at, isEnglish)}
      </p>
      <div className="mt-3 min-w-0 sm:mt-0">
        <h3 className="text-xl font-semibold leading-snug tracking-[-0.03em] decoration-[#6F6F6F] underline-offset-4 group-hover:underline sm:text-2xl">
          {localizedTitle(entry, isEnglish)}
        </h3>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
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
    <div className="min-h-[100svh] overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializedStructuredData }}
      />
      <SiteNavbar />
      <main className={publicMain}>
        <article>
          <Link href="/changelog" className={publicLink}>
            {isEnglish ? 'All updates' : 'Todas as atualizações'}
          </Link>
          <div className="mt-6">
            <PublicHero title={title} intro={excerpt} />
          </div>
          <div className="mt-12 grid gap-10 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              {category}
              <br />
              <time dateTime={entry.published_at}>
                {dateLabel(entry.published_at, isEnglish)}
              </time>
            </p>
            <div className="min-w-0">
              {contentIsDistinct ? (
                <ChangelogArticleContent
                  content={content}
                  isEnglish={isEnglish}
                />
              ) : null}
              <ChangelogArticleShare
                title={title}
                text={excerpt}
                url={canonical}
                isEnglish={isEnglish}
              />
            </div>
          </div>
        </article>

        {previousEntry || nextEntry ? (
          <section
            aria-labelledby="more-updates-heading"
            className="mt-20 border-t border-[var(--border-strong)] pt-8"
          >
            <h2 id="more-updates-heading" className={publicH2}>
              {isEnglish ? 'More updates' : 'Mais atualizações'}
            </h2>
            <div className="mt-4 divide-y divide-[var(--border-subtle)]">
              {nextEntry ? (
                <UpdateNavigation
                  entry={nextEntry}
                  label={isEnglish ? 'Next update' : 'Próxima atualização'}
                  isEnglish={isEnglish}
                />
              ) : null}
              {previousEntry ? (
                <UpdateNavigation
                  entry={previousEntry}
                  label={isEnglish ? 'Previous update' : 'Atualização anterior'}
                  isEnglish={isEnglish}
                />
              ) : null}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
