import type { Metadata } from 'next';
import { Database, Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { privacyPolicy } from '@/lib/legal/privacy-policy';

const CANONICAL_URL = 'https://barbers.silentra.me/privacy';

export const metadata: Metadata = {
  title: 'Política de Privacidade | Silentra for Barbers',
  description:
    'Como a Silentra for Barbers trata dados de conta, barbearias, clientes, reservas, faturação, segurança e analytics.',
  alternates: { canonical: CANONICAL_URL },
  openGraph: {
    title: 'Privacidade | Silentra for Barbers',
    description:
      'Dados pessoais, finalidades, fundamentos jurídicos, fornecedores, conservação e direitos dos titulares.',
    url: CANONICAL_URL,
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <LegalDocumentPage
      pageLabel={{ pt: 'Privacidade', en: 'Privacy' }}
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
          icon: <Fingerprint className="size-5 text-emerald-300" />,
        },
        {
          label: { pt: 'Consentimento', en: 'Consent' },
          value: {
            pt: 'Analytics e marketing opcionais dependem das escolhas guardadas nas preferências de cookies.',
            en: 'Optional analytics and marketing depend on the choices saved in cookie preferences.',
          },
          icon: <ShieldCheck className="size-5 text-emerald-300" />,
        },
        {
          label: { pt: 'Fornecedores', en: 'Service providers' },
          value: {
            pt: 'A plataforma utiliza fornecedores tecnológicos especializados, de acordo com cada funcionalidade e configuração.',
            en: 'The platform uses specialist technology providers according to each feature and configuration.',
          },
          icon: <Database className="size-5 text-emerald-300" />,
        },
      ]}
      supportLabel={{ pt: 'Pedidos de privacidade', en: 'Privacy requests' }}
      supportValue="support@silentra.me"
      backLabel={{ pt: 'Voltar ao centro legal', en: 'Back to legal centre' }}
    />
  );
}
