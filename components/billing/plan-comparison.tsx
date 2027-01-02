'use client';

import { Check, Minus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { useSubscription } from '@/hooks/useSubscription';
import {
  FEATURE_LABELS,
  hasPlanFeature,
  PLAN_NAMES,
  PLAN_LIMITS,
  type EnterpriseFeatureKey,
  type FreeFeatureKey,
  type ProFeatureKey,
} from '@/lib/billing/plan-features';
import { isSellablePlanFeature } from '@/lib/billing/plan-presentation';
import { PLANS, type BillingPlan } from '@/lib/stripe/constants';

type ComparisonFeatureKey =
  FreeFeatureKey | ProFeatureKey | EnterpriseFeatureKey;
type PublicCapabilities = {
  capabilitiesConfigured: boolean;
  profileFeatures: Array<{
    tier: BillingPlan;
    feature_key: string;
    enabled: boolean;
  }>;
  limits: Array<{
    tier: BillingPlan;
    limit_key: 'barbers' | 'locations';
    limit_value: number | null;
  }>;
};

const PLAN_ORDER: readonly BillingPlan[] = [
  PLANS.FREE,
  PLANS.PRO,
  PLANS.ENTERPRISE,
];
const ALL_FEATURE_GROUPS: ReadonlyArray<{
  title: string;
  features: readonly ComparisonFeatureKey[];
}> = [
  {
    title: 'Gestão da barbearia',
    features: [
      'agenda',
      'appointments',
      'clients',
      'services',
      'online_booking',
      'booking_page',
      'qr_booking',
      'basic_dashboard',
      'basic_revenue',
      'basic_client_history',
    ],
  },
  {
    title: 'Pagamentos e reservas',
    features: ['manual_mbway_prepayment'],
  },
  {
    title: 'Automações e notificações',
    features: [
      'basic_notifications',
      'automated_reminders',
      'automated_followups',
      'advanced_notifications',
      'marketing_campaigns',
    ],
  },
  {
    title: 'Crescimento e retenção',
    features: ['advanced_crm', 'customer_segments', 'loyalty', 'waitlist'],
  },
  {
    title: 'Analytics e relatórios',
    features: ['advanced_analytics', 'advanced_reports', 'enterprise_reports'],
  },
  {
    title: 'Equipa e operação',
    features: [
      'team_management',
      'multi_location',
      'global_dashboard',
      'advanced_permissions',
      'commissions',
      'inventory',
      'pos',
    ],
  },
  {
    title: 'Presença online e diretório',
    features: ['directory_visibility', 'landing_page', 'custom_website'],
  },
];

const FEATURE_GROUPS = ALL_FEATURE_GROUPS.map((group) => ({
  ...group,
  features: group.features.filter(isSellablePlanFeature),
}));

function formatLimit(
  value: number,
  singular: string,
  plural: string,
  english: boolean,
) {
  return Number.isFinite(value)
    ? `${value} ${value === 1 ? singular : plural}`
    : english
      ? 'Unlimited'
      : 'Ilimitado';
}

const FEATURE_LABELS_EN: Record<ComparisonFeatureKey, string> = {
  agenda: 'Full schedule',
  appointments: 'Unlimited bookings',
  clients: 'Unlimited customers',
  services: 'Unlimited services',
  online_booking: 'Online bookings',
  booking_page: 'Booking page',
  qr_booking: 'QR code bookings',
  basic_dashboard: 'Basic dashboard',
  basic_revenue: 'Basic revenue',
  basic_client_history: 'Customer history',
  basic_notifications: 'Booking alerts by email',
  team_management: 'Team management',
  directory_visibility: 'Hide from public directory',
  manual_mbway_prepayment: 'Manual MB WAY prepayment',
  advanced_crm: 'Advanced CRM',
  advanced_analytics: 'Advanced analytics',
  automated_reminders: 'Email reminders 24 h and 2 h before',
  automated_followups: 'Automated follow-ups',
  marketing_campaigns: 'Email automations',
  customer_segments: 'Customer segments',
  loyalty: 'Loyalty programme',
  advanced_reports: 'Advanced reports',
  advanced_notifications: 'Advanced notifications',
  multi_location: 'Multiple locations',
  global_dashboard: 'Global dashboard',
  advanced_permissions: 'Advanced permissions',
  commissions: 'Commissions',
  inventory: 'Inventory management',
  pos: 'Point of sale (POS)',
  enterprise_reports: 'Business reports',
  landing_page: 'Professional landing page included',
  custom_website: 'Custom website on the Silentra domain (one-time €50 setup)',
  waitlist: 'Waitlist and automatic cancelled-slot recovery',
};

const GROUP_LABELS_EN: Record<string, string> = {
  'Gestão da barbearia': 'Barbershop management',
  'Automações e notificações': 'Automations and notifications',
  'Crescimento e retenção': 'Growth and customer retention',
  'Analytics e relatórios': 'Analytics and reporting',
  'Equipa e operação': 'Team and operations',
  'Presença online e diretório': 'Online presence and directory',
  'Pagamentos e reservas': 'Payments and booking',
};

function PlanBadge({
  plan,
  active,
  english,
}: {
  plan: BillingPlan;
  active: boolean;
  english: boolean;
}) {
  return (
    <span className="block">
      <span className="block text-lg font-semibold tracking-[-0.02em]">
        {PLAN_NAMES[plan]}
      </span>
      {active ? (
        <span className="mt-0.5 block text-sm font-normal text-[var(--color-primary)]">
          {english ? 'Current plan' : 'Plano atual'}
        </span>
      ) : null}
    </span>
  );
}

function Included({ label, included }: { label: string; included: boolean }) {
  return included ? (
    <Check
      className="size-5 text-[var(--color-primary)]"
      role="img"
      aria-label={label}
    />
  ) : (
    <Minus className="size-5 text-[#6F6F6F]" role="img" aria-label={label} />
  );
}

export function PlanComparison() {
  const { plan: currentPlan, isAuthenticated, loading } = useSubscription();
  const { locale } = useLanguage();
  const english = locale === 'en';
  const [mobilePlan, setMobilePlan] = useState<BillingPlan>(PLANS.PRO);
  const [capabilities, setCapabilities] = useState<PublicCapabilities | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    void fetch('/api/public/plan-catalog', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json();
      })
      .then((payload) => {
        if (!active || !payload?.capabilitiesConfigured) return;
        if (
          !Array.isArray(payload.profileFeatures) ||
          !Array.isArray(payload.limits)
        )
          return;
        setCapabilities({
          capabilitiesConfigured: true,
          profileFeatures: payload.profileFeatures,
          limits: payload.limits,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const isFeatureIncluded = (
    tier: BillingPlan,
    feature: ComparisonFeatureKey,
  ) => {
    // Free has a single barber: there is no team to manage or invite.
    if (feature === 'team_management' && getLimit(tier, 'barbers') <= 1)
      return false;
    if (!capabilities?.capabilitiesConfigured)
      return hasPlanFeature(tier, feature);
    return (
      capabilities.profileFeatures.find(
        (item) => item.tier === tier && item.feature_key === feature,
      )?.enabled === true
    );
  };

  const getLimit = (tier: BillingPlan, key: 'barbers' | 'locations') => {
    if (!capabilities?.capabilitiesConfigured) return PLAN_LIMITS[tier][key];
    const row = capabilities.limits.find(
      (item) => item.tier === tier && item.limit_key === key,
    );
    return row
      ? (row.limit_value ?? Number.POSITIVE_INFINITY)
      : PLAN_LIMITS[tier][key];
  };

  const limitRows = [
    {
      key: 'barbers' as const,
      title: english ? 'Barber limit' : 'Limite de profissionais',
      singular: english ? 'barber' : 'barbeiro',
      plural: english ? 'barbers' : 'barbeiros',
    },
    {
      key: 'locations' as const,
      title: english ? 'Locations' : 'Localizações',
      singular: english ? 'location' : 'localização',
      plural: english ? 'locations' : 'localizações',
    },
  ];
  const groupLabel = (title: string) =>
    english ? GROUP_LABELS_EN[title] : title;
  const featureLabel = (feature: ComparisonFeatureKey) =>
    english ? FEATURE_LABELS_EN[feature] : FEATURE_LABELS[feature];
  const stateLabel = (included: boolean) =>
    included
      ? english
        ? 'Included'
        : 'Incluído'
      : english
        ? 'Not included'
        : 'Não incluído';
  const isCurrent = (item: BillingPlan) =>
    isAuthenticated && !loading && currentPlan === item;
  const footnote = english
    ? 'Higher plans include everything in the lower ones.'
    : 'Cada plano inclui tudo o que está nos planos anteriores.';

  return (
    <section aria-labelledby="comparison-title">
      <div className="max-w-3xl">
        <h2
          id="comparison-title"
          className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]"
        >
          {english
            ? 'Compare every feature.'
            : 'Compara todas as funcionalidades.'}
        </h2>
        <p className="mt-4 text-pretty text-lg leading-relaxed text-[var(--text-secondary)]">
          {english
            ? 'Free covers everyday bookings, with email alerts and confirmations. Pro adds reminders before the visit, customer loyalty and advanced insights; Enterprise unlocks larger operations, multiple locations and automatic waitlist recovery.'
            : 'O Free cobre as marcações do dia a dia, com avisos e confirmações por email. O Pro acrescenta lembretes antes da visita, fidelização e conhecimento da clientela; o Enterprise desbloqueia operações maiores, várias localizações e recuperação automática de vagas através da lista de espera.'}
        </p>
      </div>

      <div className="mt-10 md:hidden">
        <div className="sticky top-[4.75rem] z-20 -mx-4 bg-[#101010] px-4 py-3">
          <div className="grid grid-cols-3 rounded-[var(--silentra-radius-control)] bg-[#191919] p-1">
            {PLAN_ORDER.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMobilePlan(item)}
                className={`min-h-11 rounded-[0.55rem] px-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${mobilePlan === item ? 'bg-[#F5F5F5] text-[#101010]' : 'text-[var(--text-secondary)]'}`}
                aria-pressed={mobilePlan === item}
              >
                {PLAN_NAMES[item].replace('Barbers ', '')}
              </button>
            ))}
          </div>
        </div>

        {isCurrent(mobilePlan) ? (
          <p className="mt-3 text-sm text-[var(--color-primary)]">
            {english ? 'Current plan' : 'Plano atual'}
          </p>
        ) : null}

        <dl className="mt-4">
          {limitRows.map((row) => (
            <div
              key={row.key}
              className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-3.5 text-base"
            >
              <dt>{row.title}</dt>
              <dd className="font-semibold">
                {formatLimit(
                  getLimit(mobilePlan, row.key),
                  row.singular,
                  row.plural,
                  english,
                )}
              </dd>
            </div>
          ))}
        </dl>

        {FEATURE_GROUPS.map((group) => (
          <section key={group.title} className="mt-10">
            <h3 className="text-lg font-semibold tracking-[-0.02em]">
              {groupLabel(group.title)}
            </h3>
            <ul className="mt-2">
              {group.features.map((feature) => {
                const included = isFeatureIncluded(mobilePlan, feature);
                return (
                  <li
                    key={feature}
                    className={`flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] py-3.5 text-base leading-6 ${included ? '' : 'text-[var(--text-secondary)]'}`}
                  >
                    {featureLabel(feature)}
                    <span className="shrink-0">
                      <Included
                        included={included}
                        label={stateLabel(included)}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="mt-6 text-sm leading-6 text-[var(--text-secondary)]">
          {footnote}
        </p>
      </div>

      <div className="mt-12 hidden md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-strong)] align-bottom">
              <th scope="col" className="w-[43%] pb-5">
                <span className="sr-only">
                  {english ? 'Feature' : 'Funcionalidade'}
                </span>
              </th>
              {PLAN_ORDER.map((item) => (
                <th key={item} scope="col" className="pb-5 pr-4">
                  <PlanBadge
                    plan={item}
                    active={isCurrent(item)}
                    english={english}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {limitRows.map((row) => (
              <tr
                key={row.key}
                className="border-b border-[var(--border-subtle)]"
              >
                <th scope="row" className="py-4 pr-6 text-base font-normal">
                  {row.title}
                </th>
                {PLAN_ORDER.map((item) => (
                  <td key={item} className="py-4 pr-4 text-base font-semibold">
                    {formatLimit(
                      getLimit(item, row.key),
                      row.singular,
                      row.plural,
                      english,
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {FEATURE_GROUPS.map((group) => (
            <tbody key={group.title}>
              <tr className="border-b border-[var(--border-subtle)]">
                <th
                  scope="colgroup"
                  colSpan={4}
                  className="pb-4 pt-12 text-xl font-semibold tracking-[-0.03em]"
                >
                  {groupLabel(group.title)}
                </th>
              </tr>
              {group.features.map((feature) => (
                <tr
                  key={feature}
                  className="border-b border-[var(--border-subtle)]"
                >
                  <th scope="row" className="py-4 pr-6 text-base font-normal">
                    {featureLabel(feature)}
                  </th>
                  {PLAN_ORDER.map((item) => {
                    const included = isFeatureIncluded(item, feature);
                    return (
                      <td key={item} className="py-4 pr-4">
                        <Included
                          included={included}
                          label={stateLabel(included)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
        <p className="mt-6 text-sm leading-6 text-[var(--text-secondary)]">
          {footnote}
        </p>
      </div>
    </section>
  );
}
