import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { currentTerms } from '@/lib/legal/current-terms';


export const metadata = pageMetadata('/terms');

export default function TermsPage() {
  return (
    <LegalDocumentPage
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
        },
        {
          label: { pt: 'Reservas', en: 'Bookings' },
          value: {
            pt: 'A barbearia define disponibilidade, preços, confirmação e condições da marcação.',
            en: 'The barbershop sets availability, prices, confirmation, and booking conditions.',
          },
        },
        {
          label: { pt: 'Utilizadores', en: 'Users' },
          value: {
            pt: 'Contas para proprietários, profissionais e representantes autorizados.',
            en: 'Accounts for owners, professionals, and authorized representatives.',
          },
        },
      ]}
      supportLabel={{ pt: 'Questões sobre os Termos', en: 'Terms questions' }}
      supportValue="support@silentra.me"
    />
  );
}
