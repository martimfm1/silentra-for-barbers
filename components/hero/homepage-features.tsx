import Link from 'next/link';
import {
  getMinimumPlanForFeature,
  type FeatureKey,
} from '@/lib/billing/plan-features';

type Locale = 'pt' | 'en';
/** Key of the plan catalogue, then title and explanation. */
type Feature = readonly [key: FeatureKey, title: string, body: string];
type Area = {
  title: string;
  link?: { href: string; label: string };
  features: readonly Feature[];
};

const copy: Record<
  Locale,
  { title: string; intro: string; areas: readonly Area[] }
> = {
  pt: {
    title: 'O que podes fazer, e em que plano.',
    intro:
      'Começas no Free e só mudas quando precisares. O que já tens configurado fica como está.',
    areas: [
      {
        title: 'Receber marcações',
        link: {
          href: '/marcacoes-online-barbearia',
          label: 'Como funcionam as marcações online',
        },
        features: [
          [
            'booking_page',
            'Página da barbearia',
            'Serviços, preços, horário, morada e equipa num endereço só teu.',
          ],
          [
            'online_booking',
            'Marcação pelo link',
            'O cliente escolhe o serviço, o barbeiro e a hora, sem criar conta.',
          ],
          [
            'qr_booking',
            'Código QR',
            'Para o balcão, o espelho ou a montra. Descarregas e imprimes.',
          ],
          [
            'manual_mbway_prepayment',
            'Pré-pagamento por MB WAY',
            'Pedes um valor antes da visita e confirmas tu quando o recebes.',
          ],
          [
            'waitlist',
            'Lista de espera',
            'Quando alguém cancela, a vaga é oferecida a quem está à espera.',
          ],
        ],
      },
      {
        title: 'Organizar o dia',
        link: {
          href: '/agenda-online-barbearia',
          label: 'Ver a agenda em detalhe',
        },
        features: [
          [
            'agenda',
            'Agenda por barbeiro',
            'Cada um com o seu horário, pausas e folgas, na mesma vista.',
          ],
          [
            'appointments',
            'As tuas regras',
            'Antecedência mínima para marcar e prazo para cancelar.',
          ],
          [
            'basic_notifications',
            'Avisos por email',
            'Recebes um email quando entra uma marcação. O cliente recebe a confirmação, as alterações e o cancelamento.',
          ],
          [
            'automated_reminders',
            'Lembretes antes da visita',
            'O cliente recebe um email 24 horas e outro 2 horas antes.',
          ],
        ],
      },
      {
        title: 'Conhecer os clientes',
        features: [
          [
            'basic_client_history',
            'Histórico de visitas',
            'O que cada cliente fez, quando e com quem.',
          ],
          [
            'advanced_crm',
            'Etiquetas e fotos dos cortes',
            'Guardas a referência do último corte, com autorização do cliente.',
          ],
          [
            'loyalty',
            'Pontos e recompensas',
            'Decides quanto vale cada euro gasto e o que se pode trocar.',
          ],
          [
            'marketing_campaigns',
            'Aniversários e campanhas',
            'Emails da barbearia no dia certo ou quando tens uma novidade.',
          ],
        ],
      },
      {
        title: 'Gerir o negócio',
        link: {
          href: '/software-gestao-barbearia',
          label: 'Ver todas as funcionalidades',
        },
        features: [
          [
            'basic_revenue',
            'Resumo e receita',
            'As marcações do dia e o que já faturaste.',
          ],
          [
            'advanced_analytics',
            'Estatísticas',
            'Receita por serviço e por barbeiro, ao longo do tempo.',
          ],
          [
            'advanced_reports',
            'Relatórios',
            'Exportas os números do mês para trabalhar fora da Silentra.',
          ],
          [
            'pos',
            'Caixa, stock e comissões',
            'Vendes produtos, controlas o stock e fechas as contas da equipa.',
          ],
          [
            'multi_location',
            'Várias barbearias',
            'Uma conta, um painel com todas as lojas e permissões por função.',
          ],
        ],
      },
    ],
  },
  en: {
    title: 'What you can do, and on which plan.',
    intro:
      'Start on Free and only move when you need to. Everything you have set up stays as it is.',
    areas: [
      {
        title: 'Take bookings',
        features: [
          [
            'booking_page',
            'Your shop page',
            'Services, prices, hours, address and team at an address of your own.',
          ],
          [
            'online_booking',
            'Booking by link',
            'Customers pick a service, a barber and a time, without an account.',
          ],
          [
            'qr_booking',
            'QR code',
            'For the counter, the mirror or the window. Download it and print it.',
          ],
          [
            'manual_mbway_prepayment',
            'MB WAY prepayment',
            'Ask for an amount before the visit and confirm it yourself when it arrives.',
          ],
          [
            'waitlist',
            'Waitlist',
            'When someone cancels, the slot is offered to whoever is waiting.',
          ],
        ],
      },
      {
        title: 'Run the day',
        features: [
          [
            'agenda',
            'A calendar per barber',
            'Each with their own hours, breaks and days off, in one view.',
          ],
          [
            'appointments',
            'Your rules',
            'Minimum notice to book and a deadline to cancel.',
          ],
          [
            'basic_notifications',
            'Email alerts',
            'You get an email when a booking comes in. Customers get the confirmation, changes and cancellation.',
          ],
          [
            'automated_reminders',
            'Reminders before the visit',
            'Customers get one email 24 hours before and another 2 hours before.',
          ],
        ],
      },
      {
        title: 'Know your customers',
        features: [
          [
            'basic_client_history',
            'Visit history',
            'What each customer had done, when and with whom.',
          ],
          [
            'advanced_crm',
            'Tags and haircut photos',
            'Keep a reference of the last cut, with the customer’s permission.',
          ],
          [
            'loyalty',
            'Points and rewards',
            'You decide what each euro spent is worth and what it unlocks.',
          ],
          [
            'marketing_campaigns',
            'Birthdays and campaigns',
            'Emails from your shop on the right day, or when you have news.',
          ],
        ],
      },
      {
        title: 'Manage the business',
        features: [
          [
            'basic_revenue',
            'Summary and revenue',
            'Today’s bookings and what you have taken so far.',
          ],
          [
            'advanced_analytics',
            'Analytics',
            'Revenue by service and by barber, over time.',
          ],
          [
            'advanced_reports',
            'Reports',
            'Export the month’s numbers to work on them outside Silentra.',
          ],
          [
            'pos',
            'Till, stock and commissions',
            'Sell products, keep track of stock and settle the team’s accounts.',
          ],
          [
            'multi_location',
            'Several barbershops',
            'One account, one dashboard for every shop and permissions by role.',
          ],
        ],
      },
    ],
  },
};

const PLAN_LABEL = {
  free: 'Free',
  pro: 'Pro',
  team: 'Equipa',
  enterprise: 'Enterprise',
};

export function HomepageFeatures({
  locale,
  headingClassName,
  linkClassName,
}: {
  locale: Locale;
  headingClassName: string;
  linkClassName: string;
}) {
  const t = copy[locale];
  return (
    <>
      <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
        <h2
          id="features-heading"
          className={`${headingClassName} max-w-[16ch]`}
        >
          {t.title}
        </h2>
        <p className="max-w-[46ch] text-pretty text-base leading-7 text-[var(--text-secondary)] lg:pb-2">
          {t.intro}
        </p>
      </div>
      <div className="mt-12 sm:mt-16">
        {t.areas.map((area) => (
          <section
            key={area.title}
            className="grid gap-x-16 gap-y-6 border-t border-[var(--border-subtle)] py-8 sm:py-10 lg:grid-cols-[19rem_minmax(0,1fr)]"
          >
            <div>
              <h3 className="text-balance text-2xl font-semibold leading-snug tracking-[-0.03em]">
                {area.title}
              </h3>
              {area.link ? (
                <Link
                  prefetch={false}
                  href={area.link.href}
                  className={`${linkClassName} mt-2`}
                >
                  {area.link.label}
                </Link>
              ) : null}
            </div>
            <dl className="grid gap-x-12 gap-y-7 sm:grid-cols-2">
              {area.features.map(([key, title, body]) => {
                const plan = getMinimumPlanForFeature(key) ?? 'free';
                return (
                  <div key={key}>
                    <dt className="flex items-baseline justify-between gap-4 text-base font-semibold">
                      {title}
                      <span
                        className={`shrink-0 text-sm font-medium ${plan === 'free' ? 'text-[var(--color-primary)]' : 'text-[var(--text-secondary)]'}`}
                      >
                        {plan === 'team' && locale === 'en'
                          ? 'Team'
                          : PLAN_LABEL[plan]}
                      </span>
                    </dt>
                    <dd className="mt-1.5 max-w-[46ch] text-pretty text-[15px] leading-6 text-[var(--text-secondary)]">
                      {body}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ))}
      </div>
    </>
  );
}
