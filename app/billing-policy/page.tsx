import type { Metadata } from 'next';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { billingPolicy } from '@/lib/legal/additional-policies';

const CANONICAL_URL = 'https://barbers.silentra.me/billing-policy';

export const metadata: Metadata = {
  title: 'Política de Faturação',
  description:
    'Regras de planos, pagamentos, renovações, cancelamentos, promoções e pedidos de reembolso da Silentra for Barbers.',
  alternates: { canonical: CANONICAL_URL },
  openGraph: {
    title: 'Política de Faturação | Silentra for Barbers',
    description:
      'Regras de planos, pagamentos, renovações, cancelamentos, promoções e pedidos de reembolso da Silentra for Barbers.',
    url: CANONICAL_URL,
    siteName: 'Silentra',
    locale: 'pt_PT',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function BillingPolicyPage() {
  return (
    <LegalDocumentPage
      title={{ pt: 'Política de Faturação', en: 'Billing Policy' }}
      subtitle={{
        pt: 'Como funcionam os pagamentos à Silentra, quando renova o plano e como pedir ajuda com a faturação.',
        en: 'How payments to Silentra work, when a plan renews, and how to get help with billing.',
      }}
      documentByLocale={billingPolicy}
      highlights={[
        {
          label: { pt: 'Preço e periodicidade', en: 'Price and interval' },
          value: {
            pt: 'Consulta o total e a data de renovação antes de confirmar no checkout.',
            en: 'Review the total and renewal date before confirming at checkout.',
          },
        },
        {
          label: { pt: 'Pagamento manual', en: 'Manual payment' },
          value: {
            pt: 'O acesso pago só é ativado depois de a Silentra confirmar o recebimento.',
            en: 'Paid access is enabled only after Silentra confirms receipt.',
          },
        },
        {
          label: { pt: 'Cancelamento', en: 'Cancellation' },
          value: {
            pt: 'Usa o fluxo da área de faturação e guarda a confirmação.',
            en: 'Use the billing area flow and keep the confirmation.',
          },
        },
      ]}
      supportLabel={{ pt: 'Suporte de faturação', en: 'Billing support' }}
      supportValue="support@silentra.me"
    />
  );
}
