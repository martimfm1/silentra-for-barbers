'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';
import { DashboardNotificationBell } from '@/app/dashboard/_components/DashboardNotificationBell';
import { useLanguage } from '@/context/LanguageContext';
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
};

type RealtimeConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline';

const realtimeStatusCopy = {
  pt: {
    connecting: 'A ligar',
    connected: 'Sincronizado',
    reconnecting: 'A sincronizar',
    offline: 'Sem ligação',
  },
  en: {
    connecting: 'Connecting',
    connected: 'Synced',
    reconnecting: 'Reconnecting',
    offline: 'Offline',
  },
};

export function DashboardTopBar() {
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>('connecting');

  useEffect(() => {
    const handleRealtimeStatus = (event: Event) => {
      const state = (event as CustomEvent<{ state?: unknown }>).detail?.state;
      if (
        state === 'connecting' ||
        state === 'connected' ||
        state === 'reconnecting' ||
        state === 'offline'
      ) {
        setRealtimeStatus(state);
      }
    };

    window.addEventListener('silentra:realtime-status', handleRealtimeStatus);
    return () =>
      window.removeEventListener(
        'silentra:realtime-status',
        handleRealtimeStatus,
      );
  }, []);

  const pathname = usePathname();
  const { t, locale } = useLanguage();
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
    <header className="fixed inset-x-0 top-0 z-30 border-b border-white/5 bg-zinc-950/65 backdrop-blur-xl lg:left-64">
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
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                aria-label={t('dashboard.backToOverview')}
              >
                <Home className="size-4" aria-hidden="true" />
              </Link>
              <ChevronRight
                className="size-4 shrink-0 text-zinc-600"
                aria-hidden="true"
              />
            </>
          ) : null}
          <span
            className="min-w-0 truncate text-sm font-semibold text-zinc-100 sm:text-base"
            aria-current="page"
          >
            {currentLabel}
          </span>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <DashboardNotificationBell />
          <div
            role="status"
            aria-live="polite"
            aria-label={
              realtimeStatusCopy[locale === 'en' ? 'en' : 'pt'][realtimeStatus]
            }
            title={realtimeStatusCopy[locale === 'en' ? 'en' : 'pt'][realtimeStatus]}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2 text-[10px] font-medium sm:px-2.5 sm:text-xs ${
              realtimeStatus === 'connected'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                : realtimeStatus === 'offline'
                  ? 'border-rose-500/20 bg-rose-500/10 text-rose-300'
                  : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 shrink-0 rounded-full ${
                realtimeStatus === 'connected'
                  ? 'bg-emerald-400'
                  : realtimeStatus === 'offline'
                    ? 'bg-rose-400'
                    : 'animate-pulse bg-amber-400'
              }`}
            />
            <span className="hidden sm:inline">
              {realtimeStatusCopy[locale === 'en' ? 'en' : 'pt'][realtimeStatus]}
            </span>
          </div>
          <PwaInstallButton locale={locale === 'en' ? 'en' : 'pt'} />
          <Link
            href="/"
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:px-3.5"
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
