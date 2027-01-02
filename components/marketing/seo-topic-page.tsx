import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import {
  CancelledVisual,
  ClosingVisual,
  IncomingVisual,
  ReminderVisual,
  ServicesVisual,
  ShareVisual,
} from '@/components/hero/homepage-visuals';
import { Reveal } from '@/components/motion/reveal';
import { SiteNavbar } from '@/components/site-navbar';
import {
  DetailList,
  LightPanel,
  PublicHero,
  QuestionList,
  RuledSection,
  publicDark,
  publicH2,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';

const visuals = {
  cancelled: CancelledVisual,
  closing: ClosingVisual,
  incoming: IncomingVisual,
  reminder: ReminderVisual,
  services: ServicesVisual,
  share: ShareVisual,
};

export type TopicVisual = keyof typeof visuals;

type TopicContent = {
  eyebrow: string;
  title: string;
  intro: string;
  primaryCta: string;
  secondaryCta: string;
  sections: Array<{
    title: string;
    body: string;
    visual: TopicVisual;
    points: Array<readonly [title: string, body: string]>;
  }>;
  faqTitle: string;
  faqs: Array<{ question: string; answer: string }>;
  closingTitle: string;
  closingBody: string;
};

type Props = {
  path: string;
  pageName: string;
  description: string;
  pt: TopicContent;
  en: TopicContent;
};

const SITE_URL = 'https://barbers.silentra.me';

export async function SeoTopicPage({
  path,
  pageName,
  description,
  pt,
  en,
}: Props) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  const copy = locale === 'en' ? en : pt;
  const pageUrl = SITE_URL + path;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': pageUrl + '#webpage',
        url: pageUrl,
        name: pageName,
        description,
        inLanguage: locale === 'pt' ? 'pt-PT' : 'en',
        isPartOf: { '@id': SITE_URL + '/#website' },
        about: { '@id': SITE_URL + '/#software' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Silentra for Barbers',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: copy.eyebrow,
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: copy.faqs.map(({ question, answer }) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#101010] text-[#F5F5F5] antialiased">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <SiteNavbar />
      <main className={publicMain}>
        <PublicHero title={copy.title} intro={copy.intro}>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <TrackedMarketingLink
              href="/registo"
              ctaId={path.slice(1) + '_start_free_hero'}
              ctaLocation={path.slice(1) + '_hero'}
              className={publicPrimary}
            >
              {copy.primaryCta}
            </TrackedMarketingLink>
            <Link prefetch={false} href="/plans" className={publicOutline}>
              {copy.secondaryCta}
            </Link>
          </div>
          <p className="mt-6 text-base text-[var(--text-secondary)]">
            {locale === 'pt'
              ? 'Plano gratuito, sem cartão. Os teus clientes reservam sem criar conta.'
              : 'Free plan, no card. Your customers book without an account.'}
          </p>
        </PublicHero>

        <div className="mt-20 lg:mt-32">
          {copy.sections.map((section) => {
            const Visual = visuals[section.visual];
            return (
              <RuledSection
                key={section.title}
                title={section.title}
                intro={section.body}
              >
                <Reveal className="mb-12">
                  <Visual locale={locale} />
                </Reveal>
                <DetailList items={section.points} />
              </RuledSection>
            );
          })}
          <p className="pb-12 text-sm text-[var(--text-secondary)]">
            {locale === 'pt'
              ? 'Nomes e valores de exemplo.'
              : 'Example names and amounts.'}
          </p>
        </div>

        <LightPanel className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-end lg:gap-16">
          <div>
            <h2 className={publicH2}>{copy.closingTitle}</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-[#5C5C5C]">
              {copy.closingBody}
            </p>
          </div>
          <TrackedMarketingLink
            href="/registo"
            ctaId={path.slice(1) + '_start_free_bottom'}
            ctaLocation={path.slice(1) + '_bottom'}
            className={publicDark + ' lg:justify-self-end'}
          >
            {copy.primaryCta}
          </TrackedMarketingLink>
        </LightPanel>

        <RuledSection className="mt-20 lg:mt-32" title={copy.faqTitle}>
          <QuestionList
            items={copy.faqs.map(
              ({ question, answer }) => [question, answer] as const,
            )}
          />
        </RuledSection>

        <nav
          aria-label={
            locale === 'pt' ? 'Páginas relacionadas' : 'Related pages'
          }
          className="flex flex-wrap gap-x-8 gap-y-2 border-t border-[var(--border-subtle)] pt-8"
        >
          <Link
            prefetch={false}
            href="/software-gestao-barbearia"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt'
              ? 'Software de gestão para barbearias'
              : 'Barbershop management software'}
          </Link>
          <Link
            prefetch={false}
            href="/agenda-online-barbearia"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt'
              ? 'Agenda online para barbearias'
              : 'Online booking for barbershops'}
          </Link>
          <Link
            prefetch={false}
            href="/marcacoes-online-barbearia"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt'
              ? 'Marcações online para barbearias'
              : 'Online appointments for barbershops'}
          </Link>
          <Link
            prefetch={false}
            href="/plans"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt' ? 'Planos e preços' : 'Plans and pricing'}
          </Link>
        </nav>
      </main>
    </div>
  );
}
