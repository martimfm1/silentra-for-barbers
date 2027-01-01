'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { BarberIcon } from './BarberIcon';
import { useLanguage } from '@/context/LanguageContext';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { cn } from '@/lib/utils';
import { MenuIcon } from '@/components/MenuIcon';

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
    label: 'Funcionalidades',
    group: 'pro',
  },
  { href: '/plans', label: 'Planos', group: 'pro' },
  { href: '/alternatives', label: 'Comparar', group: 'pro' },
];

const ease = [0.22, 1, 0.36, 1] as const;
const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]';
const action =
  'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-[var(--silentra-radius-control)] px-4 text-sm font-medium transition-colors';
const cta =
  action +
  ' bg-[var(--color-primary)] font-semibold text-[var(--bg-canvas)] hover:bg-[var(--color-light)] ' +
  focus;
const barLink =
  'inline-flex min-h-11 items-center whitespace-nowrap rounded-[var(--silentra-radius-control)] px-3.5 text-sm font-medium transition-colors hover:text-[var(--text-primary)]';
// Everything that opens from the bar is a light sheet, like the booking panel.
const focusOnLight =
  'outline-none focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5]';
const popover =
  'absolute top-[calc(100%+0.875rem)] z-[220] rounded-2xl bg-[#F5F5F5] p-2 text-[#101010] shadow-2xl ';
const popoverItem =
  'flex min-h-11 w-full items-center whitespace-nowrap rounded-[var(--silentra-radius-control)] px-3 text-left text-sm font-medium text-[#101010] transition-colors hover:bg-[#101010]/[0.07]';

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
  const [customerOpen, setCustomerOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountMenu = useRef<HTMLDivElement>(null);
  const customerTrigger = useRef<HTMLButtonElement>(null);
  const customerMenu = useRef<HTMLDivElement>(null);
  const panel = useAnimationControls();
  const reduced = useReducedMotion();
  const pt = locale === 'pt';
  const navLinks = links ?? publicLinks;
  const active = (href: string) =>
    href === '/'
      ? pathname === '/'
      : pathname === href || pathname.startsWith(href + '/');

  // Visitors get one bar for barbershops. The three pages meant for people who
  // want a haircut sit behind "Sou cliente", so the bar never has to wrap.
  const barLinks = navLinks.filter(
    (item) => item.href !== '/login' && (account || item.group !== 'client'),
  );
  const customerItems = account
    ? []
    : navLinks.filter((item) => item.group === 'client');

  const groups = useMemo(() => {
    // Professional access is provided in the mobile menu footer, not twice.
    const mobileLinks = navLinks.filter((item) => item.href !== '/login');
    const order = ['pro', 'workspace', 'client'];
    const ids = [
      ...new Set(mobileLinks.map((item) => item.group ?? 'client')),
    ].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return ids.map((id) => ({
      id,
      label: account
        ? null
        : id === 'client'
          ? pt
            ? 'Sou cliente'
            : 'For customers'
          : pt
            ? 'Para barbearias'
            : 'For barbershops',
      items: mobileLinks.filter((item) => (item.group ?? 'client') === id),
    }));
  }, [navLinks, pt, account]);

  useEffect(() => {
    setOpen(false);
    setAccountOpen(false);
    setCustomerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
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
        clipPath: 'inset(0% 0% 0% 0% round 24px)',
        opacity: 1,
        transition: {
          duration: reduced ? 0 : 0.42,
          ease,
          opacity: { duration: reduced ? 0 : 0.12 },
        },
      });
    } else if (el.open) {
      void panel
        .start({
          clipPath: 'inset(0% 0% 88% 0% round 24px)',
          opacity: 0,
          transition: {
            duration: reduced ? 0 : 0.24,
            ease,
            opacity: {
              duration: reduced ? 0 : 0.1,
              delay: reduced ? 0 : 0.14,
            },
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
      Array.from(el.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => element.getAttribute('aria-hidden') !== 'true',
      );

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
    if (!accountOpen && !customerOpen) return;
    const menu = accountOpen ? accountMenu : customerMenu;
    const button = accountOpen ? accountTrigger : customerTrigger;
    const close = () => {
      setAccountOpen(false);
      setCustomerOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) close();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!menu.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen, customerOpen]);

  const language = (onLight = false) => (
    <button
      type="button"
      lang={pt ? 'en' : 'pt'}
      aria-label={pt ? 'Switch to English' : 'Mudar para português'}
      onClick={() => setLocale(pt ? 'en' : 'pt')}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-sm font-medium transition-colors',
        onLight
          ? 'text-[#5C5C5C] hover:text-[#101010]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
        onLight ? focusOnLight : focus,
      )}
    >
      {pt ? 'EN' : 'PT'}
    </button>
  );

  const logo = (onLight = false) => (
    <Link
      prefetch={false}
      href="/"
      aria-label="Silentra"
      onClick={() => {
        if (onLight) setOpen(false);
      }}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[var(--silentra-radius-control)]',
        onLight ? 'text-[#101010]' : 'text-[var(--text-primary)]',
        onLight ? focusOnLight : focus,
      )}
    >
      <BarberIcon className="size-8" />
      <span className="font-heading text-lg font-semibold tracking-tight">
        Silentra
      </span>
    </Link>
  );

  const menuIcon = (isOpen: boolean) => (
    <MenuIcon open={isOpen} className="size-5" />
  );

  const handleLogout = () => {
    setOpen(false);
    setAccountOpen(false);
    void onLogout?.();
  };

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-[200] px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6 lg:px-8">
        <div className="pointer-events-auto mx-auto flex min-h-[60px] max-w-[76rem] items-center gap-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-4 pr-2 shadow-lg ">
          {logo()}
          <nav
            aria-label={pt ? 'Navegação principal' : 'Main navigation'}
            className="hidden min-w-0 items-center gap-1 lg:flex"
          >
            {barLinks.map((item) => (
              <Link
                prefetch={false}
                key={item.href}
                href={item.href}
                aria-current={active(item.href) ? 'page' : undefined}
                className={cn(
                  barLink,
                  focus,
                  active(item.href)
                    ? 'bg-white/[0.08] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]',
                )}
              >
                {item.label}
              </Link>
            ))}
            {customerItems.length > 0 ? (
              <div ref={customerMenu} className="relative">
                <button
                  ref={customerTrigger}
                  type="button"
                  aria-expanded={customerOpen}
                  aria-controls="site-customer-menu"
                  onClick={() => setCustomerOpen((current) => !current)}
                  className={cn(
                    barLink,
                    focus,
                    'gap-1.5',
                    customerOpen
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {pt ? 'Sou cliente' : 'For customers'}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 transition-transform motion-reduce:transition-none',
                      customerOpen && 'rotate-180',
                    )}
                  />
                </button>
                {customerOpen ? (
                  <ul id="site-customer-menu" className={cn(popover, 'left-0')}>
                    {customerItems.map((item) => (
                      <li key={item.href}>
                        <Link
                          prefetch={false}
                          href={item.href}
                          onClick={() => setCustomerOpen(false)}
                          aria-current={active(item.href) ? 'page' : undefined}
                          className={cn(popoverItem, focusOnLight, 'pr-10')}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </nav>

          <div className="ml-auto hidden shrink-0 items-center gap-1 lg:flex">
            {language()}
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
                  aria-controls="site-account-menu"
                  onClick={() => setAccountOpen((current) => !current)}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] bg-white/[0.08] text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-white/[0.14]',
                    focus,
                  )}
                >
                  {account.initial}
                </button>
                {accountOpen ? (
                  <div
                    id="site-account-menu"
                    className={cn(popover, 'right-0 w-72')}
                  >
                    <div className="px-3 pb-3 pt-2">
                      <p className="truncate text-sm font-semibold">
                        {account.firstName}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-[#5C5C5C]">
                        {account.email}
                      </p>
                      <p className="mt-0.5 text-sm text-[#5C5C5C]">
                        {account.roleLabel}
                      </p>
                    </div>
                    {onLogout ? (
                      <button
                        type="button"
                        onClick={handleLogout}
                        className={cn(popoverItem, focusOnLight)}
                      >
                        {pt ? 'Terminar sessão' : 'Sign out'}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              // Rendered while the session loads so the bar keeps its width.
              <div
                className={cn(
                  'flex items-center gap-1',
                  loading && 'invisible',
                )}
              >
                <Link
                  prefetch={false}
                  href="/login"
                  className={cn(
                    action,
                    focus,
                    'text-[var(--text-primary)] hover:bg-white/[0.06]',
                  )}
                >
                  {pt ? 'Entrar' : 'Sign in'}
                </Link>
                <Link prefetch={false} href="/registo" className={cta}>
                  {pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}
                </Link>
              </div>
            )}
          </div>

          <button
            ref={trigger}
            type="button"
            aria-label={
              open
                ? pt
                  ? 'Fechar menu'
                  : 'Close menu'
                : pt
                  ? 'Abrir menu'
                  : 'Open menu'
            }
            aria-expanded={open}
            aria-controls="site-navigation-overlay"
            onClick={() => setOpen(true)}
            className={cn(
              'ml-auto flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] text-[var(--text-primary)] lg:hidden',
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
        aria-label={pt ? 'Menu de navegação' : 'Navigation menu'}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-[#101010] backdrop:bg-black/70 sm:px-6"
      >
        <motion.div
          initial={{ clipPath: 'inset(0% 0% 88% 0% round 24px)', opacity: 0 }}
          animate={panel}
          className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem)] flex-col rounded-3xl bg-[#F5F5F5]"
        >
          <div className="flex min-h-[60px] shrink-0 items-center pl-4 pr-2">
            {logo(true)}
            <span className="ml-auto">{language(true)}</span>
            <button
              ref={closeButton}
              autoFocus
              type="button"
              onClick={() => setOpen(false)}
              aria-label={pt ? 'Fechar menu' : 'Close menu'}
              aria-expanded={open}
              aria-controls="site-navigation-overlay"
              className={cn(
                'flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)]',
                focusOnLight,
              )}
            >
              {menuIcon(true)}
            </button>
          </div>

          <nav
            aria-label={pt ? 'Navegação móvel' : 'Mobile navigation'}
            className="min-h-0 w-full flex flex-1 flex-col overflow-y-auto overscroll-contain touch-pan-y"
          >
            {account ? (
              <p className="truncate px-5 pt-3 text-sm text-[#5C5C5C]">
                {account.firstName}, {account.roleLabel.toLowerCase()}
              </p>
            ) : null}
            {groups.map((group) => {
              const secondary = group.id === 'client' && !account;
              return (
                <div
                  key={group.id}
                  className={
                    secondary
                      ? 'mx-2 mb-2 rounded-2xl bg-white px-3 pb-2 pt-3'
                      : 'px-5 pb-6 pt-3'
                  }
                >
                  {secondary ? (
                    <p className="pb-1 text-sm text-[#5C5C5C]">{group.label}</p>
                  ) : null}
                  <ul
                    aria-label={
                      secondary ? undefined : (group.label ?? undefined)
                    }
                  >
                    {group.items.map((item, index) => (
                      <li
                        key={item.href}
                        className={cn(
                          secondary &&
                            index > 0 &&
                            'border-t border-[#101010]/10',
                        )}
                      >
                        <Link
                          prefetch={false}
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active(item.href) ? 'page' : undefined}
                          className={cn(
                            'flex items-center rounded-lg aria-[current=page]:text-[#174B37]',
                            secondary
                              ? 'min-h-12 text-base font-medium'
                              : account
                                ? 'min-h-12 text-2xl font-semibold tracking-[-0.03em]'
                                : 'min-h-[3.75rem] text-[clamp(1.75rem,9.2vw,2.25rem)] font-semibold leading-none tracking-[-0.05em]',
                            focusOnLight,
                            'focus-visible:ring-inset focus-visible:ring-offset-0',
                          )}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>

          <div className="shrink-0 p-2 pt-0">
            {account && onLogout ? (
              <div className="flex flex-wrap items-center gap-2">
                {/* The guide has its own page: a dialog opened from here would
                    sit underneath this modal menu. */}
                {navLinks.some((item) => item.href === '/instalar') ? null : (
                  <Link
                    prefetch={false}
                    href="/instalar"
                    onClick={() => setOpen(false)}
                    className={cn(
                      action,
                      focusOnLight,
                      'min-h-12 flex-1 bg-white text-base',
                    )}
                  >
                    {pt ? 'Instalar aplicação' : 'Install the app'}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className={cn(
                    action,
                    focusOnLight,
                    'min-h-12 flex-1 bg-[#101010]/[0.08] text-base hover:bg-[#101010]/[0.14]',
                  )}
                >
                  {pt ? 'Terminar sessão' : 'Sign out'}
                </button>
              </div>
            ) : !account ? (
              <div className={cn('flex gap-2', loading && 'invisible')}>
                <Link
                  prefetch={false}
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={cn(
                    action,
                    focusOnLight,
                    'min-h-12 bg-[#101010]/[0.08] text-base hover:bg-[#101010]/[0.14]',
                  )}
                >
                  {pt ? 'Entrar' : 'Sign in'}
                </Link>
                <Link
                  prefetch={false}
                  href="/registo"
                  onClick={() => setOpen(false)}
                  className={cn(
                    action,
                    focusOnLight,
                    'min-h-12 flex-1 bg-[var(--color-primary)] px-2 text-base max-[359px]:text-sm font-semibold text-[#101010] hover:bg-[var(--color-light)]',
                  )}
                >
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
