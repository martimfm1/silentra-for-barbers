import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  UsersRound,
} from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { FooterSection } from '@/components/hero/footer-section';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';

type TopicContent = {
  eyebrow: string;
  title: string;
  intro: string;
  primaryCta: string;
  secondaryCta: string;
  sections: Array<{ title: string; body: string; bullets: string[] }>;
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
    <div className="min-h-screen overflow-x-clip bg-zinc-950 text-zinc-50 antialiased">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <SiteNavbar />
      <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-28 sm:px-6 lg:px-8 lg:pt-36">
        <nav
          aria-label={locale === 'pt' ? 'Navegação estrutural' : 'Breadcrumb'}
          className="mb-6 text-xs text-zinc-500"
        >
          <Link href="/" className="transition hover:text-emerald-300">
            Silentra for Barbers
          </Link>
          <span className="mx-2" aria-hidden="true">
            /
          </span>
          <span aria-current="page">{copy.eyebrow}</span>
        </nav>
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_38%),linear-gradient(135deg,rgba(24,24,27,0.94),rgba(9,9,11,0.98))] p-6 sm:p-10 lg:p-14">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-[1.04] tracking-[-0.055em] sm:text-5xl lg:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-zinc-300 sm:text-lg">
            {copy.intro}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <TrackedMarketingLink
              href="/registo"
              ctaId={path.slice(1) + '_start_free_hero'}
              ctaLocation={path.slice(1) + '_hero'}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-200"
            >
              {copy.primaryCta}
              <ArrowRight className="size-4" />
            </TrackedMarketingLink>
            <Link
              href="/plans"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-100 transition hover:bg-white/[0.06]"
            >
              {copy.secondaryCta}
            </Link>
          </div>
          <div className="mt-8 grid gap-3 border-t border-white/10 pt-6 sm:grid-cols-3">
            {(locale === 'pt'
              ? [
                  'Plano gratuito disponível',
                  'Sem cartão para começar',
                  'O cliente reserva sem conta',
                ]
              : [
                  'Free plan available',
                  'No card to get started',
                  'Customers book without an account',
                ]
            ).map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 text-sm text-zinc-300"
              >
                <CheckCircle2 className="size-4 shrink-0 text-emerald-300" />
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-5 py-16 sm:py-20 lg:grid-cols-3">
          {copy.sections.map((section, index) => {
            const Icon = [CalendarDays, UsersRound, Clock3][index % 3];
            return (
              <article
                key={section.title}
                className="rounded-2xl border border-white/10 bg-white/[0.025] p-6"
              >
                <Icon className="size-5 text-emerald-300" aria-hidden="true" />
                <h2 className="mt-4 text-xl font-semibold tracking-tight">
                  {section.title}
                </h2>
                <p className="mt-3 text-sm leading-6 text-zinc-400">
                  {section.body}
                </p>
                <ul className="mt-5 grid gap-3">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex gap-2 text-sm leading-5 text-zinc-300"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>

        <section className="py-16 sm:py-20">
          <div className="max-w-3xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
              {locale === 'pt' ? 'Respostas claras' : 'Straight answers'}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              {copy.faqTitle}
            </h2>
          </div>
          <div className="mt-7 grid gap-3 md:grid-cols-2">
            {copy.faqs.map((faq) => (
              <article
                key={faq.question}
                className="rounded-2xl border border-white/10 bg-white/[0.025] p-5"
              >
                <h3 className="font-semibold text-white">{faq.question}</h3>
                <p className="mt-3 text-sm leading-6 text-zinc-400">
                  {faq.answer}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-[2rem] border border-emerald-300/20 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.14),transparent_38%),rgba(24,24,27,0.68)] p-6 sm:p-10 lg:flex lg:items-center lg:justify-between lg:gap-10">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              {copy.closingTitle}
            </h2>
            <p className="mt-3 text-sm leading-7 text-zinc-300 sm:text-base">
              {copy.closingBody}
            </p>
          </div>
          <TrackedMarketingLink
            href="/registo"
            ctaId={path.slice(1) + '_start_free_bottom'}
            ctaLocation={path.slice(1) + '_bottom'}
            className="mt-6 inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 lg:mt-0"
          >
            {copy.primaryCta}
            <ArrowRight className="size-4" />
          </TrackedMarketingLink>
        </section>
        <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
          <Link
            href="/software-gestao-barbearia"
            className="hover:text-emerald-300"
          >
            {locale === 'pt'
              ? 'Software de gestão para barbearias'
              : 'Barbershop management software'}
          </Link>
          <Link
            href="/agenda-online-barbearia"
            className="hover:text-emerald-300"
          >
            {locale === 'pt'
              ? 'Agenda online para barbearias'
              : 'Online booking for barbershops'}
          </Link>
          <Link
            href="/marcacoes-online-barbearia"
            className="hover:text-emerald-300"
          >
            {locale === 'pt'
              ? 'Marcações online para barbearias'
              : 'Online appointments for barbershops'}
          </Link>
          <Link href="/plans" className="hover:text-emerald-300">
            {locale === 'pt' ? 'Planos e preços' : 'Plans and pricing'}
          </Link>
        </div>
      </main>
      <FooterSection />
    </div>
  );
}
