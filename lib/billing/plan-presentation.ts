import {
  PLAN_FEATURES,
  PLAN_LIMITS,
  type EnterpriseFeatureKey,
  type FreeFeatureKey,
  type ProFeatureKey,
} from '@/lib/billing/plan-features';
import type { BillingPlan } from '@/lib/stripe/constants';

/**
 * Presentation of the public plan cards.
 *
 * Each card lists only what its plan adds to the one below it. The Silentra
 * Admin catalogue stays the source of truth for what each plan includes.
 */

export type PlanCardFeatureKey =
  FreeFeatureKey | ProFeatureKey | EnterpriseFeatureKey;

export type PlanCardCharacteristic = {
  label: string;
  description?: string;
  featureKey?: string | null;
};

export type PlanCardCatalog = Partial<
  Record<BillingPlan, readonly PlanCardCharacteristic[]>
>;

export type PlanCardLimits = ReadonlyArray<{
  tier: BillingPlan;
  limit_key: 'barbers' | 'locations';
  limit_value: number | null;
}>;

type Locale = 'pt' | 'en';

const PREVIOUS_PLAN: Record<BillingPlan, BillingPlan | null> = {
  free: null,
  pro: 'free',
  enterprise: 'pro',
};

/**
 * Keys that exist in the catalogue but have no screen or rule behind them yet.
 * They must not be sold until the feature ships.
 */
const UNAVAILABLE_FEATURES = new Set<string>([
  'customer_segments',
  'advanced_notifications',
]);

/** Team size is already stated by the limits line at the top of each card. */
const COVERED_BY_LIMITS = new Set<string>(['team_management']);

export function isSellablePlanFeature(featureKey: string): boolean {
  return !UNAVAILABLE_FEATURES.has(featureKey);
}

type CardLabel = {
  /** Labels seeded in the catalogue. Any other label was written by an admin. */
  seeded: string;
  pt: string;
  en: string;
};

const CARD_LABELS: Partial<Record<PlanCardFeatureKey, CardLabel>> = {
  agenda: {
    seeded: 'Agenda completa',
    pt: 'Agenda com horários, pausas e folgas',
    en: 'Schedule with working hours, breaks and days off',
  },
  appointments: {
    seeded: 'Marcações ilimitadas',
    pt: 'Marcações ilimitadas, sem comissão',
    en: 'Unlimited bookings, commission-free',
  },
  clients: {
    seeded: 'Clientes ilimitados',
    pt: 'Clientes ilimitados',
    en: 'Unlimited customers',
  },
  services: {
    seeded: 'Serviços ilimitados',
    pt: 'Serviços ilimitados',
    en: 'Unlimited services',
  },
  online_booking: {
    seeded: 'Reservas online',
    pt: 'Marcações online, sem o cliente criar conta',
    en: 'Online bookings without a customer account',
  },
  booking_page: {
    seeded: 'Página de reservas',
    pt: 'Página pública da barbearia',
    en: 'Public barbershop page',
  },
  qr_booking: {
    seeded: 'Reservas por QR code',
    pt: 'QR code para marcar',
    en: 'Booking QR code',
  },
  basic_dashboard: {
    seeded: 'Dashboard básico',
    pt: 'Resumo do dia',
    en: 'Daily overview',
  },
  basic_revenue: {
    seeded: 'Receita básica',
    pt: 'Receita essencial',
    en: 'Essential revenue figures',
  },
  basic_client_history: {
    seeded: 'Histórico do cliente',
    pt: 'Histórico de cada cliente',
    en: 'History for each customer',
  },
  basic_notifications: {
    seeded: 'Notificações essenciais',
    pt: 'Avisos de marcações por email',
    en: 'Booking alerts by email',
  },
  directory_visibility: {
    seeded: 'Controlo de visibilidade no diretório',
    pt: 'Escolher se apareces no diretório',
    en: 'Choose whether you appear in the directory',
  },
  manual_mbway_prepayment: {
    seeded: 'Pré-pagamento MB WAY',
    pt: 'Pré-pagamento por MB WAY, confirmado por ti',
    en: 'MB WAY prepayment, confirmed by you',
  },
  advanced_crm: {
    seeded: 'CRM avançado',
    pt: 'Ficha de cliente com etiquetas e fotos dos cortes',
    en: 'Customer records with tags and haircut photos',
  },
  advanced_analytics: {
    seeded: 'Analytics avançado',
    pt: 'Estatísticas de receita, serviços e barbeiros',
    en: 'Revenue, service and barber analytics',
  },
  automated_reminders: {
    seeded: 'Lembretes automáticos por email',
    pt: 'Lembretes por email 24 h e 2 h antes',
    en: 'Email reminders 24 h and 2 h before',
  },
  automated_followups: {
    seeded: 'Follow-ups automáticos',
    pt: 'Emails de seguimento automáticos, escritos por ti',
    en: 'Automated follow-up emails, written by you',
  },
  marketing_campaigns: {
    seeded: 'Automações de email',
    pt: 'Emails de aniversário e campanhas',
    en: 'Birthday emails and campaigns',
  },
  loyalty: {
    seeded: 'Programa de fidelização',
    pt: 'Fidelização com pontos e recompensas',
    en: 'Points and rewards loyalty programme',
  },
  advanced_reports: {
    seeded: 'Relatórios avançados',
    pt: 'Relatórios para exportar',
    en: 'Exportable reports',
  },
  multi_location: {
    seeded: 'Multi-localização',
    pt: 'Gestão de várias barbearias na mesma conta',
    en: 'Several barbershops in one account',
  },
  global_dashboard: {
    seeded: 'Dashboard global',
    pt: 'Painel com todas as localizações',
    en: 'One dashboard for every location',
  },
  advanced_permissions: {
    seeded: 'Permissões avançadas',
    pt: 'Permissões por função e localização',
    en: 'Permissions by role and location',
  },
  commissions: {
    seeded: 'Comissões',
    pt: 'Comissões da equipa',
    en: 'Team commissions',
  },
  inventory: {
    seeded: 'Gestão de stock',
    pt: 'Gestão de stock',
    en: 'Inventory management',
  },
  pos: {
    seeded: 'Ponto de venda (POS)',
    pt: 'Ponto de venda e caixa',
    en: 'Point of sale and cash register',
  },
  enterprise_reports: {
    seeded: 'Relatórios empresariais',
    pt: 'Relatórios por localização e equipa',
    en: 'Reports by location and team',
  },
  landing_page: {
    seeded: 'Landing page profissional incluída',
    pt: 'Landing page no domínio Silentra',
    en: 'Landing page on the Silentra domain',
  },
  custom_website: {
    seeded: 'Site próprio no domínio Silentra',
    pt: 'Site próprio com ativação única de 50 €',
    en: 'Custom website with a one-time €50 setup fee',
  },
  waitlist: {
    seeded: 'Lista de espera e recuperação de vagas',
    pt: 'Lista de espera e recuperação automática de vagas canceladas',
    en: 'Waitlist and automatic recovery of cancelled slots',
  },
};

function cardLabel(featureKey: string | null | undefined) {
  return featureKey ? CARD_LABELS[featureKey as PlanCardFeatureKey] : undefined;
}

function defaultCharacteristics(
  tier: BillingPlan,
): readonly PlanCardCharacteristic[] {
  return PLAN_FEATURES[tier].map((featureKey) => ({
    featureKey,
    label: cardLabel(featureKey)?.seeded ?? featureKey,
  }));
}

/** Same feature on two plans: by key, or by text when the admin set no key. */
function identity(item: PlanCardCharacteristic): string {
  return item.featureKey || `label:${item.label.trim().toLowerCase()}`;
}

function resolveLimit(
  tier: BillingPlan,
  key: 'barbers' | 'locations',
  limits: PlanCardLimits | undefined,
): number {
  const row = limits?.find(
    (item) => item.tier === tier && item.limit_key === key,
  );
  return row
    ? (row.limit_value ?? Number.POSITIVE_INFINITY)
    : PLAN_LIMITS[tier][key];
}

function limitsLabel(
  tier: BillingPlan,
  locale: Locale,
  limits: PlanCardLimits | undefined,
): string {
  const pt = locale === 'pt';
  const barbers = resolveLimit(tier, 'barbers', limits);
  const locations = resolveLimit(tier, 'locations', limits);

  if (!Number.isFinite(barbers) && !Number.isFinite(locations))
    return pt
      ? 'Barbeiros e localizações ilimitados'
      : 'Unlimited barbers and locations';

  let label: string;
  if (!Number.isFinite(barbers))
    label = pt ? 'Barbeiros ilimitados' : 'Unlimited barbers';
  else if (barbers === 1) label = pt ? '1 barbeiro' : '1 barber';
  else
    label = pt
      ? `Até ${barbers} barbeiros, com convites para a equipa`
      : `Up to ${barbers} barbers, with team invites`;

  // One location is the norm; only say it when the plan allows more.
  if (locations === 1) return label;
  if (!Number.isFinite(locations))
    return `${label}. ${pt ? 'Localizações ilimitadas' : 'Unlimited locations'}`;
  return `${label}. ${pt ? `Até ${locations} localizações` : `Up to ${locations} locations`}`;
}

export function getPlanCardHeading(tier: BillingPlan, locale: Locale): string {
  const pt = locale === 'pt';
  if (tier === 'pro')
    return pt ? 'Tudo do plano Free, mais' : 'Everything in Free, plus';
  if (tier === 'enterprise')
    return pt ? 'Tudo do plano Pro, mais' : 'Everything in Pro, plus';
  return pt ? 'Inclui' : 'Includes';
}

/** The lines a plan card shows: its limits, then only what the plan adds. */
export function getPlanCardFeatures(
  tier: BillingPlan,
  {
    locale,
    catalog,
    limits,
  }: { locale: Locale; catalog?: PlanCardCatalog; limits?: PlanCardLimits },
): string[] {
  const itemsFor = (plan: BillingPlan) =>
    catalog?.[plan] ?? defaultCharacteristics(plan);
  const previous = PREVIOUS_PLAN[tier];
  const inherited = new Set(previous ? itemsFor(previous).map(identity) : []);

  const lines = itemsFor(tier)
    .filter((item) => !inherited.has(identity(item)))
    .filter(
      (item) =>
        !item.featureKey ||
        (isSellablePlanFeature(item.featureKey) &&
          !COVERED_BY_LIMITS.has(item.featureKey)),
    )
    .map((item) => {
      const known = cardLabel(item.featureKey);
      if (locale === 'en') return known?.en ?? item.label;
      const label =
        known && item.label === known.seeded ? known.pt : item.label;
      return item.description ? `${label}: ${item.description}` : label;
    });

  return [limitsLabel(tier, locale, limits), ...lines];
}
