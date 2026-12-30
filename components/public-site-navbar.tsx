'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { BarberIcon } from './BarberIcon';
import { useLanguage } from '@/context/LanguageContext';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { cn } from '@/lib/utils';

const PwaInstallButton = dynamic(
  () =>
    import('@/components/pwa-install-button').then(
      (module) => module.PwaInstallButton,
    ),
  { ssr: false },
);

export type SiteNavbarLink = {
  label: string;
  href: string;
  group?: string;
};

export type SiteNavbarAccount = {
  firstName: string;
  initial: string;
  email: string;
  roleLabel: string;
};

type PublicSiteNavbarProps = {
  links?: SiteNavbarLink[];
  account?: SiteNavbarAccount | null;
  loading?: boolean;
  onLogout?: () => void | Promise<void>;
};

const publicLinks: SiteNavbarLink[] = [
  { href: '/barbershops', label: 'Barbearias', group: 'client' },
  { href: '/my-bookings', label: 'As minhas marcações', group: 'client' },
  {
    href: '/software-gestao-barbearia',
    label: 'Software para barbearias',
    group: 'pro',
  },
  { href: '/plans', label: 'Planos', group: 'pro' },
  { href: '/alternatives', label: 'Comparar plataformas', group: 'pro' },
];

const ease = [0.22, 1, 0.36, 1] as const;
const focus =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]';
const action =
  'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold';
const cta =
  action +
  ' bg-emerald-400 text-zinc-950 hover:bg-emerald-300 ' +
  focus;

export function PublicSiteNavbar({
  links,
  account = null,
  loading = false,
  onLogout,
}: PublicSiteNavbarProps) {
  const { locale, setLocale } = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountMenu = useRef<HTMLDivElement>(null);
  const panel = useAnimationControls();
  const reduced = useReducedMotion();
  const pt = locale === 'pt';
  const authenticated = Boolean(account);
  const navLinks = links ?? publicLinks;
  const active = (href: string) =>
    href === '/'
      ? pathname === '/'
      : pathname === href || pathname.startsWith(href + '/');

  const groups = useMemo(() => {
    // Professional access is provided in the mobile menu footer, not twice.
    const mobileLinks = navLinks.filter((item) => item.href !== '/login');
    const ids = [...new Set(mobileLinks.map((item) => item.group ?? 'client'))];
    return ids.map((id) => ({
      id,
      label:
        id === 'client'
          ? account
            ? pt
              ? 'Conta'
              : 'Account'
            : pt
              ? 'Clientes'
              : 'Customers'
          : id === 'pro'
            ? pt
              ? 'Profissionais'
              : 'Professionals'
            : id === 'workspace'
              ? pt
                ? 'Espaço de trabalho'
                : 'Workspace'
              : pt
                ? 'Navegação'
                : 'Navigation',
      items: mobileLinks.filter((item) => (item.group ?? 'client') === id),
    }));
  }, [navLinks, pt, account]);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    setOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const update = () => {
      if (mq.matches) setOpen(false);
    };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    let cancelled = false;
    let unlock: (() => void) | undefined;

    if (open) {
      if (!el.open) el.showModal();
      unlock = lockBodyScroll();
      void panel.start({
        clipPath: 'inset(0% 0% 0% 0%)',
        transition: { duration: reduced ? 0 : 0.4, ease },
      });
    } else if (el.open) {
      void panel
        .start({
          clipPath: 'inset(0% 0% 100% 0%)',
          transition: {
            duration: reduced ? 0 : 0.25,
            delay: reduced ? 0 : 0.06,
            ease,
          },
        })
        .then(() => {
          if (!cancelled) {
            el.close();
            trigger.current?.focus();
          }
        });
    }

    return () => {
      cancelled = true;
      unlock?.();
    };
  }, [open, panel, reduced]);

  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    if (!el) return;

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');

    closeButton.current?.focus();
    const keepFocusInside = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const elements = getFocusable();
      if (elements.length === 0) {
        event.preventDefault();
        closeButton.current?.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', keepFocusInside);
    return () => {
      document.removeEventListener('keydown', keepFocusInside);
      trigger.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        accountMenu.current &&
        !accountMenu.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountOpen(false);
        accountTrigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  const language = (
    <div
      role="group"
      aria-label={pt ? 'Idioma' : 'Language'}
      className="inline-flex items-center gap-1 rounded-xl border border-white/10 p-1"
    >
      {(['pt', 'en'] as const).map((currentLocale) => (
        <button
          key={currentLocale}
          type="button"
          aria-pressed={locale === currentLocale}
          onClick={() => setLocale(currentLocale)}
          className={cn(
            'min-h-11 min-w-11 rounded-lg text-xs font-semibold',
            focus,
            locale === currentLocale
              ? 'bg-[#292929] text-white'
              : 'text-zinc-400 hover:text-white',
          )}
        >
          {currentLocale.toUpperCase()}
        </button>
      ))}
    </div>
  );

  const logo = (close = false) => (
    <Link
      href="/"
      aria-label="Silentra"
      onClick={() => {
        if (close) setOpen(false);
      }}
      className={cn(
        'inline-flex min-h-11 items-center gap-2 rounded-xl text-zinc-100',
        focus,
      )}
    >
      <BarberIcon className="size-8" />
      <span className="font-heading text-lg font-semibold tracking-tight">
        Silentra
      </span>
    </Link>
  );

  const menuIcon = (isOpen: boolean) => (
    <span aria-hidden="true" className="relative block size-5">
      <span
        className={cn(
          'absolute left-0 top-[6px] h-[2px] w-5 origin-center rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          isOpen ? 'translate-y-[3px] rotate-45' : 'translate-y-0',
        )}
      />
      <span
        className={cn(
          'absolute left-0 top-[12px] h-[2px] w-5 origin-center rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          isOpen ? '-translate-y-[3px] -rotate-45' : 'translate-y-0',
        )}
      />
    </span>
  );

  const handleLogout = () => {
    setOpen(false);
    setAccountOpen(false);
    void onLogout?.();
  };

  return (
    <>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-[200] border-b pt-[env(safe-area-inset-top)]',
          scrolled
            ? 'silentra-glass border-white/10'
            : 'border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex min-h-[76px] max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 xl:px-10">
          {logo()}
          <nav
            aria-label={pt ? 'Navegação principal' : 'Main navigation'}
            className="hidden min-w-0 items-center gap-1 xl:flex"
          >
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active(item.href) ? 'page' : undefined}
                className={cn(
                  'relative inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium hover:bg-[#202020] hover:text-white',
                  focus,
                  active(item.href)
                    ? 'text-emerald-300'
                    : 'text-zinc-300',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 xl:flex">
            {language}
            {account ? (
              <div ref={accountMenu} className="relative">
                <button
                  ref={accountTrigger}
                  type="button"
                  aria-label={
                    pt
                      ? 'Conta de ' + account.firstName
                      : 'Account for ' + account.firstName
                  }
                  aria-expanded={accountOpen}
                  aria-haspopup="true"
                  onClick={() => setAccountOpen((current) => !current)}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-xl border text-sm font-semibold tracking-wide transition-colors',
                    focus,
                    accountOpen
                      ? 'border-white/20 bg-white/[0.10] text-white'
                      : 'border-white/15 bg-[#202020] text-zinc-200 hover:border-white/25 hover:bg-[#292929]',
                  )}
                >
                  {account.initial}
                </button>
                {accountOpen ? (
                  <div className="absolute right-0 top-[calc(100%+0.65rem)] z-[220] w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-white/10 bg-[#101010] p-1.5 text-zinc-200 shadow-xl shadow-black/50">
                    <div className="border-b border-white/8 px-3 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate text-sm font-semibold text-white">
                          {account.firstName}
                        </p>
                        <span className="shrink-0 rounded-full border border-white/10 bg-[#202020] px-2 py-1 text-[10px] font-medium text-zinc-400">
                          {account.roleLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {account.email}
                      </p>
                    </div>
                    <div className="mt-1 grid gap-1">
                      {navLinks.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setAccountOpen(false)}
                          aria-current={active(item.href) ? 'page' : undefined}
                          className={cn(
                            'flex min-h-11 items-center rounded-xl px-3 text-sm font-medium transition-colors',
                            focus,
                            active(item.href)
                              ? 'bg-[#292929] text-white'
                              : 'text-zinc-300 hover:bg-[#202020] hover:text-white',
                          )}
                        >
                          {item.label}
                        </Link>
                      ))}
                      {onLogout ? (
                        <button
                          type="button"
                          onClick={handleLogout}
                          className={cn(
                            'mt-1 flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-medium text-red-300 transition-colors hover:bg-red-500/10 hover:text-red-200',
                            focus,
                          )}
                        >
                          {pt ? 'Terminar sessão' : 'Sign out'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : !loading ? (
              <>
                <Link
                  href="/login"
                  className={cn(action, focus, 'text-zinc-200 hover:bg-[#202020]')}
                >
                  {pt ? 'Acesso profissional' : 'Professional login'}
                </Link>
                <Link href="/registo" className={cta}>
                  {pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}
                </Link>
              </>
            ) : null}
          </div>

          <button
            ref={trigger}
            type="button"
            aria-label={open ? (pt ? 'Fechar menu' : 'Close menu') : (pt ? 'Abrir menu' : 'Open menu')}
            aria-expanded={open}
            aria-controls="site-navigation-overlay"
            onClick={() => setOpen(true)}
            className={cn(
              'flex size-11 items-center justify-center rounded-xl border border-white/15 bg-[#202020] text-white xl:hidden',
              focus,
            )}
          >
            {menuIcon(open)}
          </button>
        </div>
      </header>

      <dialog
        id="site-navigation-overlay"
        ref={dialog}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === dialog.current) setOpen(false);
        }}
        aria-label={pt ? 'Menu de navegação' : 'Navigation menu'}
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-zinc-50 backdrop:bg-[#09090b]"
      >
        <motion.div
          initial={{ clipPath: 'inset(0% 0% 100% 0%)' }}
          animate={panel}
          className="flex h-full flex-col overflow-y-auto overscroll-contain bg-[#09090b] px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-8"
        >
          <div className="flex shrink-0 items-center justify-between">
            {logo(true)}
            <button
              ref={closeButton}
              autoFocus
              type="button"
              onClick={() => setOpen(false)}
              aria-label={pt ? 'Fechar menu' : 'Close menu'}
              aria-expanded={open}
              aria-controls="site-navigation-overlay"
              className={cn(
                'flex size-11 items-center justify-center rounded-xl border border-white/15 bg-[#202020]',
                focus,
              )}
            >
              {menuIcon(true)}
            </button>
          </div>

          <div className="relative mb-5 mt-8 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-400/80">
                {pt ? 'Navegação' : 'Navigation'}
              </p>
              <h2 className="mt-2 font-heading text-3xl font-semibold tracking-[-0.055em] text-white sm:text-4xl">
                {authenticated
                  ? pt
                    ? 'Tudo no seu lugar.'
                    : 'Everything in place.'
                  : pt
                    ? 'Descobre a Silentra.'
                    : 'Discover Silentra.'}
              </h2>
            </div>
            {account ? (
              <div className="mb-1 flex min-w-0 max-w-[48%] items-center gap-2">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#202020] text-sm font-semibold text-zinc-100">
                  {account.initial}
                </span>
                <div className="min-w-0 text-right">
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {account.firstName}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {account.roleLabel}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <nav
            aria-label={pt ? 'Navegação móvel' : 'Mobile navigation'}
            className="min-h-0 w-full flex flex-1 flex-col overflow-y-auto overscroll-contain touch-pan-y"
          >
            {groups.map((group, groupIndex) => (
              <div key={group.id} className="mb-5 flex flex-col gap-1">
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: open ? 1 : 0, y: open ? 0 : 12 }}
                  transition={{
                    duration: reduced ? 0 : open ? 0.25 : 0.12,
                    ease,
                  }}
                  className="mb-1 text-xs font-medium text-zinc-400"
                >
                  {group.label}
                </motion.p>
                {group.items.map((item, index) => {
                  const isCurrent = active(item.href);
                  const itemIndex =
                    groups
                      .slice(0, groupIndex)
                      .reduce((count, current) => count + current.items.length, 0) +
                    index;
                  return (
                    <motion.div
                      key={item.href}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{
                        opacity: open ? 1 : 0,
                        y: open ? 0 : 12,
                      }}
                      transition={{
                        duration: reduced ? 0 : open ? 0.24 : 0.12,
                        delay: reduced || !open ? 0 : 0.04 * itemIndex,
                        ease,
                      }}
                    >
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                          'group relative flex min-h-[4.15rem] w-full items-center gap-4 overflow-hidden rounded-2xl border px-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 sm:min-h-[4.5rem] sm:px-5',
                          isCurrent
                            ? 'border-emerald-400/20 bg-emerald-400/[0.075] text-white'
                            : 'border-white/[0.065] bg-white/[0.018] text-zinc-300 hover:border-white/[0.13] hover:bg-[#202020] hover:text-white',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-xl border text-[11px] font-semibold tabular-nums transition-colors',
                            isCurrent
                              ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                              : 'border-white/[0.07] bg-[#202020] text-zinc-500 group-hover:text-zinc-300',
                          )}
                        >
                          {String(itemIndex + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium tracking-[-0.015em] sm:text-base">
                          {item.label}
                        </span>
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-full transition-all duration-200',
                            isCurrent
                              ? 'bg-emerald-400/10 text-emerald-300'
                              : 'text-zinc-600 group-hover:translate-x-0.5 group-hover:text-zinc-300',
                          )}
                          aria-hidden="true"
                        >
                          <svg viewBox="0 0 20 20" fill="none" className="size-4">
                            <path
                              d="M4.5 10h10.75M10 4.75 15.25 10 10 15.25"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                        {isCurrent ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-3 left-0 w-[2px] rounded-full bg-emerald-400"
                          />
                        ) : null}
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="relative mt-6 flex shrink-0 flex-col gap-3 border-t border-white/[0.08] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {authenticated
                  ? pt
                    ? 'A tua conta, sempre à mão.'
                    : 'Your account, always within reach.'
                  : pt
                    ? 'A tua barbearia, sem complicações.'
                    : 'Your barbershop, without the friction.'}
              </div>
              {language}
            </div>
            {account && onLogout ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <PwaInstallButton locale={locale === 'en' ? 'en' : 'pt'} />
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={cn(
                    'inline-flex min-h-12 items-center justify-center rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-400/[0.1]',
                    focus,
                  )}
                >
                  {pt ? 'Terminar sessão' : 'Sign out'}
                </button>
              </div>
            ) : !account && !loading ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={cn(action, focus, 'border border-white/15 text-white')}
                >
                  {pt ? 'Acesso profissional' : 'Professional login'}
                </Link>
                <Link href="/registo" onClick={() => setOpen(false)} className={cta}>
                  {pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}
                </Link>
              </div>
            ) : null}
          </div>
        </motion.div>
      </dialog>
    </>
  );
}
