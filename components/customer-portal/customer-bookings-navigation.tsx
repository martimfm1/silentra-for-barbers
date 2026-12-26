'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Compass,
  Gift,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

type CustomerBookingsNavigationProps = {
  authenticated: boolean;
};

export function CustomerBookingsNavigation({
  authenticated,
}: CustomerBookingsNavigationProps) {
  const pathname = usePathname();
  const { locale } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [preferenceLoaded, setPreferenceLoaded] = useState(false);

  useEffect(() => {
    if (!authenticated) return;
    setCollapsed(
      window.localStorage.getItem('silentra:customer-sidebar-collapsed') === 'true',
    );
    setPreferenceLoaded(true);
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated || !preferenceLoaded) return;
    document.documentElement.style.setProperty(
      '--customer-sidebar-width',
      collapsed ? '5rem' : '16rem',
    );
    window.localStorage.setItem(
      'silentra:customer-sidebar-collapsed',
      String(collapsed),
    );
    return () => {
      document.documentElement.style.removeProperty('--customer-sidebar-width');
    };
  }, [authenticated, collapsed, preferenceLoaded]);

  if (!authenticated) return null;

  const items = [
    { href: '/', label: locale === 'en' ? 'Home' : 'Início', icon: Home },
    {
      href: '/my-bookings',
      label: locale === 'en' ? 'Bookings' : 'Marcações',
      icon: CalendarDays,
    },
    {
      href: '/my-bookings#customer-loyalty',
      label: locale === 'en' ? 'Loyalty' : 'Fidelização',
      icon: Gift,
    },
    {
      href: '/my-bookings#customer-account',
      label: locale === 'en' ? 'Account' : 'Conta',
      icon: UserRound,
    },
  ];

  return (
    <>
      <aside
        aria-label={locale === 'en' ? 'Customer navigation' : 'Navegação do cliente'}
        className={cn(
          'fixed inset-y-16 left-0 z-30 hidden flex-col border-r border-white/[0.07] bg-[#101010] px-3 py-5 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex',
          collapsed ? 'w-20' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex items-center border-b border-white/[0.07] px-2 pb-5',
            collapsed ? 'justify-center' : 'gap-3',
          )}
        >
          {!collapsed ? (
            <>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-emerald-300">
                <CalendarDays className="size-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">Silentra</p>
                <p className="truncate text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                  {locale === 'en' ? 'Customer area' : 'Área do cliente'}
                </p>
              </div>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={
              collapsed
                ? locale === 'en' ? 'Expand sidebar' : 'Expandir menu lateral'
                : locale === 'en' ? 'Collapse sidebar' : 'Recolher menu lateral'
            }
            title={
              collapsed
                ? locale === 'en' ? 'Expand sidebar' : 'Expandir menu lateral'
                : locale === 'en' ? 'Collapse sidebar' : 'Recolher menu lateral'
            }
            aria-expanded={!collapsed}
            aria-controls="customer-sidebar-sections"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav
          id="customer-sidebar-sections"
          className="mt-5 space-y-1"
          aria-label={locale === 'en' ? 'Sections' : 'Secções'}
        >
          {!collapsed ? (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              {locale === 'en' ? 'Your space' : 'O teu espaço'}
            </p>
          ) : null}
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === '/my-bookings' && pathname === '/my-bookings';
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400',
                  collapsed && 'justify-center px-0',
                  active
                    ? 'border-white/10 bg-[#292929] text-white'
                    : 'border-transparent text-zinc-400 hover:bg-[#202020] hover:text-white',
                )}
              >
                <Icon
                  className={cn(
                    'size-4 shrink-0',
                    active ? 'text-emerald-300' : 'text-zinc-500',
                  )}
                  aria-hidden="true"
                />
                {!collapsed ? <span className="truncate">{label}</span> : null}
              </Link>
            );
          })}
          <Link
            href="/barbershops"
            title={locale === 'en' ? 'Explore barbershops' : 'Explorar barbearias'}
            className={cn(
              'mt-4 flex min-h-11 items-center justify-center rounded-xl bg-emerald-300 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300',
              collapsed ? 'px-1' : 'gap-2 px-3',
            )}
          >
            <Compass className="size-4" aria-hidden="true" />
            {!collapsed ? (
              locale === 'en' ? 'Explore barbershops' : 'Explorar barbearias'
            ) : null}
          </Link>
        </nav>
      </aside>

      <nav
        aria-label={locale === 'en' ? 'Customer navigation' : 'Navegação do cliente'}
        className="fixed left-1/2 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 grid w-[min(28rem,calc(100vw-1.5rem))] -translate-x-1/2 transform-gpu grid-cols-5 items-center gap-1 rounded-[21.6px] border border-white/10 bg-[#09090b]/95 p-2 shadow-[0_10px_34px_rgba(0,0,0,0.38)] lg:hidden"
      >
        <Link
          href="/"
          className={cn('dashboard-dock-item flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100')}
        >
          <Home className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">
            {locale === 'en' ? 'Home' : 'Início'}
          </span>
        </Link>
        <Link
          href="/my-bookings"
          aria-current="page"
          className={cn('dashboard-dock-item flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', 'bg-white/[0.09] text-white')}
        >
          <CalendarDays className="size-4 text-emerald-300" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">
            {locale === 'en' ? 'Bookings' : 'Marcações'}
          </span>
        </Link>
        <Link
          href="/barbershops"
          className="group relative flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-xl border border-emerald-300/30 bg-emerald-400 px-2 text-[10px] font-semibold text-zinc-950 shadow-[0_8px_24px_rgba(52,211,153,0.2)] transition-[background-color,box-shadow,transform] duration-100 ease-out active:scale-[0.94] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <Compass className="size-5 shrink-0" aria-hidden="true" />
          <span className="max-w-full truncate text-[9px] font-semibold sm:text-[10px]">
            {locale === 'en' ? 'Book' : 'Marcar'}
          </span>
        </Link>
        <Link
          href="/my-bookings#customer-loyalty"
          className={cn('dashboard-dock-item flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100')}
        >
          <Gift className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">
            {locale === 'en' ? 'Loyalty' : 'Pontos'}
          </span>
        </Link>
        <Link
          href="/my-bookings#customer-account"
          className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <UserRound className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">
            {locale === 'en' ? 'Account' : 'Conta'}
          </span>
        </Link>
      </nav>
    </>
  );
}
