import Link from 'next/link';
import { ArrowRight, Check, Crown, Sparkles } from 'lucide-react';
import { PricingCta } from '@/components/hero/pricing-cta';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type PlanKey = 'free' | 'pro' | 'enterprise';

type Plan = {
  key: PlanKey;
  name: string;
  price: string;
  description: string;
  featured?: boolean;
  features: string[];
};

export function LocalizedPricingSection({ locale }: { locale: 'pt' | 'en' }) {
  const pt = locale === 'pt';

  const plans: Plan[] = pt
    ? [
        {
          key: 'free',
          name: 'Barbers Free',
          price: '0 €',
          description:
            'O essencial para começar a receber reservas e organizar a operação.',
          features: [
            'Agendamentos ilimitados',
            'Clientes e serviços ilimitados',
            'Página pública da barbearia',
            'Reservas online',
            'Código QR da barbearia',
            'Agenda e disponibilidade',
            'Gestão básica de equipa',
          ],
        },
        {
          key: 'pro',
          name: 'Barbers Pro',
          price: '9,90 € / mês',
          description:
            'Para barbearias que querem crescer, fidelizar clientes e automatizar o dia a dia.',
          featured: true,
          features: [
            'Tudo do Free',
            'Até 5 barbeiros',
            'CRM e gestão de clientes',
            'Estatísticas avançadas',
            'Fidelização com pontos e recompensas',
            'Automações e lembretes',
            'Confirmações e notificações automáticas',
            'Aniversários automáticos',
            'Seguimentos automáticos',
          ],
        },
        {
          key: 'enterprise',
          name: 'Barbers Enterprise',
          price: 'Sob consulta',
          description:
            'Para organizações com várias localizações que precisam de controlo centralizado, operações avançadas e condições comerciais à medida.',
          features: [
            'Tudo do Pro',
            'Barbeiros e localizações ilimitados',
            'Lista de espera e recuperação automática de vagas canceladas',
            'POS, gestão de stock e comissões',
            'Dashboard global, permissões avançadas e relatórios empresariais',
            'Landing page profissional e endereço público Silentra incluídos',
            'Propostas comerciais, aprovações e contratos personalizados',
            'Faturação e acompanhamento comercial geridos pela Silentra',
            'Site próprio disponível com ativação única de 50 €',
          ],
        },
      ]
    : [
        {
          key: 'free',
          name: 'Barbers Free',
          price: '€0',
          description:
            'Everything you need to start taking bookings and organize your operation.',
          features: [
            'Unlimited bookings',
            'Unlimited customers and services',
            'Public barbershop page',
            'Online bookings',
            'Barbershop QR code',
            'Schedule and availability',
            'Basic team management',
          ],
        },
        {
          key: 'pro',
          name: 'Barbers Pro',
          price: '€9.90 / month',
          description:
            'For barbershops ready to grow, retain customers and automate daily operations.',
          featured: true,
          features: [
            'Everything in Free',
            'Up to 5 barbers',
            'CRM and customer management',
            'Advanced analytics',
            'Points and rewards loyalty',
            'Campaigns and automations',
            'Automated confirmations and notifications',
            'Birthday automations',
            'Automated follow-ups',
          ],
        },
        {
          key: 'enterprise',
          name: 'Barbers Enterprise',
          price: 'By quote',
          description:
            'For organizations with multiple locations that need centralized control, advanced operations and tailored commercial terms.',
          features: [
            'Everything in Pro',
            'Unlimited barbers and locations',
            'Waitlist and automatic recovery of cancelled slots',
            'POS, inventory management and commissions',
            'Global dashboard, advanced permissions and business reports',
            'Professional landing page and Silentra public address included',
            'Tailored commercial proposals, approvals and contracts',
            'Billing and commercial account management by Silentra',
            'Custom website available with a one-time €50 setup fee',
          ],
        },
      ];

  const eyebrow = pt ? 'Planos' : 'Plans';
  const title = pt
    ? 'Escolhe o plano certo para a tua operação.'
    : 'Choose the plan that fits your operation.';
  const subtitle = pt
    ? 'Começa grátis. Faz upgrade quando a tua barbearia precisar de mais controlo, automação e escala.'
    : 'Start free. Upgrade when your barbershop needs more control, automation and scale.';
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
  const compare = pt ? 'Comparar planos em detalhe' : 'Compare plans in detail';

  return (
    <section id="planos" className="scroll-mt-24">
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--color-primary)]">
            {eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] sm:text-5xl">
            {title}
          </h2>
          <p className="mt-4 text-sm leading-6 text-[var(--text-secondary)] sm:text-base">
            {subtitle}
          </p>

          {campaignVisible ? (
            <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.055] p-4 text-left">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-light)]">
                      {campaignTitle}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[var(--color-light)]/65">
                      {campaignDetails}
                    </p>
                  </div>
                </div>
                <Link
                  href="/plans#precos"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-[var(--bg-canvas)] transition hover:bg-[var(--color-light)]"
                >
                  {pt ? 'Ver campanha' : 'View campaign'}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-10 grid gap-3 lg:grid-cols-3 lg:items-stretch">
          {plans.map((plan) => (
            <article
              key={plan.name}
              className={`silentra-section-block relative flex h-full min-w-0 flex-col rounded-[1.5rem] p-6 sm:p-7 transition-all duration-300 ease-out ${plan.featured ? 'silentra-section-block--accent bg-[color-mix(in_srgb,var(--color-primary)_7%,transparent)]' : 'bg-[var(--bg-surface)] hover:-translate-y-0.5 hover:border-white/15 hover:bg-[color-mix(in_srgb,var(--bg-surface)_94%,var(--text-primary)_6%)] motion-reduce:transform-none motion-reduce:transition-none'}`}
            >
              {plan.featured && (
                <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--color-primary)_24%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-light)]">
                  <Crown className="size-3" />
                  {pt ? 'Mais escolhido' : 'Most popular'}
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">{plan.name}</p>
                <p className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-[var(--text-primary)] tabular-nums">
                  {plan.price}
                </p>
                <p className="mt-2 min-h-12 text-sm leading-6 text-[var(--text-secondary)]">
                  {plan.description}
                </p>
              </div>
              <ul className="mt-6 flex-1 space-y-3 border-t border-white/8 pt-6">
                {plan.features.map((feature, index) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]"
                  >
                    <Check
                      className={`mt-0.5 size-4 shrink-0 ${index === 0 && plan.featured ? 'text-[var(--color-primary)]' : 'text-[var(--text-primary)]0'}`}
                    />
                    <span>{feature}</span>
                  </li>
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

        <div className="mt-10 grid gap-3 md:grid-cols-2">
          <div className="silentra-section-block rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-5 sm:p-6">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {pt ? 'Para começar' : 'Start simple'}
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--text-primary)]0">
              {pt
                ? 'O Free cobre a operação essencial sem cartão e sem obrigar a upgrade.'
                : 'Free covers the essential operation with no card and no forced upgrade.'}
            </p>
          </div>
          <Link
            href="/plans"
            className="silentra-section-block group rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] p-5 transition-colors duration-100 ease-out hover:border-white/20 hover:bg-[color-mix(in_srgb,var(--bg-surface)_94%,var(--text-primary)_6%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] motion-reduce:transition-none sm:p-6"
          >
            <p className="flex items-center justify-between text-sm font-semibold text-[var(--text-primary)]">
              {compare}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--text-primary)]0">
              {pt
                ? 'Vê limites, funcionalidades e detalhes de cada nível antes do checkout.'
                : 'See limits, features and full plan details before checkout.'}
            </p>
          </Link>
        </div>
      </div>
    </section>
  );
}
