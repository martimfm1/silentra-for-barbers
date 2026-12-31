import type { Metadata } from 'next';
import { AlternativesHub } from '@/components/alternatives/alternatives-hub';

export const metadata: Metadata = {
  title: 'Comparar software para barbearias | Silentra',
  description: 'Compara plataformas de agenda, marketplaces e processos manuais para barbearias. Preços, funcionalidades e condições explicados sem rodeios.',
  alternates: { canonical: 'https://barbers.silentra.me/alternatives' },
  openGraph: {
    title: 'Alternativas para barbearias | Silentra',
    description: 'Uma comparação clara de ferramentas para gerir marcações, clientes e a operação da tua barbearia.',
    url: 'https://barbers.silentra.me/alternatives',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

export default function AlternativesPage() {
  return <AlternativesHub />;
}
