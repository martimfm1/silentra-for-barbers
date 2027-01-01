import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { acceptableUsePolicy } from '@/lib/legal/acceptable-use';


export const metadata = pageMetadata('/acceptable-use');

export default function AcceptableUsePage() {
  return (
    <LegalDocumentPage
      title={{
        pt: 'Política de Utilização Aceitável',
        en: 'Acceptable Use Policy',
      }}
      subtitle={{
        pt: 'As regras para manter contas, dados, reservas e integrações seguros e usados de forma responsável.',
        en: 'The rules for keeping accounts, data, bookings, and integrations secure and responsibly used.',
      }}
      documentByLocale={acceptableUsePolicy}
      highlights={[
        {
          label: { pt: 'Acesso', en: 'Access' },
          value: {
            pt: 'Usa apenas contas, dados e permissões para os quais tens autorização.',
            en: 'Use only accounts, data, and permissions you are authorized to access.',
          },
        },
        {
          label: { pt: 'Segurança', en: 'Security' },
          value: {
            pt: 'Não contornes proteções, limites, isolamento ou controlos técnicos.',
            en: 'Do not bypass protections, limits, isolation, or technical controls.',
          },
        },
        {
          label: { pt: 'Abuso', en: 'Abuse' },
          value: {
            pt: 'Spam, fraude, scraping abusivo e acesso indevido são proibidos.',
            en: 'Spam, fraud, abusive scraping, and unauthorized access are prohibited.',
          },
        },
      ]}
      supportLabel={{
        pt: 'Questões de segurança e utilização',
        en: 'Security and acceptable-use questions',
      }}
      supportValue="support@silentra.me"
    />
  );
}
