import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  Clock3,
  CreditCard,
  Globe2,
  Handshake,
  Headset,
  Heart,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Percent,
  QrCode,
  ScanLine,
  Scissors,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureKey } from '@/lib/billing/plan-features';
import type { BillingPlan } from '@/types/stripe';

/** Areas that a team member can be denied in an Enterprise account. */
export type NavigationPermission =
  | 'administration'
  | 'agenda_requests'
  | 'analytics'
  | 'clients'
  | 'commissions'
  | 'inventory'
  | 'loyalty'
  | 'marketing'
  | 'pos'
  | 'reviews'
  | 'team';

export interface SidebarItem {
  href: string;
  label: string;
  labelEn: string;
  icon: LucideIcon;
  /** The item only exists while the barbershop has this feature. */
  feature?: FeatureKey;
  /** The item is left out when this person has no access to the area. */
  permission?: NavigationPermission;
  /** The item only exists for whoever manages the whole account. */
  adminOnly?: boolean;
  /** Sub-pages stay hidden until the person is inside this section. */
  parent?: string;
}

export interface SidebarGroup {
  id: string;
  titlePt: string | null;
  titleEn: string | null;
  collapsible: boolean;
  defaultOpen: boolean;
  items: SidebarItem[];
}

export interface PlanNavigation {
  plan: BillingPlan;
  groups: SidebarGroup[];
  settings: SidebarItem;
  account: SidebarItem[];
}

const ITEMS = {
  overview: {
    href: '/dashboard',
    label: 'Visão geral',
    labelEn: 'Overview',
    icon: LayoutDashboard,
  },
  agenda: {
    href: '/dashboard/agenda',
    label: 'Agenda',
    labelEn: 'Appointments',
    icon: CalendarDays,
  },
  clients: {
    href: '/dashboard/clientes',
    label: 'Clientes',
    labelEn: 'Clients',
    icon: Users,
    permission: 'clients',
  },
  services: {
    href: '/dashboard/servicos',
    label: 'Serviços',
    labelEn: 'Services',
    icon: Scissors,
  },
  team: {
    href: '/dashboard/equipa',
    label: 'Equipa',
    labelEn: 'Team',
    icon: Briefcase,
    permission: 'team',
    feature: 'team_management',
  },
  reviews: {
    href: '/dashboard/reviews',
    label: 'Avaliações',
    labelEn: 'Reviews',
    icon: Star,
    permission: 'reviews',
  },
  qrCode: {
    href: '/dashboard/qr-code',
    label: 'QR Code',
    labelEn: 'QR code',
    icon: QrCode,
    permission: 'administration',
  },
  specialHours: {
    href: '/dashboard/horarios-especiais',
    label: 'Horários especiais',
    labelEn: 'Special hours',
    icon: CalendarClock,
    permission: 'agenda_requests',
  },
  analytics: {
    href: '/dashboard/analytics',
    label: 'Relatórios',
    labelEn: 'Reports',
    icon: BarChart3,
    permission: 'analytics',
    feature: 'advanced_analytics',
  },
  automations: {
    href: '/dashboard/automations',
    label: 'Automações',
    labelEn: 'Automations',
    icon: Zap,
    permission: 'marketing',
    feature: 'marketing_campaigns',
  },
  loyalty: {
    href: '/dashboard/loyalty',
    label: 'Fidelização',
    labelEn: 'Loyalty',
    icon: Heart,
    permission: 'loyalty',
    feature: 'loyalty',
  },
  loyaltyPoints: {
    href: '/dashboard/loyalty/points',
    label: 'Regras de pontos',
    labelEn: 'Points rules',
    icon: Sparkles,
    permission: 'loyalty',
    feature: 'loyalty',
    parent: '/dashboard/loyalty',
  },
  loyaltyValidate: {
    href: '/dashboard/loyalty/validate',
    label: 'Validar recompensa',
    labelEn: 'Validate reward',
    icon: ScanLine,
    permission: 'loyalty',
    feature: 'loyalty',
    parent: '/dashboard/loyalty',
  },
  enterprise: {
    href: '/dashboard/enterprise',
    label: 'Painel Enterprise',
    labelEn: 'Enterprise dashboard',
    icon: Building2,
    permission: 'analytics',
    feature: 'enterprise_reports',
  },
  waitlist: {
    href: '/dashboard/espera',
    label: 'Lista de espera',
    labelEn: 'Waitlist',
    icon: Clock3,
    permission: 'agenda_requests',
    feature: 'waitlist',
  },
  pos: {
    href: '/dashboard/pos',
    label: 'Vendas',
    labelEn: 'Sales',
    icon: ShoppingBag,
    permission: 'pos',
    feature: 'pos',
  },
  inventory: {
    href: '/dashboard/pos/inventario',
    label: 'Stock',
    labelEn: 'Stock',
    icon: Boxes,
    permission: 'inventory',
    feature: 'inventory',
  },
  transfers: {
    href: '/dashboard/pos/transfers',
    label: 'Transferências',
    labelEn: 'Transfers',
    icon: ArrowLeftRight,
    permission: 'inventory',
    feature: 'inventory',
    parent: '/dashboard/pos/inventario',
  },
  commissions: {
    href: '/dashboard/enterprise/commissions',
    label: 'Comissões',
    labelEn: 'Commissions',
    icon: Percent,
    permission: 'commissions',
    feature: 'commissions',
  },
  locations: {
    href: '/dashboard/settings/locations',
    label: 'Barbearias',
    labelEn: 'Barbershops',
    icon: MapPin,
    feature: 'multi_location',
    adminOnly: true,
  },
  access: {
    href: '/dashboard/settings/team-access',
    label: 'Acessos',
    labelEn: 'Access',
    icon: KeyRound,
    feature: 'advanced_permissions',
    adminOnly: true,
  },
  website: {
    href: '/dashboard/website',
    label: 'Site próprio',
    labelEn: 'Website',
    icon: Globe2,
    permission: 'administration',
  },
  commercial: {
    href: '/dashboard/enterprise/commercial',
    label: 'Área comercial',
    labelEn: 'Commercial portal',
    icon: Handshake,
    feature: 'enterprise_reports',
  },
  settings: {
    href: '/dashboard/settings',
    label: 'Definições',
    labelEn: 'Settings',
    icon: Settings,
  },
  billing: {
    href: '/dashboard/billing',
    label: 'Plano e pagamentos',
    labelEn: 'Plan and billing',
    icon: CreditCard,
  },
  notifications: {
    href: '/dashboard/notificacoes',
    label: 'Notificações',
    labelEn: 'Notifications',
    icon: Bell,
  },
  support: {
    href: '/dashboard/suporte',
    label: 'Suporte Silentra',
    labelEn: 'Silentra Support',
    icon: Headset,
  },
  changelog: {
    href: '/changelog',
    label: 'Novidades',
    labelEn: 'Updates',
    icon: Sparkles,
  },
} satisfies Record<string, SidebarItem>;

type ItemKey = keyof typeof ITEMS;

interface GroupLayout {
  id: string;
  titlePt: string | null;
  titleEn: string | null;
  collapsible?: boolean;
  defaultOpen?: boolean;
  items: ItemKey[];
}

/** One barber, one chair: a single short list and nothing to open. */
const FREE_NAVIGATION: GroupLayout[] = [
  {
    id: 'free-main',
    titlePt: null,
    titleEn: null,
    items: [
      'overview',
      'agenda',
      'clients',
      'services',
      'team',
      'specialHours',
      'reviews',
      'qrCode',
    ],
  },
];

/** A growing team: three short groups, always open. */
const PRO_NAVIGATION: GroupLayout[] = [
  {
    id: 'pro-day',
    titlePt: 'Dia a dia',
    titleEn: 'Day to day',
    items: ['overview', 'agenda', 'clients', 'waitlist'],
  },
  {
    id: 'pro-shop',
    titlePt: 'Barbearia',
    titleEn: 'Barbershop',
    items: ['services', 'team', 'specialHours', 'qrCode'],
  },
  {
    id: 'pro-growth',
    titlePt: 'Crescimento',
    titleEn: 'Business growth',
    items: [
      'analytics',
      'reviews',
      'automations',
      'loyalty',
      'loyaltyPoints',
      'loyaltyValidate',
    ],
  },
];

/** A full team in one shop: the daily work and the till first, all in reach. */
const TEAM_NAVIGATION: GroupLayout[] = [
  {
    id: 'team-day',
    titlePt: 'Dia a dia',
    titleEn: 'Day to day',
    items: ['overview', 'agenda', 'clients', 'waitlist'],
  },
  {
    id: 'team-sales',
    titlePt: 'Caixa',
    titleEn: 'Till',
    items: ['pos', 'inventory', 'commissions'],
  },
  {
    id: 'team-shop',
    titlePt: 'Barbearia',
    titleEn: 'Barbershop',
    collapsible: true,
    defaultOpen: true,
    items: ['services', 'team', 'specialHours', 'qrCode'],
  },
  {
    id: 'team-growth',
    titlePt: 'Crescimento',
    titleEn: 'Business growth',
    collapsible: true,
    defaultOpen: false,
    items: [
      'analytics',
      'reviews',
      'automations',
      'loyalty',
      'loyaltyPoints',
      'loyaltyValidate',
    ],
  },
];

/** Several barbershops: the daily work stays open, the rest opens on demand. */
const ENTERPRISE_NAVIGATION: GroupLayout[] = [
  {
    id: 'enterprise-main',
    titlePt: null,
    titleEn: null,
    items: ['overview', 'agenda', 'enterprise'],
  },
  {
    id: 'enterprise-operation',
    titlePt: 'Operação',
    titleEn: 'Operations',
    collapsible: true,
    defaultOpen: true,
    items: [
      'clients',
      'waitlist',
      'pos',
      'inventory',
      'transfers',
      'services',
      'specialHours',
    ],
  },
  {
    id: 'enterprise-team',
    titlePt: 'Equipa',
    titleEn: 'Team',
    collapsible: true,
    defaultOpen: false,
    items: ['team', 'commissions', 'access', 'locations'],
  },
  {
    id: 'enterprise-growth',
    titlePt: 'Crescimento',
    titleEn: 'Business growth',
    collapsible: true,
    defaultOpen: false,
    items: [
      'analytics',
      'reviews',
      'automations',
      'loyalty',
      'loyaltyPoints',
      'loyaltyValidate',
      'qrCode',
      'website',
    ],
  },
];

const PLAN_LAYOUTS: Record<BillingPlan, GroupLayout[]> = {
  free: FREE_NAVIGATION,
  pro: PRO_NAVIGATION,
  team: TEAM_NAVIGATION,
  enterprise: ENTERPRISE_NAVIGATION,
};

const ACCOUNT_LAYOUTS: Record<BillingPlan, ItemKey[]> = {
  free: ['billing', 'notifications', 'support', 'changelog'],
  pro: ['billing', 'notifications', 'support', 'changelog'],
  team: ['billing', 'notifications', 'support', 'changelog'],
  enterprise: [
    'billing',
    'commercial',
    'notifications',
    'support',
    'changelog',
  ],
};

export function getNavigationLabel(item: SidebarItem, locale: string) {
  return locale === 'en' ? item.labelEn : item.label;
}

/**
 * Builds the navigation of one plan. A feature the barbershop does not have is
 * left out instead of shown as locked; a feature granted outside the plan
 * (configured in Silentra Admin) is added to the last group.
 */
export function getPlanNavigation({
  plan,
  hasFeature,
  isAdmin,
  deniedAreas = [],
  pathname,
}: {
  plan: BillingPlan;
  hasFeature: (feature: FeatureKey) => boolean;
  isAdmin: boolean;
  deniedAreas?: readonly NavigationPermission[];
  pathname: string;
}): PlanNavigation {
  const canShow = (item: SidebarItem) =>
    (!item.feature || hasFeature(item.feature)) &&
    (!item.adminOnly || isAdmin) &&
    (!item.permission || !deniedAreas.includes(item.permission)) &&
    (!item.parent ||
      pathname === item.parent ||
      pathname === item.href ||
      pathname.startsWith(`${item.parent}/`) ||
      pathname.startsWith(`${item.href}/`));

  const layout = PLAN_LAYOUTS[plan] ?? FREE_NAVIGATION;
  const accountKeys = ACCOUNT_LAYOUTS[plan] ?? ACCOUNT_LAYOUTS.free;
  const placed = new Set<ItemKey>([
    ...layout.flatMap((group) => group.items),
    ...accountKeys,
    'settings',
  ]);
  const granted = (Object.keys(ITEMS) as ItemKey[])
    .filter((key) => !placed.has(key))
    .map((key): SidebarItem => ITEMS[key])
    .filter((item) => Boolean(item.feature) && canShow(item));

  const groups = layout
    .map((group, index) => ({
      id: group.id,
      titlePt: group.titlePt,
      titleEn: group.titleEn,
      collapsible: group.collapsible ?? false,
      defaultOpen: group.defaultOpen ?? true,
      items: [
        ...group.items.map((key): SidebarItem => ITEMS[key]).filter(canShow),
        ...(index === layout.length - 1 ? granted : []),
      ],
    }))
    .filter((group) => group.items.length > 0);

  return {
    plan,
    groups,
    settings: ITEMS.settings,
    account: accountKeys.map((key): SidebarItem => ITEMS[key]).filter(canShow),
  };
}

/** The mobile bar holds three destinations next to Create and More. */
const MOBILE_SLOTS = 3;

/** Destinations the mobile bar falls back to when a saved one is not in the plan. */
const MOBILE_FALLBACK: Record<BillingPlan, ItemKey[]> = {
  free: ['overview', 'agenda', 'clients', 'services'],
  pro: ['overview', 'agenda', 'analytics', 'clients'],
  team: ['overview', 'agenda', 'pos', 'clients'],
  enterprise: ['overview', 'agenda', 'enterprise', 'clients'],
};

/**
 * Keeps the saved choices that exist in the plan and replaces the missing ones.
 * Someone who chose fewer than three destinations keeps a shorter bar.
 */
export function resolveMobileNavigation(
  savedHrefs: readonly string[],
  navigation: PlanNavigation,
): SidebarItem[] {
  const available = new Map(
    [
      ...navigation.groups.flatMap((group) => group.items),
      ...navigation.account,
      navigation.settings,
    ].map((item) => [item.href, item] as const),
  );
  const saved = [...new Set(savedHrefs)].slice(0, MOBILE_SLOTS);
  const selected = saved
    .map((href) => available.get(href))
    .filter((item): item is SidebarItem => Boolean(item));
  for (const key of MOBILE_FALLBACK[navigation.plan]) {
    if (selected.length >= saved.length) break;
    const item = available.get(ITEMS[key].href);
    if (item && !selected.includes(item)) selected.push(item);
  }
  return selected;
}

/** The most specific destination wins, so only one row is ever highlighted. */
export function getActiveHref(
  items: readonly SidebarItem[],
  pathname: string,
): string | null {
  let active: string | null = null;
  for (const { href } of items) {
    const matches =
      pathname === href ||
      (href !== '/dashboard' && pathname.startsWith(`${href}/`));
    if (matches && (!active || href.length > active.length)) active = href;
  }
  return active;
}
