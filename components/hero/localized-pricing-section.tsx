import Link from 'next/link';
import { PricingCta } from '@/components/hero/pricing-cta';
import { getPlanCardHeading } from '@/lib/billing/plan-presentation';
import { TeamPrice } from '@/components/hero/team-price';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type PlanKey = 'free' | 'pro' | 'team' | 'enterprise';

type Plan = {
  key: PlanKey;
  name: string;
  price: string;
  description: string;
  featured?: boolean;
  features: string[];
};

const textLink =
  'inline-flex min-h-11 items-center rounded-md text-sm font-medium underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:decoration-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]';

export function LocalizedPricingSection({ locale }: { locale: 'pt' | 'en' }) {
  const pt = locale === 'pt';

  const plans: Plan[] = pt
    ? [
        {
          key: 'free',
          name: 'Barbers Free',
          price: '0 €',
          description:
            'Para quem trabalha sozinho e quer receber marcações online.',
          features: [
            '1 barbeiro',
            'Marcações, clientes e serviços ilimitados',
            'Página da barbearia com marcação online',
            'Código QR da barbearia',
            'Agenda, horários e pausas',
            'Avisos e confirmações por email',
          ],
        },
        {
          key: 'pro',
          name: 'Barbers Pro',
          price: '9,90 € / mês',
          description:
            'Para equipas pequenas que querem menos faltas, clientes que voltam e contas claras.',
          featured: true,
          features: [
            'Até 5 barbeiros',
            'Lembretes por email 24 h e 2 h antes',
            'Fidelização com pontos e recompensas',
            'Aniversários e seguimentos automáticos',
            'Ficha de cliente com etiquetas e fotos',
            'Estatísticas avançadas',
            'Lista de espera para vagas canceladas',
          ],
        },
        {
          key: 'team',
          name: 'Barbers Equipa',
          price: '19,90 € / mês',
          description:
            'Para equipas maiores que querem contas da caixa e comissões feitas no mesmo sítio.',
          features: [
            'Até 10 barbeiros',
            'Comissões da equipa',
            'Ponto de venda e caixa',
            'Gestão de stock',
          ],
        },
        {
          key: 'enterprise',
          name: 'Barbers Enterprise',
          price: 'Sob consulta',
          description:
            'Para quem tem várias lojas ou mais de 10 barbeiros, com proposta e acompanhamento diretos.',
          features: [
            'Barbeiros e localizações ilimitados',
            'Painel com todas as localizações',
            'Permissões por função e localização',
            'Landing page no domínio Silentra',
            'Site próprio com ativação única de 50 €',
          ],
        },
      ]
    : [
        {
          key: 'free',
          name: 'Barbers Free',
          price: '€0',
          description:
            'For barbers who work alone and want to take bookings online.',
          features: [
            '1 barber',
            'Unlimited bookings, customers and services',
            'Barbershop page with online booking',
            'Barbershop QR code',
            'Calendar, working hours and breaks',
            'Alerts and confirmations by email',
          ],
        },
        {
          key: 'pro',
          name: 'Barbers Pro',
          price: '€9.90 / month',
          description:
            'For small teams that want fewer missed visits, returning customers and clear numbers.',
          featured: true,
          features: [
            'Up to 5 barbers',
            'Email reminders 24 h and 2 h before',
            'Points and rewards loyalty',
            'Automatic birthdays and follow-ups',
            'Client profiles with tags and photos',
            'Advanced analytics',
            'Waitlist for cancelled slots',
          ],
        },
        {
          key: 'team',
          name: 'Barbers Team',
          price: '€19.90 / month',
          description:
            'For larger teams that want sales and commissions settled in one place.',
          features: [
            'Up to 10 barbers',
            'Team commissions',
            'Point of sale and cash register',
            'Stock management',
          ],
        },
        {
          key: 'enterprise',
          name: 'Barbers Enterprise',
          price: 'By quote',
          description:
            'For several shops or more than 10 barbers, with a direct quote and support.',
          features: [
            'Unlimited barbers and locations',
            'One dashboard for every location',
            'Permissions by role and location',
            'Landing page on the Silentra domain',
            'Custom website with a one-time €50 setup fee',
          ],
        },
      ];

  const campaignVisible = getNewYear2027CampaignStatus() !== 'ended';
  const campaignPrice = new Intl.NumberFormat(pt ? 'pt-PT' : 'en-GB', {
    style: 'currency',
    currency: 'EUR',
  }).format(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice);
  const campaignTitle = pt
    ? `Ano Novo 2027: Pro por ${campaignPrice}/mês durante 3 pagamentos`
    : `New Year 2027: Pro for ${campaignPrice}/month for 3 payments`;
  const campaignDetails = pt
    ? 'Adere de 1 a 15 de janeiro com o código NEW2027. Exclusivo para novos clientes elegíveis. Depois dos três pagamentos promocionais, passa a 9,90 €/mês. Pagamento e renovações manuais.'
    : 'Join from 1 to 15 January with code NEW2027. New eligible customers only. After the three promotional payments, the price becomes €9.90/month. Manual payment and renewals.';

  return (
    <section
      id="planos"
      aria-labelledby="plans-heading"
      className="scroll-mt-20"
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-end lg:gap-16">
          <h2
            id="plans-heading"
            className="max-w-[16ch] text-balance text-[clamp(2rem,4.2vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.05em]"
          >
            {pt
              ? 'Um preço para a equipa, não por barbeiro.'
              : 'One price for the team, not per barber.'}
          </h2>

          <TeamPrice locale={locale} />
        </div>

        <div className="mt-14 grid gap-12 sm:mt-20 md:grid-cols-2 xl:grid-cols-4 xl:gap-8">
          {plans.map((plan) => (
            <article
              key={plan.key}
              className={`flex min-w-0 flex-col border-t pt-6 ${plan.featured ? 'border-[var(--color-primary)]' : 'border-[var(--border-strong)]'}`}
            >
              <h3 className="text-lg font-semibold tracking-[-0.02em]">
                {plan.name}
              </h3>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] tabular-nums">
                {plan.price}
              </p>
              <p className="mt-3 text-pretty text-sm leading-6 text-[var(--text-secondary)] xl:min-h-18">
                {plan.description}
              </p>
              <h4 className="mt-6 text-sm font-semibold">
                {getPlanCardHeading(plan.key, locale)}
              </h4>
              <ul className="mt-3 flex-1 space-y-2.5 text-sm leading-6">
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <PricingCta
                locale={locale}
                plan={plan.key}
                featured={plan.featured === true}
              />
            </article>
          ))}
        </div>

        {campaignVisible ? (
          <div className="mt-14 grid gap-x-16 gap-y-3 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <p className="text-balance text-lg font-semibold leading-snug tracking-[-0.02em]">
              {campaignTitle}
            </p>
            <div>
              <p className="max-w-[72ch] text-pretty text-sm leading-6 text-[var(--text-secondary)]">
                {campaignDetails}
              </p>
              <Link
                prefetch={false}
                href="/plans#precos"
                className={`${textLink} mt-2`}
              >
                {pt ? 'Ver condições da oferta' : 'See the offer terms'}
              </Link>
            </div>
          </div>
        ) : null}

        <Link prefetch={false} href="/plans" className={`${textLink} mt-8`}>
          {pt ? 'Comparar os planos em detalhe' : 'Compare the plans in detail'}
        </Link>
      </div>
    </section>
  );
}
