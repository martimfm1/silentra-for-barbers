'use client';

import dynamic from 'next/dynamic';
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
import { PlatformArrowRightIcon } from '@/components/ui/platform-icons';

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
  'inline-flex min-h-11 items-center whitespace-nowrap rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium transition-colors hover:text-[var(--text-primary)]';
const popover =
  'absolute top-[calc(100%+0.5rem)] z-[220] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-xl shadow-black/40';
const popoverItem =
  'flex min-h-11 w-full items-center whitespace-nowrap rounded-[var(--silentra-radius-control)] px-3 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-white/[0.06]';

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
  const [scrolled, setScrolled] = useState(false);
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
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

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

  const language = (
    <button
      type="button"
      lang={pt ? 'en' : 'pt'}
      aria-label={pt ? 'Switch to English' : 'Mudar para português'}
      onClick={() => setLocale(pt ? 'en' : 'pt')}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]',
        focus,
      )}
    >
      {pt ? 'EN' : 'PT'}
    </button>
  );

  const logo = (close = false) => (
    <Link
      href="/"
      aria-label="Silentra"
      onClick={() => {
        if (close) setOpen(false);
      }}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[var(--silentra-radius-control)] text-[var(--text-primary)]',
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
    <MenuIcon open={isOpen} className="size-5" />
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
            ? 'silentra-glass border-[var(--border-subtle)]'
            : 'border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          {logo()}
          <nav
            aria-label={pt ? 'Navegação principal' : 'Main navigation'}
            className="hidden min-w-0 items-center gap-1 lg:flex"
          >
            {barLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active(item.href) ? 'page' : undefined}
                className={cn(
                  barLink,
                  focus,
                  active(item.href)
                    ? 'text-[var(--text-primary)]'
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
                          href={item.href}
                          onClick={() => setCustomerOpen(false)}
                          aria-current={active(item.href) ? 'page' : undefined}
                          className={cn(popoverItem, focus, 'pr-10')}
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
                  aria-controls="site-account-menu"
                  onClick={() => setAccountOpen((current) => !current)}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-white/[0.12]',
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
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {account.firstName}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">
                        {account.email}
                      </p>
                      <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                        {account.roleLabel}
                      </p>
                    </div>
                    {onLogout ? (
                      <button
                        type="button"
                        onClick={handleLogout}
                        className={cn(popoverItem, focus)}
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
                  href="/login"
                  className={cn(
                    action,
                    focus,
                    'text-[var(--text-primary)] hover:bg-white/[0.06]',
                  )}
                >
                  {pt ? 'Entrar' : 'Sign in'}
                </Link>
                <Link href="/registo" className={cta}>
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
              '-mr-2.5 ml-auto flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] text-[var(--text-primary)] lg:hidden',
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
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-[var(--text-primary)] backdrop:bg-transparent"
      >
        <motion.div
          initial={{ clipPath: 'inset(0% 0% 100% 0%)' }}
          animate={panel}
          className="flex h-full flex-col bg-[var(--bg-canvas)] px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[env(safe-area-inset-top)] sm:px-6"
        >
          <div className="flex min-h-[72px] shrink-0 items-center justify-between">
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
                '-mr-2.5 flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)]',
                focus,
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
              <p className="truncate pb-4 pt-4 text-sm text-[var(--text-secondary)]">
                {account.firstName}, {account.roleLabel.toLowerCase()}
              </p>
            ) : null}
            {groups.map((group) => (
              <div key={group.id} className="pb-6 pt-2">
                {group.label ? (
                  <p className="pb-2 text-sm text-[var(--text-secondary)]">
                    {group.label}
                  </p>
                ) : null}
                <ul className="border-t border-[var(--border-subtle)]">
                  {group.items.map((item, index) => (
                    <li
                      key={item.href}
                      className={cn(
                        'border-[var(--border-subtle)]',
                        index < group.items.length - 1 && 'border-b',
                      )}
                    >
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active(item.href) ? 'page' : undefined}
                        className={cn(
                          'flex items-center justify-between gap-4 rounded-lg font-semibold tracking-[-0.03em]',
                          group.id === 'client' && !account
                            ? 'min-h-12 text-lg'
                            : 'min-h-16 text-[1.75rem] leading-tight',
                          focus,
                          'focus-visible:ring-inset focus-visible:ring-offset-0',
                        )}
                      >
                        {item.label}
                        <span
                          aria-hidden="true"
                          className="shrink-0 text-[var(--text-secondary)]"
                        >
                          <PlatformArrowRightIcon className="size-4" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className="flex shrink-0 flex-col gap-2 border-t border-[var(--border-subtle)] pt-4">
            {account && onLogout ? (
              <PwaInstallButton locale={locale === 'en' ? 'en' : 'pt'} />
            ) : !account && !loading ? (
              <Link
                href="/registo"
                onClick={() => setOpen(false)}
                className={cn(cta, 'min-h-12 w-full text-base')}
              >
                {pt ? 'Criar barbearia grátis' : 'Create a free barbershop'}
              </Link>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              {account && onLogout ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className={cn(action, focus, '-ml-4')}
                >
                  {pt ? 'Terminar sessão' : 'Sign out'}
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={cn(action, focus, '-ml-4')}
                >
                  {pt
                    ? 'Entrar na minha barbearia'
                    : 'Sign in to my barbershop'}
                </Link>
              )}
              {language}
            </div>
          </div>
        </motion.div>
      </dialog>
    </>
  );
}
