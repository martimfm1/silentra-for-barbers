export const DASHBOARD_MOBILE_NAVIGATION_OPTIONS = [
  {
    href: '/dashboard',
    labelPt: 'Visão geral',
    labelEn: 'Overview',
    group: 'main',
  },
  {
    href: '/dashboard/agenda',
    labelPt: 'Agenda',
    labelEn: 'Appointments',
    group: 'main',
  },
  {
    href: '/dashboard/analytics',
    labelPt: 'Relatórios',
    labelEn: 'Reports',
    group: 'main',
  },
  {
    href: '/dashboard/enterprise',
    labelPt: 'Painel Enterprise',
    labelEn: 'Enterprise dashboard',
    group: 'main',
  },
  {
    href: '/dashboard/clientes',
    labelPt: 'Clientes',
    labelEn: 'Clients',
    group: 'management',
  },
  {
    href: '/dashboard/servicos',
    labelPt: 'Serviços',
    labelEn: 'Services',
    group: 'management',
  },
  {
    href: '/dashboard/equipa',
    labelPt: 'Equipa',
    labelEn: 'Team',
    group: 'management',
  },
  {
    href: '/dashboard/horarios-especiais',
    labelPt: 'Horários especiais',
    labelEn: 'Special hours',
    group: 'management',
  },
  {
    href: '/dashboard/enterprise/commissions',
    labelPt: 'Comissões',
    labelEn: 'Commissions',
    group: 'management',
  },
  {
    href: '/dashboard/reviews',
    labelPt: 'Avaliações',
    labelEn: 'Reviews',
    group: 'relationships',
  },
  {
    href: '/dashboard/automations',
    labelPt: 'Automações',
    labelEn: 'Automations',
    group: 'relationships',
  },
  {
    href: '/dashboard/qr-code',
    labelPt: 'QR Code',
    labelEn: 'QR code',
    group: 'relationships',
  },
  {
    href: '/dashboard/espera',
    labelPt: 'Lista de espera',
    labelEn: 'Waitlist',
    group: 'relationships',
  },
  {
    href: '/dashboard/loyalty',
    labelPt: 'Fidelização',
    labelEn: 'Loyalty',
    group: 'relationships',
  },
  {
    href: '/dashboard/loyalty/points',
    labelPt: 'Regras de pontos',
    labelEn: 'Points rules',
    group: 'relationships',
  },
  {
    href: '/dashboard/loyalty/validate',
    labelPt: 'Validar recompensa',
    labelEn: 'Validate reward',
    group: 'relationships',
  },
  {
    href: '/dashboard/pos',
    labelPt: 'Vendas',
    labelEn: 'Sales',
    group: 'growth',
  },
  {
    href: '/dashboard/pos/inventario',
    labelPt: 'Stock',
    labelEn: 'Stock',
    group: 'growth',
  },
  {
    href: '/dashboard/website',
    labelPt: 'Site próprio',
    labelEn: 'Website',
    group: 'growth',
  },
  {
    href: '/dashboard/notificacoes',
    labelPt: 'Notificações',
    labelEn: 'Notifications',
    group: 'account',
  },
  {
    href: '/dashboard/suporte',
    labelPt: 'Suporte Silentra',
    labelEn: 'Silentra Support',
    group: 'account',
  },
  {
    href: '/dashboard/billing',
    labelPt: 'Plano e pagamentos',
    labelEn: 'Plan and billing',
    group: 'account',
  },
  {
    href: '/dashboard/settings',
    labelPt: 'Definições',
    labelEn: 'Settings',
    group: 'account',
  },
] as const;

export type DashboardNavigationHref =
  (typeof DASHBOARD_MOBILE_NAVIGATION_OPTIONS)[number]['href'];

export const DEFAULT_DASHBOARD_MOBILE_NAVIGATION: DashboardNavigationHref[] = [
  '/dashboard',
  '/dashboard/agenda',
  '/dashboard/analytics',
];

export const MAX_DASHBOARD_MOBILE_NAVIGATION_ITEMS = 3;

const DASHBOARD_MOBILE_NAVIGATION_HREFS = new Set<string>(
  DASHBOARD_MOBILE_NAVIGATION_OPTIONS.map((item) => item.href),
);

export function isDashboardMobileNavigationHref(
  value: unknown,
): value is DashboardNavigationHref {
  return (
    typeof value === 'string' && DASHBOARD_MOBILE_NAVIGATION_HREFS.has(value)
  );
}
