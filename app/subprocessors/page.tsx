import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { subprocessorsPolicy } from '@/lib/legal/additional-policies';


export const metadata = pageMetadata('/subprocessors');

export default function SubprocessorsPage() {
  return (
    <LegalDocumentPage
      title={{ pt: 'Lista de Subprocessadores', en: 'Subprocessor List' }}
      subtitle={{
        pt: 'Que fornecedores podem intervir, para que servem e quando são ativados.',
        en: 'Which providers may be involved, what they do, and when they are activated.',
      }}
      documentByLocale={subprocessorsPolicy}
      highlights={[
        {
          label: { pt: 'Serviços essenciais', en: 'Core providers' },
          value: {
            pt: 'Vercel e Supabase suportam a plataforma; Mapbox e CARTO podem ser utilizados para pesquisa de moradas e mapas.',
            en: 'Vercel and Supabase run the platform; Mapbox and CARTO may be used for address search and maps.',
          },
        },
        {
          label: { pt: 'Pagamentos e email', en: 'Payments and email' },
          value: {
            pt: 'A faturação manual é o modo predefinido; Stripe pode continuar em subscrições existentes. Resend envia email operacional.',
            en: 'Manual billing is the default; Stripe may remain in use for existing subscriptions. Resend sends operational email.',
          },
        },
        {
          label: { pt: 'Consentimento', en: 'Consent' },
          value: {
            pt: 'Vercel Analytics, PostHog e Sentry dependem de estatísticas; Whop, Trustpilot e Google Tag Manager dependem das escolhas de consentimento.',
            en: 'Vercel Analytics, PostHog, and Sentry depend on analytics consent; Whop, Trustpilot, and Google Tag Manager depend on the applicable consent choices.',
          },
        },
      ]}
      supportLabel={{
        pt: 'Questões sobre fornecedores',
        en: 'Provider questions',
      }}
      supportValue="support@silentra.me"
    />
  );
}
