import type { Metadata } from 'next';
import { Cloud, CreditCard, ShieldCheck } from 'lucide-react';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { subprocessorsPolicy } from '@/lib/legal/additional-policies';

const CANONICAL_URL = 'https://barbers.silentra.me/subprocessors';

export const metadata: Metadata = {
  title: 'Lista de Subprocessadores',
  description:
    'Fornecedores tecnológicos conhecidos que podem tratar dados pessoais ao prestar serviços à Silentra for Barbers.',
  alternates: { canonical: CANONICAL_URL },
  openGraph: {
    title: 'Lista de Subprocessadores | Silentra for Barbers',
    description:
      'Fornecedores tecnológicos conhecidos que podem tratar dados pessoais ao prestar serviços à Silentra for Barbers.',
    url: CANONICAL_URL,
    siteName: 'Silentra',
    locale: 'pt_PT',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function SubprocessorsPage() {
  return (
    <LegalDocumentPage
      pageLabel={{ pt: 'Fornecedores', en: 'Vendors' }}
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
          icon: <Cloud className="size-4" />,
        },
        {
          label: {
            pt: 'Pagamentos e comunicações',
            en: 'Payments and communications',
          },
          value: {
            pt: 'A faturação manual é o modo predefinido; Stripe pode continuar em subscrições existentes. Resend envia email operacional; Twilio entrega mensagens transacionais por WhatsApp/SMS quando os canais estão ativos.',
            en: 'Manual billing is the default; Stripe may remain in use for existing subscriptions. Resend sends operational email; Twilio delivers transactional WhatsApp/SMS when those channels are enabled.',
          },
          icon: <CreditCard className="size-4" />,
        },
        {
          label: { pt: 'Consentimento', en: 'Consent' },
          value: {
            pt: 'Vercel Analytics, PostHog e Sentry dependem de estatísticas; Whop e Google Tag Manager dependem das escolhas de consentimento.',
            en: 'Vercel Analytics, PostHog, and Sentry depend on analytics consent; Whop and Google Tag Manager depend on the applicable consent choices.',
          },
          icon: <ShieldCheck className="size-4" />,
        },
      ]}
      supportLabel={{
        pt: 'Questões sobre fornecedores',
        en: 'Provider questions',
      }}
      supportValue="support@silentra.me"
      backLabel={{ pt: 'Voltar ao centro legal', en: 'Back to legal centre' }}
    />
  );
}
