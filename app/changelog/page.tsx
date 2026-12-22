import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { ChangelogJournal } from './changelog-journal';

export const dynamic = 'force-dynamic';

type Entry = {
  id: string;
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  content_pt: string | null;
  content_en: string | null;
  category: 'feature' | 'improvement' | 'fix' | 'security' | 'announcement';
  featured: boolean;
  published_at: string;
};

export async function generateMetadata(): Promise<Metadata> {
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const title = isEnglish
    ? 'The Silentra Journal — Product updates'
    : 'The Silentra Journal — Novidades e atualizações';
  const description = isEnglish
    ? 'Discover the latest features, improvements and fixes shaping the Silentra experience.'
    : 'Descobre as novidades, melhorias e correções que fazem a Silentra evoluir todos os dias.';

  return {
    title,
    description,
    alternates: { canonical: 'https://barbers.silentra.me/changelog' },
    openGraph: {
      title,
      description,
      url: 'https://barbers.silentra.me/changelog',
      type: 'website',
      siteName: 'Silentra for Barbers',
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function ChangelogPage() {
  const isEnglish = (await cookies()).get('locale')?.value === 'en';
  const database = createAdminClient();
  const now = new Date().toISOString();

  const [latestResult, oldestResult] = await Promise.all([
    database
      .from('platform_changelog_entries')
      .select(
        'id,slug,title_pt,title_en,excerpt_pt,excerpt_en,content_pt,content_en,category,featured,published_at',
        { count: 'exact' },
      )
      .eq('status', 'published')
      .lte('published_at', now)
      .order('published_at', { ascending: false })
      .order('slug', { ascending: true })
      .limit(8),
    database
      .from('platform_changelog_entries')
      .select('published_at')
      .eq('status', 'published')
      .lte('published_at', now)
      .order('published_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  const initialEntries = (latestResult.data ?? []) as Entry[];
  const initialCount = latestResult.count ?? 0;
  const latestYear = initialEntries[0]
    ? new Date(initialEntries[0].published_at).getUTCFullYear()
    : new Date().getUTCFullYear();
  const oldestYear = oldestResult.data
    ? new Date(oldestResult.data.published_at).getUTCFullYear()
    : latestYear;
  const availableYears =
    oldestYear < latestYear
      ? Array.from(
          { length: Math.min(20, latestYear - oldestYear + 1) },
          (_, index) => latestYear - index,
        )
      : [];

  return (
    <ChangelogJournal
      initialEntries={initialEntries}
      initialCount={initialCount}
      availableYears={availableYears}
      isEnglish={isEnglish}
      initialLoadError={Boolean(latestResult.error)}
    />
  );
}
