import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { dataProcessingAddendum } from '@/lib/legal/additional-policies';


export const metadata = pageMetadata('/dpa');

export default function DataProcessingPage() {
  return (
    <LegalDocumentPage
      title={{
        pt: 'Adenda de Tratamento de Dados (DPA)',
        en: 'Data Processing Addendum (DPA)',
      }}
      subtitle={{
        pt: 'Condições aplicáveis quando a Silentra trata dados pessoais de clientes ou profissionais por conta da barbearia.',
        en: 'Terms that apply when Silentra processes customer or professional personal data on behalf of a barbershop.',
      }}
      documentByLocale={dataProcessingAddendum}
      highlights={[
        {
          label: { pt: 'Papel da barbearia', en: 'Barbershop role' },
          value: {
            pt: 'Normalmente responsável pelo tratamento dos dados dos seus clientes.',
            en: 'Generally the controller of its customers’ data.',
          },
        },
        {
          label: { pt: 'Papel da Silentra', en: 'Silentra’s role' },
          value: {
            pt: 'Subcontratante nos tratamentos realizados por instrução da barbearia.',
            en: 'Processor for processing carried out on the barbershop’s instructions.',
          },
        },
        {
          label: { pt: 'Aceitação', en: 'Acceptance' },
          value: {
            pt: 'Este modelo deve ser validado e aceite pelas partes antes do tratamento.',
            en: 'This template must be reviewed and accepted by the parties before processing.',
          },
        },
      ]}
      supportLabel={{
        pt: 'Pedidos DPA e privacidade',
        en: 'DPA and privacy requests',
      }}
      supportValue="support@silentra.me"
    />
  );
}
