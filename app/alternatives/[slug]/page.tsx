import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SiteNavbar } from '@/components/site-navbar';
import { CompetitorComparisonTemplate } from '@/components/alternatives/competitor-comparison-template';
import { alternatives, alternativesBySlug } from '@/data/alternatives';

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

  const canonical = `https://barbers.silentra.me/alternatives/${competitor.slug}`;

  return {
    title: competitor.seo.title,
    description: competitor.seo.description,
    alternates: { canonical },
    openGraph: {
      title: competitor.seo.title,
      description: competitor.seo.description,
      url: canonical,
      siteName: 'Silentra for Barbers',
      locale: 'pt_PT',
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title: competitor.seo.title,
      description: competitor.seo.description,
    },
  };
}

export default async function AlternativeDetailPage({ params }: Props) {
  const { slug } = await params;
  const competitor = alternativesBySlug[slug];

  if (!competitor) notFound();

  return (
    <>
      <SiteNavbar />
      <CompetitorComparisonTemplate competitor={competitor} />
    </>
  );
}
