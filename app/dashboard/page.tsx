'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useBarbershop } from '@/context/BarbershopContext';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  DASHBOARD_METRIC_DESCRIPTORS,
  MetricKey,
} from '@/app/dashboard/_constants';
import { Appointment, Professional, Service, Client } from '@/types';
import { appointmentService } from '@/app/dashboard/_services/appointments.service';
import { servicesService } from '@/app/dashboard/_services/services.service';
import { professionalService } from '@/app/dashboard/_services/professionals.service';
import { authService } from '@/app/dashboard/_services/auth.service';
import {
  getBarbershopConfig,
  type BarbershopConfigPayload,
} from '@/app/dashboard/_services/barbershop.service';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useAnimeWidth } from '@/hooks/use-anime-width';
import { DashboardHomeSkeleton } from '@/app/dashboard/_components/dashboard-skeleton';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { TooltipProvider } from '@/components/ui/tooltip';
import { StatusBadge } from '@/app/state/_components/shared/StatusBadge';
import {
  Users,
  Scissors,
  Briefcase,
  CalendarDays,
  Clock,
  ChevronRight,
  Crown,
  CalendarPlus,
  Gift,
  QrCode,
  Zap,
  ShoppingBag,
  Globe,
  Headset,
  ArrowRight,
  CheckCircle2,
  CalendarCheck,
  BellRing,
  TrendingUp,
  MapPin,
} from 'lucide-react';
import { PLAN_NAMES } from '@/lib/billing/plan-features';
import { useDashboardCustomization } from '@/app/dashboard/_components/DashboardCustomization';
import { DashboardClosingReports } from '@/components/dashboard/periodic-business-reports';
import { ChangelogDiscovery } from '@/app/dashboard/_components/ChangelogDiscovery';

type GrowthRecommendationKey =
  | 'online-booking'
  | 'reminders'
  | 'customer-contacts'
  | 'share-page'
  | 'service-menu'
  | 'auto-confirm'
  | 'marketplace'
  | 'team-capacity';

const GROWTH_RECOMMENDATION_KEYS: GrowthRecommendationKey[] = [
  'online-booking',
  'reminders',
  'customer-contacts',
  'share-page',
  'service-menu',
  'auto-confirm',
  'marketplace',
  'team-capacity',
];

type GrowthRecommendation = {
  key: GrowthRecommendationKey;
  priority: number;
  title: string;
  description: string;
  action: string;
  href: string;
  icon: typeof Clock;
  isShare?: boolean;
};

type PublicProfileSetup = {
  slug: string | null;
  custom_slug?: string | null;
  public_profile_enabled: boolean | null;
  city: string | null;
  publicPageReachable: boolean;
};

function hasConfiguredWorkingHours(
  config: BarbershopConfigPayload | null,
): boolean {
  if (!config) return false;

  const isValidInterval = (start: string, end: string) => {
    const normalizedStart = start.slice(0, 5);
    const normalizedEnd = end.slice(0, 5);
    return (
      /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizedStart) &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizedEnd) &&
      normalizedStart < normalizedEnd
    );
  };

  if (config.weekly_schedule) {
    return Object.values(config.weekly_schedule).some(
      (day) =>
        !day.day_off &&
        day.work_intervals.some((interval) =>
          isValidInterval(interval.start, interval.end),
        ),
    );
  }

  return Boolean(
    config.opening_time &&
    config.closing_time &&
    isValidInterval(config.opening_time, config.closing_time),
  );
}

export default function DashboardPage() {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const { barbershopId, loading: isLoadingBarbershop } = useBarbershop();
  const { plan } = useFeatureAccess();
  const customization = useDashboardCustomization();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [dashboardLoadError, setDashboardLoadError] = useState(false);
  const [hasLoadedDashboardData, setHasLoadedDashboardData] = useState(false);
  const [hasLoadedAppointments, setHasLoadedAppointments] = useState(false);
  const [dashboardDataBarbershopId, setDashboardDataBarbershopId] = useState<
    string | null
  >(null);
  const dashboardRequestIdRef = useRef(0);
  const lastDashboardBarbershopIdRef = useRef<string | null>(null);
  const [loadingSetupData, setLoadingSetupData] = useState(true);
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [setupBarbershopConfig, setSetupBarbershopConfig] =
    useState<BarbershopConfigPayload | null>(null);
  const [setupPublicProfile, setSetupPublicProfile] =
    useState<PublicProfileSetup | null>(null);
  const [completedGrowthKeys, setCompletedGrowthKeys] = useState<
    GrowthRecommendationKey[]
  >([]);
  const [loadingGrowthKeys, setLoadingGrowthKeys] = useState(true);
  const [savingGrowthKey, setSavingGrowthKey] =
    useState<GrowthRecommendationKey | null>(null);
  const [enterpriseOnboardingComplete, setEnterpriseOnboardingComplete] =
    useState<boolean | null>(null);

  useEffect(() => {
    if (!barbershopId) {
      setSetupDismissed(false);
      return;
    }

    const storageKey = `silentra:dashboard-setup-dismissed:${barbershopId}`;
    setSetupDismissed(window.localStorage.getItem(storageKey) === 'true');
  }, [barbershopId]);

  const fetchInitialData = useCallback(async () => {
    if (!barbershopId) {
      setLoadingInitial(false);
      return;
    }

    const requestId = ++dashboardRequestIdRef.current;
    const currentBarbershopId = barbershopId;
    setLoadingInitial(true);

    try {
      const [
        appointmentsResult,
        servicesResult,
        professionalsResult,
        clientsResult,
      ] = await Promise.allSettled([
        appointmentService.getAll(currentBarbershopId),
        servicesService.getAll(currentBarbershopId),
        professionalService.getAll(currentBarbershopId),
        appointmentService.getClients(currentBarbershopId),
      ]);

      if (requestId !== dashboardRequestIdRef.current) return;
      if (
        appointmentsResult.status !== 'fulfilled' ||
        appointmentsResult.value.error ||
        !Array.isArray(appointmentsResult.value.data)
      ) {
        throw new Error('DASHBOARD_APPOINTMENTS_LOAD_FAILED');
      }
      setAppointments(appointmentsResult.value.data);
      setHasLoadedAppointments(true);

      let secondaryDataFailed = false;
      if (
        servicesResult.status === 'fulfilled' &&
        !servicesResult.value.error &&
        Array.isArray(servicesResult.value.data)
      ) {
        setServices(servicesResult.value.data);
      } else {
        secondaryDataFailed = true;
        console.error('[Dashboard Services Sync Error]');
      }

      if (
        professionalsResult.status === 'fulfilled' &&
        !professionalsResult.value.error &&
        Array.isArray(professionalsResult.value.data)
      ) {
        setProfessionals(professionalsResult.value.data);
      } else {
        secondaryDataFailed = true;
        console.error('[Dashboard Professionals Sync Error]');
      }

      if (
        clientsResult.status === 'fulfilled' &&
        !clientsResult.value.error &&
        Array.isArray(clientsResult.value.data)
      ) {
        setClients(clientsResult.value.data);
      } else {
        secondaryDataFailed = true;
        console.error('[Dashboard Clients Sync Error]');
      }

      if (requestId !== dashboardRequestIdRef.current) return;
      if (secondaryDataFailed) {
        setDashboardLoadError(true);
      } else {
        setHasLoadedDashboardData(true);
        setDashboardLoadError(false);
      }
    } catch (error) {
      if (requestId !== dashboardRequestIdRef.current) return;
      console.error('[Dashboard Overview Load Error]:', error);
      setDashboardLoadError(true);
    } finally {
      if (requestId === dashboardRequestIdRef.current) {
        setLoadingInitial(false);
        setDashboardDataBarbershopId(currentBarbershopId);
      }
    }
  }, [barbershopId]);

  useEffect(() => {
    if (isLoadingBarbershop) {
      dashboardRequestIdRef.current += 1;
      return;
    }

    if (!barbershopId) {
      dashboardRequestIdRef.current += 1;
      lastDashboardBarbershopIdRef.current = null;
      queueMicrotask(() => {
        if (lastDashboardBarbershopIdRef.current !== null) return;
        setAppointments([]);
        setServices([]);
        setProfessionals([]);
        setClients([]);
        setDashboardLoadError(false);
        setHasLoadedDashboardData(false);
        setHasLoadedAppointments(false);
        setDashboardDataBarbershopId(null);
        setLoadingInitial(false);
      });
      return;
    }

    if (lastDashboardBarbershopIdRef.current !== barbershopId) {
      lastDashboardBarbershopIdRef.current = barbershopId;
      dashboardRequestIdRef.current += 1;
      queueMicrotask(() => {
        if (lastDashboardBarbershopIdRef.current !== barbershopId) return;
        setAppointments([]);
        setServices([]);
        setProfessionals([]);
        setClients([]);
        setDashboardLoadError(false);
        setHasLoadedDashboardData(false);
        setHasLoadedAppointments(false);
        setDashboardDataBarbershopId(null);
        setLoadingInitial(true);
      });
    }

    const timer = window.setTimeout(() => void fetchInitialData(), 0);
    return () => {
      window.clearTimeout(timer);
      dashboardRequestIdRef.current += 1;
    };
  }, [barbershopId, fetchInitialData, isLoadingBarbershop]);

  useEffect(() => {
    if (isLoadingBarbershop) return;
    if (!barbershopId) {
      setSetupBarbershopConfig(null);
      setSetupPublicProfile(null);
      setLoadingSetupData(false);
      return;
    }

    const currentBarbershopId = barbershopId;
    let cancelled = false;
    async function loadPersistedSetupData() {
      setLoadingSetupData(true);
      const [configResult, publicProfileResult] = await Promise.allSettled([
        getBarbershopConfig(currentBarbershopId),
        fetch('/api/barbershops/public-profile', { cache: 'no-store' }).then(
          async (response) => {
            if (!response.ok) return null;
            const payload: unknown = await response.json().catch(() => null);
            if (
              !payload ||
              typeof payload !== 'object' ||
              !('data' in payload) ||
              !payload.data ||
              typeof payload.data !== 'object'
            ) {
              return null;
            }

            const profile = payload.data as Omit<
              PublicProfileSetup,
              'publicPageReachable'
            >;
            const publicSlug = (
              profile.custom_slug ||
              profile.slug ||
              ''
            ).trim();
            let publicPageReachable = false;

            if (publicSlug && profile.public_profile_enabled === true) {
              try {
                const publicPageResponse = await fetch(
                  `/api/public/barbershops/${encodeURIComponent(publicSlug)}`,
                  { cache: 'no-store' },
                );
                if (publicPageResponse.ok) {
                  const publicPagePayload: unknown = await publicPageResponse
                    .json()
                    .catch(() => null);
                  publicPageReachable = Boolean(
                    publicPagePayload &&
                    typeof publicPagePayload === 'object' &&
                    'data' in publicPagePayload &&
                    publicPagePayload.data &&
                    typeof publicPagePayload.data === 'object' &&
                    'slug' in publicPagePayload.data &&
                    typeof publicPagePayload.data.slug === 'string',
                  );
                }
              } catch {
                publicPageReachable = false;
              }
            }

            return { ...profile, publicPageReachable };
          },
        ),
      ]);

      if (cancelled) return;

      const savedConfig =
        configResult.status === 'fulfilled' && !configResult.value.error
          ? configResult.value.data
          : null;
      const savedPublicProfile =
        publicProfileResult.status === 'fulfilled'
          ? publicProfileResult.value
          : null;

      if (!savedConfig || !savedPublicProfile) {
        console.error(
          '[Dashboard Setup Progress] Could not verify all saved setup data.',
        );
      }

      setSetupBarbershopConfig(savedConfig);
      setSetupPublicProfile(savedPublicProfile);
      setLoadingSetupData(false);
    }

    void loadPersistedSetupData().catch((error) => {
      console.error('[Dashboard Setup Progress Error]:', error);
      if (cancelled) return;
      setSetupBarbershopConfig(null);
      setSetupPublicProfile(null);
      setLoadingSetupData(false);
    });

    return () => {
      cancelled = true;
    };
  }, [barbershopId, isLoadingBarbershop]);

  useEffect(() => {
    if (isLoadingBarbershop) return;
    if (!barbershopId) {
      setCompletedGrowthKeys([]);
      setLoadingGrowthKeys(false);
      return;
    }

    let cancelled = false;
    async function loadCompletedGrowthRecommendations() {
      setLoadingGrowthKeys(true);
      setCompletedGrowthKeys([]);
      try {
        const response = await fetch('/api/dashboard/growth-recommendations', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!response.ok) throw new Error('GROWTH_RECOMMENDATIONS_LOAD_FAILED');
        const payload: unknown = await response.json().catch(() => null);
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('data' in payload) ||
          !payload.data ||
          typeof payload.data !== 'object' ||
          !('completedKeys' in payload.data) ||
          !Array.isArray(payload.data.completedKeys)
        ) {
          throw new Error('GROWTH_RECOMMENDATIONS_INVALID_RESPONSE');
        }

        const validKeys = payload.data.completedKeys.filter(
          (key): key is GrowthRecommendationKey =>
            typeof key === 'string' &&
            GROWTH_RECOMMENDATION_KEYS.includes(key as GrowthRecommendationKey),
        );
        if (!cancelled) setCompletedGrowthKeys(validKeys);
      } catch (error) {
        console.warn('[Dashboard Growth Recommendations Load Error]:', error);
        if (!cancelled) setCompletedGrowthKeys([]);
      } finally {
        if (!cancelled) setLoadingGrowthKeys(false);
      }
    }

    void loadCompletedGrowthRecommendations();
    return () => {
      cancelled = true;
    };
  }, [barbershopId, isLoadingBarbershop]);

  useEffect(() => {
    if (isLoadingBarbershop || !barbershopId || plan !== 'enterprise') {
      setEnterpriseOnboardingComplete(null);
      return;
    }

    let cancelled = false;
    async function checkEnterpriseOnboarding() {
      try {
        const response = await fetch('/api/enterprise/onboarding', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!response.ok) return;
        const payload: unknown = await response.json().catch(() => null);
        if (!payload || typeof payload !== 'object' || !('progress' in payload))
          return;
        const progress = payload.progress as {
          completedAt?: string | null;
          completedSteps?: string[];
        } | null;
        const complete = Boolean(
          progress?.completedAt ||
          progress?.completedSteps?.includes('final_review'),
        );
        if (cancelled) return;
        setEnterpriseOnboardingComplete(complete);

        // Automatically open the guided setup once after Enterprise becomes active.
        // The dashboard recommendation remains available on later visits.
        if (!complete) {
          const key = `silentra:enterprise-onboarding-opened:${barbershopId}`;
          if (window.localStorage.getItem(key) !== 'true') {
            window.localStorage.setItem(key, 'true');
            router.replace('/dashboard/enterprise/onboarding?welcome=1');
          }
        }
      } catch (error) {
        console.warn('[Dashboard Enterprise Onboarding Check]:', error);
      }
    }

    void checkEnterpriseOnboarding();
    return () => {
      cancelled = true;
    };
  }, [barbershopId, isLoadingBarbershop, plan, router]);

  useEffect(() => {
    let cancelled = false;
    void authService.getCurrentUser().then(({ data }) => {
      if (cancelled || !data) return;
      setUserName(data.name_complete || data.email?.split('@')[0] || null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const dynamicChartData = useMemo(() => {
    const days = [
      t('dashboard.dayMon'),
      t('dashboard.dayTue'),
      t('dashboard.dayWed'),
      t('dashboard.dayThu'),
      t('dashboard.dayFri'),
      t('dashboard.daySat'),
      t('dashboard.daySun'),
    ];
    const values = days.map((day) => ({ day, revenue: 0, bookings: 0 }));
    const today = new Date();
    const weekStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    for (const appointment of appointments) {
      const date = new Date(appointment.date_hour);
      const timestamp = date.getTime();
      if (
        !Number.isFinite(timestamp) ||
        timestamp < weekStart.getTime() ||
        timestamp >= weekEnd.getTime()
      )
        continue;

      const dayIndex = (date.getDay() + 6) % 7;
      const point = values[dayIndex];
      if (appointment.status !== 'cancelled') point.bookings += 1;
      if (appointment.status === 'completed') {
        const price = Number(appointment.services?.price ?? 0);
        if (Number.isFinite(price)) point.revenue += price;
      }
    }

    return values;
  }, [appointments, t]);

  const hasChartActivity = dynamicChartData.some(
    (point) => point.bookings > 0 || point.revenue > 0,
  );

  const maxBookings = Math.max(
    1,
    ...dynamicChartData.map((point) => point.bookings),
  );
  const bookingAxisTicks = [
    maxBookings,
    Math.round(maxBookings * (2 / 3)),
    Math.round(maxBookings / 3),
    0,
  ];

  const metrics = useMemo(() => {
    const totalRevenue = appointments
      .filter((appointment) => appointment.status === 'completed')
      .reduce((acc, appointment) => {
        const price = Number(appointment.services?.price ?? 0);
        return Number.isFinite(price) ? acc + price : acc;
      }, 0);
    const now = Date.now();
    const activeBookingsCount = appointments.filter((appointment) => {
      if (
        appointment.status !== 'scheduled' &&
        appointment.status !== 'pending'
      ) {
        return false;
      }
      const timestamp = new Date(appointment.date_hour).getTime();
      return Number.isFinite(timestamp) && timestamp >= now;
    }).length;
    const activeServicesCount = services.filter(
      (service) => service.is_active !== false,
    ).length;
    const valuesMap: Record<MetricKey, string> = {
      revenue: `${totalRevenue.toFixed(2)} €`,
      appointments: String(activeBookingsCount),
      clients: String(clients.length),
      services: String(activeServicesCount),
    };
    return DASHBOARD_METRIC_DESCRIPTORS.map((descriptor) => ({
      ...descriptor,
      label: t(`dashboard.${descriptor.key}`),
      value: valuesMap[descriptor.key],
    }));
  }, [appointments, clients, services, t]);

  const visibleMetrics = metrics.filter((metric) =>
    customization.config.visibleMetrics.includes(metric.key),
  );

  const upcomingAppointments = useMemo(() => {
    const now = Date.now();
    return appointments
      .filter((appointment) => {
        if (
          appointment.status !== 'scheduled' &&
          appointment.status !== 'pending'
        ) {
          return false;
        }
        const timestamp = new Date(appointment.date_hour).getTime();
        return Number.isFinite(timestamp) && timestamp >= now;
      })
      .sort(
        (a, b) =>
          new Date(a.date_hour).getTime() - new Date(b.date_hour).getTime(),
      )
      .slice(0, 5);
  }, [appointments]);

  const nextAppointment = upcomingAppointments[0];
  const setupSteps = [
    {
      label: t('dashboard.setupBusinessProfile'),
      done: Boolean(
        setupBarbershopConfig?.name.trim() &&
        setupBarbershopConfig.address?.trim() &&
        setupPublicProfile?.city?.trim(),
      ),
      href: '/dashboard/settings',
    },
    {
      label: t('dashboard.setupWorkingHours'),
      done: hasConfiguredWorkingHours(setupBarbershopConfig),
      href: '/dashboard/settings',
    },
    {
      label: t('dashboard.setupPublicPage'),
      done: Boolean(
        (setupPublicProfile?.custom_slug || setupPublicProfile?.slug)?.trim() &&
        setupPublicProfile.city?.trim() &&
        setupPublicProfile.public_profile_enabled === true &&
        setupPublicProfile.publicPageReachable,
      ),
      href: '/dashboard/settings/public-profile',
    },
    {
      label: t('dashboard.addService'),
      done: services.some((service) => service.is_active !== false),
      href: '/dashboard/servicos',
    },
    {
      label: t('dashboard.addBarber'),
      done: professionals.some((professional) => professional.active !== false),
      href: '/dashboard/equipa',
    },
    {
      label: t('dashboard.firstBooking'),
      done: appointments.some(
        (appointment) => appointment.status !== 'cancelled',
      ),
      href: '/dashboard/agenda',
    },
  ];
  const setupCompleted = setupSteps.filter((step) => step.done).length;
  const setupProgressRef = useAnimeWidth<HTMLDivElement>(
    (setupCompleted / setupSteps.length) * 100,
  );
  const nextSetupStep = setupSteps.find((step) => !step.done);
  const publicSlugForGrowth = (
    setupPublicProfile?.custom_slug ||
    setupPublicProfile?.slug ||
    ''
  ).trim();
  const publicPageReadyForGrowth = Boolean(
    publicSlugForGrowth &&
    setupPublicProfile?.public_profile_enabled === true &&
    setupPublicProfile.publicPageReachable &&
    setupBarbershopConfig?.allow_online_bookings !== false,
  );
  const nonCancelledBookings = appointments.filter(
    (appointment) => appointment.status !== 'cancelled',
  );
  const completedAppointmentCount = appointments.filter(
    (appointment) => appointment.status === 'completed',
  ).length;
  const clientsWithBookings = new Set(
    nonCancelledBookings
      .map((appointment) => appointment.client_id)
      .filter((clientId): clientId is string => Boolean(clientId)),
  );
  const clientsMissingEmailCount = clients.filter(
    (client) => clientsWithBookings.has(client.id) && !client.email?.trim(),
  ).length;
  const activeServicesCount = services.filter(
    (service) => service.is_active !== false,
  ).length;
  const activeProfessionalsCount = professionals.filter(
    (professional) => professional.active !== false,
  ).length;
  const now = new Date();
  const appointmentsThisMonthCount = nonCancelledBookings.filter(
    (appointment) => {
      const date = new Date(appointment.date_hour);
      return (
        Number.isFinite(date.getTime()) &&
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    },
  ).length;
  const publicProfileReachableForGrowth = Boolean(
    publicSlugForGrowth &&
    setupPublicProfile?.public_profile_enabled === true &&
    setupPublicProfile.publicPageReachable,
  );
  const growthRecommendations: GrowthRecommendation[] = (() => {
    if (
      loadingInitial ||
      loadingSetupData ||
      loadingGrowthKeys ||
      !hasLoadedDashboardData ||
      nextSetupStep
    ) {
      return [];
    }

    const suggestions: GrowthRecommendation[] = [];
    const isPaidPlan = plan === 'pro' || plan === 'enterprise';

    if (
      publicProfileReachableForGrowth &&
      setupBarbershopConfig?.allow_online_bookings === false
    ) {
      suggestions.push({
        key: 'online-booking',
        priority: 100,
        title: t('dashboard.growthOnlineBookingTitle'),
        description: t('dashboard.growthOnlineBookingDescription'),
        action: t('dashboard.growthOnlineBookingAction'),
        href: '/dashboard/settings#settings-rules',
        icon: CalendarCheck,
      });
    }

    if (
      isPaidPlan &&
      upcomingAppointments.length > 0 &&
      setupBarbershopConfig?.auto_reminders !== true
    ) {
      suggestions.push({
        key: 'reminders',
        priority: 95,
        title: t('dashboard.growthReminderTitle'),
        description: t('dashboard.growthReminderDescription', {
          count: upcomingAppointments.length,
        }),
        action: t('dashboard.growthReminderAction'),
        href: '/dashboard/settings#settings-rules',
        icon: BellRing,
      });
    }

    if (
      publicPageReadyForGrowth &&
      completedAppointmentCount > 0 &&
      clientsMissingEmailCount > 0
    ) {
      suggestions.push({
        key: 'customer-contacts',
        priority: 90,
        title: t('dashboard.growthReviewsTitle'),
        description: t('dashboard.growthReviewsDescription', {
          count: clientsMissingEmailCount,
        }),
        action: t('dashboard.growthReviewsAction'),
        href: '/dashboard/clientes',
        icon: Users,
      });
    }

    if (completedAppointmentCount >= 5 && activeServicesCount === 1) {
      suggestions.push({
        key: 'service-menu',
        priority: 70,
        title: t('dashboard.growthServicesTitle'),
        description: t('dashboard.growthServicesDescription', {
          count: completedAppointmentCount,
        }),
        action: t('dashboard.growthServicesAction'),
        href: '/dashboard/servicos',
        icon: Scissors,
      });
    }

    if (
      isPaidPlan &&
      completedAppointmentCount >= 10 &&
      setupBarbershopConfig?.auto_confirm_bookings !== true
    ) {
      suggestions.push({
        key: 'auto-confirm',
        priority: 65,
        title: t('dashboard.growthAutoConfirmTitle'),
        description: t('dashboard.growthAutoConfirmDescription', {
          count: completedAppointmentCount,
        }),
        action: t('dashboard.growthAutoConfirmAction'),
        href: '/dashboard/settings#settings-rules',
        icon: Zap,
      });
    }

    if (
      isPaidPlan &&
      publicPageReadyForGrowth &&
      setupBarbershopConfig?.is_public_in_directory === false &&
      nonCancelledBookings.length >= 5
    ) {
      suggestions.push({
        key: 'marketplace',
        priority: 55,
        title: t('dashboard.growthMarketplaceTitle'),
        description: t('dashboard.growthMarketplaceDescription'),
        action: t('dashboard.growthMarketplaceAction'),
        href: '/dashboard/settings/public-profile',
        icon: MapPin,
      });
    }

    if (
      publicPageReadyForGrowth &&
      nonCancelledBookings.length > 0 &&
      nonCancelledBookings.length <= 10
    ) {
      suggestions.push({
        key: 'share-page',
        priority: 45,
        title: t('dashboard.growthShareTitle'),
        description: t('dashboard.growthShareDescription'),
        action: t('dashboard.growthShareAction'),
        href: `/barbershops/${encodeURIComponent(publicSlugForGrowth)}`,
        icon: Globe,
        isShare: true,
      });
    }

    if (appointmentsThisMonthCount >= 20 && activeProfessionalsCount <= 1) {
      suggestions.push({
        key: 'team-capacity',
        priority: 35,
        title: t('dashboard.growthTeamTitle'),
        description: t('dashboard.growthTeamDescription', {
          count: appointmentsThisMonthCount,
        }),
        action: t('dashboard.growthTeamAction'),
        href: '/dashboard/equipa',
        icon: TrendingUp,
      });
    }

    return suggestions
      .filter((suggestion) => !completedGrowthKeys.includes(suggestion.key))
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4);
  })();

  const handleCompleteGrowthRecommendation = useCallback(
    async (key: GrowthRecommendationKey) => {
      if (!barbershopId || savingGrowthKey) return;
      setSavingGrowthKey(key);
      try {
        const response = await fetch('/api/dashboard/growth-recommendations', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key }),
        });
        if (!response.ok) throw new Error('GROWTH_RECOMMENDATION_SAVE_FAILED');
        setCompletedGrowthKeys((current) =>
          current.includes(key) ? current : [...current, key],
        );
        toast.success(t('dashboard.growthCompleteSuccess'));
      } catch {
        toast.error(t('dashboard.growthCompleteFailed'));
      } finally {
        setSavingGrowthKey(null);
      }
    },
    [barbershopId, savingGrowthKey, t],
  );

  const handleCopyPublicPageLink = useCallback(async () => {
    if (!publicSlugForGrowth) return;
    const publicUrl = new URL(
      `/barbershops/${encodeURIComponent(publicSlugForGrowth)}`,
      window.location.origin,
    ).toString();
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error('CLIPBOARD_UNAVAILABLE');
      await navigator.clipboard.writeText(publicUrl);
      toast.success(t('dashboard.growthShareCopied'));
    } catch {
      toast.error(t('dashboard.growthShareCopyFailed'));
    }
  }, [publicSlugForGrowth, t]);

  const iconVariants = {
    emerald: 'bg-emerald-500/20 text-emerald-400',
    blue: 'bg-blue-500/20 text-blue-400',
    amber: 'bg-amber-500/20 text-amber-400',
    purple: 'bg-purple-500/20 text-purple-400',
    default: 'bg-white/5 text-zinc-300',
  } as const;
  const cardHoverVariants = {
    emerald: 'hover:border-emerald-500/40 hover:bg-emerald-500/10',
    blue: 'hover:border-blue-500/40 hover:bg-blue-500/10',
    amber: 'hover:border-amber-500/40 hover:bg-amber-500/10',
    purple: 'hover:border-purple-500/40 hover:bg-purple-500/10',
    default: 'hover:border-zinc-500/40 hover:bg-zinc-500/10',
  } as const;
  const quickActionCatalog = [
    {
      id: 'new-booking',
      href: '/dashboard/agenda',
      label: t('dashboard.newBooking'),
      icon: CalendarPlus,
    },
    {
      id: 'clients',
      href: '/dashboard/clientes',
      label: t('dashboard.clients'),
      icon: Users,
    },
    {
      id: 'services',
      href: '/dashboard/servicos',
      label: t('dashboard.services'),
      icon: Scissors,
    },
    {
      id: 'team',
      href: '/dashboard/equipa',
      label: t('dashboard.team'),
      icon: Briefcase,
    },
    {
      id: 'analytics',
      href: '/dashboard/analytics',
      label: t('dashboard.stats'),
      icon: Clock,
    },
    {
      id: 'loyalty',
      href: '/dashboard/loyalty',
      label: t('dashboard.loyalty'),
      icon: Gift,
    },
    {
      id: 'qr-code',
      href: '/dashboard/qr-code',
      label: t('dashboard.qrCode'),
      icon: QrCode,
    },
    {
      id: 'automations',
      href: '/dashboard/automations',
      label: t('dashboard.automations'),
      icon: Zap,
    },
    {
      id: 'sales',
      href: '/dashboard/pos',
      label: t('dashboard.sales'),
      icon: ShoppingBag,
    },
    {
      id: 'website',
      href: '/dashboard/website',
      label: t('dashboard.website'),
      icon: Globe,
    },
    {
      id: 'support',
      href: '/dashboard/suporte',
      label: t('dashboard.support'),
      icon: Headset,
    },
  ];
  const quickActions = customization.config.shortcuts
    .map((id) => quickActionCatalog.find((action) => action.id === id))
    .filter((action): action is (typeof quickActionCatalog)[number] =>
      Boolean(action),
    );

  if (
    isLoadingBarbershop ||
    (barbershopId && dashboardDataBarbershopId !== barbershopId) ||
    (!barbershopId && dashboardDataBarbershopId !== null)
  ) {
    return <DashboardHomeSkeleton />;
  }

  return (
    <TooltipProvider>
      <div
        className="relative min-h-screen w-full min-w-0 overflow-x-clip pb-5 pt-16 text-foreground"
        style={
          {
            '--dashboard-accent': customization.config.accentColor,
          } as React.CSSProperties
        }
      >
        {barbershopId ? (
          <DashboardClosingReports barbershopId={barbershopId} />
        ) : null}
        <div className="relative mx-auto w-full min-w-0 px-3 pb-5 pt-4 sm:px-5 sm:pt-8 md:px-8 md:pb-12">
          <section
            className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
            aria-labelledby="dashboard-greeting"
          >
            <div>
              <h1
                id="dashboard-greeting"
                className="mt-1 font-heading text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl"
              >
                {new Date().getHours() < 12
                  ? t('dashboard.goodMorning')
                  : new Date().getHours() < 20
                    ? t('dashboard.goodAfternoon')
                    : t('dashboard.goodEvening')}
                {userName ? `, ${userName}` : ''} 👋
              </h1>
              <p className="mt-1 text-sm capitalize text-zinc-400">
                {new Date().toLocaleDateString(
                  locale === 'en' ? 'en-GB' : 'pt-PT',
                  {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  },
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard/billing"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#191919] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-[#222222] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dashboard-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]"
              >
                <Crown
                  className="size-4"
                  style={{ color: 'var(--dashboard-accent)' }}
                  aria-hidden="true"
                />
                {t('dashboard.currentPlan')} {PLAN_NAMES[plan]}
                <ChevronRight
                  className="size-4 text-zinc-500"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </section>
          <ChangelogDiscovery />

          {dashboardLoadError && (
            <section
              role="alert"
              className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100">
                  {t('dashboard.updateError')}
                </p>
                {hasLoadedDashboardData && (
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    {locale === 'en'
                      ? 'The last successfully loaded dashboard data is still shown.'
                      : 'Os últimos dados carregados com sucesso continuam visíveis.'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void fetchInitialData()}
                disabled={loadingInitial}
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('common.retry')}
              </button>
            </section>
          )}

          {!loadingInitial &&
            !loadingSetupData &&
            hasLoadedDashboardData &&
            nextSetupStep &&
            !setupDismissed && (
              <section
                className="mb-6 overflow-hidden rounded-2xl border border-emerald-500/20 bg-[#191919] p-5 sm:p-6"
                aria-labelledby="setup-title"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
                      <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/15">
                        {setupCompleted + 1}
                      </span>
                      {t('dashboard.setupTitle')}
                    </div>
                    <h2
                      id="setup-title"
                      className="mt-3 text-xl font-semibold tracking-tight text-zinc-50"
                    >
                      {t('dashboard.setupSubtitle')}
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
                      {t('dashboard.setupProgress', {
                        completed: setupCompleted,
                        total: setupSteps.length,
                      })}
                      {t('dashboard.setupNextStep')}
                    </p>
                    <div
                      className="mt-4 h-1.5 max-w-md overflow-hidden rounded-full bg-white/10"
                      role="progressbar"
                      aria-valuenow={setupCompleted}
                      aria-valuemin={0}
                      aria-valuemax={setupSteps.length}
                      aria-label={t('dashboard.setupProgress', {
                        completed: setupCompleted,
                        total: setupSteps.length,
                      })}
                    >
                      <div
                        ref={setupProgressRef}
                        className="h-full w-0 rounded-full bg-emerald-400"
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                    <Link
                      href={nextSetupStep.href}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-50 px-5 py-3 text-sm font-semibold text-zinc-950 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {nextSetupStep.label}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (!barbershopId) return;
                        window.localStorage.setItem(
                          `silentra:dashboard-setup-dismissed:${barbershopId}`,
                          'true',
                        );
                        setSetupDismissed(true);
                        toast.success(t('dashboard.setupDismissSuccess'));
                      }}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      {t('dashboard.setupDismissAction')}
                    </button>
                  </div>
                </div>
              </section>
            )}

          {plan === 'enterprise' && (
            <section
              className="mb-6 flex flex-col gap-4 rounded-2xl border border-emerald-400/20 bg-gradient-to-r from-emerald-400/[0.08] via-white/[0.025] to-transparent p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              aria-labelledby="enterprise-onboarding-recommendation"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-300/20 bg-emerald-300/10 text-emerald-200">
                  <MapPin className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                    {t('dashboard.enterpriseSetupEyebrow')}
                  </p>
                  <h2
                    id="enterprise-onboarding-recommendation"
                    className="mt-1 text-base font-semibold text-zinc-100"
                  >
                    {enterpriseOnboardingComplete
                      ? t('dashboard.enterpriseSetupCompleteTitle')
                      : t('dashboard.enterpriseSetupTitle')}
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                    {enterpriseOnboardingComplete
                      ? t('dashboard.enterpriseSetupCompleteDescription')
                      : t('dashboard.enterpriseSetupDescription')}
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard/enterprise/onboarding"
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-300/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                {enterpriseOnboardingComplete
                  ? t('dashboard.enterpriseSetupManage')
                  : t('dashboard.enterpriseSetupAction')}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </section>
          )}

          {growthRecommendations.length > 0 && (
            <section
              className="mb-6 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5"
              aria-labelledby="growth-recommendations-title"
            >
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                    {t('dashboard.growthEyebrow')}
                  </p>
                  <h2
                    id="growth-recommendations-title"
                    className="mt-1 text-base font-semibold tracking-tight text-zinc-100 sm:text-lg"
                  >
                    {t('dashboard.growthPanelTitle')}
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400 sm:text-sm">
                    {t('dashboard.growthPanelDescription', {
                      count: growthRecommendations.length,
                    })}
                  </p>
                </div>
                <span className="text-xs font-medium text-zinc-500">
                  {growthRecommendations.length}{' '}
                  {t('dashboard.growthOpportunities')}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {growthRecommendations.map((recommendation) => {
                  const Icon = recommendation.icon;
                  const isSaving = savingGrowthKey === recommendation.key;
                  return (
                    <article
                      key={recommendation.key}
                      className="flex min-w-0 flex-col justify-between rounded-xl border border-white/[0.08] bg-black/10 p-4 transition-colors hover:border-white/15"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold leading-5 text-zinc-100">
                            {recommendation.title}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-zinc-400">
                            {recommendation.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        {recommendation.isShare ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopyPublicPageLink()}
                              className="inline-flex min-h-9 items-center justify-center rounded-lg bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                              {recommendation.action}
                            </button>
                            <Link
                              href={recommendation.href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                              {t('dashboard.growthShareOpen')}
                            </Link>
                          </div>
                        ) : (
                          <Link
                            href={recommendation.href}
                            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            {recommendation.action}
                            <ArrowRight className="size-4" aria-hidden="true" />
                          </Link>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleCompleteGrowthRecommendation(
                              recommendation.key,
                            )
                          }
                          disabled={isSaving || savingGrowthKey !== null}
                          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={t('dashboard.growthCompleteAction')}
                        >
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          {isSaving
                            ? t('dashboard.growthCompleting')
                            : t('dashboard.growthCompleteAction')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {customization.config.sections.quickActions && (
            <section aria-label={t('dashboard.quickActions')} className="pb-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-heading text-sm font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  {t('dashboard.whatToDo')}
                </h2>
                <Link
                  href="/dashboard/agenda"
                  className="text-xs font-medium text-zinc-500 transition hover:text-zinc-200"
                >
                  {t('dashboard.openAgenda')} <span aria-hidden="true">→</span>
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 md:gap-4">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  const cardContent = (
                    <>
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-full border',
                          iconVariants.default,
                        )}
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--dashboard-accent) 18%, transparent)',
                          color: 'var(--dashboard-accent)',
                          borderColor:
                            'color-mix(in srgb, var(--dashboard-accent) 34%, transparent)',
                        }}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-heading text-sm font-semibold tracking-tight text-zinc-50">
                        {action.label}
                      </span>
                    </>
                  );
                  const className =
                    'group flex min-h-12 items-center gap-3 rounded-xl border border-white/10 bg-[#191919] p-3 text-left transition-colors duration-150 hover:border-white/20 hover:bg-[#222222] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010] motion-reduce:transition-none md:p-4';
                  return action.id === 'new-booking' ? (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new Event('silentra:open-create-booking'),
                        )
                      }
                      className={className}
                    >
                      {cardContent}
                    </button>
                  ) : (
                    <Link
                      key={action.id}
                      href={action.href}
                      className={className}
                    >
                      {cardContent}
                    </Link>
                  );
                })}
              </div>{' '}
            </section>
          )}

          {customization.config.sections.nextAppointment &&
            nextAppointment &&
            !loadingInitial &&
            hasLoadedAppointments && (
              <section
                className="mb-5 rounded-2xl border border-white/10 bg-[#191919] p-4 shadow-sm sm:p-5"
                aria-labelledby="next-appointment-title"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                      <span className="text-sm font-bold">
                        {new Date(nextAppointment.date_hour).toLocaleTimeString(
                          locale === 'en' ? 'en-GB' : 'pt-PT',
                          { hour: '2-digit', minute: '2-digit' },
                        )}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-[0.18em] text-zinc-500">
                        {t('dashboard.nextAppointment')}
                      </p>
                      <h2
                        id="next-appointment-title"
                        className="mt-1 truncate text-base font-semibold text-zinc-50"
                      >
                        {nextAppointment.users?.name_complete ||
                          nextAppointment.manual_name ||
                          t('dashboard.client')}
                      </h2>
                      <p className="mt-1 truncate text-sm text-zinc-400">
                        {(nextAppointment.appointment_service_items?.length
                          ? nextAppointment.appointment_service_items
                              .slice()
                              .sort((a, b) => a.position - b.position)
                              .map((item) => item.service_name)
                              .join(' + ')
                          : nextAppointment.services?.name) ||
                          t('dashboard.service')}{' '}
                        ·{' '}
                        {nextAppointment.professionals?.name ||
                          t('dashboard.noBarberAssigned')}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/dashboard/agenda"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/10"
                  >
                    {t('dashboard.viewAgenda')}{' '}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            )}

          {customization.config.sections.metrics &&
            visibleMetrics.length > 0 &&
            (loadingInitial || hasLoadedDashboardData) && (
              <section className="pt-1" aria-labelledby="business-overview">
                <div className="mb-3 flex items-center justify-between">
                  <h2
                    id="business-overview"
                    className="font-heading text-sm font-semibold uppercase tracking-[0.18em] text-zinc-400"
                  >
                    {t('dashboard.businessSummary')}
                  </h2>
                  {!loadingInitial && hasLoadedDashboardData && (
                    <span className="text-xs text-zinc-500">
                      {services.length} {t('dashboard.services')} ·{' '}
                      {professionals.length} {t('dashboard.professionals')}
                    </span>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {loadingInitial
                    ? [...Array(visibleMetrics.length)].map((_, i) => (
                        <Card
                          key={i}
                          className="border border-white/10 bg-white/[0.04]"
                        >
                          <CardHeader className="flex flex-row items-center justify-between p-4 space-y-0">
                            <div className="space-y-2">
                              <Skeleton className="h-3 w-24 bg-white/10" />
                              <Skeleton className="h-7 w-16 bg-white/10" />
                            </div>
                            <Skeleton className="size-10 rounded-full bg-white/10" />
                          </CardHeader>
                        </Card>
                      ))
                    : visibleMetrics.map((metric) => (
                        <Link
                          key={metric.key}
                          href="/dashboard/analytics"
                          className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        >
                          <Card
                            className={cn(
                              'glassmorphism cursor-pointer border border-white/10 bg-white/[0.04] transition-all duration-200',
                              cardHoverVariants[metric.variant],
                            )}
                          >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4">
                              <div className="min-w-0 space-y-1">
                                <CardDescription className="truncate text-xs font-medium text-zinc-400">
                                  {metric.label}
                                </CardDescription>
                                <CardTitle className="truncate text-3xl font-bold tracking-tight tabular-nums text-zinc-50">
                                  {metric.value}
                                </CardTitle>
                              </div>
                              <span
                                className={cn(
                                  'flex size-10 shrink-0 items-center justify-center rounded-full',
                                  iconVariants.default,
                                )}
                                style={{
                                  backgroundColor:
                                    'color-mix(in srgb, var(--dashboard-accent) 18%, transparent)',
                                  color: 'var(--dashboard-accent)',
                                }}
                              >
                                <metric.icon
                                  className="relative -translate-y-px size-5"
                                  aria-hidden="true"
                                />
                              </span>
                            </CardHeader>
                          </Card>
                        </Link>
                      ))}
                </div>
              </section>
            )}

          {(customization.config.sections.activityChart ||
            customization.config.sections.upcomingAppointments) && (
            <section className="grid gap-3 pt-5 md:gap-4 lg:grid-cols-[1fr_360px]">
              {customization.config.sections.activityChart && (
                <Card className="border border-white/10 bg-[#191919] shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-lg font-medium text-zinc-100">
                          {t('dashboard.weeklyActivity')}
                        </CardTitle>
                      </div>
                      <Link
                        href="/dashboard/analytics"
                        className="text-xs font-medium text-zinc-500 hover:text-zinc-200"
                      >
                        {t('dashboard.viewAnalytics')}
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent className="h-[310px] min-w-0 w-full pt-4">
                    {!loadingInitial && !hasLoadedAppointments ? (
                      <div
                        className="flex h-full min-h-[240px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 text-center text-sm text-zinc-400"
                        role="alert"
                      >
                        {locale === 'en'
                          ? 'Appointment data could not be confirmed.'
                          : 'Não foi possível confirmar os dados das marcações.'}
                      </div>
                    ) : !loadingInitial && !hasChartActivity ? (
                      <div className="flex h-full min-h-[240px] min-w-0 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 text-center">
                        <CalendarDays
                          className="size-6 text-zinc-500"
                          aria-hidden="true"
                        />
                        <p className="mt-3 text-sm font-medium text-zinc-200">
                          {t('dashboard.noBookingsToChart')}
                        </p>
                        <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
                          {locale === 'en'
                            ? 'Bookings and completed service revenue will appear here when the barbershop has appointments.'
                            : 'As marcações e a receita dos serviços concluídos aparecerão aqui quando existirem marcações.'}
                        </p>
                      </div>
                    ) : (
                      <div
                        className="flex h-full min-h-[250px] min-w-0 flex-col"
                        role="group"
                        aria-label={
                          locale === 'en'
                            ? 'Weekly booking activity by weekday. Detailed daily values follow the chart.'
                            : 'Atividade semanal de marcações por dia da semana. Os valores diários detalhados seguem o gráfico.'
                        }
                      >
                        <div
                          className="relative flex min-h-0 flex-1 gap-3"
                          aria-hidden="true"
                        >
                          <div
                            aria-hidden="true"
                            className="flex w-8 shrink-0 flex-col justify-between pb-8 text-right text-[10px] tabular-nums text-zinc-500"
                          >
                            {bookingAxisTicks.map((tick, index) => (
                              <span key={index}>
                                {index > 0 &&
                                tick === bookingAxisTicks[index - 1]
                                  ? ''
                                  : tick}
                              </span>
                            ))}
                          </div>
                          <div className="relative min-w-0 flex-1">
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                            >
                              {[0, 1, 2, 3].map((line) => (
                                <div
                                  key={line}
                                  className="border-t border-dashed border-white/[0.08]"
                                />
                              ))}
                            </div>
                            <div className="relative grid h-full min-w-0 grid-cols-7 gap-1 sm:gap-3">
                              {dynamicChartData.map((point) => {
                                const barHeight =
                                  point.bookings > 0
                                    ? Math.max(
                                        6,
                                        (point.bookings / maxBookings) * 100,
                                      )
                                    : 2;
                                const revenueLabel = point.revenue
                                  .toFixed(2)
                                  .replace('.', locale === 'en' ? '.' : ',');
                                return (
                                  <div
                                    key={point.day}
                                    className="flex min-w-0 flex-col items-center justify-end gap-2"
                                  >
                                    <div className="flex h-full w-full flex-col items-center justify-end gap-1.5">
                                      <span className="text-[10px] font-medium tabular-nums text-zinc-300">
                                        {point.bookings}
                                      </span>
                                      <div
                                        title={
                                          locale === 'en'
                                            ? `${point.day}: ${point.bookings} bookings · ${revenueLabel} € completed revenue`
                                            : `${point.day}: ${point.bookings} marcações · ${revenueLabel} € de faturação concluída`
                                        }
                                        aria-label={
                                          locale === 'en'
                                            ? `${point.day}: ${point.bookings} bookings, ${revenueLabel} euros completed revenue`
                                            : `${point.day}: ${point.bookings} marcações, ${revenueLabel} euros de faturação concluída`
                                        }
                                        className="w-full max-w-10 rounded-t-md transition-[height,filter] hover:brightness-125"
                                        style={{
                                          backgroundColor:
                                            'var(--dashboard-accent)',
                                          boxShadow:
                                            '0 0 18px color-mix(in srgb, var(--dashboard-accent) 20%, transparent)',
                                          height: `${barHeight}%`,
                                          minHeight:
                                            point.bookings > 0 ? '8px' : '2px',
                                        }}
                                      />
                                    </div>
                                    <span className="w-full truncate text-center text-[10px] text-zinc-400 sm:text-xs">
                                      {point.day}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                        <ul className="sr-only">
                          {dynamicChartData.map((point) => (
                            <li key={point.day}>
                              {locale === 'en'
                                ? `${point.day}: ${point.bookings} bookings, ${point.revenue.toFixed(2)} euros completed revenue.`
                                : `${point.day}: ${point.bookings} marcações, ${point.revenue.toFixed(2).replace('.', ',')} euros de faturação concluída.`}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {customization.config.sections.upcomingAppointments && (
                <Card className="border border-white/10 bg-[#191919] shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-lg font-medium text-zinc-100">
                      <CalendarDays
                        className="size-4 text-emerald-400"
                        aria-hidden="true"
                      />
                      {t('dashboard.upcomingAppointments')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-2">
                    {loadingInitial ? (
                      <div className="space-y-3">
                        {[...Array(3)].map((_, i) => (
                          <Skeleton
                            key={i}
                            className="h-16 w-full bg-white/10"
                          />
                        ))}
                      </div>
                    ) : !hasLoadedAppointments ? (
                      <div
                        className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-zinc-400"
                        role="alert"
                      >
                        {locale === 'en'
                          ? 'Appointment data could not be confirmed.'
                          : 'Não foi possível confirmar os dados das marcações.'}
                      </div>
                    ) : upcomingAppointments.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center">
                        <CheckCircle2
                          className="mx-auto size-6 text-zinc-600"
                          aria-hidden="true"
                        />
                        <p className="mt-3 text-sm font-medium text-zinc-300">
                          {t('dashboard.allQuiet')}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {t('dashboard.upcomingAppointmentsEmpty')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {upcomingAppointments.map((appointment) => {
                          const clientNotes =
                            appointment.users?.style_notes?.trim();

                          return (
                            <Link
                              key={appointment.id}
                              href="/dashboard/agenda"
                              className="group flex min-w-0 items-start gap-3 rounded-xl border border-white/10 bg-[#191919] p-3 transition-colors hover:border-white/20 hover:bg-[#222222] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]"
                            >
                              <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.035]">
                                <span className="text-xs font-semibold text-zinc-200">
                                  {new Date(
                                    appointment.date_hour,
                                  ).toLocaleTimeString(
                                    locale === 'en' ? 'en-GB' : 'pt-PT',
                                    { hour: '2-digit', minute: '2-digit' },
                                  )}
                                </span>
                                <span className="text-[10px] text-zinc-500">
                                  {new Date(
                                    appointment.date_hour,
                                  ).toLocaleDateString(
                                    locale === 'en' ? 'en-GB' : 'pt-PT',
                                    { day: '2-digit', month: '2-digit' },
                                  )}
                                </span>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-200">
                                    {appointment.users?.name_complete ||
                                      appointment.manual_name ||
                                      t('dashboard.client')}
                                  </p>
                                  <StatusBadge status={appointment.status} />
                                </div>
                                <p className="mt-1 truncate text-xs text-zinc-400">
                                  {appointment.services?.name ||
                                    t('dashboard.service')}
                                </p>
                                <p className="mt-1 truncate text-xs text-zinc-500">
                                  {t(
                                    'dashboard.upcomingAppointmentProfessional',
                                  )}
                                  :{' '}
                                  {appointment.professionals?.name ||
                                    t('dashboard.noBarberAssigned')}
                                </p>
                                {clientNotes ? (
                                  <div className="mt-2 rounded-xl border border-white/8 bg-white/[0.025] px-3 py-2">
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                                      {t('dashboard.upcomingAppointmentNotes')}
                                    </p>
                                    <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-xs leading-5 text-zinc-300">
                                      {clientNotes}
                                    </p>
                                  </div>
                                ) : null}
                              </div>
                              <ChevronRight className="mt-3 size-4 shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </section>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
