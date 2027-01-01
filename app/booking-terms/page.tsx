import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { bookingPolicy } from '@/lib/legal/additional-policies';


export const metadata = pageMetadata('/booking-terms');

export default function BookingTermsPage() {
  return (
    <LegalDocumentPage
      title={{ pt: 'Política de Reservas', en: 'Booking Policy' }}
      subtitle={{
        pt: 'O que deves saber antes de marcares um serviço numa barbearia através da Silentra.',
        en: 'What to know before booking a service at a barbershop through Silentra.',
      }}
      documentByLocale={bookingPolicy}
      highlights={[
        {
          label: { pt: 'Quem presta o serviço', en: 'Service provider' },
          value: {
            pt: 'A barbearia escolhida é responsável pelo serviço e pelas condições da marcação.',
            en: 'The selected barbershop is responsible for the service and booking conditions.',
          },
        },
        {
          label: { pt: 'Cancelamentos', en: 'Cancellations' },
          value: {
            pt: 'O prazo e as condições são definidos pela barbearia e apresentados antes da confirmação.',
            en: 'Notice periods and conditions are set by the barbershop and shown before confirmation.',
          },
        },
        {
          label: { pt: 'Pré-pagamento', en: 'Prepayment' },
          value: {
            pt: 'Quando existe MB WAY, o pagamento é feito diretamente à barbearia.',
            en: 'Where MB WAY is offered, payment is made directly to the barbershop.',
          },
        },
      ]}
      supportLabel={{ pt: 'Ajuda sobre a marcação', en: 'Booking support' }}
      supportValue="support@silentra.me"
    />
  );
}
