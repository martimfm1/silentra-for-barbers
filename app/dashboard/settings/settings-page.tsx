'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BellRing,
  Building2,
  CalendarCheck,
  Camera,
  ChevronDown,
  Clock3,
  CreditCard,
  Check,
  Globe2,
  ImageIcon,
  LogOut,
  MapPin,
  Palette,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { cn } from '@/lib/utils';
import {
  DEFAULT_BARBERSHOP_AVATAR,
  DEFAULT_BARBERSHOP_BANNER,
} from '@/lib/barbershops/default-media';
import { processAndUploadImage } from '@/lib/utils/upload-image';
import { barbershopService } from '@/app/dashboard/_services/barbershop.service';
import { authService } from '@/app/dashboard/_services/auth.service';
import {
  AddressAutocomplete,
  type AddressSuggestion,
} from '@/components/location/address-autocomplete';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import { SettingsPushNotificationsPanel } from '@/components/dashboard/settings-push-notifications-panel';
import { ChangelogDashboardPreference } from '@/app/dashboard/settings/changelog-dashboard-preference';
import { MobileNavigationSettings } from '@/app/dashboard/settings/mobile-navigation-settings';
import { SettingsSearch } from '@/app/dashboard/settings/settings-search';
import { SettingsToggleRow } from '@/app/dashboard/settings/_components/settings-primitives';
import { SettingsRouteSkeleton } from '@/app/dashboard/settings/_components/settings-route-skeleton';
import { AccountSecuritySettings } from '@/components/account/account-security-settings';
import { HCaptchaWidget } from '@/components/auth/hcaptcha-widget';
import {
  AgendaViewSettings,
  readAgendaViewPreference,
  saveAgendaViewPreference,
  readCalendarDetailMode,
  saveCalendarDetailMode,
  type AgendaViewPreference,
  type CalendarDetailMode,
} from '@/app/dashboard/settings/agenda-view-settings';
import {
  PublicProfileSettingsCard,
  type PublicProfileSettingsDraft,
} from '@/app/dashboard/settings/public-profile/public-profile-settings-card';
import { WeeklyScheduleSettings } from '@/components/dashboard/weekly-schedule-settings';
import { EnterpriseLandingPageSettingsCard } from '@/app/dashboard/settings/enterprise-landing-page-settings-card';
import type { EnterpriseLandingPageConfig } from '@/lib/barbershops/enterprise-landing-page-config';
import type {
  DashboardCustomizationConfig,
  DashboardCustomizationPreset,
} from '@/app/dashboard/_components/DashboardCustomization';
import {
  DashboardCustomizationDialog,
  useDashboardCustomization,
} from '@/app/dashboard/_components/DashboardCustomization';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
const INPUT_CLASS =
  'box-border block min-h-11 w-full min-w-0 max-w-full rounded-xl border-white/10 bg-[#191919] text-sm focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]';
const CARD_CLASS = 'border-0 bg-transparent p-0 text-zinc-50 shadow-none';

type Config = {
  name: string;
  phone: string;
  address: string;
  opening_time: string;
  closing_time: string;
  lunch_start: string;
  lunch_end: string;
  closed_days: string;
  minimum_booking_notice_minutes: number;
  time_limit_cancellation_hours: number;
  customer_reschedule_limit: number;
  require_birth_date: boolean;
  allow_online_bookings: boolean;
  is_public_in_directory: boolean;
  auto_reminders: boolean;
  auto_reminders_two_hours: boolean;
  auto_confirm_bookings: boolean;
  auto_confirm_manual_bookings: boolean;
  auto_complete_bookings: boolean;
  default_language: 'pt' | 'en';
  mbway_enabled: boolean;
  mbway_phone: string;
  periodic_reports_daily_enabled: boolean;
  periodic_reports_weekly_enabled: boolean;
  periodic_reports_monthly_enabled: boolean;
};

const normalize = (v: Partial<Config>): Config => ({
  name: v.name ?? '',
  phone: v.phone ?? '',
  address: v.address ?? '',
  opening_time: v.opening_time ?? '09:00',
  closing_time: v.closing_time ?? '19:00',
  lunch_start: v.lunch_start ?? '',
  lunch_end: v.lunch_end ?? '',
  closed_days: v.closed_days ?? 'None',
  minimum_booking_notice_minutes: Math.max(
    0,
    Math.min(43200, Math.round(Number(v.minimum_booking_notice_minutes ?? 0))),
  ),
  time_limit_cancellation_hours: Math.max(
    0,
    Math.min(720, Math.round(Number(v.time_limit_cancellation_hours ?? 24))),
  ),
  customer_reschedule_limit: Math.max(
    0,
    Math.min(10, Math.round(Number(v.customer_reschedule_limit ?? 0))),
  ),
  require_birth_date: v.require_birth_date !== false,
  allow_online_bookings: v.allow_online_bookings ?? true,
  is_public_in_directory: v.is_public_in_directory ?? true,
  auto_reminders: v.auto_reminders === true,
  auto_reminders_two_hours: v.auto_reminders_two_hours === true,
  auto_confirm_bookings: v.auto_confirm_bookings === true,
  auto_confirm_manual_bookings: v.auto_confirm_manual_bookings !== false,
  auto_complete_bookings: v.auto_complete_bookings === true,
  default_language: v.default_language === 'en' ? 'en' : 'pt',
  mbway_enabled: v.mbway_enabled === true,
  mbway_phone: v.mbway_phone ?? '',
  periodic_reports_daily_enabled: v.periodic_reports_daily_enabled !== false,
  periodic_reports_weekly_enabled: v.periodic_reports_weekly_enabled !== false,
  periodic_reports_monthly_enabled:
    v.periodic_reports_monthly_enabled !== false,
});

export default function SettingsPageOrganized() {
  const router = useRouter();
  const { t, setLocale, locale } = useLanguage();
  const { barbershopId } = useBarbershop();
  const customization = useDashboardCustomization();
  const [dashboardConfig, setDashboardConfig] =
    useState<DashboardCustomizationConfig>(customization.config);
  const [initialDashboardConfig, setInitialDashboardConfig] =
    useState<DashboardCustomizationConfig | null>(null);
  const [customizationName, setCustomizationName] =
    useState('A minha dashboard');
  const [initialCustomizationName, setInitialCustomizationName] = useState<
    string | null
  >(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [initialSelectedPresetId, setInitialSelectedPresetId] = useState<
    string | null
  >(null);
  const [isNewDashboardPreset, setIsNewDashboardPreset] = useState(false);
  const [agendaView, setAgendaView] = useState<AgendaViewPreference>('lines');
  const [initialAgendaView, setInitialAgendaView] =
    useState<AgendaViewPreference>('lines');
  const [calendarDetailMode, setCalendarDetailMode] =
    useState<CalendarDetailMode>('complete');
  const [initialCalendarDetailMode, setInitialCalendarDetailMode] =
    useState<CalendarDetailMode>('complete');
  const [publicProfileDraft, setPublicProfileDraft] =
    useState<PublicProfileSettingsDraft | null>(null);
  const [publicProfileDirty, setPublicProfileDirty] = useState(false);
  const [publicProfileSaveVersion, setPublicProfileSaveVersion] = useState(0);
  const [enterpriseLandingDraft, setEnterpriseLandingDraft] =
    useState<EnterpriseLandingPageConfig | null>(null);
  const [enterpriseLandingDirty, setEnterpriseLandingDirty] = useState(false);
  const [enterpriseLandingSaveVersion, setEnterpriseLandingSaveVersion] =
    useState(0);
  const { hasFeature, loading: planLoading, plan } = useFeatureAccess();
  const canDirectory = hasFeature('directory_visibility');
  const canManualMbway = hasFeature('manual_mbway_prepayment');
  const automationAllowed = plan === 'pro' || plan === 'enterprise';
  const [activeSettingsSection, setActiveSettingsSection] = useState(
    'settings-business-category',
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteCaptchaToken, setDeleteCaptchaToken] = useState<string | null>(
    null,
  );
  const [deleteCaptchaResetKey, setDeleteCaptchaResetKey] = useState(0);
  const [deleteCode, setDeleteCode] = useState('');
  const [deleteCodeSent, setDeleteCodeSent] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [config, setConfig] = useState<Config>(normalize({}));
  const [noticeUnit, setNoticeUnit] = useState<'minutes' | 'hours'>('minutes');
  const [noticeInput, setNoticeInput] = useState('0');
  const [initial, setInitial] = useState<Config | null>(null);
  const loadedBarbershopIdRef = useRef<string | null>(null);
  const loadingBarbershopIdRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef(0);
  const [suggestion, setSuggestion] = useState<AddressSuggestion | null>(null);
  const [avatarTick, setAvatarTick] = useState(0);
  const [bannerTick, setBannerTick] = useState(0);
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [bannerPreviewError, setBannerPreviewError] = useState(false);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const [pendingBanner, setPendingBanner] = useState<File | null>(null);
  const [avatarDraftUrl, setAvatarDraftUrl] = useState<string | null>(null);
  const [bannerDraftUrl, setBannerDraftUrl] = useState<string | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const load = useCallback(
    async (force = false) => {
      if (!barbershopId) return;
      if (
        !force &&
        (loadedBarbershopIdRef.current === barbershopId ||
          loadingBarbershopIdRef.current === barbershopId)
      ) {
        return;
      }

      const isInitialLoad = loadedBarbershopIdRef.current !== barbershopId;
      const requestId = ++loadRequestIdRef.current;
      loadingBarbershopIdRef.current = barbershopId;
      if (isInitialLoad) setLoading(true);
      setLoadError(null);

      try {
        const c = await barbershopService.getConfig(barbershopId);
        if (requestId !== loadRequestIdRef.current) return;
        if (c.error || !c.data) {
          throw c.error ?? new Error(t('settingsPage.loadFailed'));
        }

        const nextConfig = normalize(c.data);
        loadedBarbershopIdRef.current = barbershopId;
        setConfig(nextConfig);
        setInitial(nextConfig);

        const noticeMinutes = nextConfig.minimum_booking_notice_minutes;
        if (noticeMinutes === 0) {
          setNoticeInput('0');
          setNoticeUnit('minutes');
        } else if (noticeMinutes <= 60) {
          setNoticeInput(String(noticeMinutes));
          setNoticeUnit('minutes');
        } else if (noticeMinutes % 60 === 0 && noticeMinutes / 60 <= 60) {
          setNoticeInput(String(noticeMinutes / 60));
          setNoticeUnit('hours');
        } else {
          setNoticeInput('legacy');
          setNoticeUnit('minutes');
        }
      } catch (error) {
        if (requestId !== loadRequestIdRef.current) return;
        console.error('[Settings Config Load Error]:', error);
        setLoadError(t('settingsPage.loadFailed'));
        toast.error(t('settingsPage.loadFailed'));
      } finally {
        if (requestId === loadRequestIdRef.current) {
          loadingBarbershopIdRef.current = null;
          if (isInitialLoad) setLoading(false);
        }
      }
    },
    [barbershopId, t],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    return () => {
      if (avatarDraftUrl) URL.revokeObjectURL(avatarDraftUrl);
    };
  }, [avatarDraftUrl]);
  useEffect(() => {
    return () => {
      if (bannerDraftUrl) URL.revokeObjectURL(bannerDraftUrl);
    };
  }, [bannerDraftUrl]);
  useEffect(() => {
    const storedView = readAgendaViewPreference();
    setAgendaView(storedView);
    setInitialAgendaView(storedView);
    const storedDetailMode = readCalendarDetailMode();
    setCalendarDetailMode(storedDetailMode);
    setInitialCalendarDetailMode(storedDetailMode);
  }, []);
  useEffect(() => {
    if (customization.loading || initialDashboardConfig !== null) return;
    const nextConfig = customization.config;
    const nextName =
      customization.activePreset?.name ??
      (locale === 'en' ? 'My dashboard' : 'A minha dashboard');
    setDashboardConfig(nextConfig);
    setInitialDashboardConfig(nextConfig);
    setCustomizationName(nextName);
    setInitialCustomizationName(nextName);
    setSelectedPresetId(customization.activeId);
    setInitialSelectedPresetId(customization.activeId);
  }, [
    customization.loading,
    customization.config,
    customization.activePreset,
    customization.activeId,
    initialDashboardConfig,
    locale,
  ]);
  useEffect(() => {
    const targetId = window.location.hash.slice(1);
    if (!targetId) return;
    const target = document.getElementById(targetId);
    const category = target?.closest(
      'details[data-settings-category]',
    ) as HTMLDetailsElement | null;
    if (category?.id) setActiveSettingsSection(category.id);
    const accordion = target?.closest(
      'details[data-settings-category]',
    ) as HTMLDetailsElement | null;
    if (!target || !accordion) return;

    // Open every details ancestor so deep links to account sub-sections work.
    let ancestor: HTMLElement | null = target;
    while (ancestor) {
      if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
      ancestor = ancestor.parentElement;
    }
    accordion.open = true;
    requestAnimationFrame(() =>
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      }),
    );
  }, []);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const categories = Array.from(
      document.querySelectorAll<HTMLDetailsElement>(
        'details[data-settings-category]',
      ),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (
          visible?.target instanceof HTMLDetailsElement &&
          visible.target.id
        ) {
          setActiveSettingsSection(visible.target.id);
        }
      },
      { rootMargin: '-18% 0px -72% 0px', threshold: 0 },
    );
    categories.forEach((category) => observer.observe(category));
    return () => observer.disconnect();
  }, []);
  const dashboardCustomizationDirty =
    initialDashboardConfig !== null &&
    (JSON.stringify(dashboardConfig) !==
      JSON.stringify(initialDashboardConfig) ||
      customizationName !== initialCustomizationName ||
      selectedPresetId !== initialSelectedPresetId ||
      isNewDashboardPreset);
  const agendaViewDirty = agendaView !== initialAgendaView;
  const calendarDetailModeDirty =
    calendarDetailMode !== initialCalendarDetailMode;
  const dirty = useMemo(
    () =>
      JSON.stringify(config) !== JSON.stringify(initial) ||
      suggestion !== null ||
      publicProfileDirty ||
      enterpriseLandingDirty ||
      dashboardCustomizationDirty ||
      agendaViewDirty ||
      calendarDetailModeDirty ||
      pendingAvatar !== null ||
      pendingBanner !== null,
    [
      config,
      initial,
      suggestion,
      publicProfileDirty,
      enterpriseLandingDirty,
      dashboardCustomizationDirty,
      agendaViewDirty,
      calendarDetailModeDirty,
      pendingAvatar,
      pendingBanner,
    ],
  );
  const set = (patch: Partial<Config>) =>
    setConfig((c) => ({ ...c, ...patch }));
  const handlePublicProfileDraftChange = useCallback(
    (draft: PublicProfileSettingsDraft, hasUnsavedChanges: boolean) => {
      setPublicProfileDraft(draft);
      setPublicProfileDirty(hasUnsavedChanges);
    },
    [],
  );
  const handleEnterpriseLandingDraftChange = useCallback(
    (draft: EnterpriseLandingPageConfig, hasUnsavedChanges: boolean) => {
      setEnterpriseLandingDraft(draft);
      setEnterpriseLandingDirty(hasUnsavedChanges);
    },
    [],
  );

  function selectDashboardPreset(id: string) {
    const preset = customization.presets.find((item) => item.id === id);
    if (!preset) return;
    setSelectedPresetId(id);
    setIsNewDashboardPreset(false);
    setDashboardConfig(preset.config);
    setCustomizationName(preset.name);
  }

  function createDashboardPresetDraft() {
    setSelectedPresetId(null);
    setIsNewDashboardPreset(true);
    setCustomizationName(
      locale === 'en' ? 'My dashboard' : 'A minha dashboard',
    );
  }

  async function saveAll() {
    if (!barbershopId || !dirty || saving) return;
    if (dashboardCustomizationDirty && !customizationName.trim()) {
      toast.error(
        locale === 'en'
          ? 'Enter a name for your dashboard customization.'
          : 'Indica um nome para a personalização da dashboard.',
      );
      return;
    }
    if (
      !Number.isInteger(config.minimum_booking_notice_minutes) ||
      config.minimum_booking_notice_minutes < 0 ||
      config.minimum_booking_notice_minutes > 43200
    )
      return toast.error(t('settingsPage.minimumBookingNoticeInvalid'));
    if (
      !Number.isInteger(config.time_limit_cancellation_hours) ||
      config.time_limit_cancellation_hours < 0 ||
      config.time_limit_cancellation_hours > 720
    )
      return toast.error(
        locale === 'en'
          ? 'Cancellation notice must be between 0 and 720 hours.'
          : 'A antecedência de cancelamento deve estar entre 0 e 720 horas.',
      );
    if (
      !Number.isInteger(config.customer_reschedule_limit) ||
      config.customer_reschedule_limit < 0 ||
      config.customer_reschedule_limit > 10
    )
      return toast.error(
        locale === 'en'
          ? 'The customer rescheduling limit must be between 0 and 10.'
          : 'O limite de reagendamentos tem de estar entre 0 e 10.',
      );
    setSaving(true);
    try {
      let savedConfig = config;
      const configDirty = JSON.stringify(config) !== JSON.stringify(initial);
      if (configDirty || suggestion) {
        const payload = { ...config };
        if (!canDirectory)
          delete (payload as Partial<Config>).is_public_in_directory;
        if (!canManualMbway) {
          delete (payload as Partial<Config>).mbway_enabled;
          delete (payload as Partial<Config>).mbway_phone;
        }
        if (!automationAllowed) {
          payload.auto_reminders = initial?.auto_reminders ?? false;
          payload.auto_reminders_two_hours =
            initial?.auto_reminders_two_hours ?? false;
          payload.auto_confirm_bookings =
            initial?.auto_confirm_bookings ?? false;
          payload.auto_complete_bookings =
            initial?.auto_complete_bookings ?? false;
        }
        const result = await barbershopService.updateConfig(
          barbershopId,
          payload,
        );
        if (result.error) throw result.error;
        savedConfig = normalize(result.data ?? config);
      }

      if (suggestion) {
        const response = await fetch(
          `/api/barbershops/${barbershopId}/location`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              address: suggestion.fullAddress || config.address,
              latitude: suggestion.lat,
              longitude: suggestion.lng,
            }),
          },
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(body.error || t('settingsPage.locationUpdateFailed'));
      }

      if (
        (publicProfileDirty && publicProfileDraft) ||
        (enterpriseLandingDirty && enterpriseLandingDraft)
      ) {
        const profilePayload = {
          ...(publicProfileDirty && publicProfileDraft
            ? publicProfileDraft
            : {}),
          ...(enterpriseLandingDirty && enterpriseLandingDraft
            ? { themeConfig: enterpriseLandingDraft }
            : {}),
        };
        const response = await fetch('/api/barbershops/public-profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profilePayload),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(body.error || t('settingsPage.saveFailed'));
      }

      let savedCustomization: DashboardCustomizationPreset | null = null;
      if (dashboardCustomizationDirty) {
        if (isNewDashboardPreset || !selectedPresetId) {
          savedCustomization = await customization.create(
            customizationName.trim(),
            dashboardConfig,
          );
        } else if (selectedPresetId !== customization.activeId) {
          const response = await fetch('/api/dashboard/customizations', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: selectedPresetId,
              name: customizationName.trim(),
              config: dashboardConfig,
              activate: true,
            }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || !body.data)
            throw new Error(body.error || t('settingsPage.saveFailed'));
          savedCustomization = body.data as DashboardCustomizationPreset;
          await customization.refresh();
        } else {
          savedCustomization = await customization.save(
            customizationName.trim(),
            dashboardConfig,
          );
        }
      }

      if (agendaViewDirty) saveAgendaViewPreference(agendaView);
      if (calendarDetailModeDirty) saveCalendarDetailMode(calendarDetailMode);

      if (pendingAvatar) {
        const result = await processAndUploadImage({
          file: pendingAvatar,
          bucket: 'avatar',
          path: `${barbershopId}/avatar.webp`,
          maxWidth: 400,
          quality: 0.85,
        });
        if (result.error || !result.data?.publicUrl)
          throw new Error(
            result.error?.message || t('settingsPage.imageUpdateFailed'),
          );
      }

      if (pendingBanner) {
        const result = await processAndUploadImage({
          file: pendingBanner,
          bucket: 'banner',
          path: `${barbershopId}/banner.webp`,
          maxWidth: 1400,
          quality: 0.85,
        });
        if (result.error || !result.data?.publicUrl)
          throw new Error(
            result.error?.message || t('settingsPage.imageUpdateFailed'),
          );
      }

      if (pendingAvatar) {
        setAvatarTick(Date.now());
        setPendingAvatar(null);
        setAvatarDraftUrl(null);
      }
      if (pendingBanner) {
        setBannerTick(Date.now());
        setPendingBanner(null);
        setBannerDraftUrl(null);
      }

      setConfig(savedConfig);
      setInitial(savedConfig);
      setLocale(savedConfig.default_language);
      setSuggestion(null);
      setInitialAgendaView(agendaView);
      setInitialCalendarDetailMode(calendarDetailMode);

      if (savedCustomization) {
        setDashboardConfig(savedCustomization.config);
        setInitialDashboardConfig(savedCustomization.config);
        setCustomizationName(savedCustomization.name);
        setInitialCustomizationName(savedCustomization.name);
        setSelectedPresetId(savedCustomization.id);
        setInitialSelectedPresetId(savedCustomization.id);
        setIsNewDashboardPreset(false);
      }

      if (publicProfileDirty && publicProfileDraft) {
        setPublicProfileDirty(false);
        setPublicProfileSaveVersion((version) => version + 1);
      }
      if (enterpriseLandingDirty && enterpriseLandingDraft) {
        setEnterpriseLandingDirty(false);
        setEnterpriseLandingSaveVersion((version) => version + 1);
      }

      toast.success(t('settingsPage.saved'));
    } catch (e) {
      toast.error(
        e instanceof Error && e.message
          ? e.message
          : t('settingsPage.saveFailed'),
      );
    } finally {
      setSaving(false);
    }
  }
  function queueImage(type: 'avatar' | 'banner', file: File) {
    const previewUrl = URL.createObjectURL(file);
    if (type === 'avatar') {
      setPendingAvatar(file);
      setAvatarDraftUrl(previewUrl);
      setAvatarPreviewError(false);
    } else {
      setPendingBanner(file);
      setBannerDraftUrl(previewUrl);
      setBannerPreviewError(false);
    }
  }

  const handleDeleteCaptchaToken = useCallback((token: string | null) => {
    setDeleteCaptchaToken(token);
  }, []);

  async function requestBarbershopDeletionCode() {
    if (!deletePassword || !deleteCaptchaToken || deleteLoading) return;
    setDeleteLoading(true);
    try {
      const response = await fetch(
        '/api/dashboard/barbershop-deletion/request-code',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            password: deletePassword,
            captchaToken: deleteCaptchaToken,
          }),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error || t('barbershopDeletion.requestFailed'));
      setDeleteCodeSent(true);
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((value) => value + 1);
      toast.success(t('barbershopDeletion.codeSent'));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('barbershopDeletion.requestFailed'),
      );
    } finally {
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((value) => value + 1);
      setDeleteLoading(false);
    }
  }

  async function confirmBarbershopDeletion() {
    if (
      !deletePassword ||
      !deleteCaptchaToken ||
      !/^\d{6}$/.test(deleteCode) ||
      deleteLoading
    )
      return;
    setDeleteLoading(true);
    try {
      const response = await fetch(
        '/api/dashboard/barbershop-deletion/confirm',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            password: deletePassword,
            code: deleteCode,
            captchaToken: deleteCaptchaToken,
          }),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error || t('barbershopDeletion.deleteFailed'));
      toast.success(t('barbershopDeletion.deleted'));
      router.replace(result.redirectTo || '/onboarding');
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('barbershopDeletion.deleteFailed'),
      );
    } finally {
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((value) => value + 1);
      setDeleteLoading(false);
    }
  }

  function closeBarbershopDeletionDialog(open: boolean) {
    if (deleteLoading) return;
    setDeleteDialogOpen(open);
    if (!open) {
      setDeletePassword('');
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((value) => value + 1);
      setDeleteCode('');
      setDeleteCodeSent(false);
    }
  }

  async function logout() {
    setLogoutLoading(true);
    try {
      await authService.logout();
      router.replace('/login');
      router.refresh();
    } catch {
      toast.error(t('settingsPage.logoutFailed'));
      setLogoutLoading(false);
    }
  }
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') || '';
  const avatar =
    barbershopId && origin
      ? `${origin}/storage/v1/object/public/avatar/${barbershopId}/avatar.webp?t=${avatarTick}`
      : null;
  const banner =
    barbershopId && origin
      ? `${origin}/storage/v1/object/public/banner/${barbershopId}/banner.webp?t=${bannerTick}`
      : null;
  if (loading || planLoading) return <SettingsRouteSkeleton />;
  if (loadError && !initial && !loading && !planLoading)
    return (
      <div className="settings-page min-h-screen bg-transparent px-4 py-8 text-zinc-50">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] px-5 py-12 text-center">
          <div role="alert" className="flex flex-col items-center gap-2">
            <AlertTriangle
              className="size-7 text-amber-200"
              aria-hidden="true"
            />
            <h1 className="text-lg font-semibold">{t('settingsPage.title')}</h1>
            <p className="max-w-lg text-sm text-muted-foreground">
              {loadError}
            </p>
          </div>
          <Button onClick={() => void load(true)}>
            <RefreshCw className="mr-2 size-4" aria-hidden="true" />
            {t('common.retry')}
          </Button>
        </div>
      </div>
    );

  return (
    <div className="settings-v2 min-h-screen bg-[#090a0c] text-zinc-100">
      <div className="mx-auto w-full max-w-[1560px] min-w-0 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-10">
        {loadError && initial && (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-muted-foreground">
              {loadError} A configuração anteriormente carregada continua
              visível.
            </p>
            <Button
              variant="outline"
              onClick={() => void load(true)}
              className="shrink-0"
            >
              <RefreshCw className="mr-2 size-4" aria-hidden="true" />
              {t('common.retry')}
            </Button>
          </div>
        )}
        <header className="relative z-20 -mx-4 border-b border-white/[.07] bg-[#090a0c] px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/dashboard"
                aria-label={t('settingsPage.backToDashboard')}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.03]"
              >
                <ArrowLeft className="size-4" />
              </Link>
              <div className="min-w-0">
                <h1 className="whitespace-nowrap text-lg font-semibold leading-tight tracking-tight sm:text-2xl">
                  {t('settingsPage.title')}
                </h1>
                <p className="mt-1 max-w-xl text-[11px] leading-4 text-zinc-400 sm:text-xs">
                  {locale === 'en'
                    ? 'Manage how your barbershop works, looks and accepts bookings.'
                    : 'Gere como a tua barbearia funciona, se apresenta e recebe marcações.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => void saveAll()}
                disabled={!dirty || saving}
                aria-label={
                  saving
                    ? t('settingsPage.saving')
                    : dirty
                      ? t('settingsPage.saveChanges')
                      : t('settingsPage.allSaved')
                }
                className={cn(
                  'min-h-11 w-11 shrink-0 rounded-xl px-0 font-semibold transition-all focus-visible:border-emerald-200/70 focus-visible:ring-emerald-300/25 sm:w-auto sm:px-4',
                  dirty
                    ? 'border border-emerald-200/70 bg-emerald-300 text-zinc-950 shadow-[0_0_0_1px_rgba(110,231,183,0.22),0_10px_28px_rgba(16,185,129,0.20)] hover:-translate-y-0.5 hover:bg-emerald-200 hover:shadow-[0_12px_34px_rgba(16,185,129,0.30)]'
                    : 'border border-white/10 bg-white/[0.04] text-zinc-400 shadow-none hover:border-white/15 hover:bg-white/[0.06]',
                )}
              >
                {saving ? (
                  <Spinner className="mr-0 size-4 sm:mr-2" />
                ) : (
                  <Save className="mr-0 size-4 sm:mr-2" />
                )}
                <span className="sr-only sm:not-sr-only">
                  {saving
                    ? t('settingsPage.saving')
                    : dirty
                      ? t('settingsPage.saveChanges')
                      : t('settingsPage.allSaved')}
                </span>
              </Button>
            </div>
          </div>
          {dirty && (
            <p className="mt-2 text-right text-[11px] text-amber-300">
              {t('settingsPage.unsavedChanges')}
            </p>
          )}
        </header>
        <div className="mt-5">
          <SettingsSearch />
          {hasFeature('multi_location') && (
            <Link
              href="/dashboard/settings/locations"
              className="mb-4 flex min-h-14 items-center gap-3 rounded-xl border border-emerald-400/15 bg-emerald-400/[.04] px-4 py-3 transition hover:border-emerald-300/30 hover:bg-emerald-400/[.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/15 bg-emerald-400/[.06] text-emerald-300">
                <MapPin className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-100">
                  {locale === 'en'
                    ? 'Booking by location'
                    : 'Marcações por localização'}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  {locale === 'en'
                    ? 'Choose the services and professionals available at each location.'
                    : 'Escolhe os serviços e profissionais disponíveis em cada localização.'}
                </span>
              </span>
            </Link>
          )}
          {plan === 'enterprise' && (
            <Link
              href="/dashboard/settings/booking-integrations"
              className="mb-4 flex min-h-14 items-center gap-3 rounded-xl border border-sky-400/15 bg-sky-400/[.035] px-4 py-3 transition hover:border-sky-300/30 hover:bg-sky-400/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/15 bg-sky-400/[.06] text-sky-300">
                <Globe2 className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-100">
                  {locale === 'en'
                    ? 'Website booking integrations'
                    : 'Integrações em websites'}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400">
                  {locale === 'en'
                    ? 'Embed Silentra bookings into your existing website.'
                    : 'Integra o sistema de marcações Silentra no teu website atual.'}
                </span>
              </span>
            </Link>
          )}
          <div className="grid min-w-0 gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[16rem_minmax(0,1fr)]">
            <nav
              aria-label={
                locale === 'en'
                  ? 'Settings navigation'
                  : 'Navegação das definições'
              }
              className="settings-v2-nav grid min-w-0 grid-cols-2 gap-2 rounded-2xl border border-white/[.08] bg-[#101114] p-2 sm:grid-cols-4 lg:sticky lg:top-28 lg:grid-cols-1 lg:gap-1.5 lg:p-3"
            >
              <p className="col-span-full hidden px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[.18em] text-zinc-500 lg:block">
                {locale === 'en' ? 'Workspace' : 'Espaço de trabalho'}
              </p>
              {[
                {
                  id: 'settings-business-category',
                  label: locale === 'en' ? 'Business' : 'Negócio',
                  icon: Building2,
                  group: locale === 'en' ? 'MANAGE' : 'GERIR',
                },
                {
                  id: 'settings-hours',
                  label: locale === 'en' ? 'Working hours' : 'Horários',
                  icon: Clock3,
                  group: locale === 'en' ? 'MANAGE' : 'GERIR',
                },
                {
                  id: 'settings-rules-category',
                  label: locale === 'en' ? 'Bookings' : 'Marcações',
                  icon: CalendarCheck,
                  group: locale === 'en' ? 'MANAGE' : 'GERIR',
                },
                {
                  id: 'settings-appearance-category',
                  label: locale === 'en' ? 'Appearance' : 'Aparência',
                  icon: Palette,
                  group: locale === 'en' ? 'CUSTOMIZE' : 'PERSONALIZAR',
                },
                {
                  id: 'public-profile',
                  label:
                    locale === 'en' ? 'Online presence' : 'Presença online',
                  icon: Globe2,
                  group: locale === 'en' ? 'CUSTOMIZE' : 'PERSONALIZAR',
                },
                {
                  id: 'settings-periodic-reports',
                  label: locale === 'en' ? 'Reports' : 'Relatórios',
                  icon: BarChart3,
                  group: locale === 'en' ? 'COMMUNICATION' : 'COMUNICAÇÃO',
                },
                {
                  id: 'settings-notifications-category',
                  label: locale === 'en' ? 'Notifications' : 'Notificações',
                  icon: BellRing,
                  group: locale === 'en' ? 'COMMUNICATION' : 'COMUNICAÇÃO',
                },
                {
                  id: 'settings-account-category',
                  label:
                    locale === 'en'
                      ? 'Account & security'
                      : 'Conta e segurança',
                  icon: ShieldCheck,
                  group: locale === 'en' ? 'ACCOUNT' : 'CONTA',
                },
              ].map((item, index, items) => (
                <div key={item.id} className="min-w-0">
                  <span className="mb-1 hidden px-3 pt-2 text-[9px] font-semibold tracking-[.16em] text-zinc-600 lg:block">
                    {index === 0 || item.group !== items[index - 1].group
                      ? item.group
                      : null}
                  </span>
                  <a
                    href={`#${item.id}`}
                    onClick={() => {
                      setActiveSettingsSection(item.id);
                      const target = document.getElementById(item.id);
                      if (target instanceof HTMLDetailsElement)
                        target.open = true;
                    }}
                    aria-current={
                      activeSettingsSection === item.id ? 'location' : undefined
                    }
                    className={cn(
                      'group flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 lg:border-transparent',
                      activeSettingsSection === item.id
                        ? 'border-emerald-400/20 bg-emerald-400/[.09] text-emerald-100 lg:border-emerald-400/15'
                        : 'border-transparent bg-transparent text-zinc-400 hover:border-white/[.06] hover:bg-white/[.04] hover:text-zinc-100',
                    )}
                  >
                    <item.icon
                      className={cn(
                        'size-4 shrink-0',
                        activeSettingsSection === item.id
                          ? 'text-emerald-300'
                          : 'text-zinc-500 group-hover:text-zinc-300',
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">{item.label}</span>
                  </a>
                </div>
              ))}
              <div className="col-span-full mt-2 hidden border-t border-white/[.07] pt-3 lg:block">
                <p className="px-3 pb-2 text-[9px] font-semibold tracking-[.16em] text-zinc-600">
                  {locale === 'en' ? 'ADVANCED' : 'AVANÇADAS'}
                </p>
                <div className="space-y-1">
                  {[
                    {
                      href: '/dashboard/settings/locations',
                      label: locale === 'en' ? 'Locations' : 'Localizações',
                      icon: MapPin,
                      visible: hasFeature('multi_location'),
                    },
                    {
                      href: '/dashboard/settings/team-access',
                      label:
                        locale === 'en'
                          ? 'Team & permissions'
                          : 'Equipa e permissões',
                      icon: ShieldCheck,
                      visible: plan === 'enterprise',
                    },
                    {
                      href: '/dashboard/settings/booking-integrations',
                      label:
                        locale === 'en'
                          ? 'Booking integrations'
                          : 'Integrações de marcação',
                      icon: Globe2,
                      visible: plan === 'enterprise',
                    },
                    {
                      href: '/dashboard/settings/data-export',
                      label:
                        locale === 'en'
                          ? 'Data & privacy'
                          : 'Dados e privacidade',
                      icon: RefreshCw,
                      visible: true,
                    },
                    {
                      href: '/dashboard/settings/app-icon',
                      label:
                        locale === 'en' ? 'App icon' : 'Ícone da aplicação',
                      icon: ImageIcon,
                      visible: true,
                    },
                  ]
                    .filter((item) => item.visible)
                    .map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="group flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 transition-colors hover:bg-white/[.04] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <item.icon
                          className="size-4 shrink-0 text-zinc-600 group-hover:text-zinc-300"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 truncate">{item.label}</span>
                      </Link>
                    ))}
                </div>
              </div>
            </nav>{' '}
            <div className="min-w-0 space-y-4">
              <details
                id="settings-business-category"
                open
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-400/[.06] text-emerald-300"
                      aria-hidden="true"
                    >
                      <Building2 className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en' ? 'Information' : 'Informações'}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Business details and location.'
                          : 'Dados da barbearia e localização.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content border-t border-white/[.07] px-4 pb-4 pt-4 sm:px-5">
                  <section id="settings-business" className="scroll-mt-24">
                    <div className="space-y-4">
                      <div className="hidden">
                        <h2 className="text-lg font-semibold">
                          {t('settingsPage.business')}
                        </h2>
                        <p className="text-sm leading-5 text-zinc-400">
                          {t('settingsPage.businessDialogDescription')}
                        </p>
                      </div>
                      <Card className={CARD_CLASS}>
                        <CardContent className="grid gap-5 sm:grid-cols-2 ">
                          <div className="grid gap-2">
                            <label htmlFor="settings-shop-name">
                              {t('settingsPage.shopName')}
                            </label>
                            <Input
                              id="settings-shop-name"
                              value={config.name}
                              onChange={(e) => set({ name: e.target.value })}
                              className={INPUT_CLASS}
                            />
                          </div>
                          <div className="grid gap-2">
                            <label htmlFor="settings-shop-phone">
                              {t('settingsPage.phone')}
                            </label>
                            <Input
                              id="settings-shop-phone"
                              type="tel"
                              value={config.phone}
                              onChange={(e) => set({ phone: e.target.value })}
                              className={INPUT_CLASS}
                            />
                          </div>
                          <div className="sm:col-span-2 grid gap-2 border-t border-white/[.07] pt-5">
                            <label
                              htmlFor="settings-default-language"
                              className="text-sm font-medium"
                            >
                              {t('settingsLanguage.title')}
                            </label>
                            <p className="text-xs text-zinc-400">
                              {t('settingsLanguage.description')}
                            </p>
                            <Select
                              value={config.default_language}
                              onValueChange={(value) =>
                                set({
                                  default_language:
                                    value === 'en' ? 'en' : 'pt',
                                })
                              }
                            >
                              <SelectTrigger
                                id="settings-default-language"
                                className="box-border h-11 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-white/[.04] px-3 text-sm text-zinc-200"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent
                                position="popper"
                                className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                              >
                                <SelectItem value="pt">
                                  Português (Portugal)
                                </SelectItem>
                                <SelectItem value="en">English</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="sm:col-span-2 space-y-4 border-t border-white/[.07] pt-5">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-semibold">
                                    {t('settingsPage.mbwayTitle')}
                                  </p>
                                  <FeaturePlanBadge feature="manual_mbway_prepayment" />
                                </div>
                                <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                                  {t('settingsPage.mbwayDescription')}
                                </p>
                              </div>
                              <Switch
                                disabled={!canManualMbway}
                                checked={canManualMbway && config.mbway_enabled}
                                onCheckedChange={(value) =>
                                  canManualMbway &&
                                  set({ mbway_enabled: value })
                                }
                                aria-label={t('settingsPage.mbwayEnabled')}
                              />
                            </div>
                            <div className="grid gap-2 sm:max-w-md">
                              <label
                                htmlFor="settings-mbway-phone"
                                className="text-xs font-medium text-zinc-300"
                              >
                                {t('settingsPage.mbwayPhone')}
                              </label>
                              <Input
                                id="settings-mbway-phone"
                                type="tel"
                                inputMode="tel"
                                autoComplete="tel"
                                placeholder={t(
                                  'settingsPage.mbwayPhonePlaceholder',
                                )}
                                value={config.mbway_phone}
                                disabled={
                                  !canManualMbway || !config.mbway_enabled
                                }
                                onChange={(event) =>
                                  set({ mbway_phone: event.target.value })
                                }
                                className={INPUT_CLASS}
                              />
                              <p className="text-xs leading-5 text-zinc-400">
                                {t('settingsPage.mbwayWhatsappNotice')}
                              </p>
                            </div>
                            {!canManualMbway && (
                              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] pt-4">
                                <p className="text-xs text-zinc-400">
                                  {t('settingsPage.mbwayProRequired')}
                                </p>
                                <Button asChild size="sm" variant="outline">
                                  <Link href="/dashboard/billing">
                                    {t('settingsPage.upgradePlan')}
                                  </Link>
                                </Button>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </section>
                  <div className="mt-4 border-t border-white/[.07] pt-4">
                    <section id="settings-location" className="scroll-mt-24">
                      <div className="space-y-4">
                        <div className="hidden">
                          <h2 className="text-lg font-semibold">
                            {t('settingsPage.location')}
                          </h2>
                          <p className="text-sm leading-5 text-zinc-400">
                            {t('settingsPage.locationDialogDescription')}
                          </p>
                        </div>
                        <Card className={CARD_CLASS}>
                          <CardContent className="space-y-4 ">
                            <div className="w-full max-w-2xl">
                              <AddressAutocomplete
                                value={config.address}
                                onChange={(v) => {
                                  set({ address: v });
                                  setSuggestion(null);
                                }}
                                onSelect={(s) => {
                                  setSuggestion(s);
                                  set({
                                    address:
                                      s.fullAddress || s.streetWithNumber,
                                  });
                                }}
                                inputId="settings-address"
                                placeholder={t('settingsPage.searchAddress')}
                                className="border-white/10 bg-white/5"
                              />
                            </div>
                            {suggestion && (
                              <p className="text-xs text-emerald-300">
                                {t('settingsPage.selectedAddress', {
                                  address: suggestion.fullAddress,
                                })}
                              </p>
                            )}
                          </CardContent>
                        </Card>
                      </div>
                    </section>
                  </div>
                </div>
              </details>

              <details
                id="settings-appearance-category"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/[.045] text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                      aria-hidden="true"
                    >
                      <Palette className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en' ? 'Appearance' : 'Aparência'}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Brand identity, dashboard styling and agenda layout.'
                          : 'Identidade da marca, estilo da dashboard e apresentação da agenda.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>

                <div className="settings-accordion-content space-y-4 border-t border-white/[.07] bg-black/[.045] px-3 py-4 sm:space-y-5 sm:px-5 sm:py-5">
                  <section
                    id="settings-appearance"
                    className="scroll-mt-24 rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-white/[.035] text-zinc-300"
                        aria-hidden="true"
                      >
                        <ImageIcon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-zinc-100">
                          {locale === 'en'
                            ? 'Barbershop identity'
                            : 'Identidade da barbearia'}
                        </h3>
                        <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                          {locale === 'en'
                            ? 'Preview the cover image and logo customers will see on your public page.'
                            : 'Pré-visualiza a imagem de capa e o logótipo que os clientes vão ver na tua página pública.'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(15rem,.75fr)]">
                      <div className="relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
                        <div className="relative h-44 sm:h-56">
                          <Image
                            src={
                              bannerPreviewError
                                ? DEFAULT_BARBERSHOP_BANNER
                                : bannerDraftUrl ||
                                  banner ||
                                  DEFAULT_BARBERSHOP_BANNER
                            }
                            alt={t('settingsPage.bannerAlt')}
                            fill
                            className="object-cover"
                            unoptimized
                            onError={() => setBannerPreviewError(true)}
                          />
                          <div
                            className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/10 to-zinc-950/5"
                            aria-hidden="true"
                          />
                          <div className="absolute bottom-3 left-3 right-3 flex min-w-0 items-end gap-3 sm:bottom-4 sm:left-4 sm:right-4">
                            <div className="flex size-14 shrink-0 overflow-hidden rounded-xl border-2 border-zinc-950/80 bg-zinc-800 shadow-xl sm:size-16">
                              <Image
                                src={
                                  avatarPreviewError
                                    ? DEFAULT_BARBERSHOP_AVATAR
                                    : avatarDraftUrl ||
                                      avatar ||
                                      DEFAULT_BARBERSHOP_AVATAR
                                }
                                alt={t('settingsPage.avatarAlt')}
                                width={128}
                                height={128}
                                className="h-full w-full object-cover"
                                unoptimized
                                onError={() => setAvatarPreviewError(true)}
                              />
                            </div>
                            <div className="min-w-0 pb-1">
                              <p className="text-[9px] font-semibold uppercase tracking-[.2em] text-white/60">
                                {locale === 'en'
                                  ? 'Public profile'
                                  : 'Perfil público'}
                              </p>
                              <p className="mt-1 truncate text-sm font-semibold text-white sm:text-base">
                                {config.name.trim() ||
                                  (locale === 'en'
                                    ? 'Your barbershop'
                                    : 'A tua barbearia')}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex min-w-0 flex-col gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => bannerRef.current?.click()}
                          disabled={saving}
                          className="h-auto min-h-[4.25rem] w-full justify-start gap-3 whitespace-normal rounded-xl border-white/10 bg-white/[.025] px-3 py-3 text-left text-zinc-200 shadow-none transition-colors hover:border-white/15 hover:bg-white/[.06]"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[.08] bg-white/[.045] text-zinc-300">
                            <ImageIcon className="size-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">
                              {locale === 'en'
                                ? 'Change cover image'
                                : 'Alterar imagem de capa'}
                            </span>
                            <span className="mt-0.5 block text-xs font-normal leading-5 text-zinc-400">
                              {locale === 'en'
                                ? 'Use a wide image for the public page.'
                                : 'Usa uma imagem horizontal para a página pública.'}
                            </span>
                          </span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => avatarRef.current?.click()}
                          disabled={saving}
                          className="h-auto min-h-[4.25rem] w-full justify-start gap-3 whitespace-normal rounded-xl border-white/10 bg-white/[.025] px-3 py-3 text-left text-zinc-200 shadow-none transition-colors hover:border-white/15 hover:bg-white/[.06]"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[.08] bg-white/[.045] text-zinc-300">
                            <Camera className="size-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">
                              {locale === 'en'
                                ? 'Change logo'
                                : 'Alterar logótipo'}
                            </span>
                            <span className="mt-0.5 block text-xs font-normal leading-5 text-zinc-400">
                              {locale === 'en'
                                ? 'Use a square image for the best result.'
                                : 'Usa uma imagem quadrada para o melhor resultado.'}
                            </span>
                          </span>
                        </Button>

                        <p className="px-1 pt-1 text-[11px] leading-5 text-zinc-400">
                          {locale === 'en'
                            ? 'Changes are saved together with the other settings.'
                            : 'As alterações são guardadas juntamente com as restantes definições.'}
                        </p>
                      </div>
                    </div>

                    <input
                      ref={avatarRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) queueImage('avatar', f);
                        e.currentTarget.value = '';
                      }}
                    />
                    <input
                      ref={bannerRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) queueImage('banner', f);
                        e.currentTarget.value = '';
                      }}
                    />
                  </section>

                  <section className="rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-white/[.035] text-zinc-300"
                        aria-hidden="true"
                      >
                        <Palette className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-zinc-100">
                          {locale === 'en'
                            ? 'Dashboard customization'
                            : 'Personalização da dashboard'}
                        </h3>
                        <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                          {locale === 'en'
                            ? 'Choose shortcuts, visible sections and the dashboard accent colour.'
                            : 'Escolhe os atalhos, as secções visíveis e a cor de destaque da dashboard.'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-white/[.06] bg-zinc-950/20 p-3 sm:p-4">
                      <DashboardCustomizationDialog
                        config={dashboardConfig}
                        setConfig={setDashboardConfig}
                        name={customizationName}
                        onNameChange={setCustomizationName}
                        selectedPresetId={selectedPresetId}
                        isNewPreset={isNewDashboardPreset}
                        onSelectPreset={selectDashboardPreset}
                        onCreatePreset={createDashboardPresetDraft}
                        customization={customization}
                        locale={locale}
                        disabled={saving || customization.loading}
                      />
                    </div>
                  </section>

                  <ChangelogDashboardPreference />

                  <MobileNavigationSettings
                    selectedItems={dashboardConfig.mobileNavigation}
                    onChange={(mobileNavigation) =>
                      setDashboardConfig((current) => ({
                        ...current,
                        mobileNavigation,
                      }))
                    }
                    disabled={saving || customization.loading}
                  />

                  <section className="rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-white/[.035] text-zinc-300"
                        aria-hidden="true"
                      >
                        <CalendarCheck className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-zinc-100">
                          {locale === 'en'
                            ? 'Agenda layout'
                            : 'Layout da agenda'}
                        </h3>
                        <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                          {locale === 'en'
                            ? 'Choose how appointments are displayed by default.'
                            : 'Escolhe como queres ver as marcações por defeito.'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-white/[.06] bg-zinc-950/20 p-3 sm:p-4">
                      <AgendaViewSettings
                        view={agendaView}
                        onChange={setAgendaView}
                        detailMode={calendarDetailMode}
                        onDetailModeChange={setCalendarDetailMode}
                      />
                    </div>
                  </section>

                  {plan === 'enterprise' ? (
                    <section className="rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-white/[.035] text-zinc-300"
                            aria-hidden="true"
                          >
                            <Globe2 className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-zinc-100">
                              {locale === 'en'
                                ? 'Enterprise landing page'
                                : 'Landing page Enterprise'}
                            </h3>
                            <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                              {locale === 'en'
                                ? 'Manage the standard website included with your plan.'
                                : 'Gere o site padrão incluído no teu plano.'}
                            </p>
                          </div>
                        </div>
                        <FeaturePlanBadge feature="landing_page" />
                      </div>
                      <div className="mt-4 rounded-xl border border-white/[.06] bg-zinc-950/20 p-3 sm:p-4">
                        <EnterpriseLandingPageSettingsCard
                          onDraftChange={handleEnterpriseLandingDraftChange}
                          saveVersion={enterpriseLandingSaveVersion}
                          saving={saving || planLoading}
                        />
                      </div>
                    </section>
                  ) : null}
                </div>
              </details>

              <details
                id="settings-hours"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/15 bg-sky-400/[.06] text-sky-300"
                      aria-hidden="true"
                    >
                      <Clock3 className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {t('settingsPage.hours')}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {t('settingsPage.hoursDialogDescription')}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content border-t border-white/[.07] px-4 pb-4 pt-4 sm:px-5">
                  <WeeklyScheduleSettings
                    barbershopId={barbershopId!}
                    locale={locale}
                  />
                </div>
              </details>
              <details
                id="settings-rules-category"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/15 bg-amber-400/[.06] text-amber-300"
                      aria-hidden="true"
                    >
                      <CalendarCheck className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en'
                          ? 'Booking rules'
                          : 'Regras de marcação'}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Availability, confirmations and cancellation behaviour.'
                          : 'Disponibilidade, confirmações e regras de cancelamento.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content border-t border-white/[.07] px-4 pb-4 pt-4 sm:px-5">
                  <section id="settings-rules" className="scroll-mt-24">
                    <div className="space-y-4">
                      <div className="hidden">
                        <h2 className="text-lg font-semibold">
                          {t('settingsPage.rules')}
                        </h2>
                        <p className="text-sm leading-5 text-zinc-400">
                          {t('settingsPage.rulesDialogDescription')}
                        </p>
                      </div>
                      <Card className={CARD_CLASS}>
                        <CardContent className="space-y-4 ">
                          <div className="grid gap-2">
                            <label
                              htmlFor="settings-minimum-booking-notice"
                              className="text-sm font-medium text-zinc-200"
                            >
                              {t('settingsPage.minimumBookingNotice')}
                            </label>
                            <div className="grid max-w-lg grid-cols-2 gap-2">
                              <Select
                                value={noticeInput}
                                onValueChange={(value) => {
                                  if (value === 'legacy') return;
                                  const amount = Number(value);
                                  if (
                                    value !== '0' &&
                                    (!Number.isInteger(amount) ||
                                      amount < 1 ||
                                      amount > 60)
                                  )
                                    return;
                                  setNoticeInput(value);
                                  set({
                                    minimum_booking_notice_minutes:
                                      value === '0'
                                        ? 0
                                        : amount *
                                          (noticeUnit === 'hours' ? 60 : 1),
                                  });
                                }}
                              >
                                <SelectTrigger
                                  id="settings-minimum-booking-notice"
                                  aria-label={t(
                                    'settingsPage.minimumBookingNotice',
                                  )}
                                  className="h-11 w-full min-w-0 rounded-xl border border-white/10 bg-white/[.04] px-3 text-sm text-zinc-200"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent
                                  position="popper"
                                  className="max-h-64 w-[var(--radix-select-trigger-width)]"
                                >
                                  <SelectItem value="0">
                                    {locale === 'en'
                                      ? 'No minimum'
                                      : 'Sem antecedência'}
                                  </SelectItem>
                                  {noticeInput === 'legacy' && (
                                    <SelectItem value="legacy" disabled>
                                      {locale === 'en'
                                        ? `Current value: ${config.minimum_booking_notice_minutes} min`
                                        : `Valor atual: ${config.minimum_booking_notice_minutes} min`}
                                    </SelectItem>
                                  )}
                                  {Array.from(
                                    { length: 60 },
                                    (_, index) => index + 1,
                                  ).map((amount) => (
                                    <SelectItem
                                      key={amount}
                                      value={String(amount)}
                                    >
                                      {amount}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Select
                                value={noticeUnit}
                                onValueChange={(value) => {
                                  const nextUnit = value as 'minutes' | 'hours';
                                  const currentMinutes =
                                    config.minimum_booking_notice_minutes;
                                  setNoticeUnit(nextUnit);
                                  if (currentMinutes === 0) {
                                    setNoticeInput('0');
                                  } else if (
                                    nextUnit === 'minutes' &&
                                    currentMinutes <= 60
                                  ) {
                                    setNoticeInput(String(currentMinutes));
                                  } else if (
                                    nextUnit === 'hours' &&
                                    currentMinutes % 60 === 0 &&
                                    currentMinutes / 60 <= 60
                                  ) {
                                    setNoticeInput(String(currentMinutes / 60));
                                  } else {
                                    setNoticeInput('legacy');
                                  }
                                }}
                              >
                                <SelectTrigger
                                  aria-label={t('settingsPage.noticeUnit')}
                                  className="h-11 w-full min-w-0 rounded-xl border border-white/10 bg-white/[.04] px-3 text-sm text-zinc-200"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent
                                  position="popper"
                                  className="w-full"
                                >
                                  <SelectItem value="minutes">
                                    {t('settingsPage.noticeMinutes')}
                                  </SelectItem>
                                  <SelectItem value="hours">
                                    {t('settingsPage.noticeHours')}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div className="grid gap-2 border-t border-white/[.07] pt-5">
                            <div className="min-w-0">
                              <label
                                htmlFor="settings-cancellation-notice"
                                className="text-sm font-medium text-zinc-200"
                              >
                                {locale === 'en'
                                  ? 'Cancellation notice'
                                  : 'Antecedência para cancelamentos'}
                              </label>
                              <p className="mt-1 text-xs leading-5 text-zinc-400">
                                {locale === 'en'
                                  ? 'How many hours before an appointment customers can cancel or reschedule.'
                                  : 'Com quantas horas de antecedência os clientes podem cancelar ou reagendar uma marcação.'}
                              </p>
                            </div>
                            <Select
                              value={String(
                                config.time_limit_cancellation_hours,
                              )}
                              onValueChange={(value) =>
                                set({
                                  time_limit_cancellation_hours: Number(value),
                                })
                              }
                            >
                              <SelectTrigger
                                id="settings-cancellation-notice"
                                className="h-11 w-full min-w-0 sm:max-w-xs"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper">
                                <SelectItem value="0">
                                  {locale === 'en'
                                    ? 'No minimum'
                                    : 'Sem prazo mínimo'}
                                </SelectItem>
                                <SelectItem value="2">
                                  {locale === 'en' ? '2 hours' : '2 horas'}
                                </SelectItem>
                                <SelectItem value="6">
                                  {locale === 'en' ? '6 hours' : '6 horas'}
                                </SelectItem>
                                <SelectItem value="12">
                                  {locale === 'en' ? '12 hours' : '12 horas'}
                                </SelectItem>
                                <SelectItem value="24">
                                  {locale === 'en' ? '24 hours' : '24 horas'}
                                </SelectItem>
                                <SelectItem value="48">
                                  {locale === 'en' ? '48 hours' : '48 horas'}
                                </SelectItem>
                                <SelectItem value="72">
                                  {locale === 'en' ? '72 hours' : '72 horas'}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-2 border-t border-white/[.07] pt-5">
                            <div className="min-w-0">
                              <label
                                htmlFor="settings-customer-reschedule-limit"
                                className="text-sm font-medium text-zinc-200"
                              >
                                {locale === 'en'
                                  ? 'Customer rescheduling limit'
                                  : 'Limite de reagendamentos pelo cliente'}
                              </label>
                              <p className="mt-1 text-xs leading-5 text-zinc-400">
                                {locale === 'en'
                                  ? 'How many times a customer can change the same appointment online. After reaching the limit, they can contact the barbershop for help.'
                                  : 'Quantas vezes o cliente pode alterar a mesma marcação online. Depois do limite, pode contactar a barbearia para pedir ajuda.'}
                              </p>
                            </div>
                            <Select
                              value={String(config.customer_reschedule_limit)}
                              onValueChange={(value) =>
                                set({
                                  customer_reschedule_limit: Number(value),
                                })
                              }
                            >
                              <SelectTrigger
                                id="settings-customer-reschedule-limit"
                                className="h-11 w-full min-w-0 sm:max-w-xs"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper">
                                <SelectItem value="0">
                                  {locale === 'en' ? 'No limit' : 'Sem limite'}
                                </SelectItem>
                                <SelectItem value="1">
                                  {locale === 'en' ? '1 change' : '1 alteração'}
                                </SelectItem>
                                <SelectItem value="2">
                                  {locale === 'en'
                                    ? '2 changes'
                                    : '2 alterações'}
                                </SelectItem>
                                <SelectItem value="3">
                                  {locale === 'en'
                                    ? '3 changes'
                                    : '3 alterações'}
                                </SelectItem>
                                <SelectItem value="5">
                                  {locale === 'en'
                                    ? '5 changes'
                                    : '5 alterações'}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-4 border-t border-white/[.07] pt-5">
                            {!automationAllowed && (
                              <div className="flex flex-wrap items-center gap-2">
                                <FeaturePlanBadge feature="automated_reminders" />
                                <p className="text-xs text-amber-300">
                                  {t('settingsPage.automationPlanRequired')}
                                </p>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-4">
                              <div>
                                <p className="text-sm font-medium">
                                  {t('settingsPage.allowOnline')}
                                </p>
                              </div>
                              <Switch
                                checked={config.allow_online_bookings}
                                onCheckedChange={(v) =>
                                  set({ allow_online_bookings: v })
                                }
                                aria-label={t('settingsPage.allowOnline')}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-4">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium">
                                    {t(
                                      'automaticBookingSettings.autoRemindersTitle',
                                    )}
                                  </p>
                                  <FeaturePlanBadge feature="automated_reminders" />
                                </div>
                                <p className="mt-1 text-xs leading-5 text-zinc-400">
                                  {t(
                                    'automaticBookingSettings.autoRemindersDescription',
                                  )}
                                </p>
                              </div>
                              <Switch
                                disabled={!automationAllowed}
                                checked={
                                  automationAllowed && config.auto_reminders
                                }
                                onCheckedChange={(enabled) =>
                                  automationAllowed &&
                                  set({
                                    auto_reminders: enabled,
                                    auto_reminders_two_hours: enabled
                                      ? config.auto_reminders_two_hours
                                      : false,
                                  })
                                }
                                aria-label={t(
                                  'automaticBookingSettings.autoRemindersAria',
                                )}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-4">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium">
                                    {t(
                                      'automaticBookingSettings.autoRemindersTwoHoursTitle',
                                    )}
                                  </p>
                                  <FeaturePlanBadge feature="automated_reminders" />
                                </div>
                                <p className="mt-1 text-xs leading-5 text-zinc-400">
                                  {t(
                                    'automaticBookingSettings.autoRemindersTwoHoursDescription',
                                  )}
                                </p>
                              </div>
                              <Switch
                                disabled={
                                  !automationAllowed || !config.auto_reminders
                                }
                                checked={
                                  automationAllowed &&
                                  config.auto_reminders &&
                                  config.auto_reminders_two_hours
                                }
                                onCheckedChange={(enabled) =>
                                  automationAllowed &&
                                  set({ auto_reminders_two_hours: enabled })
                                }
                                aria-label={t(
                                  'automaticBookingSettings.autoRemindersTwoHoursAria',
                                )}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-4">
                              <div className="min-w-0">
                                <p className="text-sm font-medium">
                                  {t('settingsPage.autoConfirmManual')}
                                </p>
                                <p className="mt-1 text-xs leading-5 text-zinc-400">
                                  {t(
                                    'settingsPage.autoConfirmManualDescription',
                                  )}
                                </p>
                              </div>
                              <Switch
                                checked={config.auto_confirm_manual_bookings}
                                onCheckedChange={(v) =>
                                  set({ auto_confirm_manual_bookings: v })
                                }
                                aria-label={t('settingsPage.autoConfirmManual')}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-4">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium">
                                    {t('settingsPage.autoConfirm')}
                                  </p>
                                  <FeaturePlanBadge feature="automated_reminders" />
                                </div>
                              </div>
                              <Switch
                                disabled={!automationAllowed}
                                checked={
                                  automationAllowed &&
                                  config.auto_confirm_bookings
                                }
                                onCheckedChange={(v) =>
                                  automationAllowed &&
                                  set({ auto_confirm_bookings: v })
                                }
                                aria-label={t('settingsPage.autoConfirm')}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-4">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-medium">
                                    {t('settingsPage.autoComplete')}
                                  </p>
                                  <FeaturePlanBadge feature="automated_reminders" />
                                </div>
                              </div>
                              <Switch
                                disabled={!automationAllowed}
                                checked={
                                  automationAllowed &&
                                  config.auto_complete_bookings
                                }
                                onCheckedChange={(v) =>
                                  automationAllowed &&
                                  set({ auto_complete_bookings: v })
                                }
                                aria-label={t('settingsPage.autoComplete')}
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-5">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-zinc-200">
                                {t('settingsPage.requireBirthDate')}
                              </p>
                              <p className="mt-1 max-w-xl text-xs leading-5 text-zinc-400">
                                {t('settingsPage.requireBirthDateDescription')}
                              </p>
                            </div>
                            <Switch
                              checked={config.require_birth_date}
                              onCheckedChange={(value) =>
                                set({ require_birth_date: value })
                              }
                              aria-label={t('settingsPage.requireBirthDate')}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </section>
                </div>
              </details>

              <details
                id="settings-periodic-reports"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/15 bg-violet-400/[.06] text-violet-300"
                      aria-hidden="true"
                    >
                      <BarChart3 className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en'
                          ? 'Automatic summaries'
                          : 'Resumos automáticos'}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Choose which closing summaries open automatically on your dashboard.'
                          : 'Escolhe quais os resumos de fecho que aparecem automaticamente na dashboard.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content space-y-4 border-t border-white/[.07] px-4 pb-4 pt-4 sm:px-5">
                  <p className="text-xs leading-5 text-zinc-400">
                    {locale === 'en'
                      ? 'Each summary appears only after its period has fully closed. Disabling a summary does not delete its saved history.'
                      : 'Cada resumo só aparece depois de o respetivo período estar totalmente fechado. Desativar um resumo não apaga o histórico guardado.'}
                  </p>
                  <SettingsToggleRow
                    title={locale === 'en' ? 'Daily summary' : 'Resumo diário'}
                    description={
                      locale === 'en'
                        ? 'Appears after the final working shift of each day.'
                        : 'Aparece depois do último turno de trabalho de cada dia.'
                    }
                    control={
                      <Switch
                        checked={config.periodic_reports_daily_enabled}
                        onCheckedChange={(enabled) =>
                          set({ periodic_reports_daily_enabled: enabled })
                        }
                        aria-label={
                          locale === 'en'
                            ? 'Enable daily summary'
                            : 'Ativar resumo diário'
                        }
                      />
                    }
                  />
                  <SettingsToggleRow
                    title={
                      locale === 'en' ? 'Weekly summary' : 'Resumo semanal'
                    }
                    description={
                      locale === 'en'
                        ? 'Appears only on Sunday, at the end of the day.'
                        : 'Aparece apenas ao domingo, no final do dia.'
                    }
                    control={
                      <Switch
                        checked={config.periodic_reports_weekly_enabled}
                        onCheckedChange={(enabled) =>
                          set({ periodic_reports_weekly_enabled: enabled })
                        }
                        aria-label={
                          locale === 'en'
                            ? 'Enable weekly summary'
                            : 'Ativar resumo semanal'
                        }
                      />
                    }
                  />
                  <SettingsToggleRow
                    title={
                      locale === 'en' ? 'Monthly summary' : 'Resumo mensal'
                    }
                    description={
                      locale === 'en'
                        ? 'Appears on the last calendar day of the month, at the end of the day.'
                        : 'Aparece no último dia do mês, no final do dia.'
                    }
                    control={
                      <Switch
                        checked={config.periodic_reports_monthly_enabled}
                        onCheckedChange={(enabled) =>
                          set({ periodic_reports_monthly_enabled: enabled })
                        }
                        aria-label={
                          locale === 'en'
                            ? 'Enable monthly summary'
                            : 'Ativar resumo mensal'
                        }
                      />
                    }
                  />
                </div>
              </details>

              <details
                id="public-profile"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-400/[.06] text-emerald-300"
                      aria-hidden="true"
                    >
                      <Globe2 className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en' ? 'Public profile' : 'Perfil público'}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Manage the information customers see and how your barbershop appears in search.'
                          : 'Gere a informação que os clientes veem e a forma como a tua barbearia aparece nas pesquisas.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content border-t border-white/[.07] px-4 py-4 sm:px-5">
                  <PublicProfileSettingsCard
                    directoryVisible={config.is_public_in_directory}
                    onDirectoryVisibilityChange={(visible) =>
                      set({ is_public_in_directory: visible })
                    }
                    canDirectory={canDirectory}
                    onDraftChange={handlePublicProfileDraftChange}
                    saveVersion={publicProfileSaveVersion}
                    saving={saving || planLoading}
                  />
                </div>
              </details>

              <details
                id="settings-notifications-category"
                data-settings-category
                className="settings-v2-panel group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/15 bg-fuchsia-400/[.06] text-fuchsia-300"
                      aria-hidden="true"
                    >
                      <BellRing className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">
                        {locale === 'en' ? 'Notifications' : 'Notificações'}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Manage booking alerts on this device.'
                          : 'Gere os avisos de novas marcações neste dispositivo.'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="settings-accordion-content border-t border-white/[.07] px-4 pb-4 pt-4 sm:px-5">
                  <section id="settings-notifications" className="scroll-mt-24">
                    <div className="space-y-4">
                      <div className="hidden">
                        <h2 className="text-lg font-semibold">
                          {locale === 'en' ? 'Notifications' : 'Notificações'}
                        </h2>
                        <p className="text-sm leading-5 text-zinc-400">
                          {locale === 'en'
                            ? 'Manage operational booking alerts on this device.'
                            : 'Gere neste dispositivo os avisos operacionais de novas marcações.'}
                        </p>
                      </div>
                      <SettingsPushNotificationsPanel />
                    </div>
                  </section>
                </div>
              </details>

              <details
                id="settings-account-category"
                data-settings-category
                className="settings-v2-panel settings-account-security group min-w-0 overflow-hidden rounded-2xl border border-white/[.07] bg-[#111215] shadow-[0_8px_32px_rgba(0,0,0,.16)] transition-colors duration-200"
              >
                <summary className="flex min-h-[5.25rem] cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden sm:px-5">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="account-security-icon" aria-hidden="true">
                      <ShieldCheck className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="account-security-eyebrow">
                        {locale === 'en'
                          ? 'ACCOUNT CONTROL'
                          : 'CONTROLO DA CONTA'}
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold text-zinc-100">
                        {t('settingsPage.accountSecurity')}
                      </span>
                      <span className="mt-1 block max-w-xl text-xs leading-5 text-zinc-400">
                        {locale === 'en'
                          ? 'Manage your email, password, MFA, active session, plan and critical account actions.'
                          : 'Gere o email, a palavra-passe, o MFA, a sessão, o plano e as ações críticas da conta.'}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="account-security-count">
                      {locale === 'en' ? '6 areas' : '6 áreas'}
                    </span>
                    <ChevronDown
                      className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </span>
                </summary>
                <div className="settings-accordion-content space-y-3">
                  <AccountSecuritySettings
                    locale={locale}
                    requireCurrentPassword
                  />
                  <details className="group min-w-0 overflow-hidden rounded-xl border border-white/[.08] bg-black/10">
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.035] text-zinc-400"
                          aria-hidden="true"
                        >
                          <ShieldCheck className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-zinc-100">
                            {locale === 'en'
                              ? 'Current session'
                              : 'Sessão atual'}
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                            {locale === 'en'
                              ? 'Sign out from this device.'
                              : 'Termina a sessão neste dispositivo.'}
                          </span>
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[.07] px-4 py-4 sm:px-5">
                      <section
                        id="settings-account"
                        className="settings-account-security-panel"
                      >
                        <Card className={CARD_CLASS}>
                          <CardContent className="flex flex-col gap-4 p-0 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className="account-security-panel-icon"
                                aria-hidden="true"
                              >
                                <ShieldCheck className="size-4" />
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="account-security-panel-eyebrow">
                                  {locale === 'en'
                                    ? 'ACCOUNT ACCESS'
                                    : 'ACESSO À CONTA'}
                                </p>
                                <p className="text-sm font-medium text-zinc-100">
                                  {locale === 'en'
                                    ? 'Current session'
                                    : 'Sessão atual'}
                                </p>
                                <p className="text-xs leading-5 text-zinc-400">
                                  {locale === 'en'
                                    ? 'Sign out from this device.'
                                    : 'Termina a sessão neste dispositivo.'}
                                </p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void logout()}
                              disabled={logoutLoading}
                              className="min-h-10 w-full shrink-0 rounded-xl border-white/10 bg-white/[.035] sm:w-auto"
                            >
                              <LogOut className="mr-2 size-4" />
                              {logoutLoading
                                ? t('settingsPage.logoutLoading')
                                : t('settingsPage.logout')}
                            </Button>
                          </CardContent>
                        </Card>
                      </section>
                    </div>
                  </details>

                  <details className="group min-w-0 overflow-hidden rounded-xl border border-white/[.08] bg-black/10">
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.035] text-zinc-400"
                          aria-hidden="true"
                        >
                          <CreditCard className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-zinc-100">
                            {t('settingsPage.billingTitle')}
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                            {locale === 'en'
                              ? 'Manage your plan and billing details.'
                              : 'Gere o teu plano e consulta os dados de faturação.'}
                          </span>
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[.07] px-4 py-4 sm:px-5">
                      <section
                        id="settings-billing"
                        className="settings-account-security-panel"
                      >
                        <Card className={CARD_CLASS}>
                          <CardContent className="flex flex-col gap-3 p-0 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className="account-security-panel-icon"
                                aria-hidden="true"
                              >
                                <CreditCard className="size-4" />
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="account-security-panel-eyebrow">
                                  {t('settingsPage.billing')}
                                </p>
                                <h2 className="text-sm font-semibold text-zinc-100">
                                  {t('settingsPage.billingTitle')}
                                </h2>
                                <p className="text-xs leading-5 text-zinc-400">
                                  {locale === 'en'
                                    ? 'Manage your plan and billing details.'
                                    : 'Gere o teu plano e consulta os dados de faturação.'}
                                </p>
                              </div>
                            </div>
                            <Button
                              asChild
                              className="min-h-10 w-full shrink-0 rounded-xl sm:w-auto"
                            >
                              <Link href="/dashboard/billing">
                                {t('settingsPage.openBilling')}
                              </Link>
                            </Button>
                          </CardContent>
                        </Card>
                      </section>
                    </div>
                  </details>

                  <details className="group min-w-0 overflow-hidden rounded-xl border border-white/[.08] bg-black/10">
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden transition-colors duration-200 hover:bg-white/[.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/20 bg-rose-400/[.05] text-rose-200"
                          aria-hidden="true"
                        >
                          <Trash2 className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-rose-100">
                            {t('barbershopDeletion.title')}
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
                            {locale === 'en'
                              ? 'Permanent actions that cannot be undone.'
                              : 'Ações permanentes que não podem ser anuladas.'}
                          </span>
                        </span>
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="border-t border-white/[.07] px-4 py-4 sm:px-5">
                      <section
                        id="settings-danger"
                        className="settings-account-security-panel settings-account-security-panel--danger scroll-mt-24"
                      >
                        <Card className={CARD_CLASS}>
                          <CardContent className="flex flex-col gap-4 p-0 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-3">
                              <span
                                className="account-security-panel-icon account-security-panel-icon--danger"
                                aria-hidden="true"
                              >
                                <Trash2 className="size-4" />
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="account-security-panel-eyebrow account-security-panel-eyebrow--danger">
                                  {locale === 'en'
                                    ? 'DANGER ZONE'
                                    : 'ZONA DE PERIGO'}
                                </p>
                                <p className="text-sm font-semibold text-zinc-100">
                                  {t('barbershopDeletion.title')}
                                </p>
                                <p className="max-w-2xl text-xs leading-5 text-zinc-400">
                                  {t('barbershopDeletion.description')}
                                </p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={() => setDeleteDialogOpen(true)}
                              className="min-h-10 w-full shrink-0 rounded-xl sm:w-auto"
                            >
                              <Trash2 className="mr-2 size-4" />
                              {t('barbershopDeletion.openButton')}
                            </Button>
                          </CardContent>
                        </Card>
                      </section>
                    </div>
                  </details>
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>
      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={closeBarbershopDeletionDialog}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto border border-rose-500/20 bg-[#191919] text-zinc-100">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-200">
              {t('barbershopDeletion.confirmTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              {deleteCodeSent
                ? t('barbershopDeletion.codeDescription')
                : t('barbershopDeletion.confirmDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="delete-barbershop-password"
                className="text-sm font-medium text-zinc-200"
              >
                {t('barbershopDeletion.password')}
              </label>
              <Input
                id="delete-barbershop-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                className={INPUT_CLASS}
                disabled={deleteLoading}
              />
            </div>
            <HCaptchaWidget
              key={deleteCaptchaResetKey}
              resetKey={deleteCaptchaResetKey}
              language={locale === 'en' ? 'en' : 'pt'}
              onTokenChange={handleDeleteCaptchaToken}
            />
            {deleteCodeSent && (
              <div className="space-y-2">
                <label
                  htmlFor="delete-barbershop-code"
                  className="text-sm font-medium text-zinc-200"
                >
                  {t('barbershopDeletion.emailCode')}
                </label>
                <Input
                  id="delete-barbershop-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={deleteCode}
                  onChange={(event) =>
                    setDeleteCode(
                      event.target.value.replace(/\D/g, '').slice(0, 6),
                    )
                  }
                  className={INPUT_CLASS}
                  disabled={deleteLoading}
                />
                <p className="text-xs text-zinc-400">
                  {t('barbershopDeletion.codeExpiry')}
                </p>
              </div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteLoading}
              onClick={() => closeBarbershopDeletionDialog(false)}
            >
              {t('barbershopDeletion.cancel')}
            </AlertDialogCancel>
            {!deleteCodeSent ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => void requestBarbershopDeletionCode()}
                disabled={
                  deleteLoading || !deletePassword || !deleteCaptchaToken
                }
              >
                {deleteLoading ? <Spinner className="mr-2 size-4" /> : null}
                {deleteLoading
                  ? t('barbershopDeletion.sending')
                  : t('barbershopDeletion.sendCode')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                onClick={() => void confirmBarbershopDeletion()}
                disabled={
                  deleteLoading ||
                  !deletePassword ||
                  !deleteCaptchaToken ||
                  deleteCode.length !== 6
                }
              >
                {deleteLoading ? (
                  <Spinner className="mr-2 size-4" />
                ) : (
                  <Trash2 className="mr-2 size-4" />
                )}
                {deleteLoading
                  ? t('barbershopDeletion.deleting')
                  : t('barbershopDeletion.deleteForever')}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
