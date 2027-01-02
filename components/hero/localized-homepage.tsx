import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, ChevronDown } from 'lucide-react';
import { BookingDemo } from '@/components/hero/booking-demo';
import { HomepageFeatures } from '@/components/hero/homepage-features';
import {
  CancelledVisual,
  ClosingVisual,
  IncomingVisual,
  ReminderVisual,
  ServicesVisual,
  SetupVisual,
  ShareVisual,
} from '@/components/hero/homepage-visuals';
import { SavingsCalculator } from '@/components/marketing/savings-calculator';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';
import { AnimatedNumber } from '@/components/motion/animated-number';
import { Reveal } from '@/components/motion/reveal';
import { REVEAL_MARGIN } from '@/components/motion/reveal-margin';
import { Button } from '@/components/ui/button';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type Moment = {
  time: string;
  title: string;
  body: string;
  /** What to know before counting on it: rules, limits and plan. */
  facts: string[];
  pro?: boolean;
};

const stepVisuals = [SetupVisual, ServicesVisual, ShareVisual];
/** One scene for each moment after the first, which shows real screens. */
const momentVisuals = [
  IncomingVisual,
  CancelledVisual,
  ReminderVisual,
  ClosingVisual,
];

const copy = {
  pt: {
    title: ['Larga o telemóvel.', 'Pega na máquina.'],
    intro:
      'A Silentra é o software de marcações para barbearias. Dás um link aos teus clientes, eles escolhem o serviço, o barbeiro e a hora, e a marcação aparece na tua agenda. Passas menos tempo a responder a mensagens e mais tempo a cortar.',
    cta: 'Criar barbearia grátis',
    whatsappLabel: 'Falar no WhatsApp',
    whatsappHref:
      'https://wa.me/351965671355?text=Ol%C3%A1%2C%20gostava%20de%20saber%20mais%20sobre%20a%20Silentra%20for%20Barbers.',
    note: 'Grátis para 1 barbeiro. Sem cartão.',
    offer: (price: string) =>
      `Ano Novo 2027: Pro a ${price}/mês nos 3 primeiros pagamentos, para novos clientes elegíveis. De 1 a 15 de janeiro.`,
    offerLink: 'Ver condições',
    figures: [
      ['0 €', 'para começar, com 1 barbeiro e marcações ilimitadas'],
      ['0%', 'de comissão por marcação, em todos os planos'],
      ['9,90 €', 'por mês no Pro, para a equipa toda, até 5 barbeiros'],
      [
        '24 h',
        'antes da visita, o cliente recebe um lembrete por email, no Pro',
      ],
    ],
    stepsTitle: 'Da conta criada à primeira marcação, em três passos.',
    steps: [
      {
        title: 'Crias a barbearia',
        body: 'Nome, morada, horário e um primeiro serviço. O progresso fica guardado, podes parar e voltar.',
      },
      {
        title: 'Acrescentas os serviços',
        body: 'Cada um com preço e duração. É a duração que decide que horas aparecem livres ao cliente.',
      },
      {
        title: 'Partilhas o link',
        body: 'Na bio do Instagram, no WhatsApp ou num código QR ao balcão. Este abre a página de uma barbearia a sério.',
      },
    ],
    dayTitle: 'Um dia normal, com menos interrupções.',
    dayIntro:
      'Da abertura ao fecho, o que muda quando a agenda deixa de depender das tuas respostas.',
    moments: [
      {
        time: '08:45',
        title: 'Abres e já sabes como vai ser o dia.',
        body: 'As marcações de toda a equipa, as pausas e as folgas estão na mesma agenda, no computador ou no telemóvel.',
        facts: [
          'Cada barbeiro tem o seu horário, pausas e folgas.',
          'As marcações que fazes ao balcão ou ao telefone entram na mesma agenda.',
        ],
      },
      {
        time: '11:20',
        title: 'Entra uma marcação a meio de um corte.',
        body: 'O cliente abriu o teu link ou leu o código QR, escolheu o serviço, o barbeiro e a hora. Só aparecem as horas que estão mesmo livres.',
        facts: [
          'Defines a antecedência mínima para marcar.',
          'Confirmas cada marcação. No Pro, podem ficar confirmadas sozinhas.',
          'Em todos os planos, recebes um email com a marcação e o cliente recebe a confirmação.',
        ],
      },
      {
        time: '15:40',
        title: 'Alguém não pode vir.',
        body: 'Cancela sozinho, dentro do prazo que definiste, e a hora volta a ficar livre. Se permitires, também pode remarcar.',
        facts: [
          'Passado o prazo, o cliente tem de falar contigo.',
          'No Enterprise, a lista de espera oferece a vaga a quem está à espera.',
        ],
      },
      {
        time: '18:00',
        title: 'Os clientes de amanhã já foram avisados.',
        body: 'O lembrete segue por email 24 horas e 2 horas antes da marcação. Não tens de escrever a ninguém.',
        facts: [
          'Leva o serviço, o barbeiro, a hora e a morada.',
          'Só recebe quem deixou o email na marcação.',
        ],
        pro: true,
      },
      {
        time: '19:30',
        title: 'Fechas com as contas à vista.',
        body: 'Vês a faturação por serviço e por barbeiro, e quem saiu sem deixar a próxima visita marcada.',
        facts: [
          'No Free tens o resumo do dia e a receita.',
          'No Pro também exportas relatórios.',
        ],
        pro: true,
      },
    ] satisfies Moment[],
    pro: 'No plano Pro',
    screenAlt:
      'Agenda da Silentra em vista de mês, com o número de marcações, a ocupação e as pausas de cada dia.',
    screenAltDay:
      'Agenda da Silentra em vista de dia, com a hora, o serviço, o cliente e o barbeiro de cada marcação.',
    screenCaption: 'Ecrãs reais da agenda, com clientes de exemplo.',
    returnTitle: 'Um bom corte traz o cliente de volta. O resto ajuda.',
    returnItems: [
      {
        title: 'Pontos e recompensas',
        body: 'Cada visita soma pontos. Tu decides quanto valem e o que se ganha.',
      },
      {
        title: 'Aniversários automáticos',
        body: 'O cliente recebe os parabéns da barbearia no dia certo, por email.',
      },
      {
        title: 'Ficha de cliente',
        body: 'O histórico de visitas e as tuas notas, para retomares a conversa onde ficou.',
      },
    ],
    demoNote: 'Nomes e valores de exemplo.',
    customerTitle: 'Já se marca assim em São João da Madeira.',
    customerBody:
      'A AGENDA DO VICTOR recebe marcações pela Silentra. Abre a página e vê o que um cliente vê, do serviço à hora.',
    customerCta: 'Abrir a página do Victor',
    customerAlt:
      'Imagem de partilha da página de marcações da AGENDA DO VICTOR.',
    faqTitle: 'Antes de começares',
    faqs: [
      [
        'A Silentra cobra comissão por marcação?',
        'Não. A Silentra não cobra comissão por marcação, em nenhum plano. No Pro pagas 9,90 €/mês, para até 5 barbeiros.',
      ],
      [
        'O que preciso para começar?',
        'O nome da barbearia, a morada, o horário e um primeiro serviço com preço e duração. Podes alterar tudo depois. Não precisas de computador: a Silentra funciona no browser do telemóvel.',
      ],
      [
        'O cliente precisa de criar conta para marcar?',
        'Não. Abre a página da tua barbearia, escolhe o serviço e a hora e confirma. Sem conta e sem instalar nada.',
      ],
      [
        'E se alguém cancelar em cima da hora?',
        'És tu que defines o prazo para cancelar online. Dentro do prazo, o cliente cancela sozinho e a hora volta a ficar livre. Depois disso, tem de contactar a barbearia.',
      ],
      [
        'O que é que a Silentra ainda não faz?',
        'Os lembretes e as confirmações vão só por email: não enviamos SMS nem mensagens de WhatsApp. Também não há aplicação na App Store nem no Google Play. A Silentra abre no browser e pode ser instalada no ecrã principal. E ainda não importa a lista de clientes de outra plataforma.',
      ],
      [
        'Posso começar sem pagar?',
        'Sim. O Free inclui 1 barbeiro, marcações ilimitadas, a página da barbearia, o código QR e os avisos por email. Os lembretes antes da visita começam no Pro. Não pede cartão e não acaba ao fim de um mês.',
      ],
      [
        'Já uso outra plataforma. Compensa mudar?',
        'Depende. Se dependes de um marketplace para encher cadeiras, talvez não. Se já tens clientes e queres pagar um valor fixo, vale a pena fazer as contas.',
      ],
    ],
    compare: 'Comparar plataformas',
  },
  en: {
    title: ['Put the phone down.', 'Pick up the clippers.'],
    intro:
      'Silentra is booking software for barbershops. You give customers a link, they pick a service, a barber and a time, and the booking shows up in your calendar. You spend less time answering messages and more time cutting.',
    cta: 'Create a free barbershop',
    whatsappLabel: 'Chat on WhatsApp',
    whatsappHref:
      'https://wa.me/351965671355?text=Hello%2C%20I%20would%20like%20to%20know%20more%20about%20Silentra%20for%20Barbers.',
    note: 'Free for 1 barber. No card needed.',
    offer: (price: string) =>
      `New Year 2027: Pro for ${price}/month on the first 3 payments, for new eligible customers. From 1 to 15 January.`,
    offerLink: 'See the terms',
    figures: [
      ['€0', 'to start, with 1 barber and unlimited bookings'],
      ['0%', 'commission on bookings, on every plan'],
      ['€9.90', 'per month on Pro, for the whole team, up to 5 barbers'],
      ['24 h', 'before the visit, customers get an email reminder, on Pro'],
    ],
    stepsTitle: 'From a new account to the first booking, in three steps.',
    steps: [
      {
        title: 'Create your barbershop',
        body: 'Name, address, hours and a first service. Your progress is saved, so you can stop and come back.',
      },
      {
        title: 'Add your services',
        body: 'Each with a price and a duration. The duration decides which times show as free to the customer.',
      },
      {
        title: 'Share the link',
        body: 'In your Instagram bio, on WhatsApp or as a QR code on the counter. This one opens the page of a real barbershop.',
      },
    ],
    dayTitle: 'A normal day, with fewer interruptions.',
    dayIntro:
      'From opening to closing, what changes when the calendar no longer depends on your replies.',
    moments: [
      {
        time: '08:45',
        title: 'You open up and already know the day.',
        body: 'Bookings for the whole team, breaks and days off sit in one calendar, on your computer or your phone.',
        facts: [
          'Each barber has their own hours, breaks and days off.',
          'Bookings you take at the counter or by phone go in the same calendar.',
        ],
      },
      {
        time: '11:20',
        title: 'A booking comes in halfway through a cut.',
        body: 'The customer opened your link or scanned the QR code, then picked a service, a barber and a time. Only times that are really free show up.',
        facts: [
          'You set the minimum notice to book.',
          'You confirm each booking. On Pro, they can be confirmed automatically.',
          'On every plan, you get an email with the booking and the customer gets the confirmation.',
        ],
      },
      {
        time: '15:40',
        title: 'Someone cannot make it.',
        body: 'They cancel on their own, within the notice period you set, and the time opens up again. If you allow it, they can reschedule too.',
        facts: [
          'After the deadline, the customer has to talk to you.',
          'On Enterprise, the waitlist offers the slot to whoever is waiting.',
        ],
      },
      {
        time: '18:00',
        title: 'Tomorrow’s customers already know.',
        body: 'The reminder goes out by email 24 hours and 2 hours before the booking. You do not have to write to anyone.',
        facts: [
          'It carries the service, the barber, the time and the address.',
          'Only customers who left an email get it.',
        ],
        pro: true,
      },
      {
        time: '19:30',
        title: 'You close with the numbers in view.',
        body: 'See revenue by service and by barber, and who left without booking their next visit.',
        facts: [
          'Free gives you the daily summary and revenue.',
          'Pro also lets you export reports.',
        ],
        pro: true,
      },
    ] satisfies Moment[],
    pro: 'On the Pro plan',
    screenAlt:
      'Silentra calendar in month view, with the number of bookings, occupancy and breaks for each day.',
    screenAltDay:
      'Silentra calendar in day view, with the time, service, customer and barber for each booking.',
    screenCaption:
      'Real calendar screens in Portuguese, with example customers.',
    returnTitle: 'A good cut brings people back. The rest helps.',
    returnItems: [
      {
        title: 'Points and rewards',
        body: 'Every visit earns points. You decide what they are worth and what they unlock.',
      },
      {
        title: 'Automatic birthdays',
        body: 'Customers get a birthday message from your shop on the right day, by email.',
      },
      {
        title: 'Customer record',
        body: 'Visit history and your notes, so you can pick up the conversation where you left it.',
      },
    ],
    demoNote: 'Example names and amounts.',
    customerTitle: 'Already in use in São João da Madeira.',
    customerBody:
      'AGENDA DO VICTOR takes bookings through Silentra. Open the page and see what a customer sees, from service to time.',
    customerCta: 'Open Victor’s page',
    customerAlt: 'Share image of the AGENDA DO VICTOR booking page.',
    faqTitle: 'Before you start',
    faqs: [
      [
        'Does Silentra charge a commission on bookings?',
        'No. Silentra does not charge a commission on bookings, on any plan. Pro costs €9.90/month, for up to 5 barbers.',
      ],
      [
        'What do I need to start?',
        'The name of the barbershop, the address, your hours and a first service with a price and a duration. You can change all of it later. You do not need a computer: Silentra runs in your phone browser.',
      ],
      [
        'Do customers need an account to book?',
        'No. They open your page, pick a service and a time, and confirm. No account and nothing to install.',
      ],
      [
        'What if someone cancels at the last minute?',
        'You set the deadline to cancel online. Before it, customers cancel on their own and the time opens up again. After it, they have to contact the barbershop.',
      ],
      [
        'What does Silentra not do yet?',
        'Reminders and confirmations go out by email only: we do not send SMS or WhatsApp messages. There is no App Store or Google Play app either. Silentra opens in the browser and can be installed on your home screen. And it does not import a customer list from another platform yet.',
      ],
      [
        'Can I start without paying?',
        'Yes. Free includes 1 barber, unlimited bookings, your shop page, the QR code and email alerts. Reminders before the visit start on Pro. It asks for no card and does not run out after a month.',
      ],
      [
        'I already use another platform. Is it worth switching?',
        'It depends. If you rely on a marketplace to fill chairs, maybe not. If you already have customers and want a fixed price, it is worth running the numbers.',
      ],
    ],
    compare: 'Compare platforms',
  },
};

const order = (index: number) => ({ '--i': index }) as CSSProperties;

const container = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';
const heading =
  'text-balance text-[clamp(2rem,4.2vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.05em]';
const textLink =
  'inline-flex min-h-11 items-center rounded-md text-sm font-medium underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:decoration-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]';

export function LocalizedHomepage({
  locale,
  children,
}: {
  locale: 'pt' | 'en';
  /** Plans, rendered between the customer story and the questions. */
  children: ReactNode;
}) {
  const t = copy[locale];
  const campaignVisible = getNewYear2027CampaignStatus() !== 'ended';
  const campaignPrice = new Intl.NumberFormat(
    locale === 'pt' ? 'pt-PT' : 'en-IE',
    { style: 'currency', currency: 'EUR' },
  ).format(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice);

  return (
    <main className="min-w-0 text-[var(--text-primary)]">
      <section>
        <div
          className={`${container} pb-16 pt-[calc(72px+3.5rem)] sm:pb-24 sm:pt-[calc(72px+5.5rem)]`}
        >
          <h1 className="text-[clamp(2.75rem,9.2vw,7.25rem)] font-semibold leading-[0.95] tracking-[-0.06em]">
            {t.title.map((line, index) => (
              <span
                key={line}
                className="enter-on-load block text-balance"
                style={order(index)}
              >
                {line}
              </span>
            ))}
          </h1>
          <div
            className="enter-on-load mt-8 flex flex-col gap-8 sm:mt-12 lg:flex-row lg:items-end lg:justify-between lg:gap-16"
            style={order(2)}
          >
            <p className="max-w-[54ch] text-pretty text-lg leading-8 text-[var(--text-secondary)]">
              {t.intro}
            </p>
            <div className="shrink-0">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild size="lg" className="px-6 text-base">
                  <TrackedMarketingLink
                    href="/registo"
                    ctaId="homepage_start_free_hero"
                    ctaLocation="homepage_hero"
                  >
                    {t.cta}
                  </TrackedMarketingLink>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="ghost"
                  className="px-6 text-base"
                >
                  <a
                    href={t.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t.whatsappLabel}
                  </a>
                </Button>
              </div>
              <p className="mt-3 text-sm text-[var(--text-secondary)]">
                {t.note}
              </p>
            </div>
          </div>

          {campaignVisible ? (
            <p className="mt-10 text-pretty border-t border-[var(--border-subtle)] pt-5 text-sm leading-6 text-[var(--text-secondary)]">
              {t.offer(campaignPrice)}{' '}
              <Link
                prefetch={false}
                href="/plans#precos"
                className="whitespace-nowrap font-medium text-[var(--color-primary)] underline decoration-[var(--color-primary)]/40 underline-offset-4 hover:decoration-[var(--color-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
              >
                {t.offerLink}
              </Link>
            </p>
          ) : null}
          <div className="enter-on-load mt-8 sm:mt-10" style={order(4)}>
            <BookingDemo locale={locale} />
          </div>

          <Reveal className="mt-14 sm:mt-20">
            <ul className="grid grid-cols-2 gap-x-5 gap-y-10 sm:gap-x-8 lg:grid-cols-4">
              {t.figures.map(([figure, label], index) => (
                <li
                  key={figure + label}
                  data-rise=""
                  style={order(index)}
                  className="border-t border-[var(--border-strong)] pt-5"
                >
                  <p className="text-4xl font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-5xl lg:text-6xl">
                    <AnimatedNumber value={figure} rootMargin={REVEAL_MARGIN} />
                  </p>
                  <p className="mt-4 max-w-[28ch] text-pretty text-base leading-6 text-[var(--text-secondary)]">
                    {label}
                  </p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section
        id="comecar"
        aria-labelledby="steps-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-16 sm:py-24`}>
          <h2 id="steps-heading" className={`${heading} max-w-[20ch]`}>
            {t.stepsTitle}
          </h2>
          <Reveal className="mt-12 sm:mt-16">
            <ol className="grid gap-12 lg:grid-cols-3 lg:grid-rows-[auto_auto] lg:gap-x-8 lg:gap-y-0">
              {t.steps.map((step, index) => {
                const Visual = stepVisuals[index];
                return (
                  <li
                    key={step.title}
                    className="flex flex-col gap-6 lg:row-span-2 lg:grid lg:grid-rows-subgrid"
                  >
                    <div className="order-2 lg:order-1">
                      <Visual locale={locale} />
                    </div>
                    <div className="order-1 lg:order-2">
                      <h3 className="flex gap-3 text-2xl font-semibold leading-snug tracking-[-0.03em]">
                        <span className="tabular-nums text-[var(--text-secondary)]">
                          {index + 1}
                        </span>
                        {step.title}
                      </h3>
                      <p className="mt-3 max-w-[44ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
                        {step.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Reveal>
        </div>
      </section>

      <section
        id="howitworks"
        aria-labelledby="day-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-16 sm:py-24`}>
          <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
            <h2 id="day-heading" className={`${heading} max-w-[18ch]`}>
              {t.dayTitle}
            </h2>
            <p className="max-w-[46ch] text-pretty text-base leading-7 text-[var(--text-secondary)] lg:pb-2">
              {t.dayIntro}
            </p>
          </div>

          <ol className="mt-12 sm:mt-16">
            {t.moments.map((moment, index) => {
              const Visual = momentVisuals[index - 1];
              return (
                <li
                  key={moment.time}
                  className="border-t border-[var(--border-subtle)] py-10 sm:py-14"
                >
                  <Reveal className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
                    <MomentText moment={moment} pro={t.pro} />
                    {Visual ? (
                      <div className="self-center">
                        <Visual locale={locale} />
                      </div>
                    ) : (
                      <figure data-rise="" style={order(2)}>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Image
                            src="/images/homepage-agenda-mes-2.webp"
                            alt={t.screenAlt}
                            width={849}
                            height={938}
                            sizes="(max-width: 1024px) 50vw, 340px"
                            className="hidden h-auto w-full rounded-xl sm:block"
                          />
                          <Image
                            src="/images/homepage-agenda-dia-2.webp"
                            alt={t.screenAltDay}
                            width={768}
                            height={849}
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 340px"
                            className="h-auto w-full rounded-xl"
                          />
                        </div>
                        <figcaption className="mt-4 text-sm text-[var(--text-secondary)]">
                          {t.screenCaption}
                        </figcaption>
                      </figure>
                    )}
                  </Reveal>
                </li>
              );
            })}
          </ol>
          <p className="text-sm text-[var(--text-secondary)]">{t.demoNote}</p>
        </div>
      </section>

      <section
        aria-labelledby="return-heading"
        className="border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-16 sm:py-24`}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <h2 id="return-heading" className={`${heading} max-w-[19ch]`}>
              {t.returnTitle}
            </h2>
            <p className="shrink-0 text-sm text-[var(--color-primary)] lg:pb-2">
              {t.pro}
            </p>
          </div>
          <Reveal className="mt-12 sm:mt-16">
            <dl className="grid gap-10 md:grid-cols-3 md:gap-12">
              {t.returnItems.map((item, index) => (
                <div key={item.title} data-rise="" style={order(index)}>
                  <dt className="text-xl font-semibold tracking-[-0.03em]">
                    {item.title}
                  </dt>
                  <dd className="mt-3 max-w-[40ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
                    {item.body}
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      <section
        id="funcionalidades"
        aria-labelledby="features-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-16 sm:py-24`}>
          <HomepageFeatures
            locale={locale}
            headingClassName={heading}
            linkClassName={textLink}
          />
        </div>
      </section>

      <section
        aria-labelledby="customer-heading"
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div
          className={`${container} grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16`}
        >
          <Link
            prefetch={false}
            href="/agendadovictor"
            aria-label={t.customerCta}
            className="block overflow-hidden rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)]"
          >
            <Image
              src="/images/agenda-do-victor-og.png"
              alt={t.customerAlt}
              width={1200}
              height={630}
              sizes="(max-width: 1024px) 100vw, 680px"
              className="h-auto w-full"
            />
          </Link>
          <div>
            <h2 id="customer-heading" className={heading}>
              {t.customerTitle}
            </h2>
            <p className="mt-5 max-w-[46ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
              {t.customerBody}
            </p>
            <Button asChild size="lg" variant="outline" className="mt-8">
              <Link prefetch={false} href="/agendadovictor">
                {t.customerCta}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {children}

      <SavingsCalculator />

      <section
        id="perguntas"
        aria-labelledby="faq-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div
          className={`${container} grid gap-8 py-16 sm:py-24 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16`}
        >
          <div>
            <h2
              id="faq-heading"
              className="text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.04em]"
            >
              {t.faqTitle}
            </h2>
            <Link
              prefetch={false}
              href="/alternatives"
              className={`${textLink} mt-3`}
            >
              {t.compare}
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {t.faqs.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-4 text-lg font-medium tracking-[-0.02em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <p className="max-w-[68ch] text-pretty pb-7 text-base leading-7 text-[var(--text-secondary)]">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function MomentText({ moment, pro }: { moment: Moment; pro: string }) {
  return (
    <div data-rise="">
      <p className="text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">
        <time dateTime={moment.time}>{moment.time}</time>
      </p>
      <h3 className="mt-6 text-balance text-2xl font-semibold leading-snug tracking-[-0.03em]">
        {moment.title}
      </h3>
      <p className="mt-3 max-w-[52ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
        {moment.body}
      </p>
      {moment.pro ? (
        <p className="mt-2 text-sm text-[var(--color-primary)]">{pro}</p>
      ) : null}
      <ul className="mt-5 max-w-[52ch] space-y-2 text-[15px] leading-6">
        {moment.facts.map((fact) => (
          <li key={fact} className="flex gap-3">
            <Check
              aria-hidden="true"
              className="mt-1 size-4 shrink-0 text-[var(--text-secondary)]"
            />
            {fact}
          </li>
        ))}
      </ul>
    </div>
  );
}
