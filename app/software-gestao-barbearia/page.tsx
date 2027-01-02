import { pageMetadata } from '@/lib/seo/metadata';
import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import { SiteNavbar } from '@/components/site-navbar';
import { ClosingVisual } from '@/components/hero/homepage-visuals';
import { AnimatedNumber } from '@/components/motion/animated-number';
import { Reveal } from '@/components/motion/reveal';
import {
  DetailList,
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

export const metadata = pageMetadata('/software-gestao-barbearia');

const content = {
  pt: {
    eyebrow: 'Software de gestão para barbearias',
    title: 'Menos tempo na gestão. Mais tempo na cadeira.',
    intro:
      'Marcações, agenda, clientes, equipa e contas no mesmo sítio. Abre no browser do computador ou do telemóvel, e os clientes marcam sem instalar uma app nem criar conta.',
    primaryCta: 'Começar grátis',
    secondaryCta: 'Comparar planos',
    sectionTitle: 'O que a Silentra faz pela barbearia.',
    sectionIntro:
      'Cada parte funciona sozinha, mas usa a mesma informação: o que configuras uma vez serve para a página, a agenda e as contas.',
    features: [
      [
        'Agenda por barbeiro',
        'Horário, pausas, folgas e duração de cada serviço decidem as horas livres. Vês o mês e o dia de toda a equipa.',
      ],
      [
        'Página de marcações',
        'Serviços, preços, morada e equipa num endereço só teu, com código QR para o balcão.',
      ],
      [
        'Clientes',
        'Quem veio, quando, com quem e o que fez. No Pro, juntas etiquetas e fotos dos cortes.',
      ],
      [
        'Emails automáticos',
        'Em todos os planos, recebes o aviso de cada marcação e o cliente recebe a confirmação. O Pro junta os lembretes, 24 horas e 2 horas antes, e os parabéns.',
      ],
      [
        'Pontos e recompensas',
        'No Pro, cada visita soma pontos. Tu decides quanto valem e o que se ganha.',
      ],
      [
        'Caixa, stock e comissões',
        'No Equipa, registas vendas ao balcão, controlas os produtos e calculas o que cabe a cada barbeiro.',
      ],
    ],
    plansTitle: 'Pagas pelo tamanho da equipa.',
    plans: [
      [
        'Free',
        '0 €',
        '1 barbeiro. Marcações, clientes e serviços sem limite, página, código QR e avisos por email. Sem cartão.',
      ],
      [
        'Pro',
        '9,90 €/mês',
        'Até 5 barbeiros. Lembretes, pontos, estatísticas, relatórios, lista de espera e pré-pagamento por MB WAY.',
      ],
      [
        'Equipa',
        '19,90 €/mês',
        'Até 10 barbeiros. Tudo do Pro, mais caixa, stock e comissões.',
      ],
      [
        'Enterprise',
        'Por proposta',
        'Sem limite de barbeiros e com várias localizações. Tudo do Equipa, para toda a operação.',
      ],
    ],
    whyTitle: 'No fim do dia, as contas estão feitas.',
    whyText:
      'Cada marcação concluída entra nos números. Não precisas de passar nada para uma folha.',
    benefits: [
      [
        'Receita do dia, em todos os planos',
        'Vês o resumo e quanto já faturaste assim que entras.',
      ],
      [
        'Por serviço e por barbeiro, no Pro',
        'Percebes o que traz mais receita e quem tem horas por preencher.',
      ],
      [
        'Relatórios para exportar, no Pro',
        'Levas os números do mês para o contabilista ou para outra ferramenta.',
      ],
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
      'Bookings, calendar, customers, team and numbers in one place. It runs in your computer or phone browser, and customers book without installing an app or creating an account.',
    primaryCta: 'Start for free',
    secondaryCta: 'Compare plans',
    sectionTitle: 'What Silentra does for your barbershop.',
    sectionIntro:
      'Each part works on its own but shares the same information: what you set up once serves your page, your calendar and your numbers.',
    features: [
      [
        'A calendar for each barber',
        'Hours, breaks, days off and the duration of each service decide the free times. See the month and the day for the whole team.',
      ],
      [
        'Booking page',
        'Services, prices, address and team at your own address, with a QR code for the counter.',
      ],
      [
        'Customers',
        'Who came, when, with whom and what they had. On Pro, you add tags and photos of the cuts.',
      ],
      [
        'Automatic emails',
        'On every plan, you get an alert for each booking and the customer gets the confirmation. Pro adds reminders, 24 hours and 2 hours before, and birthday messages.',
      ],
      [
        'Points and rewards',
        'On Pro, every visit earns points. You decide what they are worth and what they unlock.',
      ],
      [
        'Till, stock and commissions',
        'On Team, you record sales at the counter, track products and work out what each barber is owed.',
      ],
    ],
    plansTitle: 'You pay for the size of your team.',
    plans: [
      [
        'Free',
        '€0',
        '1 barber. Unlimited bookings, customers and services, a page, a QR code and email alerts. No card.',
      ],
      [
        'Pro',
        '€9.90/month',
        'Up to 5 barbers. Reminders, points, statistics, reports, a waitlist and MB WAY prepayment.',
      ],
      [
        'Team',
        '€19.90/month',
        'Up to 10 barbers. Everything in Pro, plus till, stock and commissions.',
      ],
      [
        'Enterprise',
        'By proposal',
        'No limit on barbers, and several locations. Everything in Team, across the whole operation.',
      ],
    ],
    whyTitle: 'At the end of the day, the sums are done.',
    whyText:
      'Every completed booking goes into the numbers. There is nothing to copy into a spreadsheet.',
    benefits: [
      [
        'The day’s revenue, on every plan',
        'See the summary and how much you have made as soon as you sign in.',
      ],
      [
        'By service and by barber, on Pro',
        'See what brings in the most revenue and who has time to fill.',
      ],
      [
        'Reports to export, on Pro',
        'Take the month’s numbers to your accountant or another tool.',
      ],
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
          <div>
            <h2 className={publicH2}>{copy.plansTitle}</h2>
            <Link
              href="/plans"
              className="mt-4 inline-flex min-h-11 items-center text-base font-medium underline underline-offset-4"
            >
              {copy.secondaryCta}
            </Link>
          </div>
          <dl className="-my-6 divide-y divide-[#D4D4D4]">
            {copy.plans.map(([name, price, description]) => (
              <div key={name} className="py-6">
                <dt className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                  {name}
                  <span className="tabular-nums">
                    <AnimatedNumber value={price} />
                  </span>
                </dt>
                <dd className="mt-2 max-w-xl text-base leading-relaxed text-[#5C5C5C]">
                  {description}
                </dd>
              </div>
            ))}
          </dl>
        </LightPanel>

        <RuledSection
          className="mt-20 lg:mt-32"
          title={copy.whyTitle}
          intro={copy.whyText}
        >
          <Reveal className="mb-12">
            <ClosingVisual locale={locale} />
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              {locale === 'pt'
                ? 'Nomes e valores de exemplo.'
                : 'Example names and amounts.'}
            </p>
          </Reveal>
          <DetailList items={copy.benefits} />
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
