'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { PlatformHomeIcon } from '@/components/ui/platform-icons';
import { DashboardNotificationBell } from '@/app/dashboard/_components/DashboardNotificationBell';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardLocation } from '@/context/DashboardLocationContext';
import { PwaInstallButton } from '@/components/pwa-install-button';

const routeLabels: Record<string, { pt: string; en: string }> = {
  dashboard: { pt: 'Visão geral', en: 'Overview' },
  agenda: { pt: 'Agenda', en: 'Appointments' },
  analytics: { pt: 'Relatórios', en: 'Reports' },
  automations: { pt: 'Automações', en: 'Automations' },
  billing: { pt: 'Plano e pagamentos', en: 'Plan and billing' },
  clientes: { pt: 'Clientes', en: 'Clients' },
  crm: { pt: 'CRM', en: 'CRM' },
  equipa: { pt: 'Equipa', en: 'Team' },
  loyalty: { pt: 'Fidelização', en: 'Loyalty' },
  pos: { pt: 'Vendas', en: 'Sales' },
  'qr-code': { pt: 'QR Code', en: 'QR code' },
  settings: { pt: 'Definições', en: 'Settings' },
  servicos: { pt: 'Serviços', en: 'Services' },
  suporte: { pt: 'Suporte Silentra', en: 'Silentra Support' },
  website: { pt: 'Site próprio', en: 'Website' },
  espera: { pt: 'Lista de espera', en: 'Waitlist' },
  ferramentas: { pt: 'Ferramentas', en: 'Tools' },
  marketing: { pt: 'Marketing', en: 'Marketing' },
  comunicacao: { pt: 'Comunicação', en: 'Communication' },
  mensagens: { pt: 'Mensagens', en: 'Messages' },
  birthdays: { pt: 'Aniversários', en: 'Birthdays' },
  points: { pt: 'Regras de pontos', en: 'Points rules' },
  validate: { pt: 'Validar recompensa', en: 'Validate reward' },
  loja: { pt: 'Loja', en: 'Store' },
  overview: { pt: 'Visão geral', en: 'Overview' },
  pedidos: { pt: 'Pedidos', en: 'Orders' },
  produtos: { pt: 'Produtos', en: 'Products' },
  checkout: { pt: 'Checkout', en: 'Checkout' },
  'public-profile': { pt: 'Perfil público', en: 'Public profile' },
  booking: { pt: 'Marcações', en: 'Bookings' },
  notificacoes: { pt: 'Notificações', en: 'Notifications' },
  reviews: { pt: 'Avaliações', en: 'Reviews' },
  'horarios-especiais': { pt: 'Horários especiais', en: 'Special hours' },
  enterprise: { pt: 'Painel Enterprise', en: 'Enterprise dashboard' },
  commissions: { pt: 'Comissões', en: 'Commissions' },
  commercial: { pt: 'Área comercial', en: 'Commercial portal' },
  inventario: { pt: 'Stock', en: 'Stock' },
  transfers: { pt: 'Transferências', en: 'Transfers' },
};

export function DashboardTopBar() {
  const pathname = usePathname();
  const { t, locale } = useLanguage();
  const { activeLocation } = useDashboardLocation();
  const segments = pathname.split('/').filter(Boolean).slice(1);
  const currentSegment = segments.at(-1) ?? 'dashboard';
  const parentSegment = segments.at(-2);
  const labelKey = routeLabels[currentSegment]
    ? currentSegment
    : parentSegment && routeLabels[parentSegment]
      ? parentSegment
      : 'dashboard';
  const currentLabel = routeLabels[labelKey][locale === 'en' ? 'en' : 'pt'];

  return (
    <header className="fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-[#101010] transition-[left] duration-200 ease-out motion-reduce:transition-none lg:left-[var(--dashboard-sidebar-width,16rem)]">
      <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <nav
          aria-label={
            locale === 'en' ? 'Page navigation' : 'Navegação da página'
          }
          className="flex min-w-0 items-center gap-2"
        >
          {pathname !== '/dashboard' ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-zinc-400 transition-colors hover:bg-[#191919] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                aria-label={t('dashboard.backToOverview')}
              >
                <PlatformHomeIcon className="size-4" />
              </Link>
              <ChevronRight
                className="size-3.5 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
            </>
          ) : null}
          <span
            className="min-w-0 truncate text-sm font-medium text-zinc-100"
            aria-current="page"
          >
            {currentLabel}
          </span>
          {activeLocation ? (
            <span className="min-w-0 truncate text-sm text-zinc-400 lg:hidden">
              {activeLocation.name}
            </span>
          ) : null}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <DashboardNotificationBell />
          <PwaInstallButton locale={locale === 'en' ? 'en' : 'pt'} />
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium text-zinc-400 transition-colors hover:bg-[#191919] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:px-3.5"
            aria-label={t('dashboard.backToSite')}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">
              {t('dashboard.backToSite')}
            </span>
            <span className="sm:hidden">Site</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
