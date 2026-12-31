import { permanentRedirect } from 'next/navigation';
import { alternativesBySlug } from '@/data/alternatives';

type Props = {
  params: Promise<{ competitor: string }>;
};

export default async function LegacyCompetitorPage({ params }: Props) {
  const { competitor } = await params;
  permanentRedirect(
    alternativesBySlug[competitor]
      ? `/alternatives/${competitor}`
      : '/alternatives',
  );
}
