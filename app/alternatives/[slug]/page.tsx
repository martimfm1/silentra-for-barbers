import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/seo/json-ld';
import { SiteNavbar } from '@/components/site-navbar';
import { CompetitorComparisonTemplate } from '@/components/alternatives/competitor-comparison-template';
import { alternatives, alternativesBySlug } from '@/data/alternatives';
import { ORGANIZATION_ID, SOFTWARE_ID, breadcrumbs } from '@/lib/seo/json-ld';
import { ogImagePath, pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl } from '@/lib/seo/site';

type Props = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return alternatives.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const competitor = alternativesBySlug[slug];

  if (!competitor) return {};

  return pageMetadata(`/alternatives/${competitor.slug}`);
}

export default async function AlternativeDetailPage({ params }: Props) {
  const { slug } = await params;
  const competitor = alternativesBySlug[slug];

  if (!competitor) notFound();

  const path = `/alternatives/${competitor.slug}`;
  const url = absoluteUrl(path);

  return (
    <>
      <JsonLd
        graph={[
          {
            '@type': 'Article',
            '@id': `${url}#article`,
            headline: `Silentra ou ${competitor.name}?`,
            description: competitor.seo.description,
            image: absoluteUrl(ogImagePath(path)),
            dateModified: competitor.lastVerified,
            inLanguage: 'pt-PT',
            mainEntityOfPage: url,
            author: { '@id': ORGANIZATION_ID },
            publisher: { '@id': ORGANIZATION_ID },
            about: [
              { '@id': SOFTWARE_ID },
              {
                '@type': 'Thing',
                name: competitor.name,
                url: competitor.website,
              },
            ],
            citation: competitor.sources.map((source) => source.url),
          },
          breadcrumbs([
            { name: 'Comparar', path: '/alternatives' },
            { name: competitor.name, path },
          ]),
        ]}
      />
      <SiteNavbar />
      <CompetitorComparisonTemplate competitor={competitor} />
    </>
  );
}
