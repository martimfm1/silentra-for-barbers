import type { Metadata } from 'next';
import { Scale, ShieldCheck, UsersRound } from 'lucide-react';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { currentTerms } from '@/lib/legal/current-terms';

const CANONICAL_URL = 'https://barbers.silentra.me/terms';

export const metadata: Metadata = {
  title: 'Termos e Condições | Silentra for Barbers',
  description:
    'Regras de utilização da plataforma, contas, planos, reservas, faturação, dados pessoais e responsabilidades.',
  alternates: { canonical: CANONICAL_URL },
  openGraph: {
    title: 'Termos e Condições | Silentra for Barbers',
    description:
      'Condições de utilização da plataforma de gestão e reservas para barbearias.',
    url: CANONICAL_URL,
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <LegalDocumentPage
      pageLabel={{ pt: 'Termos', en: 'Terms' }}
      title={{ pt: 'Termos e Condições', en: 'Terms and Conditions' }}
      subtitle={{
        pt: 'As regras que se aplicam às contas profissionais e à utilização da Silentra for Barbers.',
        en: 'The rules that apply to professional accounts and use of Silentra for Barbers.',
      }}
      documentByLocale={currentTerms}
      highlights={[
        {
          label: { pt: 'Plataforma tecnológica', en: 'Technology platform' },
          value: {
            pt: 'A Silentra disponibiliza software; o serviço de barbearia é prestado diretamente pela barbearia.',
            en: 'Silentra provides software; the barbershop service is provided directly by the barbershop.',
          },
          icon: <Scale className="size-4 text-emerald-300" />,
        },
        {
          label: { pt: 'Reservas', en: 'Bookings' },
          value: {
            pt: 'A barbearia define disponibilidade, preços, confirmação e condições da marcação.',
            en: 'The barbershop sets availability, prices, confirmation, and booking conditions.',
          },
          icon: <ShieldCheck className="size-4 text-emerald-300" />,
        },
        {
          label: { pt: 'Utilizadores', en: 'Users' },
          value: {
            pt: 'Contas para proprietários, profissionais e representantes autorizados.',
            en: 'Accounts for owners, professionals, and authorized representatives.',
          },
          icon: <UsersRound className="size-4 text-emerald-300" />,
        },
      ]}
      supportLabel={{ pt: 'Questões sobre os Termos', en: 'Terms questions' }}
      supportValue="support@silentra.me"
      backLabel={{ pt: 'Voltar ao centro legal', en: 'Back to legal centre' }}
    />
  );
}
