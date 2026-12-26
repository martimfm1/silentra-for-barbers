'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  Compass,
  Gift,
  Home,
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

  if (!authenticated) return null;

  const items = [
    {
      href: '/',
      label: locale === 'en' ? 'Home' : 'Início',
      icon: Home,
    },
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

  const linkClass =
    'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400';

  return (
    <>
      <aside
        aria-label={locale === 'en' ? 'Customer navigation' : 'Navegação do cliente'}
        className="fixed inset-y-16 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.07] bg-[#101010] px-3 py-5 lg:flex"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-2 pb-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-emerald-300">
            <CalendarDays className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">Silentra</p>
            <p className="truncate text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              {locale === 'en' ? 'Customer area' : 'Área do cliente'}
            </p>
          </div>
        </div>

        <nav className="mt-5 space-y-1" aria-label={locale === 'en' ? 'Sections' : 'Secções'}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            {locale === 'en' ? 'Your space' : 'O teu espaço'}
          </p>
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === '/my-bookings' && pathname === '/my-bookings';
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  linkClass,
                  active
                    ? 'border border-white/10 bg-[#292929] text-white'
                    : 'border border-transparent text-zinc-400 hover:bg-[#202020] hover:text-white',
                )}
              >
                <Icon
                  className={cn('size-4 shrink-0', active ? 'text-emerald-300' : 'text-zinc-500')}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
          <Link
            href="/barbershops"
            className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Compass className="size-4" aria-hidden="true" />
            {locale === 'en' ? 'Explore barbershops' : 'Explorar barbearias'}
          </Link>
        </nav>
      </aside>

      <nav
        aria-label={locale === 'en' ? 'Customer navigation' : 'Navegação do cliente'}
        className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-50 grid w-[min(28rem,calc(100vw-1.5rem))] -translate-x-1/2 grid-cols-5 items-center gap-1 rounded-[22px] border border-white/10 bg-[#09090b]/95 p-2 shadow-[0_10px_34px_rgba(0,0,0,0.38)] backdrop-blur-xl lg:hidden"
      >
        <Link href="/" className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <Home className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">{locale === 'en' ? 'Home' : 'Início'}</span>
        </Link>
        <Link href="/my-bookings" aria-current="page" className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-white/[0.09] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <CalendarDays className="size-4 text-emerald-300" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">{locale === 'en' ? 'Bookings' : 'Marcações'}</span>
        </Link>
        <Link href="/barbershops" className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-emerald-300/30 bg-emerald-300 px-1 text-zinc-950 transition-colors hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300">
          <Compass className="size-5" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px] font-semibold">{locale === 'en' ? 'Book' : 'Marcar'}</span>
        </Link>
        <Link href="/my-bookings#customer-loyalty" className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <Gift className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">{locale === 'en' ? 'Loyalty' : 'Pontos'}</span>
        </Link>
        <Link href="/my-bookings#customer-account" className="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <UserRound className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate text-[10px]">{locale === 'en' ? 'Account' : 'Conta'}</span>
        </Link>
      </nav>
    </>
  );
}
