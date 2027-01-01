'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronsUpDown,
  LifeBuoy,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { BarberIcon } from '@/components/BarberIcon';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';
import { usePlanNavigation } from '@/hooks/usePlanNavigation';
import { useDashboardCustomization } from '@/app/dashboard/_components/DashboardCustomization';
import { useDashboardNotifications } from '@/app/dashboard/_components/DashboardNotificationsProvider';
import { DashboardLocationSwitcher } from '@/app/dashboard/_components/DashboardLocationSwitcher';
import {
  getActiveHref,
  getNavigationLabel,
  resolveMobileNavigation,
  type SidebarGroup,
  type SidebarItem,
} from '@/app/dashboard/_components/dashboard-plan-navigation';
import { useLanguage } from '@/context/LanguageContext';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const GROUPS_STORAGE_KEY = 'silentra:dashboard-nav-groups';

const PLAN_LABELS = {
  free: { pt: 'Plano Free', en: 'Free plan' },
  pro: { pt: 'Plano Pro', en: 'Pro plan' },
  team: { pt: 'Plano Equipa', en: 'Team plan' },
  enterprise: { pt: 'Plano Enterprise', en: 'Enterprise plan' },
} as const;

function readOpenGroups(): Record<string, boolean> {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(GROUPS_STORAGE_KEY) ?? '{}',
    );
    return stored && typeof stored === 'object'
      ? (stored as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

export function DashboardSidebar() {
  const pathname = usePathname();
  const { navigation, loading: planLoading } = usePlanNavigation();
  const { config: dashboardCustomization } = useDashboardCustomization();
  const { locale } = useLanguage();
  const { notifications } = useDashboardNotifications();
  const hasUnreadChangelog = notifications.some(
    (item) =>
      item.type === 'platform.announcement' &&
      item.read_at === null &&
      item.metadata.announcementKind === 'product_update',
  );
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [sidebarPreferenceLoaded, setSidebarPreferenceLoaded] = useState(false);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const moreDialogRef = useRef<HTMLDivElement>(null);
  const lastScrollPositionRef = useRef(0);
  const lastScrollTargetRef = useRef<EventTarget | null>(null);
  const scrollDirectionRef = useRef<'up' | 'down' | null>(null);
  const accumulatedScrollRef = useRef(0);
  const scrollFrameRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const motionEnabled = !prefersReducedMotion;

  useEffect(() => {
    setIsSidebarCollapsed(
      window.localStorage.getItem('silentra:dashboard-sidebar-collapsed') ===
        'true',
    );
    setOpenGroups(readOpenGroups());
    setSidebarPreferenceLoaded(true);
  }, []);

  useEffect(() => {
    if (!sidebarPreferenceLoaded) return;
    const width = isSidebarCollapsed ? '5rem' : '16rem';
    document.documentElement.style.setProperty(
      '--dashboard-sidebar-width',
      width,
    );
    window.localStorage.setItem(
      'silentra:dashboard-sidebar-collapsed',
      String(isSidebarCollapsed),
    );
    return () => {
      document.documentElement.style.removeProperty(
        '--dashboard-sidebar-width',
      );
    };
  }, [isSidebarCollapsed, sidebarPreferenceLoaded]);

  const closeMore = () => {
    setMoreOpen(false);
    if (
      scrollDirectionRef.current === 'down' &&
      lastScrollPositionRef.current > 24
    ) {
      setIsCompact(true);
    }
  };

  const toggleMore = () => {
    if ('vibrate' in navigator) navigator.vibrate?.(6);
    if (moreOpen) {
      closeMore();
      return;
    }
    setIsCompact(false);
    setMoreOpen(true);
  };

  const openCreateBooking = () => {
    closeMore();
    if ('vibrate' in navigator) navigator.vibrate?.(8);
    window.dispatchEvent(new Event('silentra:open-create-booking'));
  };

  useEffect(() => {
    let disposed = false;
    const scrollThreshold = 44;
    const directionTolerance = 7;
    const topThreshold = 18;

    const getScrollPosition = (target: EventTarget | null) => {
      if (
        target === document ||
        target === document.documentElement ||
        target === document.body ||
        target === window
      ) {
        return window.scrollY || document.documentElement.scrollTop || 0;
      }
      if (target instanceof HTMLElement) return target.scrollTop;
      return window.scrollY || 0;
    };

    const processScroll = (target: EventTarget | null) => {
      if (disposed) return;
      const position = getScrollPosition(target);
      if (window.scrollY <= topThreshold && position <= topThreshold) {
        lastScrollPositionRef.current = position;
        lastScrollTargetRef.current = target;
        accumulatedScrollRef.current = 0;
        scrollDirectionRef.current = null;
        setIsCompact(false);
        setMoreOpen(false);
        return;
      }

      if (lastScrollTargetRef.current !== target) {
        lastScrollTargetRef.current = target;
        lastScrollPositionRef.current = position;
        accumulatedScrollRef.current = 0;
        return;
      }

      const delta = position - lastScrollPositionRef.current;
      lastScrollPositionRef.current = position;
      if (Math.abs(delta) < directionTolerance) return;

      const direction = delta > 0 ? 'down' : 'up';
      if (scrollDirectionRef.current !== direction) {
        scrollDirectionRef.current = direction;
        accumulatedScrollRef.current = 0;
      }
      accumulatedScrollRef.current += Math.abs(delta);
      if (accumulatedScrollRef.current < scrollThreshold) return;

      accumulatedScrollRef.current = 0;
      if (direction === 'down') {
        setIsCompact(true);
        setMoreOpen(false);
      } else {
        setIsCompact(false);
        setMoreOpen(false);
      }
    };

    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && moreDialogRef.current?.contains(target))
        return;
      if (scrollFrameRef.current !== null) return;
      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = null;
        processScroll(target);
      });
    };

    lastScrollPositionRef.current = window.scrollY || 0;
    document.addEventListener('scroll', handleScroll, {
      passive: true,
      capture: true,
    });
    // The capturing document listener also observes window and nested-container scrolls.

    return () => {
      disposed = true;
      document.removeEventListener('scroll', handleScroll, true);
      // Listener is registered once on document to avoid duplicate scroll work.
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
        scrollFrameRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        dockRef.current?.contains(target) ||
        moreDialogRef.current?.contains(target) ||
        // The barbershop menu is drawn outside the panel it belongs to.
        (target instanceof Element &&
          target.closest('[data-slot="dropdown-menu-content"]'))
      )
        return;
      setMoreOpen(false);
      if (
        scrollDirectionRef.current === 'down' &&
        lastScrollPositionRef.current > 24
      ) {
        setIsCompact(true);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setMoreOpen(false);
        if (
          scrollDirectionRef.current === 'down' &&
          lastScrollPositionRef.current > 24
        ) {
          setIsCompact(true);
        }
        moreTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const { groups: navigationGroups, account: accountItems } = navigation;
  const settingsItem = navigation.settings;
  const activeHref = getActiveHref(
    [
      ...navigationGroups.flatMap((group) => group.items),
      ...accountItems,
      settingsItem,
    ],
    pathname,
  );
  const isActive = (item: SidebarItem) => item.href === activeHref;
  const isGroupOpen = (group: SidebarGroup) =>
    !group.collapsible ||
    isSidebarCollapsed ||
    (openGroups[group.id] ?? group.defaultOpen);

  // Arriving at a page always reveals where it lives in the menu.
  const activeGroupId = navigationGroups.find((group) =>
    group.items.some(isActive),
  )?.id;
  useEffect(() => {
    if (activeGroupId)
      setOpenGroups((current) => ({ ...current, [activeGroupId]: true }));
  }, [activeGroupId, activeHref]);

  const toggleGroup = (group: SidebarGroup) => {
    const next = { ...openGroups, [group.id]: !isGroupOpen(group) };
    setOpenGroups(next);
    window.localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(next));
  };

  const mobileNavigationItems = planLoading
    ? []
    : resolveMobileNavigation(
        dashboardCustomization.mobileNavigation,
        navigation,
      );
  const selectedMobileNavigationHrefs = new Set(
    mobileNavigationItems.map((item) => item.href),
  );
  const mobileNavigationSlots: Array<SidebarItem | null> =
    mobileNavigationItems.length >= 3
      ? mobileNavigationItems.slice(0, 2)
      : mobileNavigationItems.length === 2
        ? [mobileNavigationItems[0], null]
        : mobileNavigationItems.length === 1
          ? [null, mobileNavigationItems[0]]
          : [null, null];
  const mobileNavigationRightItem = mobileNavigationItems[2] ?? null;
  const moreNavigationGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !selectedMobileNavigationHrefs.has(item.href),
      ),
    }))
    .filter((group) => group.items.length > 0);
  const moreAccountItems = [settingsItem, ...accountItems].filter(
    (item) => !selectedMobileNavigationHrefs.has(item.href),
  );
  const moreItems = [
    ...moreNavigationGroups.flatMap((group) => group.items),
    ...moreAccountItems,
  ];
  const moreActive = moreItems.some(isActive);

  const unreadMark = (item: SidebarItem) =>
    item.href === '/changelog' && hasUnreadChangelog ? (
      <>
        <span
          className="size-2 shrink-0 rounded-full bg-emerald-300"
          aria-hidden="true"
        />
        <span className="sr-only">
          {locale === 'en' ? 'Unread updates' : 'Novidades por consultar'}
        </span>
      </>
    ) : null;

  const renderItem = (item: SidebarItem, surface: 'desktop' | 'mobile') => {
    const active = isActive(item);
    const Icon = item.icon;
    const label = getNavigationLabel(item, locale);
    const iconOnly = surface === 'desktop' && isSidebarCollapsed;
    const link = (
      <Link
        prefetch={false}
        key={item.href}
        href={item.href}
        onClick={closeMore}
        aria-label={iconOnly ? label : undefined}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-[var(--silentra-radius-control)] px-3 text-left text-sm transition-colors duration-100 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
          surface === 'mobile' ? 'min-h-11' : 'min-h-9',
          iconOnly && 'justify-center px-0',
          item.parent && !iconOnly && 'pl-10',
          active
            ? 'bg-[#202020] font-semibold text-white'
            : 'font-medium text-zinc-400 hover:bg-[#191919] hover:text-white',
        )}
      >
        {item.parent && !iconOnly ? null : (
          <Icon
            className={cn(
              'size-4 shrink-0',
              active ? 'text-emerald-400' : 'text-zinc-500',
            )}
            aria-hidden="true"
          />
        )}
        {iconOnly ? null : (
          <span
            className={cn(
              'min-w-0 flex-1',
              surface === 'mobile' ? 'leading-5' : 'truncate',
            )}
          >
            {label}
          </span>
        )}
        {unreadMark(item)}
      </Link>
    );
    if (!iconOnly) return link;
    return (
      <Tooltip key={item.href}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent
          side="right"
          sideOffset={10}
          className="border border-white/10 bg-[#191919] text-zinc-100"
        >
          {label}
        </TooltipContent>
      </Tooltip>
    );
  };

  const renderDockItem = (item: SidebarItem) => {
    const active = isActive(item);
    const Icon = item.icon;
    return (
      <Link
        prefetch={false}
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'dashboard-dock-item group relative flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 overflow-hidden rounded-md px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 ease-out active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:text-xs',
          active
            ? 'bg-white/[0.09] text-white'
            : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
        )}
      >
        <Icon
          className={cn('size-4 shrink-0', active && 'text-emerald-400')}
          aria-hidden="true"
        />
        <span className="max-w-full truncate">
          {getNavigationLabel(item, locale)}
        </span>
      </Link>
    );
  };

  const renderGroup = (group: SidebarGroup) => {
    const open = isGroupOpen(group);
    const title = locale === 'en' ? group.titleEn : group.titlePt;
    const listId = `dashboard-nav-${group.id}`;
    return (
      <section key={group.id} aria-label={title ?? undefined}>
        {!title || isSidebarCollapsed ? null : group.collapsible ? (
          <button
            type="button"
            onClick={() => toggleGroup(group)}
            aria-expanded={open}
            aria-controls={listId}
            className="flex min-h-9 w-full items-center justify-between rounded-md px-3 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {title}
            <ChevronDown
              className={cn(
                'size-3.5 shrink-0 text-zinc-500 transition-transform duration-150 motion-reduce:transition-none',
                open && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
        ) : (
          <h2 className="mb-1 px-3 text-xs font-medium text-zinc-400">
            {title}
          </h2>
        )}
        <div id={listId} className={open ? 'grid gap-0.5' : 'hidden'}>
          {group.items.map((item) => renderItem(item, 'desktop'))}
        </div>
      </section>
    );
  };

  const navigationSkeleton = (
    <div className="grid gap-2 px-3" aria-hidden="true">
      {[72, 54, 62, 58, 48].map((width) => (
        <span
          key={width}
          className="my-2 h-3 rounded-sm bg-[#1d1d1d]"
          style={{ width: isSidebarCollapsed ? '100%' : `${width}%` }}
        />
      ))}
    </div>
  );

  const planLabel = planLoading
    ? null
    : PLAN_LABELS[navigation.plan][locale === 'en' ? 'en' : 'pt'];
  const accountLabel = locale === 'en' ? 'Account & support' : 'Conta e ajuda';
  const accountActive = accountItems.some(isActive);

  return (
    <TooltipProvider delayDuration={120}>
      <motion.aside
        aria-label={
          locale === 'en'
            ? 'Main dashboard navigation'
            : 'Navegação principal da dashboard'
        }
        initial={motionEnabled ? { opacity: 0, x: -10 } : false}
        animate={{ opacity: 1, x: 0 }}
        transition={{
          duration: motionEnabled ? 0.4 : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/[0.07] bg-[#101010] transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex',
          isSidebarCollapsed ? 'w-20' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-white/[0.07]',
            isSidebarCollapsed ? 'justify-center px-2' : 'gap-2 pl-5 pr-3',
          )}
        >
          {!isSidebarCollapsed ? (
            <Link
              prefetch={false}
              href="/dashboard"
              aria-label={
                locale === 'en'
                  ? 'Silentra for Barbers, dashboard overview'
                  : 'Silentra for Barbers, visão geral da dashboard'
              }
              className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <BarberIcon className="size-8 shrink-0" />
              <span className="truncate text-sm font-semibold tracking-tight text-white">
                Silentra <span className="text-zinc-400">for Barbers</span>
              </span>
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((value) => !value)}
            aria-label={
              isSidebarCollapsed
                ? locale === 'en'
                  ? 'Expand sidebar'
                  : 'Expandir menu lateral'
                : locale === 'en'
                  ? 'Collapse sidebar'
                  : 'Recolher menu lateral'
            }
            title={
              isSidebarCollapsed
                ? locale === 'en'
                  ? 'Expand sidebar'
                  : 'Expandir menu lateral'
                : locale === 'en'
                  ? 'Collapse sidebar'
                  : 'Recolher menu lateral'
            }
            aria-expanded={!isSidebarCollapsed}
            aria-controls="dashboard-sidebar-sections"
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400',
              isSidebarCollapsed ? '' : 'ml-auto',
            )}
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="shrink-0 px-3 pt-3">
          <DashboardLocationSwitcher
            collapsed={isSidebarCollapsed}
            detail={planLabel}
          />
        </div>

        <div className="shrink-0 px-3 pb-4 pt-3">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new Event('silentra:open-create-booking'))
            }
            title={locale === 'en' ? 'Create appointment' : 'Criar marcação'}
            className={cn(
              'group flex min-h-11 w-full items-center justify-center rounded-[var(--silentra-radius-control)] bg-primary text-sm font-semibold text-[#101010] transition-colors duration-100 ease-out hover:bg-primary/85 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300',
              isSidebarCollapsed ? 'px-1' : 'gap-2 px-3',
            )}
          >
            <Plus
              className="size-[18px]"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            {!isSidebarCollapsed
              ? locale === 'en'
                ? 'Create appointment'
                : 'Criar marcação'
              : null}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-color:rgba(161,161,170,0.25)_transparent] [scrollbar-width:thin]">
          <nav
            id="dashboard-sidebar-sections"
            aria-label={
              locale === 'en' ? 'Dashboard sections' : 'Secções da dashboard'
            }
            className={isSidebarCollapsed ? 'space-y-3' : 'space-y-4'}
          >
            {planLoading
              ? navigationSkeleton
              : navigationGroups.map(renderGroup)}
          </nav>
        </div>

        <div className="shrink-0 border-t border-white/[0.07] bg-[#101010] p-3">
          {navigation.plan === 'free' && !planLoading && !isSidebarCollapsed ? (
            <Link
              prefetch={false}
              href="/dashboard/billing"
              className="mb-2 flex min-h-9 items-center rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium text-zinc-100 underline decoration-[#6F6F6F] underline-offset-4 transition-colors hover:decoration-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {locale === 'en'
                ? 'See what Pro adds'
                : 'Ver o que o Pro acrescenta'}
            </Link>
          ) : null}
          <div className="grid gap-0.5">
            {renderItem(settingsItem, 'desktop')}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={accountLabel}
                title={isSidebarCollapsed ? accountLabel : undefined}
                className={cn(
                  'relative flex min-h-9 w-full items-center gap-3 rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium outline-none transition-colors duration-100 hover:bg-[#191919] hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500 data-[state=open]:bg-[#191919] data-[state=open]:text-white motion-reduce:transition-none',
                  isSidebarCollapsed && 'justify-center px-0',
                  accountActive ? 'bg-[#202020] text-white' : 'text-zinc-400',
                )}
              >
                <LifeBuoy
                  className={cn(
                    'size-4 shrink-0',
                    accountActive ? 'text-emerald-400' : 'text-zinc-500',
                  )}
                  aria-hidden="true"
                />
                {isSidebarCollapsed ? null : (
                  <span className="min-w-0 flex-1 truncate text-left">
                    {accountLabel}
                  </span>
                )}
                {hasUnreadChangelog ? (
                  <span
                    className={cn(
                      'size-2 shrink-0 rounded-full bg-emerald-300',
                      isSidebarCollapsed && 'absolute right-3 top-2',
                    )}
                    aria-hidden="true"
                  />
                ) : null}
                {isSidebarCollapsed ? null : (
                  <ChevronsUpDown
                    className="size-3.5 shrink-0 text-zinc-500"
                    aria-hidden="true"
                  />
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                sideOffset={6}
                className="min-w-58 bg-[#191919]"
              >
                {accountItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <DropdownMenuItem
                      key={item.href}
                      asChild
                      className="min-h-10 cursor-pointer rounded-md"
                    >
                      <Link
                        prefetch={false}
                        href={item.href}
                        aria-current={isActive(item) ? 'page' : undefined}
                      >
                        <Icon aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">
                          {getNavigationLabel(item, locale)}
                        </span>
                        {unreadMark(item)}
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </motion.aside>

      <motion.nav
        ref={dockRef}
        aria-label={
          locale === 'en' ? 'Dashboard navigation' : 'Navegação da dashboard'
        }
        initial={false}
        layout
        animate={{
          width: isCompact ? '100vw' : 'min(28rem, calc(100vw - 1.5rem))',
          backgroundColor: isCompact
            ? 'rgba(25, 25, 25, 0)'
            : 'rgba(25, 25, 25, 1)',
          borderColor: isCompact
            ? 'rgba(255, 255, 255, 0)'
            : 'rgba(255, 255, 255, 0.1)',
          borderRadius: isCompact ? '0px' : '21.6px',
          padding: isCompact ? '0px' : '8px',
          boxShadow: isCompact
            ? '0 0 0 rgba(0, 0, 0, 0)'
            : '0 10px 34px rgba(0, 0, 0, 0.38)',
        }}
        transition={
          motionEnabled
            ? {
                duration: SILENTRA_MOTION.duration.screen / 1000,
                ease: [0.16, 1, 0.3, 1],
                layout: {
                  duration: SILENTRA_MOTION.duration.screen / 1000,
                  ease: [0.16, 1, 0.3, 1],
                },
              }
            : { duration: 0, layout: { duration: 0 } }
        }
        className="fixed left-1/2 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 -translate-x-1/2 transform-gpu border bg-[#191919] lg:hidden"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {isCompact ? (
            <motion.div
              key="compact"
              initial={
                motionEnabled ? { opacity: 0, scale: 0.97, y: 5 } : false
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                motionEnabled ? { opacity: 0, scale: 0.98, y: 3 } : undefined
              }
              transition={
                motionEnabled
                  ? {
                      duration: SILENTRA_MOTION.duration.screen / 1000,
                      ease: [0.16, 1, 0.3, 1],
                    }
                  : { duration: 0 }
              }
              className="flex w-full items-center justify-between px-3"
            >
              <button
                type="button"
                onClick={openCreateBooking}
                aria-label={
                  locale === 'en' ? 'Create appointment' : 'Criar marcação'
                }
                className="flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-md bg-primary text-[#101010] transition-transform duration-100 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 motion-reduce:transition-none"
              >
                <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
              </button>
              <button
                ref={moreTriggerRef}
                type="button"
                onClick={toggleMore}
                aria-label={
                  locale === 'en'
                    ? 'Open more dashboard sections'
                    : 'Abrir mais secções da dashboard'
                }
                aria-expanded={moreOpen}
                aria-controls="dashboard-more-panel"
                className="flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-md text-zinc-200 transition-[background-color,transform] duration-100 hover:bg-white/[0.07] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 motion-reduce:transition-none"
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="expanded"
              initial={
                motionEnabled ? { opacity: 0, scale: 0.985, y: 4 } : false
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                motionEnabled ? { opacity: 0, scale: 0.985, y: 3 } : undefined
              }
              transition={
                motionEnabled
                  ? {
                      duration: SILENTRA_MOTION.duration.screen / 1000,
                      ease: [0.16, 1, 0.3, 1],
                    }
                  : { duration: 0 }
              }
              className="mx-auto grid max-w-xl grid-cols-5 gap-1 lg:flex lg:max-w-none lg:items-end lg:gap-1"
            >
              {mobileNavigationSlots.map((item, index) =>
                item ? (
                  renderDockItem(item)
                ) : (
                  <span
                    key={`mobile-navigation-spacer-${index}`}
                    aria-hidden="true"
                    className="min-h-12 min-w-0"
                  />
                ),
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={openCreateBooking}
                    aria-label={
                      locale === 'en' ? 'Create appointment' : 'Criar marcação'
                    }
                    className="group relative flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-md bg-primary px-2 text-[10px] font-semibold text-[#101010] transition-[background-color,box-shadow,transform] duration-100 ease-out active:scale-[0.94] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                  >
                    <Plus
                      className="size-5 shrink-0"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                    <span className="max-w-full truncate text-[10px] sm:text-xs">
                      {locale === 'en' ? 'Create' : 'Criar'}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="top"
                  sideOffset={12}
                  className="hidden border border-white/10 bg-[#191919] text-zinc-100 lg:inline-flex"
                >
                  {locale === 'en' ? 'Create appointment' : 'Criar marcação'}
                </TooltipContent>
              </Tooltip>
              {mobileNavigationRightItem ? (
                renderDockItem(mobileNavigationRightItem)
              ) : (
                <span aria-hidden="true" className="min-h-12 min-w-0" />
              )}
              <button
                ref={moreTriggerRef}
                type="button"
                onClick={toggleMore}
                aria-label={
                  locale === 'en'
                    ? 'Open more dashboard sections'
                    : 'Abrir mais secções da dashboard'
                }
                aria-expanded={moreOpen}
                aria-controls="dashboard-more-panel"
                className={cn(
                  'dashboard-dock-item flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-md px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
                  moreOpen || moreActive
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100',
                )}
              >
                <MoreHorizontal className="size-4" aria-hidden="true" />
                <span className="max-w-full truncate text-[10px] sm:text-xs">
                  {locale === 'en' ? 'More' : 'Mais'}
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>

      <AnimatePresence>
        {moreOpen ? (
          <motion.div
            className="pointer-events-auto fixed inset-0 z-[60] bg-[#101010]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
          >
            <motion.div
              id="dashboard-more-panel"
              ref={moreDialogRef}
              role="navigation"
              aria-label={
                locale === 'en' ? 'Dashboard sections' : 'Secções da dashboard'
              }
              initial={
                motionEnabled ? { opacity: 0, y: 18, scale: 0.98 } : false
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                motionEnabled ? { opacity: 0, y: 10, scale: 0.985 } : undefined
              }
              transition={
                motionEnabled
                  ? { duration: 0.3, ease: [0.16, 1, 0.3, 1] }
                  : { duration: 0 }
              }
              className="pointer-events-auto absolute inset-0 flex h-[100dvh] min-h-[100svh] w-full max-w-none flex-col overflow-hidden bg-[#101010] text-white"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:px-12">
                <div className="min-w-0">
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-white">
                    {locale === 'en' ? 'Go to' : 'Ir para'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeMore}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[#202020] text-zinc-200 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  aria-label={locale === 'en' ? 'Close menu' : 'Fechar menu'}
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:py-7 lg:px-12">
                <div className="-mx-3 mb-5">
                  <DashboardLocationSwitcher detail={planLabel} />
                </div>
                <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {planLoading
                    ? navigationSkeleton
                    : [
                        ...moreNavigationGroups.map((group) => ({
                          id: group.id,
                          title:
                            locale === 'en' ? group.titleEn : group.titlePt,
                          items: group.items,
                        })),
                        {
                          id: 'account',
                          title: accountLabel,
                          items: moreAccountItems,
                        },
                      ].map((group) => (
                        <section key={group.id} className="min-w-0">
                          {group.title ? (
                            <h3 className="mb-1.5 px-3 text-xs font-medium text-zinc-400">
                              {group.title}
                            </h3>
                          ) : null}
                          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">
                            {group.items.map((item) =>
                              renderItem(item, 'mobile'),
                            )}
                          </div>
                        </section>
                      ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </TooltipProvider>
  );
}
