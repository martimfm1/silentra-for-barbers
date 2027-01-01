import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { BookingDemo } from '@/components/hero/booking-demo';
import { SavingsCalculator } from '@/components/marketing/savings-calculator';
import { TrackedMarketingLink } from '@/components/marketing/tracked-marketing-link';
import { Button } from '@/components/ui/button';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type Moment = { time: string; title: string; body: string; pro?: boolean };

const copy = {
  pt: {
    title: ['Larga o telemóvel.', 'Pega na máquina.'],
    intro:
      'A Silentra é o software de marcações para barbearias. Os clientes marcam sozinhos pelo teu link, sem criar conta. Passas menos tempo a responder a mensagens e mais tempo a cortar.',
    cta: 'Criar barbearia grátis',
    whatsappLabel: 'Falar no WhatsApp',
    whatsappHref:
      'https://wa.me/351965671355?text=Ol%C3%A1%2C%20gostava%20de%20saber%20mais%20sobre%20a%20Silentra%20for%20Barbers.',
    note: 'Grátis para 1 barbeiro. Sem cartão.',
    offer: (price: string) =>
      `Ano Novo 2027: Pro a ${price}/mês nos 3 primeiros pagamentos, para novos clientes elegíveis. De 1 a 15 de janeiro.`,
    offerLink: 'Ver condições',
    dayTitle: 'Um dia normal, com menos interrupções.',
    moments: [
      {
        time: '08:45',
        title: 'Abres e já sabes como vai ser o dia.',
        body: 'As marcações de toda a equipa, as pausas e as folgas estão na mesma agenda, no computador ou no telemóvel.',
      },
      {
        time: '11:20',
        title: 'Entra uma marcação a meio de um corte.',
        body: 'O cliente abriu o teu link ou leu o código QR, escolheu o serviço, o barbeiro e a hora. Só aparecem as horas que estão mesmo livres.',
      },
      {
        time: '15:40',
        title: 'Alguém não pode vir.',
        body: 'Cancela sozinho, dentro do prazo que definiste, e a hora volta a ficar livre. Se permitires, também pode remarcar.',
      },
      {
        time: '18:00',
        title: 'Os clientes de amanhã já foram avisados.',
        body: 'O lembrete segue por email 24 horas e 2 horas antes da marcação. Não tens de escrever a ninguém.',
        pro: true,
      },
      {
        time: '19:30',
        title: 'Fechas com as contas à vista.',
        body: 'Vês a faturação por serviço e por barbeiro, e quem saiu sem deixar a próxima visita marcada.',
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
        'O cliente precisa de criar conta para marcar?',
        'Não. Abre a página da tua barbearia, escolhe o serviço e a hora e confirma. Sem conta e sem instalar nada.',
      ],
      [
        'O que é que a Silentra ainda não faz?',
        'Os lembretes e as confirmações vão só por email: não enviamos SMS nem mensagens de WhatsApp. Também não há aplicação na App Store nem no Google Play. A Silentra abre no browser e pode ser instalada no ecrã principal. E ainda não importa a lista de clientes de outra plataforma.',
      ],
      [
        'Posso começar sem pagar?',
        'Sim. O Free inclui 1 barbeiro, marcações ilimitadas, a página da barbearia e o código QR. Não pede cartão e não acaba ao fim de um mês.',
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
      'Silentra is booking software for barbershops. Customers book on their own through your link, without an account. You spend less time answering messages and more time cutting.',
    cta: 'Create a free barbershop',
    whatsappLabel: 'Chat on WhatsApp',
    whatsappHref:
      'https://wa.me/351965671355?text=Hello%2C%20I%20would%20like%20to%20know%20more%20about%20Silentra%20for%20Barbers.',
    note: 'Free for 1 barber. No card needed.',
    offer: (price: string) =>
      `New Year 2027: Pro for ${price}/month on the first 3 payments, for new eligible customers. From 1 to 15 January.`,
    offerLink: 'See the terms',
    dayTitle: 'A normal day, with fewer interruptions.',
    moments: [
      {
        time: '08:45',
        title: 'You open up and already know the day.',
        body: 'Bookings for the whole team, breaks and days off sit in one calendar, on your computer or your phone.',
      },
      {
        time: '11:20',
        title: 'A booking comes in halfway through a cut.',
        body: 'The customer opened your link or scanned the QR code, then picked a service, a barber and a time. Only times that are really free show up.',
      },
      {
        time: '15:40',
        title: 'Someone cannot make it.',
        body: 'They cancel on their own, within the notice period you set, and the time opens up again. If you allow it, they can reschedule too.',
      },
      {
        time: '18:00',
        title: 'Tomorrow’s customers already know.',
        body: 'The reminder goes out by email 24 hours and 2 hours before the booking. You do not have to write to anyone.',
        pro: true,
      },
      {
        time: '19:30',
        title: 'You close with the numbers in view.',
        body: 'See revenue by service and by barber, and who left without booking their next visit.',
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
        'Do customers need an account to book?',
        'No. They open your page, pick a service and a time, and confirm. No account and nothing to install.',
      ],
      [
        'What does Silentra not do yet?',
        'Reminders and confirmations go out by email only: we do not send SMS or WhatsApp messages. There is no App Store or Google Play app either. Silentra opens in the browser and can be installed on your home screen. And it does not import a customer list from another platform yet.',
      ],
      [
        'Can I start without paying?',
        'Yes. Free includes 1 barber, unlimited bookings, your shop page and the QR code. It asks for no card and does not run out after a month.',
      ],
      [
        'I already use another platform. Is it worth switching?',
        'It depends. If you rely on a marketplace to fill chairs, maybe not. If you already have customers and want a fixed price, it is worth running the numbers.',
      ],
    ],
    compare: 'Compare platforms',
  },
};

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
  const [firstMoment, ...moments] = t.moments;

  return (
    <main className="min-w-0 text-[var(--text-primary)]">
      <section>
        <div
          className={`${container} pb-16 pt-[calc(72px+3.5rem)] sm:pb-24 sm:pt-[calc(72px+5.5rem)]`}
        >
          <h1 className="text-[clamp(2.75rem,9.2vw,7.25rem)] font-semibold leading-[0.95] tracking-[-0.06em]">
            {t.title.map((line) => (
              <span key={line} className="block text-balance">
                {line}
              </span>
            ))}
          </h1>
          <div className="mt-8 flex flex-col gap-8 sm:mt-12 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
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
          <div className="mt-8 sm:mt-10">
            <BookingDemo locale={locale} />
          </div>
        </div>
      </section>

      <section
        id="howitworks"
        aria-labelledby="day-heading"
        className="scroll-mt-20 border-t border-[var(--border-subtle)]"
      >
        <div className={`${container} py-16 sm:py-24`}>
          <h2 id="day-heading" className={`${heading} max-w-[18ch]`}>
            {t.dayTitle}
          </h2>

          <div className="mt-12 grid gap-10 sm:mt-16 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16">
            <MomentText moment={firstMoment} pro={t.pro} stacked />
            <figure>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1192fr)_minmax(0,597fr)]">
                <Image
                  src="/images/homepage-agenda-mes.webp"
                  alt={t.screenAlt}
                  width={1192}
                  height={918}
                  sizes="(max-width: 1024px) 66vw, 560px"
                  className="hidden h-auto w-full rounded-xl sm:block"
                />
                <Image
                  src="/images/homepage-agenda-dia.webp"
                  alt={t.screenAltDay}
                  width={640}
                  height={982}
                  sizes="(max-width: 640px) 100vw, 300px"
                  className="h-auto w-full rounded-xl"
                />
              </div>
              <figcaption className="mt-4 text-sm text-[var(--text-secondary)]">
                {t.screenCaption}
              </figcaption>
            </figure>
          </div>

          <ol className="mt-12 sm:mt-16">
            {moments.map((moment) => (
              <li
                key={moment.time}
                className="border-t border-[var(--border-subtle)] py-8 sm:py-10"
              >
                <MomentText moment={moment} pro={t.pro} />
              </li>
            ))}
          </ol>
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
          <dl className="mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-12">
            {t.returnItems.map((item) => (
              <div key={item.title}>
                <dt className="text-xl font-semibold tracking-[-0.03em]">
                  {item.title}
                </dt>
                <dd className="mt-3 max-w-[40ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
                  {item.body}
                </dd>
              </div>
            ))}
          </dl>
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
              <Link prefetch={false} href="/agendadovictor">{t.customerCta}</Link>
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
            <Link prefetch={false} href="/alternatives" className={`${textLink} mt-3`}>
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

function MomentText({
  moment,
  pro,
  stacked = false,
}: {
  moment: Moment;
  pro: string;
  stacked?: boolean;
}) {
  return (
    <div
      className={
        stacked
          ? undefined
          : 'grid gap-x-16 gap-y-3 lg:grid-cols-[19rem_minmax(0,1fr)_minmax(0,1fr)] lg:items-baseline'
      }
    >
      <p className="text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">
        <time dateTime={moment.time}>{moment.time}</time>
      </p>
      <h3
        className={`text-balance text-2xl font-semibold leading-snug tracking-[-0.03em] ${stacked ? 'mt-6' : 'mt-2 lg:mt-0'}`}
      >
        {moment.title}
      </h3>
      <div className={stacked ? 'mt-3' : undefined}>
        <p className="max-w-[52ch] text-pretty text-base leading-7 text-[var(--text-secondary)]">
          {moment.body}
        </p>
        {moment.pro ? (
          <p className="mt-2 text-sm text-[var(--color-primary)]">{pro}</p>
        ) : null}
      </div>
    </div>
  );
}
