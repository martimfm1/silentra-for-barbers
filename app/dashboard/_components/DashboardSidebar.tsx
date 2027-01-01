'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  Settings,
  Heart,
  CreditCard,
  LayoutDashboard,
  CalendarDays,
  Clock3,
  Users,
  Scissors,
  Star,
  Briefcase,
  Headset,
  Bell,
  QrCode,
  Globe2,
  MoreHorizontal,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  ScanLine,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { BarberIcon } from '@/components/BarberIcon';
import { SILENTRA_MOTION } from '@/lib/motion/tokens';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useDashboardCustomization } from '@/app/dashboard/_components/DashboardCustomization';
import { useDashboardNotifications } from '@/app/dashboard/_components/DashboardNotificationsProvider';
import type { FeatureKey } from '@/lib/billing/plan-features';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { DEFAULT_BARBERSHOP_AVATAR } from '@/lib/barbershops/default-media';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface SidebarItem {
  href: string;
  label: string;
  icon: LucideIcon;
  feature?: FeatureKey;
}

const primaryItems: SidebarItem[] = [
  { href: '/dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/dashboard/agenda', label: 'Agenda', icon: CalendarDays },
  {
    href: '/dashboard/analytics',
    label: 'Relatórios',
    icon: BarChart3,
    feature: 'advanced_analytics',
  },
  {
    href: '/dashboard/enterprise',
    label: 'Painel Enterprise',
    icon: Building2,
    feature: 'enterprise_reports',
  },
];

const managementItems: SidebarItem[] = [
  { href: '/dashboard/clientes', label: 'Clientes', icon: Users },
  { href: '/dashboard/reviews', label: 'Avaliações', icon: Star },
  { href: '/dashboard/servicos', label: 'Serviços', icon: Scissors },
];

const teamItems: SidebarItem[] = [
  {
    href: '/dashboard/equipa',
    label: 'Equipa',
    icon: Briefcase,
    feature: 'team_management',
  },
];

const automationItems: SidebarItem[] = [
  {
    href: '/dashboard/automations',
    label: 'Automações de clientes',
    icon: Zap,
    feature: 'marketing_campaigns',
  },
];

const customerExperienceItems: SidebarItem[] = [
  { href: '/dashboard/qr-code', label: 'QR Code', icon: QrCode },
  {
    href: '/dashboard/espera',
    label: 'Lista de espera',
    icon: Clock3,
    feature: 'waitlist',
  },
  {
    href: '/dashboard/horarios-especiais',
    label: 'Horários especiais',
    icon: CalendarDays,
  },
  {
    href: '/dashboard/loyalty',
    label: 'Fidelização',
    icon: Heart,
    feature: 'loyalty',
  },
  {
    href: '/dashboard/loyalty/points',
    label: 'Regras de pontos',
    icon: Sparkles,
    feature: 'loyalty',
  },
  {
    href: '/dashboard/loyalty/validate',
    label: 'Validar recompensa',
    icon: ScanLine,
    feature: 'loyalty',
  },
];

const businessGrowthItems: SidebarItem[] = [
  { href: '/dashboard/pos', label: 'Vendas', icon: CreditCard, feature: 'pos' },
  { href: '/dashboard/website', label: 'Site próprio', icon: Globe2 },
];

const secondaryItems: SidebarItem[] = [
  { href: '/dashboard/notificacoes', label: 'Notificações', icon: Bell },
  { href: '/dashboard/suporte', label: 'Suporte Silentra', icon: Headset },
  { href: '/dashboard/billing', label: 'Plano e pagamentos', icon: CreditCard },
  {
    href: '/dashboard/enterprise/commercial',
    label: 'Área comercial',
    icon: Building2,
    feature: 'enterprise_reports',
  },
  { href: '/dashboard/settings', label: 'Definições', icon: Settings },
  { href: '/changelog', label: 'Novidades', icon: Sparkles },
];

// One information architecture powers desktop navigation and the mobile More sheet.
const navigationGroups = [
  {
    id: 'management',
    titlePt: 'Gestão',
    titleEn: 'Management',
    items: [...managementItems, ...teamItems],
  },
  {
    id: 'relationships',
    titlePt: 'Relacionamento',
    titleEn: 'Customer relationships',
    items: [...automationItems, ...customerExperienceItems],
  },
  {
    id: 'growth',
    titlePt: 'Crescimento',
    titleEn: 'Business growth',
    items: businessGrowthItems,
  },
] satisfies Array<{
  id: string;
  titlePt: string;
  titleEn: string;
  items: SidebarItem[];
}>;

const allNavigationItems: SidebarItem[] = [
  ...primaryItems,
  ...navigationGroups.flatMap((group) => group.items),
  ...secondaryItems,
];
const navigationItemByHref = new Map<string, SidebarItem>(
  allNavigationItems.map((item) => [item.href, item] as const),
);

const englishLabels: Record<string, string> = {
  'Visão geral': 'Overview',
  Agenda: 'Appointments',
  Clientes: 'Clients',
  Avaliações: 'Reviews',
  Serviços: 'Services',
  Equipa: 'Team',
  'Automações de clientes': 'Customer automations',
  'QR Code': 'QR code',
  'Lista de espera': 'Waitlist',
  'Horários especiais': 'Special hours',
  Relatórios: 'Reports',
  'Painel Enterprise': 'Enterprise dashboard',
  Fidelização: 'Loyalty',
  'Regras de pontos': 'Points rules',
  'Validar recompensa': 'Validate reward',
  Vendas: 'Sales',
  'Site próprio': 'Website',
  Notificações: 'Notifications',
  'Suporte Silentra': 'Silentra Support',
  'Plano e pagamentos': 'Plan and billing',
  'Área comercial': 'Commercial portal',
  Definições: 'Settings',
  Novidades: 'Updates',
};

function localizeNavLabel(label: string, locale: string) {
  return locale === 'en' ? (englishLabels[label] ?? label) : label;
}

function BrandAvatar({ avatarUrl }: { avatarUrl: string | null }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const displayedAvatarUrl =
    avatarUrl && failedImageUrl !== avatarUrl
      ? avatarUrl
      : DEFAULT_BARBERSHOP_AVATAR;

  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#202020] text-zinc-100">
      <Image
        src={displayedAvatarUrl}
        alt=""
        fill
        sizes="32px"
        className="object-cover"
        unoptimized
        onError={() =>
          setFailedImageUrl(avatarUrl || DEFAULT_BARBERSHOP_AVATAR)
        }
      />
    </span>
  );
}

export function DashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { hasFeature } = useFeatureAccess();
  const { config: dashboardCustomization } = useDashboardCustomization();
  const { barbershopAvatarUrl, barbershopName } = useBarbershop();
  const { locale } = useLanguage();
  const { notifications } = useDashboardNotifications();
  const hasUnreadChangelog = notifications.some(
    (item) =>
      item.type === 'platform.announcement' &&
      item.read_at === null &&
      item.metadata.announcementKind === 'product_update',
  );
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

  const isLocked = (item: SidebarItem) =>
    Boolean(item.feature && !hasFeature(item.feature));

  const handleLocked = (item: SidebarItem) => {
    const label = localizeNavLabel(item.label, locale);
    toast.info(
      locale === 'en'
        ? `${label}: available on a higher plan.`
        : `${label}: disponível num plano superior.`,
      {
        description:
          locale === 'en'
            ? 'Your account will keep working normally. Upgrade your plan whenever you need this feature.'
            : 'A tua conta continua a funcionar normalmente. Podes mudar de plano quando precisares desta funcionalidade.',
        action: {
          label: locale === 'en' ? 'View plans' : 'Ver planos',
          onClick: () => router.push('/dashboard/billing'),
        },
      },
    );
  };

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
        moreDialogRef.current?.contains(target)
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
      if (event.key === 'Escape') {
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

  const isActive = (item: SidebarItem) =>
    pathname === item.href ||
    (item.href !== '/dashboard' &&
      item.href !== '/dashboard/loyalty' &&
      pathname.startsWith(`${item.href}/`));
  const mobileNavigationItems = dashboardCustomization.mobileNavigation
    .map((href) => navigationItemByHref.get(href))
    .filter((item): item is SidebarItem => Boolean(item))
    .slice(0, 3);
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
  const morePrimaryItems = primaryItems.filter(
    (item) => !selectedMobileNavigationHrefs.has(item.href),
  );
  const moreNavigationGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !selectedMobileNavigationHrefs.has(item.href),
      ),
    }))
    .filter((group) => group.items.length > 0);
  const moreSecondaryItems = secondaryItems.filter(
    (item) => !selectedMobileNavigationHrefs.has(item.href),
  );
  const moreItems = [
    ...morePrimaryItems,
    ...moreNavigationGroups.flatMap((group) => group.items),
    ...moreSecondaryItems,
  ];
  const moreActive = moreItems.some(isActive);

  const renderItem = (item: SidebarItem) => {
    const locked = isLocked(item);
    const active = isActive(item);
    const Icon = item.icon;
    const label = localizeNavLabel(item.label, locale);
    const className = cn(
      'flex min-h-11 min-w-0 items-center gap-3 rounded-[var(--silentra-radius-control)] px-3 text-left text-sm transition-colors duration-100 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
      isSidebarCollapsed && 'justify-center px-0',
      active
        ? 'bg-[#202020] font-semibold text-white'
        : 'font-medium text-zinc-400 hover:bg-[#191919] hover:text-white',
      locked && 'text-zinc-500 hover:text-zinc-300',
    );

    if (locked) {
      return (
        <button
          key={item.href}
          type="button"
          onClick={() => handleLocked(item)}
          className={className}
          title={isSidebarCollapsed ? label : undefined}
          aria-label={
            locale === 'en'
              ? `${label}, available on a higher plan`
              : `${label}, disponível num plano superior`
          }
        >
          <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
          {!isSidebarCollapsed ? (
            <span className="min-w-0 flex-1 truncate">{label}</span>
          ) : null}
        </button>
      );
    }

    return (
      <Link
        prefetch={false}
        key={item.href}
        href={item.href}
        onClick={closeMore}
        className={className}
        title={isSidebarCollapsed ? label : undefined}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
      >
        <Icon
          className={cn(
            'size-4 shrink-0',
            active ? 'text-emerald-400' : 'text-zinc-500',
          )}
          aria-hidden="true"
        />
        {!isSidebarCollapsed ? (
          <span className="min-w-0 flex-1 truncate">{label}</span>
        ) : null}
        {item.href === '/changelog' && hasUnreadChangelog ? (
          <span
            className="size-2 shrink-0 rounded-full bg-emerald-300"
            aria-hidden="true"
          />
        ) : null}
        {item.href === '/changelog' && hasUnreadChangelog ? (
          <span className="sr-only">
            {locale === 'en' ? 'Unread updates' : 'Novidades por consultar'}
          </span>
        ) : null}
      </Link>
    );
  };

  const renderDockItem = (item: SidebarItem) => {
    const locked = isLocked(item);
    const active = isActive(item);
    const Icon = item.icon;
    const label = localizeNavLabel(item.label, locale);
    const itemClass = cn(
      'dashboard-dock-item group relative flex min-h-12 min-w-0 touch-manipulation flex-col items-center justify-center gap-1 overflow-hidden rounded-md px-1 text-[10px] font-medium transition-[background-color,color,transform] duration-100 ease-out active:scale-[0.96] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:text-xs lg:size-[3.35rem] lg:min-h-0 lg:flex-none lg:gap-0 lg:overflow-visible lg:px-0',
      active
        ? 'bg-white/[0.09] text-white'
        : 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100',
      locked && 'text-zinc-500 hover:text-zinc-300',
    );
    const icon = (
      <Icon
        className={cn(
          'size-4 shrink-0 transition-transform duration-100 ease-out motion-reduce:transition-none lg:size-5',
          active && !locked && 'text-emerald-400',
        )}
        aria-hidden="true"
      />
    );
    const visibleLabel = (
      <span className="max-w-full truncate text-[10px] sm:text-xs lg:hidden">
        {label}
      </span>
    );

    return (
      <Tooltip key={item.href}>
        <TooltipTrigger asChild>
          {locked ? (
            <button
              type="button"
              onClick={() => handleLocked(item)}
              aria-label={
                locale === 'en'
                  ? `${label}, available on a higher plan`
                  : `${label}, disponível num plano superior`
              }
              className={itemClass}
            >
              {icon}
              {visibleLabel}
              {item.href === '/changelog' && hasUnreadChangelog ? (
                <span
                  className="absolute right-2 top-1.5 size-1.5 rounded-full bg-emerald-300"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          ) : (
            <Link
              prefetch={false}
              href={item.href}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={itemClass}
            >
              {icon}
              {visibleLabel}
            </Link>
          )}
        </TooltipTrigger>
        <TooltipContent
          side="top"
          sideOffset={12}
          className="hidden border border-white/10 bg-[#191919] text-zinc-100 lg:inline-flex"
        >
          {label}
        </TooltipContent>
      </Tooltip>
    );
  };

  const sectionTitle = (pt: string, en: string) =>
    isSidebarCollapsed ? null : (
      <h2 className="mb-1.5 px-3 text-xs font-medium text-zinc-500">
        {locale === 'en' ? en : pt}
      </h2>
    );

  return (
    <>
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

        <div
          className={cn(
            'mt-5 flex shrink-0 items-center',
            isSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-6',
          )}
        >
          <BrandAvatar avatarUrl={barbershopAvatarUrl} />
          {!isSidebarCollapsed ? (
            <p className="min-w-0 truncate text-sm font-medium text-zinc-100">
              {barbershopName ||
                (locale === 'en' ? 'Your barbershop' : 'A tua barbearia')}
            </p>
          ) : null}
        </div>

        <div className="px-3 pb-4 pt-4">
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
            className="space-y-5"
          >
            <section>
              {sectionTitle('Principal', 'Main')}
              <div className="grid gap-0.5">
                {primaryItems.slice(0, 2).map(renderItem)}
              </div>
            </section>
            <section>
              {sectionTitle('Análise', 'Insights')}
              <div className="grid gap-0.5">
                {primaryItems.slice(2).map(renderItem)}
              </div>
            </section>
            {navigationGroups.map((group) => (
              <details
                key={group.id}
                className="group/nav-section"
                open={isSidebarCollapsed || group.items.some(isActive)}
              >
                <summary
                  className={cn(
                    'flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-3 text-xs font-medium text-zinc-500 outline-none transition-colors hover:text-zinc-300 focus-visible:ring-2 focus-visible:ring-emerald-300 [&::-webkit-details-marker]:hidden',
                    isSidebarCollapsed && 'hidden',
                  )}
                >
                  <span>{locale === 'en' ? group.titleEn : group.titlePt}</span>
                  <ChevronDown
                    className="size-3.5 shrink-0 transition-transform duration-150 group-open/nav-section:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <div className="grid gap-0.5">
                  {group.items.map(renderItem)}
                </div>
              </details>
            ))}
          </nav>
        </div>

        <div className="shrink-0 border-t border-white/[0.07] bg-[#101010] p-3">
          {!isSidebarCollapsed ? (
            <p className="mb-1.5 px-3 text-xs font-medium text-zinc-500">
              {locale === 'en' ? 'Account & support' : 'Conta e ajuda'}
            </p>
          ) : null}
          <div className="grid gap-0.5">{secondaryItems.map(renderItem)}</div>
        </div>
      </motion.aside>

      <TooltipProvider delayDuration={120}>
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
                  <Plus
                    className="size-5"
                    strokeWidth={2.5}
                    aria-hidden="true"
                  />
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
                        locale === 'en'
                          ? 'Create appointment'
                          : 'Criar marcação'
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
      </TooltipProvider>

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
                <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {morePrimaryItems.length > 0 ? (
                    <section className="min-w-0">
                      {sectionTitle('Principal', 'Main')}
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">
                        {morePrimaryItems.map(renderItem)}
                      </div>
                    </section>
                  ) : null}
                  {moreNavigationGroups.map((group) => (
                    <section key={group.id} className="min-w-0">
                      {sectionTitle(group.titlePt, group.titleEn)}
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">
                        {group.items.map(renderItem)}
                      </div>
                    </section>
                  ))}
                  {moreSecondaryItems.length > 0 ? (
                    <section className="min-w-0">
                      {sectionTitle('Conta e ajuda', 'Account & support')}
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 sm:grid-cols-1">
                        {moreSecondaryItems.map(renderItem)}
                      </div>
                    </section>
                  ) : null}
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
