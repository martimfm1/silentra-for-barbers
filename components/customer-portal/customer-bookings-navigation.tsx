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
  const en = locale === 'en';

  useEffect(() => {
    if (!authenticated) return;
    setCollapsed(
      window.localStorage.getItem('silentra:customer-sidebar-collapsed') ===
        'true',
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
    {
      href: '/my-bookings',
      label: en ? 'Home' : 'Início',
      icon: Home,
      active: pathname === '/my-bookings',
    },
    {
      href: '/my-bookings/appointments',
      label: en ? 'Bookings' : 'Marcações',
      icon: CalendarDays,
      active: pathname.startsWith('/my-bookings/appointments'),
    },
    {
      href: '/barbershops',
      label: en ? 'Book' : 'Marcar',
      icon: Compass,
      active:
        pathname === '/barbershops' || pathname.startsWith('/barbershops/'),
    },
    {
      href: '/my-bookings/points',
      label: en ? 'Points' : 'Pontos',
      icon: Gift,
      active: pathname.startsWith('/my-bookings/points'),
    },
    {
      href: '/my-bookings/account',
      label: en ? 'Account' : 'Conta',
      icon: UserRound,
      active: pathname.startsWith('/my-bookings/account'),
    },
  ];

  return (
    <>
      <aside
        aria-label={en ? 'Customer navigation' : 'Navegação do cliente'}
        className={cn(
          'fixed inset-y-16 left-0 z-30 hidden flex-col border-r border-[var(--border-subtle)] bg-[#101010] px-3 py-5 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex',
          collapsed ? 'w-20' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex items-center border-b border-[var(--border-subtle)] px-2 pb-5',
            collapsed ? 'justify-center' : 'gap-3',
          )}
        >
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Silentra
              </p>
              <p className="truncate text-sm text-[var(--text-secondary)]">
                {en ? 'Customer area' : 'Área do cliente'}
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={
              collapsed
                ? en
                  ? 'Expand sidebar'
                  : 'Expandir menu lateral'
                : en
                  ? 'Collapse sidebar'
                  : 'Recolher menu lateral'
            }
            title={
              collapsed
                ? en
                  ? 'Expand sidebar'
                  : 'Expandir menu lateral'
                : en
                  ? 'Collapse sidebar'
                  : 'Recolher menu lateral'
            }
            aria-expanded={!collapsed}
            aria-controls="customer-sidebar-sections"
            className="flex size-9 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-[var(--text-secondary)] transition-colors hover:bg-[#202020] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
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
          aria-label={en ? 'Sections' : 'Secções'}
        >
          {!collapsed ? (
            <p className="mb-2 px-3 text-sm font-semibold text-[var(--text-secondary)]">
              {en ? 'Your space' : 'O teu espaço'}
            </p>
          ) : null}
          {items.map(({ href, label, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-[var(--silentra-radius-control)] border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]',
                collapsed && 'justify-center px-0',
                active
                  ? 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:bg-[#191919] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon
                className={cn(
                  'size-4 shrink-0',
                  active ? 'text-[#36E6A0]' : 'text-[var(--text-secondary)]',
                )}
                aria-hidden="true"
              />
              {!collapsed ? <span className="truncate">{label}</span> : null}
            </Link>
          ))}
        </nav>
      </aside>

      <nav
        aria-label={en ? 'Customer navigation' : 'Navegação do cliente'}
        className="fixed left-1/2 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 grid w-[min(28rem,calc(100vw-1.5rem))] -translate-x-1/2 transform-gpu grid-cols-5 items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[#101010]/95 p-2 lg:hidden"
      >
        {items.map(({ href, label, icon: Icon, active }, index) => (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'dashboard-dock-item flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-[var(--silentra-radius-control)] px-1 text-sm font-medium transition-[background-color,color,transform] duration-100 active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]',
              active
                ? 'bg-[#202020] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[var(--text-primary)]',
              index === 2 &&
                'border border-[var(--border-subtle)] bg-[#36E6A0] font-semibold text-[#101010] shadow-none hover:bg-[#9AF2C7] hover:text-[#101010]',
            )}
          >
            <Icon
              className={cn(
                index === 2 ? 'size-5' : 'size-4',
                active && index !== 2 && 'text-[#36E6A0]',
              )}
              aria-hidden="true"
            />
            <span className="max-w-full truncate text-sm">{label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
