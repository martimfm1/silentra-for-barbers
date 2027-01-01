import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import { SiteNavbar } from '@/components/site-navbar';
import {
  LightPanel,
  PublicHero,
  QuestionList,
  RuledSection,
  publicH2,
  publicLink,
  publicMain,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';

const SITE_URL = 'https://barbers.silentra.me';
const PAGE_URL = SITE_URL + '/software-gestao-barbearia';

export const metadata: Metadata = {
  title: 'Software de Gestão para Barbearias',
  description:
    'Gere a tua barbearia com agenda e marcações online, equipa, clientes, lembretes e fidelização. Os clientes reservam sem conta. Começa gratuitamente.',
  keywords: [
    'software de gestão para barbearias',
    'programa para barbearia',
    'agendamento online barbearia',
    'gestão de marcações para barbeiros',
    'software para barbeiros em Portugal',
  ],
  alternates: { canonical: PAGE_URL },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    title: 'Software de Gestão para Barbearias | Silentra for Barbers',
    description:
      'Agenda, clientes, equipa e marcações online num único painel. Dá aos teus clientes uma forma simples de reservar, sem conta nem aplicação.',
    url: PAGE_URL,
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Silentra for Barbers — software de gestão para barbearias',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Software de Gestão para Barbearias | Silentra',
    description:
      'Agenda, clientes e marcações online num único painel. Começa com o plano gratuito.',
    images: ['/og-image.png'],
  },
};

const content = {
  pt: {
    eyebrow: 'Software de gestão para barbearias',
    title: 'Menos tempo na gestão. Mais tempo na cadeira.',
    intro:
      'Organiza a agenda, simplifica as marcações e mantém a operação da tua barbearia num único lugar. Os clientes reservam pelo browser, sem instalar uma app nem criar uma conta.',
    primaryCta: 'Começar grátis',
    secondaryCta: 'Comparar planos',
    reassurance: [
      'Plano gratuito disponível',
      'Sem cartão para começar',
      'Reservas sem conta do cliente',
    ],
    sectionEyebrow: 'Uma plataforma, não mais folhas e mensagens',
    sectionTitle: 'Tudo o que precisas para gerir a barbearia.',
    sectionIntro:
      'A Silentra liga a experiência de marcação às tarefas diárias do negócio, para não teres de saltar entre ferramentas.',
    features: [
      [
        'Agenda e marcações',
        'Gere disponibilidade, duração dos serviços, pausas e marcações num calendário central.',
      ],
      [
        'Clientes e equipa',
        'Mantém histórico de clientes e organiza a equipa com funções e permissões adequadas.',
      ],
      [
        'Página pública e reservas',
        'Apresenta serviços e informações da barbearia numa página que os clientes podem abrir e partilhar.',
      ],
      [
        'Confirmações e lembretes',
        'Mantém os clientes informados com confirmações, lembretes e notificações automáticas de marcações.',
      ],
      [
        'Fidelização e crescimento',
        'Cria motivos para os clientes voltarem com ferramentas de fidelização, campanhas e recompensas, conforme o plano.',
      ],
      [
        'Métricas do negócio',
        'Acompanha a atividade e os indicadores disponíveis para perceber como está a evoluir a barbearia.',
      ],
    ],
    workflowEyebrow: 'Vantagens da Silentra',
    workflowTitle: 'Mais controlo em cada etapa da operação.',
    workflow: [
      [
        'Marcações sem fricção',
        'Os clientes escolhem serviço e horário online, sem conta nem comissão por reserva.',
      ],
      [
        'Relações duradouras',
        'Histórico, pontos, recompensas e aniversários ajudam a transformar visitas em clientes regulares.',
      ],
      [
        'Controlo operacional',
        'Agenda, equipa, clientes e métricas reunidos numa única plataforma.',
      ],
    ],
    whyTitle: 'Uma experiência mais simples para quem marca.',
    whyText:
      'A Silentra acompanha toda a jornada do cliente — da primeira reserva à próxima visita — e mantém a agenda, a equipa e os indicadores do negócio alinhados.',
    benefits: [
      'Reservas online sem conta para os clientes.',
      'Sem comissões por marcação.',
      'Histórico de clientes, pontos e recompensas para incentivar o regresso.',
      'Planos que acompanham a dimensão e as necessidades da barbearia.',
    ],
    faqTitle: 'Perguntas frequentes',
    faqs: [
      [
        'O que é um software de gestão para barbearias?',
        'É uma plataforma para organizar marcações, serviços, clientes e equipa. A Silentra junta estas tarefas à página pública, às ferramentas de comunicação e às funcionalidades de crescimento disponíveis em cada plano.',
      ],
      [
        'Os clientes precisam de criar conta para marcar?',
        'Não. Os clientes podem consultar a página pública e avançar com uma marcação pelo browser, sem instalar uma app nem criar uma conta.',
      ],
      [
        'Posso começar sem pagar?',
        'Sim. O plano Free permite receber marcações ilimitadas, sem cartão e sem comissão por reserva.',
      ],
      [
        'Posso gerir uma equipa?',
        'Sim. A plataforma inclui funções e permissões para diferentes membros da equipa, associadas à barbearia.',
      ],
      [
        'A Silentra cria uma página pública para a barbearia?',
        'Sim. A barbearia pode utilizar a sua página pública. O plano Enterprise inclui também uma landing page gerida e associada ao perfil da barbearia, enquanto a subscrição estiver elegível.',
      ],
    ],
    closingTitle: 'A tua próxima marcação pode começar aqui.',
    closingText:
      'Recebe marcações online, organiza a equipa e mantém a relação com os clientes numa só plataforma.',
    closingCta: 'Criar barbearia grátis',
  },
  en: {
    eyebrow: 'Barbershop management software',
    title: 'Less time managing. More time behind the chair.',
    intro:
      'Organise your schedule, simplify bookings and keep your barbershop operations in one place. Customers book in their browser without installing an app or creating an account.',
    primaryCta: 'Start for free',
    secondaryCta: 'Compare plans',
    reassurance: [
      'Free plan available',
      'No card to get started',
      'Customers book without an account',
    ],
    sectionEyebrow: 'One platform, not more spreadsheets and messages',
    sectionTitle: 'Everything you need to run your barbershop.',
    sectionIntro:
      'Silentra connects the booking experience with day-to-day operations, so you do not have to jump between tools.',
    features: [
      [
        'Schedule and bookings',
        'Manage availability, service duration, breaks and bookings in one central calendar.',
      ],
      [
        'Customers and team',
        'Keep customer history and organise the team with suitable roles and permissions.',
      ],
      [
        'Public profile and bookings',
        'Show services and barbershop information on a page customers can open and share.',
      ],
      [
        'Confirmations and reminders',
        'Keep customers informed with automatic booking confirmations, reminders and notifications.',
      ],
      [
        'Loyalty and growth',
        'Give customers reasons to return with loyalty tools, campaigns and rewards, depending on the plan.',
      ],
      [
        'Business metrics',
        'Track activity and the available metrics to understand how your barbershop is performing.',
      ],
    ],
    workflowEyebrow: 'Why Silentra',
    workflowTitle: 'More control across every part of your operation.',
    workflow: [
      [
        'Effortless online bookings',
        'Customers choose a service and time online, without an account or booking commission.',
      ],
      [
        'Stronger customer relationships',
        'Customer history, points, rewards and birthday automations encourage repeat visits.',
      ],
      [
        'Operational control',
        'Schedules, staff, customers and business metrics in one platform.',
      ],
    ],
    whyTitle: 'A simpler booking experience for customers.',
    whyText:
      'Silentra supports the full customer journey — from the first booking to the next visit — while keeping schedules, staff and business performance aligned.',
    benefits: [
      'Online bookings without a customer account.',
      'No commission on bookings.',
      'Customer history, points and rewards that encourage repeat visits.',
      'Plans that grow with your barbershop and its team.',
    ],
    faqTitle: 'Frequently asked questions',
    faqs: [
      [
        'What is barbershop management software?',
        'It is a platform for organising bookings, services, customers and staff. Silentra connects these tasks to a public page, automatic booking notifications and growth features available on each plan.',
      ],
      [
        'Do customers need an account to book?',
        'No. Customers can view the public page and continue with a booking in their browser without installing an app or creating an account.',
      ],
      [
        'Can I start without paying?',
        'Yes. The Free plan includes unlimited bookings, requires no card and has no booking commission.',
      ],
      [
        'Can I manage a team?',
        'Yes. The platform includes roles and permissions for different team members, associated with the barbershop.',
      ],
      [
        'Does Silentra create a public page for my barbershop?',
        'Yes. Your barbershop can use its public profile. The Enterprise plan also includes a managed landing page associated with the profile while the subscription remains eligible.',
      ],
    ],
    closingTitle: 'Your next booking can start here.',
    closingText:
      'Receive online bookings, organise your team and build lasting customer relationships in one platform.',
    closingCta: 'Create a free barbershop',
  },
} as const;

export default async function BarbershopManagementSoftwarePage() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  const copy = content[locale];

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': PAGE_URL + '#webpage',
        url: PAGE_URL,
        name: 'Software de Gestão para Barbearias | Silentra for Barbers',
        description:
          'Software de gestão para barbearias com agenda, marcações online, clientes, equipa e ferramentas de fidelização.',
        inLanguage: locale === 'pt' ? 'pt-PT' : 'en',
        isPartOf: { '@id': SITE_URL + '/#website' },
        about: { '@id': SITE_URL + '/#software' },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': SITE_URL + '/#software',
        name: 'Silentra for Barbers',
        url: SITE_URL,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web browser',
        description:
          'Software de gestão para barbearias com agenda online, gestão de clientes e equipa e marcações sem conta do cliente.',
        inLanguage: ['pt-PT', 'en'],
        provider: { '@id': SITE_URL + '/#organization' },
        isAccessibleForFree: true,
      },
      {
        '@type': 'FAQPage',
        mainEntity: copy.faqs.map(([question, answer]) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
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
            item: PAGE_URL,
          },
        ],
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
              ctaId="software_seo_start_free_hero"
              ctaLocation="software_seo_hero"
              className={publicPrimary}
            >
              {copy.primaryCta}
            </TrackedMarketingLink>
            <Link href="/plans" className={publicOutline}>
              {copy.secondaryCta}
            </Link>
          </div>
          <p className="mt-6 text-base text-[var(--text-secondary)]">
            {locale === 'pt'
              ? 'Plano gratuito, sem cartão. Os teus clientes reservam sem criar conta.'
              : 'Free plan, no card. Your customers book without an account.'}
          </p>
        </PublicHero>

        <section className="mt-20 lg:mt-32">
          <div className="max-w-3xl">
            <h2 className={publicH2}>{copy.sectionTitle}</h2>
            <p className="mt-4 text-lg leading-relaxed text-[var(--text-secondary)]">
              {copy.sectionIntro}
            </p>
          </div>
          <div className="mt-10 grid gap-x-12 sm:grid-cols-2 lg:mt-14">
            {copy.features.map(([title, description]) => (
              <article
                key={title}
                className="border-t border-[var(--border-subtle)] py-8"
              >
                <h3 className="text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                  {title}
                </h3>
                <p className="mt-3 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <LightPanel className="mt-12 grid gap-10 lg:mt-20 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <h2 className={publicH2}>{copy.workflowTitle}</h2>
          <div className="-my-6 divide-y divide-[#D4D4D4]">
            {copy.workflow.map(([title, description]) => (
              <article key={title} className="py-6">
                <h3 className="text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                  {title}
                </h3>
                <p className="mt-2 max-w-xl text-base leading-relaxed text-[#5C5C5C]">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </LightPanel>

        <RuledSection
          className="mt-20 lg:mt-32"
          title={copy.whyTitle}
          intro={copy.whyText}
        >
          <ul className="-my-5 divide-y divide-[var(--border-subtle)]">
            {copy.benefits.map((benefit) => (
              <li
                key={benefit}
                className="py-5 text-xl font-semibold leading-snug tracking-[-0.03em] sm:text-2xl"
              >
                {benefit}
              </li>
            ))}
          </ul>
        </RuledSection>

        <RuledSection title={copy.faqTitle}>
          <QuestionList items={copy.faqs} />
        </RuledSection>

        <section className="grid gap-6 border-t border-[var(--border-subtle)] py-12 lg:grid-cols-[2fr_1fr] lg:items-end lg:gap-16 lg:py-20">
          <div>
            <h2 className={publicH2}>{copy.closingTitle}</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">
              {copy.closingText}
            </p>
          </div>
          <TrackedMarketingLink
            href="/registo"
            ctaId="software_seo_start_free_bottom"
            ctaLocation="software_seo_bottom"
            className={publicPrimary + ' lg:justify-self-end'}
          >
            {copy.closingCta}
          </TrackedMarketingLink>
        </section>

        <nav
          aria-label={
            locale === 'pt' ? 'Páginas relacionadas' : 'Related pages'
          }
          className="flex flex-wrap gap-x-8 gap-y-2 border-t border-[var(--border-subtle)] pt-8"
        >
          <Link
            href="/agenda-online-barbearia"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt'
              ? 'Agenda online para barbearias'
              : 'Online booking calendar for barbershops'}
          </Link>
          <Link
            href="/marcacoes-online-barbearia"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt'
              ? 'Sistema de marcações online para barbearias'
              : 'Online booking system for barbershops'}
          </Link>
          <Link
            href="/barbershops"
            className={'inline-flex min-h-11 items-center ' + publicLink}
          >
            {locale === 'pt' ? 'Ver páginas públicas' : 'View public pages'}
          </Link>
        </nav>
      </main>
    </div>
  );
}
