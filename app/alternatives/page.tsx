import type { Metadata } from 'next';
import { AlternativesHub } from '@/components/alternatives/alternatives-hub';

export const metadata: Metadata = {
  title: 'Comparar software para barbearias | Silentra',
  description:
    'Booksy, Fresha, Treatwell, BUK e outras opções comparadas com a Silentra pelos mesmos critérios: preço por tamanho de equipa, comissões, lembretes e gestão.',
  alternates: { canonical: 'https://barbers.silentra.me/alternatives' },
  openGraph: {
    title: 'Comparar software para barbearias | Silentra',
    description:
      'Dez opções para gerir marcações, comparadas com fontes oficiais e pelos mesmos critérios.',
    url: 'https://barbers.silentra.me/alternatives',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

export default function AlternativesPage() {
  return <AlternativesHub />;
}
