'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CircleCheck,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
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
        pro: 'For independent barbershops with teams of up to 5 barbers that want loyalty, customer insight and email automation.',
        enterprise:
          'For larger teams and multi-location operations that need centralized management and advanced tools.',
      }
    : {
        free: 'Começa a receber reservas online e organiza o dia a dia, sem precisares de cartão.',
        pro: 'Para barbearias independentes com equipas até 5 barbeiros que querem fidelizar clientes, conhecer melhor a clientela e automatizar emails.',
        enterprise:
          'Para equipas maiores e operações com várias localizações que precisam de gestão centralizada e ferramentas avançadas.',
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
        const catalogBody = (await catalogResponse.json().catch(() => ({}))) as {
          offers?: PublicPlanOffer[];
        };
        if (!response.ok || !Array.isArray(body.data)) {
          throw new Error('PRICES_UNAVAILABLE');
        }
        if (!cancelled) {
          setPrices(body.data);
          setPaymentMode(body.mode === 'STRIPE' ? 'STRIPE' : 'MANUAL');
          setCampaign(body.campaign ?? null);
          setCatalogOffers(catalogResponse.ok && Array.isArray(catalogBody.offers) ? catalogBody.offers : []);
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
  const displayDescription = (tier: PublicPlanOffer['tier'], fallback: string) =>
    !english ? systemOffer(tier)?.description || fallback : fallback;
  const additionalOffers = catalogOffers.filter((offer) => !offer.is_system);
  const offerTierLabel = (tier: PublicPlanOffer['tier']) =>
    tier === 'free' ? 'Free' : tier === 'pro' ? 'Pro' : 'Enterprise';

  return (
    <section id="precos" className="space-y-8">
      {!loadingPrices && !pricesError && (
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div
            className="inline-flex rounded-xl border border-white/10 bg-white/[0.025] p-1"
            role="group"
            aria-label={english ? 'Billing interval' : 'Período de faturação'}
          >
            <button
              type="button"
              onClick={() => setBillingInterval('month')}
              aria-pressed={billingInterval === 'month'}
              className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition ${
                billingInterval === 'month'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
              }`}
            >
              {english ? 'Monthly' : 'Mensal'}
            </button>
            <button
              type="button"
              disabled={!annualAvailable}
              onClick={() => setBillingInterval('year')}
              aria-pressed={billingInterval === 'year'}
              className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition ${
                billingInterval === 'year'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              {english ? 'Yearly' : 'Anual'}
            </button>
          </div>
          {paymentMode === 'MANUAL' && billingInterval === 'year' ? (
            <p className="max-w-md text-xs leading-5 text-zinc-500 sm:text-right">
              {english
                ? 'The annual total is paid upfront for 12 months. Manual subscriptions are not automatically renewed.'
                : 'O total anual é pago antecipadamente e garante 12 meses de acesso. As subscrições manuais não são renovadas automaticamente.'}
            </p>
          ) : null}
        </div>
      )}

      {showDecisionHeader ? (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" />{' '}
              {english ? 'Plans for every stage' : 'Planos para cada fase'}
            </div>
            <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.045em] text-zinc-50 sm:text-4xl lg:text-5xl">
              {english
                ? 'A plan that grows with your barbershop.'
                : 'Um plano que acompanha o crescimento da tua barbearia.'}
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-base">
              {english
                ? 'From online bookings to advanced operations, choose the tools that fit your team.'
                : 'Da agenda online à gestão avançada, escolhe as ferramentas certas para a tua equipa.'}
            </p>
          </div>
          <Link
            href="#comparacao"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-zinc-100 transition hover:border-white/20 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {english ? 'Compare plans' : 'Ver comparação'}{' '}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : null}

      {campaignVisible ? (
        <div className="relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-[linear-gradient(115deg,rgba(52,211,153,0.10),rgba(16,185,129,0.025)_55%,rgba(255,255,255,0.02))] p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
                {english ? 'New Year 2027 · Limited offer' : 'Ano Novo 2027 · Oferta limitada'}
              </p>
              <h3 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {english ? NEW_YEAR_2027_PRO_CAMPAIGN.headline.en : NEW_YEAR_2027_PRO_CAMPAIGN.headline.pt}
              </h3>
              <p className="mt-2 text-sm text-zinc-300">
                {english ? NEW_YEAR_2027_PRO_CAMPAIGN.supportingCopy.en : NEW_YEAR_2027_PRO_CAMPAIGN.supportingCopy.pt}
              </p>
              <p className="mt-3 text-xs leading-5 text-zinc-400">
                {english
                  ? 'Join from 1 to 15 January 2027. Manual payment and renewal confirmation. No changes to existing Pro subscriptions.'
                  : 'Adere de 1 a 15 de janeiro de 2027. Pagamento e confirmação das renovações feitos manualmente. Não altera subscrições Pro existentes.'}
              </p>
            </div>
            <div className="shrink-0 rounded-2xl border border-emerald-300/20 bg-black/20 px-4 py-3">
              <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">
                {new Intl.NumberFormat(english ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR' }).format(NEW_YEAR_2027_PRO_CAMPAIGN.promotionalMonthlyPrice)}
                <span className="ml-1 text-xs font-medium text-zinc-400">{english ? '/month' : '/mês'}</span>
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {english
                  ? 'First 3 months · then €9.90/month'
                  : 'Primeiros 3 meses · depois 9,90 €/mês'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {loadingPrices ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="glassmorphism flex min-h-[480px] items-center justify-center rounded-2xl border border-white/10 bg-zinc-900/70 text-zinc-500"
              aria-label={english ? 'Loading prices' : 'A carregar preços'}
            >
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            </div>
          ))}
        </div>
      ) : pricesError ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-6 text-center sm:p-8"
        >
          <p className="text-base font-semibold text-zinc-100">
            {english
              ? 'We could not load prices.'
              : 'Não foi possível carregar os preços.'}
          </p>
          <p className="mt-2 text-sm leading-6 text-zinc-500">
            {english
              ? 'Subscription management is temporarily unavailable. Please try again later.'
              : 'A gestão de subscrições está temporariamente indisponível. Tenta novamente mais tarde.'}
          </p>
          <button
            type="button"
            onClick={() => setRetryKey((value) => value + 1)}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-zinc-100 hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {english ? 'Try again' : 'Tentar novamente'}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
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
                : undefined
            }
            priceNote={
              campaignPriceActive && campaign
                ? english
                  ? `For eligible new subscriptions (1–15 January 2027): first ${campaign.promotionalCycles} months at the promotional price, then ${formatMoney(campaign.regularPrice)}/month. Each renewal is confirmed manually.`
                  : `Para novas subscrições elegíveis (1–15 de janeiro de 2027): ${campaign.promotionalCycles} primeiros meses ao preço promocional; depois ${formatMoney(campaign.regularPrice)}/mês. Cada renovação é confirmada manualmente.`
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
            description={displayDescription('enterprise', descriptions.enterprise)}
            features={featureList('enterprise')}
          />
        </div>
      )}

      {additionalOffers.length ? (
        <div className="space-y-4">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-emerald-300/80">
              {english ? 'Additional offers' : 'Ofertas adicionais'}
            </p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight text-zinc-100">
              {english ? 'More ways to work with Silentra.' : 'Outras formas de trabalhar com a Silentra.'}
            </h3>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {english ? 'Custom offers are activated manually by our team.' : 'As ofertas personalizadas são ativadas manualmente pela nossa equipa.'}
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {additionalOffers.map((offer) => (
              <article key={offer.id} className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#191919] p-5">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-base font-semibold text-zinc-100">{offer.name}</h4>
                  <span className="shrink-0 rounded-full border border-white/10 bg-[#202020] px-2.5 py-1 text-[10px] font-semibold text-zinc-400">
                    {offerTierLabel(offer.tier)}
                  </span>
                </div>
                {offer.description ? <p className="mt-2 text-xs leading-5 text-zinc-400">{offer.description}</p> : null}
                <p className="mt-4 text-2xl font-semibold tracking-tight text-white">
                  {offer.pricing_mode === 'quote'
                    ? english ? 'By quote' : 'Sob consulta'
                    : offer.pricing_mode === 'free'
                      ? english ? 'Free' : 'Gratuito'
                      : offer.monthly_price_eur === null
                        ? '—'
                        : new Intl.NumberFormat(english ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR' }).format(offer.monthly_price_eur) + (english ? '/month' : '/mês')}
                </p>
                {offer.characteristics.length ? (
                  <ul className="mt-4 flex-1 space-y-2 border-t border-white/[.07] pt-4">
                    {offer.characteristics.map((item, index) => (
                      <li key={index} className="flex gap-2 text-xs leading-5 text-zinc-400">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" />
                        <span>{item.label}{item.description ? ' — ' + item.description : ''}</span>
                      </li>
                    ))}
                  </ul>
                ) : <div className="flex-1" />}
                <Link
                  href={`mailto:support@silentra.me?subject=${encodeURIComponent((english ? 'Custom offer: ' : 'Oferta personalizada: ') + offer.name)}`}
                  className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-[#202020] px-4 text-xs font-semibold text-zinc-100 hover:bg-[#292929]"
                >
                  {english ? 'Request activation' : 'Pedir ativação'}
                </Link>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.045] p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-semibold text-zinc-100">
              {english
                ? 'Need a website built for your barbershop?'
                : 'Queres um site feito à medida da tua barbearia?'}
            </p>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
              {english
                ? 'Enterprise includes the landing page and a public address on the Silentra domain. A custom website has a one-time €50 activation fee, with no additional monthly charge.'
                : 'O Enterprise inclui a landing page e um endereço público no domínio Silentra. O site próprio tem uma ativação única de 50 €, sem mensalidade adicional.'}
            </p>
          </div>
        </div>
        <Link
          href={`mailto:support@silentra.me?subject=${encodeURIComponent(english ? 'Enterprise custom website' : 'Site próprio Enterprise')}`}
          className="mt-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-zinc-950 hover:bg-emerald-200 sm:mt-0 sm:w-auto"
        >
          {english ? 'Request website activation' : 'Pedir ativação do site'}{' '}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="glassmorphism rounded-2xl border border-white/10 bg-white/[0.025] p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <CircleCheck className="size-4 text-emerald-400" />{' '}
            {english ? 'Free, no card required' : 'Free sem cartão'}
          </p>
          <p className="mt-2 text-xs leading-5 text-zinc-500">
            {english
              ? 'Start using the platform without a mandatory payment.'
              : 'Começa a operar sem pagamento obrigatório.'}
          </p>
        </div>
        <div className="glassmorphism rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.045] p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
            <Check className="size-4 text-emerald-300" />{' '}
            {paymentMode === 'MANUAL'
              ? english
                ? 'Manual payment'
                : 'Pagamento manual'
              : english
                ? 'Eligible Pro offer'
                : 'Oferta Pro para elegíveis'}
          </p>
          <p className="mt-2 text-xs leading-5 text-zinc-500">
            {paymentMode === 'MANUAL'
              ? english
                ? 'Manual payments are available for eligible subscriptions.'
                : 'Pagamento manual disponível para subscrições elegíveis.'
              : english
                ? 'Promotional pricing is available to eligible new customers.'
                : 'A promoção está disponível para novos utilizadores elegíveis.'}
          </p>
        </div>
        <div className="glassmorphism rounded-2xl border border-white/10 bg-white/[0.025] p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <ShieldCheck className="size-4 text-emerald-400" />{' '}
            {english ? 'Transparent billing' : 'Faturação transparente'}
          </p>
          <p className="mt-2 text-xs leading-5 text-zinc-500">
            {paymentMode === 'MANUAL'
              ? english
                ? 'Your subscription and payment history stay linked to your barbershop.'
                : 'A subscrição e o histórico de pagamentos ficam associados à tua barbearia.'
              : english
                ? 'Subscriptions are managed by the barbershop with secure payment processing.'
                : 'A subscrição é gerida pela barbearia com processamento seguro dos pagamentos.'}
          </p>
        </div>
      </div>
    </section>
  );
}
