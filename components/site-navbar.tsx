'use client';

import Link from 'next/link';
import { PublicSiteNavbar } from '@/components/public-site-navbar';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { MenuIcon } from '@/components/MenuIcon';
import { BarberIcon } from './BarberIcon';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { NAVBAR_POPUP_TRANSITION, NAVBAR_TRANSITION } from './navbar-motion';

const PwaInstallButton = dynamic(
  () =>
    import('@/components/pwa-install-button').then(
      (module) => module.PwaInstallButton,
    ),
  { ssr: false },
);

type NavigationRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'barber'
  | 'receptionist'
  | 'staff'
  | 'client';
type NavPermission =
  | 'dashboard'
  | 'agenda'
  | 'clients'
  | 'services'
  | 'team'
  | 'messages'
  | 'marketing'
  | 'loyalty'
  | 'automations'
  | 'analytics'
  | 'qr'
  | 'settings'
  | 'billing';
type NavLink = { label: string; href: string; permission?: NavPermission };

const NAV_PERMISSIONS: NavPermission[] = [
  'dashboard',
  'agenda',
  'clients',
  'services',
  'team',
  'messages',
  'marketing',
  'loyalty',
  'automations',
  'analytics',
  'qr',
  'settings',
  'billing',
];
const NAV_ROLES: NavigationRole[] = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
  'client',
];

export function SiteNavbar() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [navigationRole, setNavigationRole] =
    useState<NavigationRole>('client');
  const [permissions, setPermissions] = useState<NavPermission[]>([]);
  const { t, locale } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const supabasePromise = useMemo(
    () =>
      import('@/lib/supabase/client').then(({ createClient }) =>
        createClient(),
      ),
    [],
  );
  const prefersReducedMotion = useReducedMotion();
  const isMotionEnabled = !prefersReducedMotion;
  const microSpring = isMotionEnabled
    ? { duration: 0.1, ease: [0.16, 1, 0.3, 1] as const }
    : { duration: 0 };

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    void supabasePromise.then(async (supabase) => {
      if (!mounted) return;

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(
        (_event: AuthChangeEvent, session: Session | null) => {
          if (!mounted) return;
          setUser(session?.user ?? null);
          if (!session?.user) {
            setNavigationRole('client');
            setPermissions([]);
          }
        },
      );
      unsubscribe = () => subscription.unsubscribe();

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (mounted) {
        setUser(session?.user ?? null);
        setLoading(false);
      } else {
        unsubscribe();
      }
    });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [supabasePromise]);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function syncNavigationContext() {
      try {
        const response = await fetch('/api/navigation/context', {
          cache: 'no-store',
        });
        if (!response.ok)
          throw new Error(`navigation context ${response.status}`);
        const data = (await response.json()) as {
          role?: string;
          permissions?: string[];
        };
        if (cancelled) return;
        const role = NAV_ROLES.includes(data.role as NavigationRole)
          ? (data.role as NavigationRole)
          : 'client';
        setNavigationRole(role);
        setPermissions(
          (data.permissions ?? []).filter((value): value is NavPermission =>
            NAV_PERMISSIONS.includes(value as NavPermission),
          ),
        );
      } catch (error) {
        if (cancelled) return;
        console.warn('[NAVIGATION_CONTEXT_SYNC]', error);
        setNavigationRole('client');
        setPermissions([]);
      }
    }
    void syncNavigationContext();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    return lockBodyScroll();
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Treat the mobile navigation as a real modal: move focus inside it, keep
  // keyboard users within the overlay and return focus to the trigger on close.
  useEffect(() => {
    if (!open) return;

    const overlay = document.getElementById('site-navigation-overlay');
    if (!overlay) return;

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () =>
      Array.from(
        overlay.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');

    getFocusable()[0]?.focus();

    const keepFocusInside = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const elements = getFocusable();
      if (!elements.length) {
        event.preventDefault();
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
      document
        .querySelector<HTMLButtonElement>(
          '[aria-controls="site-navigation-overlay"]',
        )
        ?.focus();
    };
  }, [open]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      )
        setDropdownOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const getUserDetails = () => {
    const fullName =
      user?.user_metadata?.name || user?.user_metadata?.full_name;
    const fallback = user?.email?.split('@')[0] || 'User';
    const firstName = (fullName || fallback).split(' ')[0];
    return {
      firstName: firstName.charAt(0).toUpperCase() + firstName.slice(1),
      initial: firstName.charAt(0).toUpperCase(),
    };
  };
  const { firstName, initial } = user
    ? getUserDetails()
    : { firstName: '', initial: '' };

  const permissionGranted = (permission: NavPermission) =>
    navigationRole === 'owner' || permissions.includes(permission);

  const teamLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.dashboard', { defaultValue: 'Painel' }),
        href: '/dashboard',
        permission: 'dashboard',
      },
      {
        label: t('dashboard.appointments', { defaultValue: 'Agendamentos' }),
        href: '/dashboard/agenda',
        permission: 'agenda',
      },
      {
        label: t('dashboard.clients', { defaultValue: 'Clientes' }),
        href: '/dashboard/clientes',
        permission: 'clients',
      },
      {
        label: t('dashboard.loyalty', { defaultValue: 'Fidelização' }),
        href: '/dashboard/loyalty',
        permission: 'loyalty',
      },
      {
        label: t('nav.stats', { defaultValue: 'Estatísticas' }),
        href: '/dashboard/analytics',
        permission: 'analytics',
      },
    ],
    [t],
  );

  const customerLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.barbershops', { defaultValue: 'Barbearias' }),
        href: '/barbershops',
      },
      {
        label: t('nav.myBookings', { defaultValue: 'As minhas marcações' }),
        href: '/my-bookings',
      },
      {
        label: locale === 'pt' ? 'Aplicação' : 'Get the app',
        href: '/instalar',
      },
    ],
    [t, locale],
  );

  const guestLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.barbershops', { defaultValue: 'Barbearias' }),
        href: '/barbershops',
      },
      {
        label: t('nav.myBookings', { defaultValue: 'As minhas marcações' }),
        href: '/my-bookings',
      },
      {
        label:
          locale === 'pt' ? 'Software para barbearias' : 'Barbershop software',
        href: '/software-gestao-barbearia',
      },
      {
        label: t('nav.plans', { defaultValue: 'Planos' }),
        href: '/plans',
      },
      {
        label: t('nav.professionalAccess', {
          defaultValue: 'Acesso profissional',
        }),
        href: '/login',
      },
    ],
    [t, locale],
  );

  const links = !user
    ? guestLinks
    : navigationRole === 'client'
      ? customerLinks
      : teamLinks.filter(
          (link) => !link.permission || permissionGranted(link.permission),
        );

  const roleLabel =
    navigationRole === 'client'
      ? locale === 'pt'
        ? 'Cliente'
        : 'Customer'
      : navigationRole === 'owner'
        ? locale === 'pt'
          ? 'Proprietário'
          : 'Owner'
        : navigationRole === 'admin'
          ? 'Admin'
          : navigationRole === 'manager'
            ? locale === 'pt'
              ? 'Gestor'
              : 'Manager'
            : navigationRole === 'barber'
              ? locale === 'pt'
                ? 'Barbeiro'
                : 'Barber'
              : navigationRole === 'receptionist'
                ? locale === 'pt'
                  ? 'Receção'
                  : 'Receptionist'
                : 'Staff';

  const isActive = (href: string) =>
    href.startsWith('/#')
      ? pathname === '/'
      : href === '/'
        ? pathname === '/'
        : pathname === href || pathname.startsWith(`${href}/`);
  const handleLogout = async () => {
    const supabase = await supabasePromise;
    await supabase.auth.signOut({ scope: 'local' });
    setDropdownOpen(false);
    setOpen(false);
    setNavigationRole('client');
    setPermissions([]);
    router.push('/');
  };

  if (!loading && !user) return <PublicSiteNavbar />;

  return (
    <>
      <motion.header
        initial={isMotionEnabled ? { opacity: 0, y: -10 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={
          isMotionEnabled
            ? { duration: 0.4, ease: [0.16, 1, 0.3, 1] }
            : { duration: 0 }
        }
        className="fixed inset-x-0 top-0 z-[200] px-3 pt-3 sm:px-4 sm:pt-4"
      >
        <motion.div
          className={cn(
            'glassmorphism mx-auto flex h-[4.5rem] w-full max-w-7xl items-center rounded-[1.65rem] border border-white/[0.09] bg-zinc-950/75 px-2 shadow-[0_24px_80px_rgba(0,0,0,0.34)] backdrop-blur-2xl supports-[backdrop-filter]:bg-zinc-950/65 sm:px-3',
            isScrolled
              ? 'border-white/[0.14] bg-zinc-950/90 shadow-black/35'
              : 'border-white/[0.08] bg-zinc-950/68 shadow-black/20',
          )}
          animate={{
            borderRadius: isScrolled ? 18 : 22,
            boxShadow: isScrolled
              ? '0 18px 60px rgba(0,0,0,0.30)'
              : '0 14px 50px rgba(0,0,0,0.22)',
          }}
          transition={NAVBAR_TRANSITION}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 px-1 sm:gap-3 sm:px-2">
            <Link
              href="/"
              aria-label="Silentra"
              onClick={() => setOpen(false)}
              className="group flex min-h-11 min-w-0 shrink-0 items-center gap-2.5 rounded-xl px-2 text-zinc-100 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25 sm:gap-3 sm:px-3"
            >
              <motion.span
                className="flex size-8 shrink-0 items-center justify-center text-zinc-100 sm:size-9"
                whileHover={
                  isMotionEnabled ? { rotate: -3, scale: 1.04 } : undefined
                }
                whileTap={isMotionEnabled ? { scale: 0.96 } : undefined}
                transition={microSpring}
              >
                <BarberIcon className="size-7 sm:size-8" />
              </motion.span>
              <span className="font-heading text-[1.02rem] font-semibold tracking-tight sm:text-lg">
                Silentra
              </span>
            </Link>
            <nav
              aria-label={t('dashboard.mainNavigation', {
                defaultValue: 'Navegação principal',
              })}
              className="hidden min-w-0 items-center gap-1 lg:flex"
            >
              {links.map((link, index) => {
                const active = isActive(link.href);
                return (
                  <motion.div
                    key={link.href}
                    initial={isMotionEnabled ? { opacity: 0, y: -4 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      isMotionEnabled
                        ? { delay: index * 0.035, duration: 0.1 }
                        : { duration: 0 }
                    }
                  >
                    <Link
                      href={link.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex min-h-10 items-center rounded-xl px-3.5 text-[13px] font-medium tracking-[-0.01em] transition-[background-color,color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40',
                        active
                          ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.035)]'
                          : 'text-zinc-400 hover:bg-white/[0.055] hover:text-zinc-100',
                      )}
                    >
                      <motion.span
                        whileHover={isMotionEnabled ? { y: -1 } : undefined}
                        transition={microSpring}
                      >
                        {link.label}
                      </motion.span>
                      {active ? (
                        <motion.span
                          layoutId="navbar-active-indicator"
                          aria-hidden="true"
                          className="absolute inset-x-3 -bottom-px h-px bg-white/70"
                          transition={microSpring}
                        />
                      ) : null}
                    </Link>
                  </motion.div>
                );
              })}
              <span className="ml-1 h-6 w-px bg-white/8" aria-hidden="true" />
              <LanguageSwitcher />
            </nav>
          </div>

          <div
            ref={dropdownRef}
            className="relative z-[210] flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
            {!loading && user ? (
              <>
                <motion.button
                  type="button"
                  onClick={() => setDropdownOpen((current) => !current)}
                  aria-label={
                    locale === 'pt'
                      ? `Conta de ${firstName}`
                      : `Account of ${firstName}`
                  }
                  aria-expanded={dropdownOpen}
                  whileHover={isMotionEnabled ? { scale: 1.03 } : undefined}
                  whileTap={isMotionEnabled ? { scale: 0.96 } : undefined}
                  transition={microSpring}
                  className={cn(
                    'flex size-10 items-center justify-center rounded-xl border text-sm font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25',
                    dropdownOpen
                      ? 'border-white/20 bg-white/[0.10] text-white'
                      : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/20 hover:bg-white/[0.08]',
                  )}
                >
                  {initial}
                </motion.button>
                <AnimatePresence>
                  {dropdownOpen ? (
                    <motion.div
                      initial={
                        isMotionEnabled
                          ? {
                              opacity: 0,
                              y: -6,
                              scale: 0.97,
                              transition: {
                                duration: 0.2,
                                ease: [0.7, 0, 0.84, 0],
                              },
                            }
                          : false
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={
                        isMotionEnabled
                          ? {
                              opacity: 0,
                              y: -6,
                              scale: 0.97,
                              transition: {
                                duration: 0.2,
                                ease: [0.7, 0, 0.84, 0],
                              },
                            }
                          : undefined
                      }
                      transition={NAVBAR_POPUP_TRANSITION}
                      className="absolute right-0 top-[calc(100%+0.65rem)] w-[min(19rem,calc(100vw-1.5rem))] bg-zinc-950/93 border-white/10 backdrop-blur-2xl mt-4 rounded-2xl p-1.5 text-zinc-200 shadow-2xl shadow-black/50"
                    >
                      <div className="border-b border-white/8 px-3 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-sm font-semibold text-white">
                            {firstName}
                          </p>
                          <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-zinc-400">
                            {roleLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                          {user.email}
                        </p>
                      </div>
                      <div className="mt-1 grid gap-1">
                        {links.map((link, index) => (
                          <motion.div
                            key={link.href}
                            initial={
                              isMotionEnabled ? { opacity: 0, x: -4 } : false
                            }
                            animate={{ opacity: 1, x: 0 }}
                            transition={
                              isMotionEnabled
                                ? { delay: index * 0.025, duration: 0.1 }
                                : { duration: 0 }
                            }
                          >
                            <Link
                              href={link.href}
                              onClick={() => setDropdownOpen(false)}
                              className={cn(
                                'flex min-h-11 items-center rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25',
                                isActive(link.href)
                                  ? 'bg-white/[0.08] text-white'
                                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white',
                              )}
                            >
                              {link.label}
                            </Link>
                          </motion.div>
                        ))}
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          className="mt-1 flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-medium text-red-300 transition-colors hover:bg-red-500/10 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/25"
                        >
                          {t('nav.logout', { defaultValue: 'Sair' })}
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </>
            ) : !loading ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Button
                  asChild
                  variant="ghost"
                  className="h-10 rounded-xl px-3 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                >
                  <Link href="/my-bookings">
                    {t('nav.manageBookings', {
                      defaultValue: 'As minhas marcações',
                    })}
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 rounded-xl border-white/15 bg-white/[0.05] px-4 text-xs font-semibold text-white hover:border-white/25 hover:bg-white/[0.09]"
                >
                  <Link href="/login">
                    {t('nav.signIn', { defaultValue: 'Entrar' })}
                  </Link>
                </Button>
              </div>
            ) : null}

            <div className="lg:hidden">
              <LanguageSwitcher />
            </div>
            <motion.div
              className="lg:hidden"
              whileTap={isMotionEnabled ? { scale: 0.95 } : undefined}
              transition={microSpring}
            >
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label={
                  open
                    ? t('dashboard.closeMenu', { defaultValue: 'Fechar menu' })
                    : t('dashboard.openMenu', { defaultValue: 'Abrir menu' })
                }
                aria-expanded={open}
                aria-controls="site-navigation-overlay"
                onClick={() => setOpen((current) => !current)}
                className="size-11 rounded-[1.1rem] border-white/[0.11] bg-white/[0.045] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[background,border-color,color] duration-200 hover:border-emerald-400/35 hover:bg-emerald-400/[0.09] hover:text-emerald-200 focus-visible:ring-emerald-400/50 active:scale-[0.97]"
              >
                <MenuIcon open={open} className="size-5" />
              </Button>
            </motion.div>
          </div>
        </motion.div>
      </motion.header>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-[250] flex h-[100dvh] min-h-0 w-full items-stretch justify-center overflow-hidden bg-zinc-950/70 p-0 text-zinc-50 backdrop-blur-xl"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: isMotionEnabled ? 0.22 : 0 } }}
            transition={{ duration: isMotionEnabled ? 0.24 : 0, ease: [0.22, 1, 0.36, 1] }}
            role="presentation"
          >
            <motion.section
              id="site-navigation-overlay"
              role="dialog"
              aria-modal="true"
              aria-label={t('dashboard.mainNavigation', { defaultValue: 'Menu de navegação' })}
              initial={isMotionEnabled ? { opacity: 0, y: 22, scale: 0.985, filter: 'blur(8px)' } : false}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={isMotionEnabled ? { opacity: 0, y: 14, scale: 0.99, filter: 'blur(5px)' } : undefined}
              transition={{ duration: isMotionEnabled ? 0.38 : 0, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-full w-full max-w-3xl flex-col overflow-y-auto overscroll-contain border-x border-white/[0.07] bg-[#09090b] px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-[calc(env(safe-area-inset-top)+1.1rem)] shadow-2xl shadow-black/50 sm:px-8"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_50%_-20%,rgba(16,185,129,0.16),transparent_68%)]" />
              <div className="relative mb-8 flex shrink-0 items-center justify-between border-b border-white/[0.08] pb-5">
                <Link
                  href="/"
                  onClick={() => setOpen(false)}
                  className="group flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                >
                  <span className="flex size-10 items-center justify-center rounded-2xl border border-white/[0.09] bg-white/[0.045] text-white shadow-inner">
                    <BarberIcon className="size-7" />
                  </span>
                  <span>
                    <span className="block font-heading text-base font-semibold tracking-tight text-white">Silentra</span>
                    <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">
                      {user ? roleLabel : locale === 'pt' ? 'Explorar plataforma' : 'Explore platform'}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('dashboard.closeMenu', { defaultValue: 'Fechar menu' })}
                  className="group flex size-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.045] text-zinc-300 transition-all duration-200 hover:border-emerald-400/30 hover:bg-emerald-400/[0.08] hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                >
                  <MenuIcon open className="size-5 transition-transform duration-300 group-hover:rotate-90" />
                </button>
              </div>

              <div className="relative mb-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-400/80">
                    {locale === 'pt' ? 'Navegação' : 'Navigation'}
                  </p>
                  <h2 className="mt-2 font-heading text-3xl font-semibold tracking-[-0.055em] text-white sm:text-4xl">
                    {locale === 'pt' ? 'Tudo no seu lugar.' : 'Everything in place.'}
                  </h2>
                </div>
                {user ? (
                  <div className="mb-1 min-w-0 max-w-[48%] text-right">
                    <p className="truncate text-sm font-semibold text-zinc-100">{firstName}</p>
                    <p className="mt-1 text-xs font-medium text-zinc-400">{roleLabel}</p>
                  </div>
                ) : null}
              </div>

              <nav
                aria-label={locale === 'pt' ? 'Navegação móvel' : 'Mobile navigation'}
                className="relative grid gap-2"
              >
                {links.map((link, index) => {
                  const active = isActive(link.href);
                  return (
                    <motion.div
                      key={link.href}
                      initial={isMotionEnabled ? { opacity: 0, y: 12 } : false}
                      animate={{ opacity: 1, y: 0 }}
                      transition={isMotionEnabled ? { delay: 0.055 + index * 0.045, duration: 0.28, ease: [0.16, 1, 0.3, 1] } : { duration: 0 }}
                    >
                      <Link
                        href={link.href}
                        onClick={() => setOpen(false)}
                        aria-current={active && !link.href.startsWith('/#') ? 'page' : undefined}
                        className={cn(
                          'group relative flex min-h-[4.15rem] w-full items-center gap-4 overflow-hidden rounded-2xl border px-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 sm:min-h-[4.5rem] sm:px-5',
                          active
                            ? 'border-emerald-400/20 bg-emerald-400/[0.075] text-white shadow-[inset_0_0_0_1px_rgba(16,185,129,0.035)]'
                            : 'border-white/[0.065] bg-white/[0.018] text-zinc-300 hover:border-white/[0.13] hover:bg-white/[0.045] hover:text-white',
                        )}
                      >
                        <span className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl border text-[11px] font-semibold tabular-nums transition-colors',
                          active ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-white/[0.07] bg-white/[0.035] text-zinc-500 group-hover:text-zinc-300',
                        )}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium tracking-[-0.015em] sm:text-base">{link.label}</span>
                        <span className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-full transition-all duration-200',
                          active ? 'bg-emerald-400/10 text-emerald-300' : 'text-zinc-600 group-hover:translate-x-0.5 group-hover:text-zinc-300',
                        )} aria-hidden="true">
                          <svg viewBox="0 0 20 20" fill="none" className="size-4">
                            <path d="M4.5 10h10.75M10 4.75 15.25 10 10 15.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                        {active ? <span aria-hidden="true" className="absolute inset-y-3 left-0 w-[2px] rounded-full bg-emerald-400" /> : null}
                      </Link>
                    </motion.div>
                  );
                })}
              </nav>

              <div className="relative mt-6 flex flex-col gap-3 border-t border-white/[0.08] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]" />
                    {locale === 'pt' ? 'A tua barbearia, sem complicações.' : 'Your barbershop, without the friction.'}
                  </div>
                  <LanguageSwitcher />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <PwaInstallButton locale={locale === 'en' ? 'en' : 'pt'} />
                  </div>
                  {!loading && !user ? (
                    <>
                      <Button asChild variant="ghost" className="min-h-12 rounded-xl text-zinc-300 hover:bg-white/[0.06] hover:text-white sm:min-w-36">
                        <Link href="/my-bookings" onClick={() => setOpen(false)}>
                          {t('nav.manageBookings', { defaultValue: 'As minhas marcações' })}
                        </Link>
                      </Button>
                      <Button asChild className="min-h-12 rounded-xl border border-emerald-300/20 bg-emerald-400 text-zinc-950 shadow-[0_8px_28px_rgba(16,185,129,0.16)] hover:bg-emerald-300 sm:min-w-32">
                        <Link href="/login" onClick={() => setOpen(false)}>
                          {t('nav.signIn', { defaultValue: 'Entrar' })}
                        </Link>
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            </motion.section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
