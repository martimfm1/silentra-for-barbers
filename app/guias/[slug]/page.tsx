import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuideArticle } from '@/components/guides/guide-article';
import { JsonLd } from '@/components/seo/json-ld';
import { SiteNavbar } from '@/components/site-navbar';
import { guides, guidesBySlug } from '@/data/guides';
import { ORGANIZATION_ID, WEBSITE_ID, breadcrumbs } from '@/lib/seo/json-ld';
import { ogImagePath, pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl } from '@/lib/seo/site';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return guidesBySlug[slug] ? pageMetadata(`/guias/${slug}`) : {};
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const guide = guidesBySlug[slug];
  if (!guide) notFound();

  const path = `/guias/${guide.slug}`;
  return (
    <div
      lang="pt-PT"
      className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] antialiased"
    >
      <JsonLd
        graph={[
          {
            '@type': 'Article',
            '@id': `${absoluteUrl(path)}#article`,
            headline: guide.title,
            description: guide.seo.description,
            abstract: guide.answer,
            image: absoluteUrl(ogImagePath(path)),
            datePublished: guide.published,
            dateModified: guide.updated,
            inLanguage: 'pt-PT',
            mainEntityOfPage: absoluteUrl(path),
            isPartOf: { '@id': WEBSITE_ID },
            author: { '@id': ORGANIZATION_ID },
            publisher: { '@id': ORGANIZATION_ID },
          },
          breadcrumbs([
            { name: 'Guias', path: '/guias' },
            { name: guide.shortTitle, path },
          ]),
        ]}
      />
      <SiteNavbar />
      <GuideArticle guide={guide} />
    </div>
  );
}
