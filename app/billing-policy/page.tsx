import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { billingPolicy } from '@/lib/legal/additional-policies';


export const metadata = pageMetadata('/billing-policy');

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
