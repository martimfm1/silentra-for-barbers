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
  getPlanCardFeatures,
  getPlanCardHeading,
  type PlanCardCatalog,
  type PlanCardLimits,
} from '@/lib/billing/plan-presentation';
import { getPlanShortName } from '@/lib/billing/plan-tiers';
import {
  getNewYear2027CampaignStatus,
  NEW_YEAR_2027_PRO_CAMPAIGN,
} from '@/lib/billing/new-year-2027-campaign';

type BillingPrice = {
  plan: 'pro' | 'team' | 'enterprise' | null;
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
  tier: 'free' | 'pro' | 'team' | 'enterprise';
  pricing_mode: 'free' | 'manual' | 'quote';
  monthly_price_eur: number | null;
  yearly_price_eur: number | null;
  is_system: boolean;
  characteristicsConfigured: boolean;
  characteristics: Array<{
    label: string;
    description: string;
    featureKey: string | null;
  }>;
};

/** Public prices, shown if the price service does not list a plan. */
const PUBLIC_PRICE_CENTS = {
  pro: { month: 990, year: 9900 },
  team: { month: 1990, year: 19900 },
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
  const descriptions = english
    ? {
        free: 'Start taking online bookings and organize your daily work, with no card required.',
        pro: 'For growing teams that want to automate daily work and bring customers back.',
        team: 'For teams of up to 10 barbers that want commissions, sales and stock next to the schedule.',
        enterprise:
          'For operations with several locations that need one dashboard and permissions.',
      }
    : {
        free: 'Começa a receber reservas online e organiza o dia a dia, sem precisares de cartão.',
        pro: 'Para equipas em crescimento que querem automatizar e fidelizar clientes.',
        team: 'Para equipas até 10 barbeiros que querem comissões, caixa e stock ao lado da agenda.',
        enterprise:
          'Para operações com várias localizações que precisam de um painel único e permissões.',
      };
  const [prices, setPrices] = useState<BillingPrice[]>([]);
  const [catalogOffers, setCatalogOffers] = useState<PublicPlanOffer[]>([]);
  const [planLimits, setPlanLimits] = useState<PlanCardLimits>([]);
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
          limits?: PlanCardLimits;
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
          setPlanLimits(
            catalogResponse.ok && Array.isArray(catalogBody.limits)
              ? catalogBody.limits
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
  const formatPrice = (plan: 'pro' | 'team') => {
    if (plan === 'pro' && campaignPriceActive && campaign) {
      return formatMoney(campaign.promotionalPrice);
    }

    const amount = prices.find(
      (price) => price.plan === plan && price.interval === billingInterval,
    )?.unitAmount;

    return formatMoney(amount ?? PUBLIC_PRICE_CENTS[plan][billingInterval]);
  };

  const annualAvailable = prices.some(
    (price) => price.plan === 'pro' && price.interval === 'year',
  );
  const systemOffer = (tier: PublicPlanOffer['tier']) =>
    catalogOffers.find((offer) => offer.is_system && offer.tier === tier);
  const configuredCharacteristics = (tier: PublicPlanOffer['tier']) => {
    const offer = systemOffer(tier);
    return offer?.characteristicsConfigured ? offer.characteristics : undefined;
  };
  const cardCatalog: PlanCardCatalog = {
    free: configuredCharacteristics('free'),
    pro: configuredCharacteristics('pro'),
    team: configuredCharacteristics('team'),
    enterprise: configuredCharacteristics('enterprise'),
  };
  const cardLocale = english ? 'en' : 'pt';
  const yearlyNote = english
    ? '2 months free · Save 16.67% compared with monthly billing.'
    : '2 meses grátis · Poupa 16,67% face ao pagamento mensal.';
  const featureList = (tier: PublicPlanOffer['tier']) =>
    getPlanCardFeatures(tier, {
      locale: cardLocale,
      catalog: cardCatalog,
      limits: planLimits,
    });
  const displayName = (tier: PublicPlanOffer['tier'], fallback: string) =>
    !english ? systemOffer(tier)?.name || fallback : fallback;
  const displayDescription = (
    tier: PublicPlanOffer['tier'],
    fallback: string,
  ) => (!english ? systemOffer(tier)?.description || fallback : fallback);
  const additionalOffers = catalogOffers.filter((offer) => !offer.is_system);
  const offerTierLabel = (tier: PublicPlanOffer['tier']) =>
    getPlanShortName(tier, cardLocale);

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
                ? '2 months free: you save €19.80 a year on Pro and €39.80 on Team. Annual billing is paid upfront for 12 months.'
                : '2 meses grátis: poupas 19,80 € por ano no Pro e 39,80 € no Equipa. O valor anual é pago antecipadamente e garante 12 meses de acesso.'}
            </p>
          ) : null}
        </div>
      )}

      {loadingPrices ? (
        <div
          className="grid min-h-[30rem] gap-12 md:grid-cols-2 xl:grid-cols-4 xl:gap-8"
          role="status"
          aria-label={english ? 'Loading prices' : 'A carregar preços'}
        >
          {[0, 1, 2, 3].map((item) => (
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
        <div className="grid gap-14 md:grid-cols-2 md:gap-x-10 xl:grid-cols-4 xl:items-stretch xl:gap-x-8 xl:gap-y-0">
          <PricingCard
            destination={destination}
            tier="free"
            title={displayName('free', 'Barbers Free')}
            price={english ? '€0' : '0 €'}
            description={displayDescription('free', descriptions.free)}
            featuresHeading={getPlanCardHeading('free', cardLocale)}
            features={featureList('free')}
          />
          <PricingCard
            destination={destination}
            billingInterval={billingInterval}
            tier="pro"
            title={displayName('pro', 'Barbers Pro')}
            price={formatPrice('pro')}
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
                  ? yearlyNote
                  : undefined
            }
            description={displayDescription('pro', descriptions.pro)}
            featuresHeading={getPlanCardHeading('pro', cardLocale)}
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
            billingInterval={billingInterval}
            tier="team"
            title={displayName('team', 'Barbers Team')}
            price={formatPrice('team')}
            originalPrice={
              billingInterval === 'year' ? formatMoney(23880) : undefined
            }
            priceNote={billingInterval === 'year' ? yearlyNote : undefined}
            description={displayDescription('team', descriptions.team)}
            featuresHeading={getPlanCardHeading('team', cardLocale)}
            features={featureList('team')}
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
            featuresHeading={getPlanCardHeading('enterprise', cardLocale)}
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
