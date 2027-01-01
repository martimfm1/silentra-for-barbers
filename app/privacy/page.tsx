import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { privacyPolicy } from '@/lib/legal/privacy-policy';


export const metadata = pageMetadata('/privacy');

export default function PrivacyPage() {
  return (
    <LegalDocumentPage
      title={{ pt: 'Política de Privacidade', en: 'Privacy Policy' }}
      subtitle={{
        pt: 'Transparência sobre os dados utilizados pela plataforma, os motivos do tratamento e os direitos de quem utiliza o serviço.',
        en: 'Transparency about the data used by the platform, why it is processed, and the rights of people using the service.',
      }}
      documentByLocale={privacyPolicy}
      highlights={[
        {
          label: { pt: 'Dados de clientes', en: 'Customer data' },
          value: {
            pt: 'A barbearia é normalmente responsável pelos dados dos seus clientes e a plataforma trata-os segundo as instruções aplicáveis.',
            en: 'The barbershop is generally controller of its customers’ data; the platform processes it under the applicable instructions.',
          },
        },
        {
          label: { pt: 'Consentimento', en: 'Consent' },
          value: {
            pt: 'Analytics e marketing opcionais dependem das escolhas guardadas nas preferências de cookies.',
            en: 'Optional analytics and marketing depend on the choices saved in cookie preferences.',
          },
        },
        {
          label: { pt: 'Fornecedores', en: 'Service providers' },
          value: {
            pt: 'A plataforma utiliza fornecedores tecnológicos especializados, de acordo com cada funcionalidade e configuração.',
            en: 'The platform uses specialist technology providers according to each feature and configuration.',
          },
        },
      ]}
      supportLabel={{ pt: 'Pedidos de privacidade', en: 'Privacy requests' }}
      supportValue="support@silentra.me"
    />
  );
}
