'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  LightPanel,
  RuledSection,
  publicLink,
  publicOutline,
} from '@/components/marketing/public-ui';
import {
  PricingCard,
  type PricingDestination,
} from '@/components/billing/PricingCard';
import { useLanguage } from '@/context/LanguageContext';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type BillingPrice = {
  plan: 'pro' | 'enterprise' | null;
  interval: 'month' | 'year' | null;
  unitAmount?: number;
  currency?: string;
};
type CampaignPrice = {
  active: boolean;
  promotionalPrice: number;
  regularPrice: number;
  promotionalCycles: number;
};
type PublicPlanOffer = {
  id: string;
  slug: string;
  name: string;
  description: string;
  tier: 'free' | 'pro' | 'enterprise';
  pricing_mode: 'free' | 'manual' | 'quote';
  monthly_price_eur: number | null;
  yearly_price_eur: number | null;
  is_system: boolean;
  characteristicsConfigured: boolean;
  characteristics: Array<{ label: string; description: string }>;
};

const HERO_FEATURES = {
  free: [
    'Marcações, clientes e serviços ilimitados',
    'Reservas online sem conta para os clientes',
    'Página pública, link de reserva e QR code',
    'Agenda, disponibilidade e histórico essencial',
    'Notificações operacionais essenciais',
    '1 barbeiro e 1 localização',
  ],
  pro: [
    'Até 5 barbeiros, com gestão de equipa',
    'CRM e histórico avançado de clientes',
    'Fidelização com pontos e recompensas',
    'Aniversários e follow-ups automáticos',
    'Lembretes automáticos por email',
    'Analytics e relatórios avançados',
    'Automações de email e pré-pagamento manual MB WAY',
    'Controlo de visibilidade no diretório',
  ],
  enterprise: [
    'Barbeiros e localizações ilimitados',
    'Lista de espera e recuperação automática de vagas canceladas',
    'POS, gestão de stock e comissões',
    'Dashboard global, permissões avançadas e relatórios empresariais',
    'Landing page profissional e endereço no domínio Silentra incluídos',
    'Site próprio com ativação única de 50 €',
  ],
} as const;

const HERO_FEATURES_EN = {
  free: [
    'Unlimited bookings, customers and services',
    'Online bookings without a customer account',
    'Public page, booking link and QR code',
    'Schedule, availability and essential customer history',
    'Essential operational notifications',
    '1 barber and 1 location',
  ],
  pro: [
    'Up to 5 barbers, with team management',
    'Advanced CRM and customer history',
    'Points and rewards loyalty programme',
    'Automated birthdays and follow-ups',
    'Automated email reminders',
    'Advanced analytics and reports',
    'Email automations and manual MB WAY prepayment',
    'Public directory visibility controls',
  ],
  enterprise: [
    'Unlimited barbers and locations',
    'Waitlist and automatic recovery of cancelled slots',
    'POS, inventory management and commissions',
    'Global dashboard, advanced permissions and business reports',
    'Professional landing page and Silentra public address included',
    'Custom website with a one-time €50 setup fee',
  ],
} as const;

export function PricingSection({
  destination = 'plans',
  showDecisionHeader = true,
}: {
  destination?: PricingDestination;
  showDecisionHeader?: boolean;
}) {
  const { locale } = useLanguage();
  const english = locale === 'en';
  const featureCopy = english ? HERO_FEATURES_EN : HERO_FEATURES;
  const descriptions = english
    ? {
        free: 'Start taking online bookings and organize your daily work, with no card required.',
        pro: 'Everything in Free, plus tools to manage your team, retain customers and automate daily work.',
        enterprise:
          'Everything in Pro, plus advanced tools for larger teams and multi-location operations.',
      }
    : {
        free: 'Começa a receber reservas online e organiza o dia a dia, sem precisares de cartão.',
        pro: 'Tudo do plano Free, mais ferramentas para gerir a equipa, fidelizar clientes e automatizar tarefas.',
        enterprise:
          'Tudo do plano Pro, mais ferramentas avançadas para equipas maiores e várias localizações.',
      };
  const [prices, setPrices] = useState<BillingPrice[]>([]);
  const [catalogOffers, setCatalogOffers] = useState<PublicPlanOffer[]>([]);
  const [paymentMode, setPaymentMode] = useState<'MANUAL' | 'STRIPE'>('MANUAL');
  const [campaign, setCampaign] = useState<CampaignPrice | null>(null);
  const [billingInterval, setBillingInterval] = useState<'month' | 'year'>(
    'month',
  );
  const [loadingPrices, setLoadingPrices] = useState(true);
  const [pricesError, setPricesError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadPrices = async () => {
      setLoadingPrices(true);
      setPricesError(false);
      try {
        const [response, catalogResponse] = await Promise.all([
          fetch('/api/stripe/prices', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          }),
          fetch('/api/public/plan-catalog', { cache: 'no-store' }),
        ]);
        const body = (await response.json().catch(() => ({}))) as {
          data?: BillingPrice[];
          mode?: 'MANUAL' | 'STRIPE';
          campaign?: CampaignPrice;
        };
        const catalogBody = (await catalogResponse
          .json()
          .catch(() => ({}))) as {
          offers?: PublicPlanOffer[];
        };
        if (!response.ok || !Array.isArray(body.data)) {
          throw new Error('PRICES_UNAVAILABLE');
        }
        if (!cancelled) {
          setPrices(body.data);
          setPaymentMode(body.mode === 'STRIPE' ? 'STRIPE' : 'MANUAL');
          setCampaign(body.campaign ?? null);
          setCatalogOffers(
            catalogResponse.ok && Array.isArray(catalogBody.offers)
              ? catalogBody.offers
              : [],
          );
        }
      } catch (error) {
        if (cancelled) return;
        console.error(
          '[PRICING_SECTION_LOAD_ERROR]',
          error instanceof Error ? error.name : 'UNKNOWN',
        );
        setPricesError(true);
      } finally {
        if (!cancelled) setLoadingPrices(false);
      }
    };

    void loadPrices();
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  const campaignVisible = getNewYear2027CampaignStatus() !== 'ended';
  const campaignPriceActive =
    paymentMode === 'MANUAL' &&
    billingInterval === 'month' &&
    campaign?.active === true;
  const formatMoney = (amount: number) =>
    new Intl.NumberFormat(english ? 'en-GB' : 'pt-PT', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100);
  const formatPrice = () => {
    if (campaignPriceActive && campaign) {
      return formatMoney(campaign.promotionalPrice);
    }

    const amount = prices.find(
      (price) => price.plan === 'pro' && price.interval === billingInterval,
    )?.unitAmount;

    if (typeof amount !== 'number') {
      return english ? '€9.90' : '9,90 €';
    }

    return formatMoney(amount);
  };

  const annualAvailable = prices.some(
    (price) => price.plan === 'pro' && price.interval === 'year',
  );
  const systemOffer = (tier: PublicPlanOffer['tier']) =>
    catalogOffers.find((offer) => offer.is_system && offer.tier === tier);
  const featureList = (tier: PublicPlanOffer['tier']) => {
    if (english) return featureCopy[tier];
    const offer = systemOffer(tier);
    if (!offer?.characteristicsConfigured) return featureCopy[tier];
    return offer.characteristics.map((item) =>
      item.description ? item.label + ' — ' + item.description : item.label,
    );
  };
  const displayName = (tier: PublicPlanOffer['tier'], fallback: string) =>
    !english ? systemOffer(tier)?.name || fallback : fallback;
  const displayDescription = (
    tier: PublicPlanOffer['tier'],
    fallback: string,
  ) => (!english ? systemOffer(tier)?.description || fallback : fallback);
  const additionalOffers = catalogOffers.filter((offer) => !offer.is_system);
  const offerTierLabel = (tier: PublicPlanOffer['tier']) =>
    tier === 'free' ? 'Free' : tier === 'pro' ? 'Pro' : 'Enterprise';

  return (
    <section id="precos" className="scroll-mt-28">
      {showDecisionHeader ? (
        <div className="mb-12 max-w-3xl">
          <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
            {english
              ? 'A plan that grows with your barbershop.'
              : 'Um plano que acompanha o crescimento da tua barbearia.'}
          </h2>
          <Link
            prefetch={false}
            href="#comparacao"
            className={'mt-4 inline-flex min-h-11 items-center ' + publicLink}
          >
            {english ? 'Compare plans' : 'Ver comparação'}
          </Link>
        </div>
      ) : null}

      {campaignVisible ? (
        <LightPanel className="mb-16 grid gap-6 lg:mb-20 lg:grid-cols-2 lg:items-end lg:gap-16">
          <div>
            <h2 className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]">
              {english
                ? NEW_YEAR_2027_PRO_CAMPAIGN.headline.en
                : NEW_YEAR_2027_PRO_CAMPAIGN.headline.pt}
            </h2>
            <p className="mt-3 text-lg text-[#5C5C5C]">
              {english
                ? NEW_YEAR_2027_PRO_CAMPAIGN.supportingCopy.en
                : NEW_YEAR_2027_PRO_CAMPAIGN.supportingCopy.pt}
            </p>
          </div>
          <p className="max-w-xl text-base leading-relaxed">
            {english
              ? 'Use code NEW2027 from 1 to 15 January 2027. New customers only: €4.95/month for the first three confirmed payments, then €9.90/month. All campaign payments and renewals are handled manually.'
              : 'Utiliza o código NEW2027 de 1 a 15 de janeiro de 2027. Exclusivo para novos clientes: 4,95 €/mês nos primeiros três pagamentos confirmados e depois 9,90 €/mês. Todos os pagamentos e renovações da campanha são tratados manualmente.'}
          </p>
        </LightPanel>
      ) : null}

      {!loadingPrices && !pricesError && (
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <div
            className="inline-flex self-start rounded-[var(--silentra-radius-control)] bg-[#191919] p-1"
            role="group"
            aria-label={english ? 'Billing interval' : 'Período de faturação'}
          >
            {(['month', 'year'] as const).map((interval) => (
              <button
                key={interval}
                type="button"
                disabled={interval === 'year' && !annualAvailable}
                onClick={() => setBillingInterval(interval)}
                aria-pressed={billingInterval === interval}
                className={`min-h-11 rounded-[0.55rem] px-5 text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                  billingInterval === interval
                    ? 'bg-[#F5F5F5] text-[#101010]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {interval === 'month'
                  ? english
                    ? 'Monthly'
                    : 'Mensal'
                  : english
                    ? 'Yearly'
                    : 'Anual'}
              </button>
            ))}
          </div>
          {billingInterval === 'year' ? (
            <p className="max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
              {english
                ? 'Save €19.80 per year — 2 months free. Annual billing is paid upfront for 12 months.'
                : 'Poupa 19,80 € por ano — 2 meses grátis. O valor anual é pago antecipadamente e garante 12 meses de acesso.'}
            </p>
          ) : null}
        </div>
      )}

      {loadingPrices ? (
        <div
          className="grid min-h-[30rem] gap-12 lg:grid-cols-3 lg:gap-10"
          role="status"
          aria-label={english ? 'Loading prices' : 'A carregar preços'}
        >
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="flex justify-start border-t border-[var(--border-strong)] pt-6 text-[var(--text-secondary)]"
            >
              <Loader2
                className="size-5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            </div>
          ))}
        </div>
      ) : pricesError ? (
        <div
          role="alert"
          className="border-t border-[var(--border-strong)] pt-6"
        >
          <p className="text-2xl font-semibold tracking-[-0.03em]">
            {english
              ? 'We could not load prices.'
              : 'Não foi possível carregar os preços.'}
          </p>
          <p className="mt-2 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
            {english
              ? 'Subscription management is temporarily unavailable. Please try again later.'
              : 'A gestão de subscrições está temporariamente indisponível. Tenta novamente mais tarde.'}
          </p>
          <button
            type="button"
            onClick={() => setRetryKey((value) => value + 1)}
            className={publicOutline + ' mt-6'}
          >
            {english ? 'Try again' : 'Tentar novamente'}
          </button>
        </div>
      ) : (
        <div className="grid gap-14 lg:grid-cols-3 lg:items-stretch lg:gap-10">
          <PricingCard
            destination={destination}
            tier="free"
            title={displayName('free', 'Barbers Free')}
            price={english ? '€0' : '0 €'}
            description={displayDescription('free', descriptions.free)}
            features={featureList('free')}
          />
          <PricingCard
            destination={destination}
            billingInterval={billingInterval}
            tier="pro"
            title={displayName('pro', 'Barbers Pro')}
            price={formatPrice()}
            originalPrice={
              campaignPriceActive && campaign
                ? formatMoney(campaign.regularPrice)
                : billingInterval === 'year'
                  ? formatMoney(11880)
                  : undefined
            }
            priceNote={
              campaignPriceActive && campaign
                ? english
                  ? `For eligible new subscriptions (1–15 January 2027): first ${campaign.promotionalCycles} months at the promotional price, then ${formatMoney(campaign.regularPrice)}/month. Each renewal is confirmed manually.`
                  : `Para novas subscrições elegíveis (1–15 de janeiro de 2027): ${campaign.promotionalCycles} primeiros meses ao preço promocional; depois ${formatMoney(campaign.regularPrice)}/mês. Cada renovação é confirmada manualmente.`
                : billingInterval === 'year'
                  ? english
                    ? '2 months free · Save 16.67% compared with monthly billing.'
                    : '2 meses grátis · Poupa 16,67% face ao pagamento mensal.'
                  : undefined
            }
            description={displayDescription('pro', descriptions.pro)}
            features={featureList('pro')}
            popular
            trialDays={
              paymentMode === 'STRIPE' &&
              billingInterval === 'month' &&
              !campaignPriceActive
                ? 30
                : undefined
            }
          />
          <PricingCard
            destination={destination}
            tier="enterprise"
            title={displayName('enterprise', 'Barbers Enterprise')}
            price={english ? 'By quote' : 'Sob consulta'}
            description={displayDescription(
              'enterprise',
              descriptions.enterprise,
            )}
            features={featureList('enterprise')}
          />
        </div>
      )}

      {additionalOffers.length ? (
        <RuledSection
          className="mt-20 lg:mt-28"
          title={english ? 'Additional offers' : 'Ofertas adicionais'}
          intro={
            english
              ? 'Custom offers are activated manually by our team.'
              : 'As ofertas personalizadas são ativadas manualmente pela nossa equipa.'
          }
        >
          <div className="grid gap-x-10 gap-y-12 md:grid-cols-2">
            {additionalOffers.map((offer) => (
              <article key={offer.id} className="flex h-full flex-col">
                <h3 className="text-xl font-semibold tracking-[-0.03em]">
                  {offer.name}
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {offerTierLabel(offer.tier)}
                </p>
                <p className="mt-4 text-3xl font-semibold tracking-[-0.04em] tabular-nums">
                  {offer.pricing_mode === 'quote'
                    ? english
                      ? 'By quote'
                      : 'Sob consulta'
                    : offer.pricing_mode === 'free'
                      ? english
                        ? 'Free'
                        : 'Gratuito'
                      : offer.monthly_price_eur === null
                        ? '—'
                        : new Intl.NumberFormat(english ? 'en-GB' : 'pt-PT', {
                            style: 'currency',
                            currency: 'EUR',
                          }).format(offer.monthly_price_eur) +
                          (english ? '/month' : '/mês')}
                </p>
                {offer.description ? (
                  <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                    {offer.description}
                  </p>
                ) : null}
                <ul className="mt-5 flex-1 space-y-2.5 text-base leading-6">
                  {offer.characteristics.map((item, index) => (
                    <li key={index}>
                      {item.label}
                      {item.description ? ' — ' + item.description : ''}
                    </li>
                  ))}
                </ul>
                <Link
                  prefetch={false}
                  href={`mailto:support@silentra.me?subject=${encodeURIComponent((english ? 'Custom offer: ' : 'Oferta personalizada: ') + offer.name)}`}
                  className={publicOutline + ' mt-6 self-start'}
                >
                  {english ? 'Request activation' : 'Pedir ativação'}
                </Link>
              </article>
            ))}
          </div>
        </RuledSection>
      ) : null}

      <dl className="mt-16 grid gap-x-10 gap-y-8 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-2 lg:mt-20">
        <div>
          <dt className="text-xl font-semibold tracking-[-0.03em]">
            {paymentMode === 'MANUAL'
              ? english
                ? 'Manual payment'
                : 'Pagamento manual'
              : english
                ? 'Transparent billing'
                : 'Faturação transparente'}
          </dt>
          <dd className="mt-3 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
            {paymentMode === 'MANUAL'
              ? english
                ? 'You receive the instructions after your request is reviewed. Your subscription and payment history stay linked to your barbershop.'
                : 'Recebes as instruções depois de o pedido ser analisado. A subscrição e o histórico de pagamentos ficam associados à tua barbearia.'
              : english
                ? 'Subscriptions are managed by the barbershop with secure payment processing.'
                : 'A subscrição é gerida pela barbearia com processamento seguro dos pagamentos.'}
          </dd>
        </div>
        <div>
          <dt className="text-xl font-semibold tracking-[-0.03em]">
            {english
              ? 'A website built for your barbershop'
              : 'Um site feito à medida da tua barbearia'}
          </dt>
          <dd className="mt-3 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
            {english
              ? 'Enterprise includes the landing page and a public address on the Silentra domain. A custom website has a one-time €50 activation fee, with no additional monthly charge.'
              : 'O Enterprise inclui a landing page e um endereço público no domínio Silentra. O site próprio tem uma ativação única de 50 €, sem mensalidade adicional.'}
            <Link
              prefetch={false}
              href={`mailto:support@silentra.me?subject=${encodeURIComponent(english ? 'Enterprise custom website' : 'Site próprio Enterprise')}`}
              className={'mt-2 flex min-h-11 w-fit items-center ' + publicLink}
            >
              {english
                ? 'Request website activation'
                : 'Pedir ativação do site'}
            </Link>
          </dd>
        </div>
      </dl>
    </section>
  );
}
