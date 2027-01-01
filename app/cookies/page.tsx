import { pageMetadata } from '@/lib/seo/metadata';
import { LegalDocumentPage } from '@/components/legal/legal-document-page';
import { cookiePolicy } from '@/lib/legal/cookie-policy';
import { CookiePreferencesLink } from '@/components/privacy/cookie-preferences-link';


export const metadata = pageMetadata('/cookies');

export default function CookiePolicyPage() {
  return (
    <LegalDocumentPage
      title={{ pt: 'Política de Cookies', en: 'Cookie Policy' }}
      subtitle={{
        pt: 'Explicamos que tecnologias usamos, quando são ativadas e como podes escolher ou retirar o consentimento.',
        en: 'We explain which technologies we use, when they are activated, and how you can choose or withdraw consent.',
      }}
      documentByLocale={cookiePolicy}
      headerAction={<CookiePreferencesLink />}
      highlights={[
        {
          label: { pt: 'Necessários', en: 'Necessary' },
          value: {
            pt: 'Sessão, autenticação, segurança e preferências essenciais.',
            en: 'Session, authentication, security, and essential preferences.',
          },
        },
        {
          label: { pt: 'Controlo', en: 'Control' },
          value: {
            pt: 'Estatísticas e marketing são opcionais e dependem da tua escolha.',
            en: 'Analytics and marketing are optional and depend on your choice.',
          },
        },
        {
          label: { pt: 'Revisão', en: 'Review' },
          value: {
            pt: 'Podes alterar as preferências nesta página, sem manter um banner fixo no ecrã.',
            en: 'You can change preferences from this page without a persistent on-screen banner.',
          },
        },
      ]}
      supportLabel={{ pt: 'Contacto de privacidade', en: 'Privacy contact' }}
      supportValue="support@silentra.me"
    />
  );
}
