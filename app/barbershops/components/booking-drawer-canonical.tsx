'use client';

import { isPaidPlan } from '@/lib/billing/plan-tiers';
import { formatDecimal } from '@/lib/format-decimal';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Scissors,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { subscribeToBarbershopAvailabilityChanges } from '@/lib/realtime/availability';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  trackBookingCompleted,
  trackBookingStarted,
  trackBookingStepViewed,
  trackWaitlistJoined,
} from '@/lib/observability/booking-events';
import { getDailySchedule } from '@/lib/scheduling/weekly-schedule';
import {
  getZonedNow,
  getZonedWeekday,
  toZonedDateTimeUtc,
} from '@/lib/bookings/time-zone';
import type {
  BookingDayOption,
  BookingDrawerProps,
  MarketplaceBookingResponse,
  BookingLocation,
  MarketplaceProfessional,
} from '@/types/marketplace/booking';
import type {
  MarketplaceService,
  MarketplaceServiceBundle,
} from '@/types/marketplace/shops';

type Step = 1 | 2 | 3 | 4 | 5;
type CustomerState =
  'idle' | 'checking' | 'suggestion' | 'matched' | 'new' | 'error';
type CustomerLookupField = 'email' | 'phone';
type CustomerSuggestion = {
  lookupToken: string;
  matchedBy: CustomerLookupField;
  customerName: string | null;
  customerEmailHint: string | null;
};
type ServicePrepaymentPreview = {
  lookupKey: string;
  required: boolean;
  amount: number;
};
type ManualPrepaymentInstructions = {
  bookingId: string;
  amount: number;
  mbwayPhone: string;
  expiresAt: string;
};
type BookingReceipt = {
  id: string | null;
  status: 'pending' | 'scheduled';
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildDays(
  locale: 'pt' | 'en',
  timeZone = 'Europe/Lisbon',
  count = 42,
): BookingDayOption[] {
  const dateLocale = locale === 'pt' ? 'pt-PT' : 'en-GB';
  const todayValue = getZonedNow(timeZone).date;
  const [year, month, day] = todayValue.split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day, 12));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() + index);
    const dateStr = [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, '0'),
      String(date.getUTCDate()).padStart(2, '0'),
    ].join('-');
    const localNoon = toZonedDateTimeUtc(dateStr, '12:00', timeZone) ?? date;
    const full = new Intl.DateTimeFormat(dateLocale, {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(localNoon);
    const weekday = getZonedWeekday(dateStr, timeZone) ?? date.getUTCDay();
    return {
      dateStr,
      weekdayShort:
        locale === 'pt'
          ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][weekday]
          : new Intl.DateTimeFormat(dateLocale, { timeZone, weekday: 'short' })
              .format(localNoon)
              .replace('.', '')
              .toUpperCase(),
      dayNumeric: Number(dateStr.slice(8, 10)),
      fullDateFormatted: (full.charAt(0).toUpperCase() + full.slice(1)).replace(
        /\s+de\s+/gi,
        ' ',
      ),
      isToday: index === 0,
    };
  });
}

function formatBirthDate(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function birthDateToDisplay(value: string) {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  return match ? match[3] + '/' + match[2] + '/' + match[1] : '';
}

function birthDateToIso(value: string) {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));
  const date = new Date(year, month - 1, day, 12);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    year < 1900 ||
    date > new Date()
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * One set of colours for the whole drawer. The booking page of a shop can be
 * light or dark; the structure and the contrast are the same in both.
 */
const DRAWER_THEME = {
  light: {
    '--bk-canvas': '#FFFFFF',
    '--bk-surface': '#F2F2F2',
    '--bk-text': '#101010',
    '--bk-muted': '#5C5C5C',
    '--bk-line': '#D4D4D4',
    '--bk-line-strong': '#8A8A8A',
    '--bk-action': '#101010',
    '--bk-action-text': '#FFFFFF',
    '--bk-warn': '#7A4B00',
    '--bk-error': '#A32626',
    colorScheme: 'light',
  },
  dark: {
    '--bk-canvas': '#101010',
    '--bk-surface': '#202020',
    '--bk-text': '#F5F5F5',
    '--bk-muted': '#A3A3A3',
    '--bk-line': '#333333',
    '--bk-line-strong': '#6F6F6F',
    '--bk-action': '#36E6A0',
    '--bk-action-text': '#101010',
    '--bk-warn': '#FCD58A',
    '--bk-error': '#FDA4A4',
    colorScheme: 'dark',
  },
} as const;

/** Shared controls (Button, Input, panels) take the drawer's own colours. */
const DRAWER_CONTROLS = `
[data-slot="drawer-content"][data-booking-theme] { background: var(--bk-canvas); color: var(--bk-text); border-color: var(--bk-line); box-shadow: none; }
@media (min-width: 640px) { [data-slot="drawer-content"][data-booking-theme] { max-width: 44rem; margin-inline: auto; } }
[data-booking-theme] [data-slot="button"] { min-height: 2.75rem; border-radius: var(--silentra-radius-control); box-shadow: none; }
[data-booking-theme] [data-slot="button"][data-variant="default"] { background: var(--bk-action); color: var(--bk-action-text); border-color: transparent; }
[data-booking-theme] [data-slot="button"][data-variant="default"]:hover { background: var(--bk-action); opacity: .88; }
[data-booking-theme] [data-slot="button"][data-variant="default"]:disabled { background: var(--bk-surface); color: var(--bk-muted); opacity: 1; }
[data-booking-theme] [data-slot="button"][data-variant="outline"] { background: transparent; color: var(--bk-text); border-color: var(--bk-line-strong); }
[data-booking-theme] [data-slot="button"][data-variant="ghost"] { color: var(--bk-muted); background: transparent; }
[data-booking-theme] [data-slot="button"]:is([data-variant="outline"], [data-variant="ghost"]):hover { background: var(--bk-surface); color: var(--bk-text); }
[data-booking-theme] [data-slot="button"]:focus-visible { outline: 2px solid var(--bk-text); outline-offset: 2px; }
[data-booking-theme] [data-slot="input"] { min-height: 3.25rem; background: transparent; color: var(--bk-text); border-color: var(--bk-line-strong); font-size: 1rem; }
[data-booking-theme] [data-slot="input"]::placeholder { color: var(--bk-muted); opacity: 1; }
[data-booking-theme] [data-slot="input"]:focus-visible { border-color: var(--bk-text); --tw-ring-color: var(--bk-text); }
[data-booking-theme] .silentra-panel { overflow: visible; border: 0; border-top: 1px solid var(--bk-line); border-radius: 0; background: transparent; padding: 1.25rem 0 0; color: var(--bk-text); }
[data-booking-theme] .silentra-tile { border: 0; background: var(--bk-surface); color: var(--bk-text); }
`;

export function BookingDrawerCanonical({
  shop,
  isOpen,
  onClose,
  onSuccess,
  selectedServiceId = null,
  selectedServiceIds: initialSelectedServiceIds,
  selectedDate = null,
  selectedTime = null,
  selectedProfessionalId = null,
  integrationKey = null,
  integrationToken = null,
  preselectedLocationId = null,
  appearance = 'default',
  colorScheme = 'light',
  requireBirthDate = true,
  cancellationWindowHours = 24,
  minimumBookingNoticeMinutes = 0,
}: BookingDrawerProps) {
  const { t, locale } = useLanguage();
  const drawerTheme =
    DRAWER_THEME[
      appearance === 'agenda' && colorScheme === 'light' ? 'light' : 'dark'
    ];
  // The scroll area keeps its bottom padding for steps without an action bar,
  // so the bar cancels it to sit flush with the drawer edge.
  const stickyActionBarClass =
    'bottom-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] mb-[calc(-1*max(1rem,env(safe-area-inset-bottom)))] pb-[max(1rem,env(safe-area-inset-bottom))]! sm:-bottom-5 sm:-mb-5 border-[var(--bk-line)] bg-[var(--bk-canvas)]';
  const [step, setStep] = useState<Step>(1);
  const bookingStartedRef = useRef(false);
  const lastTrackedStepRef = useRef<number | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const [showAllBookingDays, setShowAllBookingDays] = useState(false);
  const initialServiceSelection = initialSelectedServiceIds?.length
    ? [initialSelectedServiceIds[0]]
    : selectedServiceId
      ? [selectedServiceId]
      : [];
  const [serviceId, setServiceId] = useState<string | null>(
    initialServiceSelection[0] ?? null,
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    initialServiceSelection,
  );
  const [serviceQuantities, setServiceQuantities] = useState<
    Record<string, number>
  >(() => Object.fromEntries(initialServiceSelection.map((id) => [id, 1])));
  const [prepaymentSelected, setPrepaymentSelected] = useState(false);

  const [professional, setProfessional] =
    useState<MarketplaceProfessional | null>(null);
  const [services, setServices] = useState<MarketplaceService[]>([]);
  const [serviceBundles, setServiceBundles] = useState<
    MarketplaceServiceBundle[]
  >([]);
  const [professionals, setProfessionals] = useState<MarketplaceProfessional[]>(
    [],
  );
  const [locations, setLocations] = useState<BookingLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    preselectedLocationId,
  );
  const selectedLocationTimeZone =
    locations.find((location) => location.id === selectedLocationId)
      ?.timezone || 'Europe/Lisbon';
  const days = useMemo(
    () => buildDays(locale, selectedLocationTimeZone),
    [locale, selectedLocationTimeZone],
  );
  const [requiresLocationSelection, setRequiresLocationSelection] =
    useState(false);
  const previousPreselectedLocationIdRef = useRef(preselectedLocationId);
  const [shopPlan, setShopPlan] = useState<
    'free' | 'pro' | 'team' | 'enterprise' | null
  >(shop?.plan ?? null);
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [loadingBookingData, setLoadingBookingData] = useState(false);
  const [selectedDayClosed, setSelectedDayClosed] = useState(false);
  const [dayAvailability, setDayAvailability] = useState<
    Record<
      string,
      { available: boolean; availableSlotsCount?: number; closedDay: boolean }
    >
  >({});
  const [loadingDayAvailability, setLoadingDayAvailability] = useState(false);
  const [verifiedDayAvailabilityKey, setVerifiedDayAvailabilityKey] = useState<
    string | null
  >(null);
  const [dayAvailabilityError, setDayAvailabilityError] = useState(false);
  useEffect(() => {
    if (previousPreselectedLocationIdRef.current === preselectedLocationId)
      return;
    previousPreselectedLocationIdRef.current = preselectedLocationId;
    setSelectedLocationId(preselectedLocationId);
    setDayIndex(0);
    const nextInitialServiceIds = initialSelectedServiceIds?.length
      ? [initialSelectedServiceIds[0]]
      : selectedServiceId
        ? [selectedServiceId]
        : [];
    setServiceId(nextInitialServiceIds[0] ?? null);
    setSelectedServiceIds(nextInitialServiceIds);
    setServiceQuantities(
      Object.fromEntries(nextInitialServiceIds.map((id) => [id, 1])),
    );
    setProfessional(null);
    setSelectedSlot(null);
    setSlots([]);
    setDayAvailability({});
    setVerifiedDayAvailabilityKey(null);
    cacheRef.current.clear();
  }, [initialSelectedServiceIds, preselectedLocationId, selectedServiceId]);

  const [submitting, setSubmitting] = useState(false);
  const bookingIdempotencyRef = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  useEffect(() => {
    if (!isOpen) {
      bookingIdempotencyRef.current = null;
    }
  }, [isOpen]);
  useEffect(() => {
    if (isOpen) return;
    setPrepaymentSelected(false);
  }, [isOpen]);

  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [accountAutofilled, setAccountAutofilled] = useState(false);
  const [customerDetailsEditing, setCustomerDetailsEditing] = useState(false);
  const [customerProfileLookupToken, setCustomerProfileLookupToken] = useState<
    string | null
  >(null);
  const [customerProfileEmailHint, setCustomerProfileEmailHint] = useState<
    string | null
  >(null);
  const [customerProfileHasBirthDate, setCustomerProfileHasBirthDate] =
    useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [customerState, setCustomerState] = useState<CustomerState>('idle');
  const [customerSuggestion, setCustomerSuggestion] =
    useState<CustomerSuggestion | null>(null);
  const [customerProfileConfirming, setCustomerProfileConfirming] =
    useState(false);
  const [manualPrepayment, setManualPrepayment] = useState<
    MarketplaceBookingResponse['manualPrepayment'] | null
  >(null);
  const [prepaymentPreview, setPrepaymentPreview] =
    useState<ServicePrepaymentPreview | null>(null);
  const [prepaymentPreviewStatus, setPrepaymentPreviewStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [waitlistOnly, setWaitlistOnly] = useState(false);
  const [specialHourEnabled, setSpecialHourEnabled] = useState(false);
  const [specialHourMode, setSpecialHourMode] = useState(false);
  const [specialHourTime, setSpecialHourTime] = useState('18:00');
  const [waitlistConsent, setWaitlistConsent] = useState(false);
  const [waitlistAnyProfessional, setWaitlistAnyProfessional] = useState(false);
  const [waitlistTimeWindow, setWaitlistTimeWindow] = useState<
    'any' | 'morning' | 'afternoon' | 'evening'
  >('any');
  const [paymentInstructions, setPaymentInstructions] =
    useState<ManualPrepaymentInstructions | null>(null);
  const [bookingReceipt, setBookingReceipt] = useState<BookingReceipt | null>(
    null,
  );
  const controllerRef = useRef<AbortController | null>(null);
  const customerControllerRef = useRef<AbortController | null>(null);
  const cacheRef = useRef(
    new Map<string, { data: MarketplaceBookingResponse; timestamp: number }>(),
  );
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || !shop?.barbershop_id) return;

    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleAvailabilityRefresh = () => {
      if (disposed) return;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        cacheRef.current.clear();
        setRetryKey((current) => current + 1);
      }, 120);
    };

    const subscription = subscribeToBarbershopAvailabilityChanges({
      barbershopId: shop.barbershop_id,
      onEvent: scheduleAvailabilityRefresh,
      onStatus: (status, error) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          // Initial join and reconnect both revalidate all currently visible
          // booking data against the server's current availability.
          scheduleAvailabilityRefresh();
          return;
        }
        if (
          error ||
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          console.warn('[PUBLIC_BOOKING_REALTIME_STATUS]', {
            status,
            message: error?.message,
          });
        }
      },
    });

    return () => {
      disposed = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      void subscription.unsubscribe();
    };
  }, [isOpen, shop?.barbershop_id]);

  useEffect(() => {
    if (!isOpen || !shop?.id) {
      setSpecialHourEnabled(false);
      setSpecialHourMode(false);
      return;
    }
    const controller = new AbortController();
    void fetch(`/api/shops/${shop.id}/special-hour-settings`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!controller.signal.aborted)
          setSpecialHourEnabled(
            data?.success === true && data.enabled === true,
          );
      })
      .catch(() => {
        if (!controller.signal.aborted) setSpecialHourEnabled(false);
      });
    return () => controller.abort();
  }, [isOpen, shop?.id]);

  useEffect(() => {
    if (isOpen) return;
    setSpecialHourMode(false);
    setSpecialHourTime('18:00');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      bookingStartedRef.current = false;
      lastTrackedStepRef.current = null;
      return;
    }

    if (!bookingStartedRef.current) {
      bookingStartedRef.current = true;
      trackBookingStarted(appearance);
    }

    if (step >= 1 && step <= 4 && lastTrackedStepRef.current !== step) {
      lastTrackedStepRef.current = step;
      trackBookingStepViewed(appearance, step as 1 | 2 | 3 | 4);
    }
  }, [appearance, isOpen, step]);

  useEffect(() => {
    if (!isOpen) return;
    // Each step starts at the top so mobile users never land below the heading.
    scrollAreaRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [isOpen, step]);

  const selectedServices = selectedServiceIds
    .map((id) => services.find((item) => item.id === id))
    .filter((item): item is MarketplaceService => Boolean(item));

  const service =
    selectedServices[0] ??
    services.find((item) => item.id === serviceId) ??
    null;
  const serviceQuantityTotal = selectedServiceIds.reduce(
    (total, id) => total + (serviceQuantities[id] ?? 1),
    0,
  );
  const regularServiceTotalPrice = selectedServices.reduce(
    (total, item) =>
      total + Number(item.price ?? 0) * (serviceQuantities[item.id] ?? 1),
    0,
  );
  const selectedBundle =
    serviceBundles
      .map((bundle) => {
        const bundleCount = bundle.serviceIds.length
          ? Math.min(
              3,
              ...bundle.serviceIds.map((id) => serviceQuantities[id] ?? 0),
            )
          : 0;
        const regularPrice = bundle.serviceIds.reduce((total, id) => {
          const item = selectedServices.find(
            (serviceItem) => serviceItem.id === id,
          );
          return total + Number(item?.price ?? 0);
        }, 0);
        const savingsPerBundle = regularPrice - Number(bundle.price);
        return { ...bundle, bundleCount, regularPrice, savingsPerBundle };
      })
      .filter(
        (bundle) =>
          bundle.isActive &&
          bundle.bundleCount > 0 &&
          bundle.savingsPerBundle > 0 &&
          bundle.serviceIds.every((id) => selectedServiceIds.includes(id)),
      )
      .sort(
        (a, b) =>
          b.savingsPerBundle * b.bundleCount -
          a.savingsPerBundle * a.bundleCount,
      )[0] ?? null;
  const bundleSavings = selectedBundle
    ? selectedBundle.savingsPerBundle * selectedBundle.bundleCount
    : 0;
  const serviceTotalPrice = Math.max(
    0,
    regularServiceTotalPrice - bundleSavings,
  );
  const currencyFormatter = new Intl.NumberFormat(
    locale === 'pt' ? 'pt-PT' : 'en-GB',
    { style: 'currency', currency: 'EUR' },
  );
  const formattedRegularServicePrice = currencyFormatter.format(
    regularServiceTotalPrice,
  );
  const formattedBundleSavings = currencyFormatter.format(bundleSavings);
  const formattedServicePrice = currencyFormatter.format(serviceTotalPrice);
  const serviceTotalDuration = selectedServices.reduce(
    (total, item) =>
      total +
      Math.max(1, Number(item.durationMinutes ?? 30)) *
        (serviceQuantities[item.id] ?? 1),
    0,
  );
  const serviceTotalBuffer =
    professional?.bufferMinutes == null
      ? Math.min(
          120,
          selectedServices.reduce(
            (total, item) =>
              total +
              Math.max(0, Number(item.bufferMinutes ?? 0)) *
                (serviceQuantities[item.id] ?? 1),
            0,
          ),
        )
      : Math.max(0, Math.min(120, Number(professional.bufferMinutes)));
  const effectiveProfessionalBuffer =
    professional?.bufferMinutes == null
      ? serviceTotalBuffer
      : Math.max(0, Math.min(120, Number(professional.bufferMinutes)));

  function updateServiceQuantity(
    targetServiceId: string,
    requestedQuantity: number,
  ) {
    const currentQuantity = serviceQuantities[targetServiceId] ?? 0;
    const nextQuantity = Math.max(
      0,
      Math.min(5, Math.floor(requestedQuantity)),
    );
    const nextTotal = serviceQuantityTotal - currentQuantity + nextQuantity;
    const nextIdsForDuration =
      nextQuantity === 0
        ? selectedServiceIds.filter((id) => id !== targetServiceId)
        : selectedServiceIds.includes(targetServiceId)
          ? selectedServiceIds
          : [...selectedServiceIds, targetServiceId];
    const nextDuration = nextIdsForDuration.reduce((total, id) => {
      const serviceItem = services.find((item) => item.id === id);
      const quantity =
        id === targetServiceId ? nextQuantity : (serviceQuantities[id] ?? 1);
      return (
        total +
        Math.max(1, Number(serviceItem?.durationMinutes ?? 30)) * quantity
      );
    }, 0);
    if (nextDuration > 1440) {
      toast.error(
        locale === 'pt'
          ? 'A duração total não pode ultrapassar 24 horas.'
          : 'The total duration cannot exceed 24 hours.',
      );
      return;
    }
    if (nextTotal > 10) {
      toast.error(
        locale === 'pt'
          ? 'Podes incluir até 10 unidades por marcação.'
          : 'You can include up to 10 service units per booking.',
      );
      return;
    }
    const nextIds =
      nextQuantity === 0
        ? selectedServiceIds.filter((id) => id !== targetServiceId)
        : selectedServiceIds.includes(targetServiceId)
          ? selectedServiceIds
          : [...selectedServiceIds, targetServiceId];
    if (nextIds.length === 0) {
      toast.error(
        locale === 'pt'
          ? 'Mantém pelo menos um serviço na marcação.'
          : 'Keep at least one service in the booking.',
      );
      return;
    }
    setServiceQuantities((current) => {
      const next = { ...current };
      if (nextQuantity === 0) delete next[targetServiceId];
      else next[targetServiceId] = nextQuantity;
      return next;
    });
    setSelectedServiceIds(nextIds);
    setServiceId((current) =>
      current && nextIds.includes(current) ? current : nextIds[0],
    );
    setProfessional(null);
    setSelectedSlot(null);
    setSlots([]);
    setDayAvailability({});
    setVerifiedDayAvailabilityKey(null);
    cacheRef.current.clear();
  }
  const slotPeriods = [
    {
      key: 'morning',
      label: locale === 'pt' ? 'Manhã' : 'Morning',
      slots: slots.filter((slot) => Number(slot.slice(0, 2)) < 12),
    },
    {
      key: 'afternoon',
      label: locale === 'pt' ? 'Tarde' : 'Afternoon',
      slots: slots.filter(
        (slot) =>
          Number(slot.slice(0, 2)) >= 12 && Number(slot.slice(0, 2)) < 18,
      ),
    },
    {
      key: 'evening',
      label: locale === 'pt' ? 'Final do dia' : 'Evening',
      slots: slots.filter((slot) => Number(slot.slice(0, 2)) >= 18),
    },
  ].filter((period) => period.slots.length > 0);
  const recommendedSlot = slots[0] ?? null;

  const prepaymentLookupKey = [
    shop?.id ?? '',
    selectedServiceIds.join(','),
    JSON.stringify(serviceQuantities),
    selectedBundle?.id ?? '',
    selectedBundle?.price ?? '',
    selectedBundle?.serviceIds.join(',') ?? '',
    customerProfileLookupToken ?? email.trim().toLowerCase(),
    phone.replace(/\D/g, ''),
  ].join('|');
  const hasScopedPrepayment = selectedServices.some(
    (item) =>
      item.prepaymentEnabled === true &&
      (item.prepaymentScope ?? 'all') !== 'all',
  );
  const currentPrepaymentPreview =
    prepaymentPreview?.lookupKey === prepaymentLookupKey
      ? prepaymentPreview
      : null;
  const prepaymentPolicyPending =
    hasScopedPrepayment && !currentPrepaymentPreview;
  const prepaymentIsMandatory =
    selectedServices.some(
      (item) =>
        item.prepaymentEnabled === true &&
        (item.prepaymentScope ?? 'all') === 'all',
    ) || currentPrepaymentPreview?.required === true;
  const configuredRequiredPrepayment = selectedServices.reduce(
    (total, item) => {
      if (!item.prepaymentEnabled || (item.prepaymentScope ?? 'all') !== 'all')
        return total;
      const priceCents = Math.round(Number(item.price ?? 0) * 100);
      const amount =
        item.prepaymentAmountType === 'percentage'
          ? Math.round((priceCents * Number(item.prepaymentAmount ?? 0)) / 100)
          : item.prepaymentAmountType === 'fixed'
            ? Math.round(Number(item.prepaymentAmount ?? 0) * 100)
            : priceCents;
      return total + amount * (serviceQuantities[item.id] ?? 1);
    },
    0,
  );
  const servicePrepaymentAmount = currentPrepaymentPreview?.required
    ? Number(currentPrepaymentPreview.amount ?? 0)
    : configuredRequiredPrepayment / 100;
  const prepaymentActionSelected = prepaymentSelected || prepaymentIsMandatory;
  const safeCancellationWindowHours = Math.max(
    0,
    Math.min(720, Math.round(Number(cancellationWindowHours) || 0)),
  );
  const safeMinimumBookingNoticeMinutes = Math.max(
    0,
    Math.min(43200, Math.round(Number(minimumBookingNoticeMinutes) || 0)),
  );
  const minimumNoticeLabel = (() => {
    const hours = Math.floor(safeMinimumBookingNoticeMinutes / 60);
    const minutes = safeMinimumBookingNoticeMinutes % 60;
    if (hours && minutes)
      return locale === 'en'
        ? `${hours} h ${minutes} min`
        : `${hours} h ${minutes} min`;
    if (hours) return `${hours} h`;
    return `${minutes} min`;
  })();
  // Day-off state is derived from the selected barber's effective weekly
  // schedule. Before a barber is selected, a date is closed only if every
  // available barber is off that weekday.
  const isDayOffForBookingDay = (day: BookingDayOption) => {
    const weekday = new Date(`${day.dateStr}T12:00:00`).getDay();
    const scheduleOwners = professional ? [professional] : professionals;
    return (
      scheduleOwners.length > 0 &&
      scheduleOwners.every((item) =>
        item.weekly_schedule
          ? getDailySchedule(item.weekly_schedule, weekday).day_off
          : false,
      )
    );
  };
  const availableDays = days;
  const firstOpenDayIndex = 0;
  const currentDay = availableDays[dayIndex] ?? null;

  const dayAvailabilityRequestKey = [
    shop?.id ?? '',
    selectedLocationId ?? 'default-location',
    selectedServiceIds.join(','),
    JSON.stringify(serviceQuantities),
    professional?.id ?? 'all-professionals',
    days[0]?.dateStr ?? '',
    days[days.length - 1]?.dateStr ?? '',
  ].join('|');
  const dayAvailabilityReady =
    verifiedDayAvailabilityKey === dayAvailabilityRequestKey;
  const currentProfessionalSchedule = professional?.weekly_schedule;
  const currentDaySchedule =
    currentDay && currentProfessionalSchedule
      ? getDailySchedule(
          currentProfessionalSchedule,
          new Date(`${currentDay.dateStr}T12:00:00`).getDay(),
        )
      : null;
  const currentDayWorkEnd =
    currentDaySchedule && !currentDaySchedule.day_off
      ? currentDaySchedule.work_intervals.reduce<string | null>(
          (latestEnd, interval) =>
            !latestEnd || interval.end > latestEnd ? interval.end : latestEnd,
          null,
        )
      : null;
  const currentDayClosed = currentDay
    ? isDayOffForBookingDay(currentDay) ||
      dayAvailability[currentDay.dateStr]?.closedDay === true
    : false;
  const getDayStatus = (day: BookingDayOption) => {
    const availability = dayAvailability[day.dateStr];
    const dayOff =
      isDayOffForBookingDay(day) || availability?.closedDay === true;
    const noSlots = availability?.available === false && !dayOff;
    const needsService = selectedServiceIds.length === 0;
    const checking = Boolean(
      selectedServiceIds.length && loadingDayAvailability,
    );
    const unverified = Boolean(
      selectedServiceIds.length &&
      !dayAvailabilityReady &&
      !loadingDayAvailability &&
      !dayAvailabilityError,
    );
    const verificationFailed = Boolean(
      selectedServiceIds.length && dayAvailabilityError,
    );
    return {
      dayOff,
      noSlots,
      availableSlotsCount: availability?.availableSlotsCount ?? 0,
      needsService,
      checking,
      unverified,
      verificationFailed,
      unavailable: dayOff || noSlots,
      disabled:
        dayOff ||
        noSlots ||
        needsService ||
        checking ||
        unverified ||
        verificationFailed,
    };
  };
  const currentDayStatus = currentDay ? getDayStatus(currentDay) : null;
  const currentDayUnavailable = currentDayStatus?.disabled ?? true;

  useEffect(() => {
    if (!isOpen || professionals.length === 0) return;
    const selectedDay = days[dayIndex];
    if (!selectedDay || !isDayOffForBookingDay(selectedDay)) return;

    const nextOpenIndex = days.findIndex(
      (day, index) => index >= dayIndex && !isDayOffForBookingDay(day),
    );
    const firstOpenIndex = days.findIndex((day) => !isDayOffForBookingDay(day));
    const targetIndex = nextOpenIndex >= 0 ? nextOpenIndex : firstOpenIndex;
    if (targetIndex >= 0) {
      setDayIndex(targetIndex);
      setSelectedSlot(null);
    }
  }, [dayIndex, days, isOpen, professional, professionals]);

  useEffect(() => {
    if (
      !isOpen ||
      step !== 3 ||
      loadingDayAvailability ||
      !currentDay ||
      !Object.keys(dayAvailability).length
    )
      return;
    if (dayAvailability[currentDay.dateStr]?.available !== false) return;

    const nextAvailableIndex = days.findIndex(
      (day) =>
        dayAvailability[day.dateStr]?.available === true &&
        !isDayOffForBookingDay(day),
    );
    if (nextAvailableIndex >= 0 && nextAvailableIndex !== dayIndex) {
      setDayIndex(nextAvailableIndex);
      setSelectedSlot(null);
    }
  }, [
    currentDay?.dateStr,
    dayAvailability,
    dayIndex,
    days,
    isOpen,
    loadingDayAvailability,
    step,
    professional,
    professionals,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const requestedDayIndex = selectedDate
      ? availableDays.findIndex((day) => day.dateStr === selectedDate)
      : -1;
    setStep(1);
    setShowAllBookingDays(false);
    setDayIndex(
      requestedDayIndex >= 0
        ? requestedDayIndex
        : firstOpenDayIndex >= 0
          ? firstOpenDayIndex
          : 0,
    );
    const nextInitialServiceIds = initialSelectedServiceIds?.length
      ? [initialSelectedServiceIds[0]]
      : selectedServiceId
        ? [selectedServiceId]
        : [];
    setServiceId(nextInitialServiceIds[0] ?? null);
    setSelectedServiceIds(nextInitialServiceIds);
    setServiceQuantities(
      Object.fromEntries(nextInitialServiceIds.map((id) => [id, 1])),
    );
    setProfessional(null);
    setServices([]);
    setProfessionals([]);
    setLocations([]);
    setSelectedLocationId(null);
    setShopPlan(shop?.plan ?? null);
    setSlots([]);
    setSelectedSlot(null);
    setSelectedDayClosed(false);
    setLoadingAvailability(false);
    setLoadingBookingData(false);
    setSubmitting(false);
    setError('');
    setRetryKey(0);
    setName('');
    setPhone('');
    setEmail('');
    setBirthDate('');
    setCustomerNote('');
    setAccountAutofilled(false);
    setTermsAccepted(false);
    setCustomerProfileLookupToken(null);
    setCustomerProfileEmailHint(null);
    setCustomerProfileHasBirthDate(false);
    setCustomerDetailsEditing(false);
    setCustomerState('idle');
    setCustomerSuggestion(null);
    setCustomerProfileConfirming(false);
    setManualPrepayment(null);
    setPrepaymentSelected(false);
    setPrepaymentPreview(null);
    setPrepaymentPreviewStatus('idle');
    setPaymentInstructions(null);
    setBookingReceipt(null);
    setWaitlistOnly(false);
    setWaitlistConsent(false);
    controllerRef.current?.abort();
    customerControllerRef.current?.abort();
    cacheRef.current.clear();
  }, [
    availableDays,
    firstOpenDayIndex,
    isOpen,
    shop?.id,
    shop?.plan,
    integrationKey,
    selectedDate,
    selectedProfessionalId,
    selectedServiceId,
    selectedTime,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    void fetch('/api/customer-portal/preferences', {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (response.status === 401) return null;
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return null;
        return data as {
          email?: string;
          fullName?: string;
          phone?: string;
          birthDate?: string | null;
          autoFillEnabled?: boolean;
        };
      })
      .then((preferences) => {
        if (controller.signal.aborted || !preferences?.autoFillEnabled) return;
        const fullName = preferences.fullName?.trim() ?? '';
        const phoneNumber = preferences.phone?.trim() ?? '';
        const customerEmail = preferences.email?.trim() ?? '';
        const dateOfBirth = preferences.birthDate
          ? birthDateToDisplay(preferences.birthDate)
          : '';
        setName((current) => current.trim() || fullName);
        setPhone((current) => current.trim() || phoneNumber);
        setEmail((current) => current.trim() || customerEmail);
        setBirthDate((current) => current.trim() || dateOfBirth);
        if (fullName || phoneNumber || customerEmail || dateOfBirth)
          setAccountAutofilled(true);
      })
      .catch(() => {
        // Public booking remains available when the customer is not signed in.
      });
    return () => controller.abort();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shop || !days[0]) return;
    const controller = new AbortController();
    const bookingQuery = new URLSearchParams({ date: days[0].dateStr });
    if (selectedLocationId) bookingQuery.set('locationId', selectedLocationId);
    if (selectedServiceIds.length) {
      bookingQuery.set('serviceIds', selectedServiceIds.join(','));
      bookingQuery.set('serviceQuantities', JSON.stringify(serviceQuantities));
    }
    if (integrationKey) bookingQuery.set('integrationKey', integrationKey);
    setLoadingBookingData(true);
    setError('');
    const bookingDataUrl = integrationKey
      ? `/api/v1/booking-integrations/${encodeURIComponent(integrationKey)}/availability?${bookingQuery.toString()}`
      : `/api/shops/${shop.id}/booking-data?${bookingQuery.toString()}`;
    void fetch(bookingDataUrl, {
      signal: controller.signal,
      cache: 'no-store',
      ...(integrationToken
        ? { headers: { 'X-Silentra-Embed-Session': integrationToken } }
        : {}),
    })
      .then(async (response) => {
        const responseData = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            responseData?.error || t('bookingDrawer.loadBarbersError'),
          );
        return responseData as MarketplaceBookingResponse;
      })
      .then((responseData) => {
        if (controller.signal.aborted) return;
        const loadedLocations = responseData.locations ?? [];
        setLocations(loadedLocations);
        const loadedLocationIds = new Set(
          loadedLocations.map((item) => item.id),
        );
        if (selectedLocationId && !loadedLocationIds.has(selectedLocationId)) {
          setSelectedLocationId(null);
          setServiceId(null);
          setSelectedServiceIds([]);
          setServiceQuantities({});
          setProfessional(null);
          setSelectedSlot(null);
          setSlots([]);
          return;
        }
        if (!selectedLocationId && responseData.selectedLocationId) {
          setSelectedLocationId(responseData.selectedLocationId);
        }

        const loadedServices = responseData.services ?? [];
        setServiceBundles(responseData.bundles ?? []);
        const loadedProfessionals = responseData.professionals ?? [];
        setLocations(responseData.locations ?? []);
        setRequiresLocationSelection(
          responseData.requiresLocationSelection === true,
        );
        if (
          responseData.selectedLocationId &&
          responseData.selectedLocationId !== selectedLocationId
        ) {
          setSelectedLocationId(responseData.selectedLocationId);
        }
        setShopPlan(responseData.plan ?? shop?.plan ?? 'free');
        setServices(loadedServices);
        setServiceId((current) =>
          current && loadedServices.some((item) => item.id === current)
            ? current
            : null,
        );
        const availableServiceIds = new Set(
          loadedServices.map((item) => item.id),
        );
        setSelectedServiceIds((current) => {
          const next = current.filter((id) => availableServiceIds.has(id));
          return next.length === current.length ? current : next;
        });
        setServiceQuantities((current) => {
          const nextEntries = Object.entries(current).filter(([id]) =>
            availableServiceIds.has(id),
          );
          return nextEntries.length === Object.keys(current).length
            ? current
            : Object.fromEntries(nextEntries);
        });
        setProfessionals(loadedProfessionals);
        const requestedProfessional = selectedProfessionalId
          ? loadedProfessionals.find(
              (item) => item.id === selectedProfessionalId,
            )
          : null;
        setProfessional((current) => {
          const canPerformSelectedServices = (item: MarketplaceProfessional) =>
            item.acceptsMultipleServices !== false ||
            selectedServiceIds.length === 1;
          if (
            requestedProfessional &&
            canPerformSelectedServices(requestedProfessional)
          )
            return requestedProfessional;
          if (
            current &&
            loadedProfessionals.some(
              (item) =>
                item.id === current.id && canPerformSelectedServices(item),
            )
          ) {
            return current;
          }
          const eligibleProfessionals = loadedProfessionals.filter(
            canPerformSelectedServices,
          );
          return eligibleProfessionals.length === 1
            ? eligibleProfessionals[0]
            : null;
        });
        if (
          selectedProfessionalId &&
          !loadedProfessionals.some(
            (item) => item.id === selectedProfessionalId,
          )
        ) {
          setStep(1);
        }
        setManualPrepayment(
          responseData.manualPrepayment?.enabled
            ? responseData.manualPrepayment
            : null,
        );
      })
      .catch((reason) => {
        if (reason?.name !== 'AbortError')
          setError(
            reason instanceof Error
              ? reason.message
              : t('bookingDrawer.loadBarbersError'),
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingBookingData(false);
      });
    return () => controller.abort();
  }, [
    appearance,
    days,
    isOpen,
    retryKey,
    selectedLocationId,
    selectedProfessionalId,
    selectedServiceIds,
    serviceQuantities,
    shop,
  ]);

  useEffect(() => {
    if (
      !isOpen ||
      step !== 3 ||
      !shop ||
      !days[0] ||
      selectedServiceIds.length === 0 ||
      professionals.length === 0
    ) {
      setDayAvailability({});
      setLoadingDayAvailability(false);
      setVerifiedDayAvailabilityKey(null);
      setDayAvailabilityError(false);
      return;
    }

    const controller = new AbortController();
    const query = new URLSearchParams({
      date: days[0].dateStr,
      serviceId: selectedServiceIds[0] ?? '',
      serviceIds: selectedServiceIds.join(','),
      serviceQuantities: JSON.stringify(serviceQuantities),
      availabilityOverview: '1',
    });
    if (selectedLocationId) query.set('locationId', selectedLocationId);
    if (integrationKey) query.set('integrationKey', integrationKey);
    if (professional?.id) query.set('professionalId', professional.id);
    if (selectedLocationId) query.set('locationId', selectedLocationId);

    setDayAvailability({});
    setVerifiedDayAvailabilityKey(null);
    setDayAvailabilityError(false);
    setLoadingDayAvailability(true);
    const availabilityUrl = integrationKey
      ? `/api/v1/booking-integrations/${encodeURIComponent(integrationKey)}/availability?${query.toString()}`
      : `/api/shops/${shop.id}/booking-data?${query.toString()}`;
    void fetch(availabilityUrl, {
      signal: controller.signal,
      cache: 'no-store',
      ...(integrationToken
        ? { headers: { 'X-Silentra-Embed-Session': integrationToken } }
        : {}),
    })
      .then(async (response) => {
        const responseData = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            responseData?.error || t('bookingDrawer.loadTimesError'),
          );
        return responseData as MarketplaceBookingResponse & {
          dayAvailability?: Record<
            string,
            {
              available: boolean;
              availableSlotsCount: number;
              closedDay: boolean;
            }
          >;
        };
      })
      .then((responseData) => {
        if (controller.signal.aborted) return;
        const overview = responseData.dayAvailability;
        if (
          !overview ||
          !days.every((day) => {
            const status = overview[day.dateStr];
            return (
              status &&
              typeof status.available === 'boolean' &&
              typeof status.closedDay === 'boolean' &&
              typeof status.availableSlotsCount === 'number'
            );
          })
        ) {
          throw new Error(
            locale === 'pt'
              ? 'Não foi possível confirmar a disponibilidade para todos os dias.'
              : 'Could not verify availability for every day.',
          );
        }
        setDayAvailability(overview);
        setVerifiedDayAvailabilityKey(dayAvailabilityRequestKey);
      })
      .catch((reason) => {
        if (reason?.name !== 'AbortError') {
          setDayAvailability({});
          setVerifiedDayAvailabilityKey(null);
          setDayAvailabilityError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDayAvailability(false);
      });

    return () => controller.abort();
  }, [
    days,
    dayAvailabilityRequestKey,
    isOpen,
    locale,
    professional?.id,
    professionals.length,
    retryKey,
    selectedServiceIds,
    serviceQuantities,
    selectedLocationId,
    shop?.id,
    step,
  ]);

  useEffect(() => {
    if (
      !isOpen ||
      step !== 3 ||
      !shop ||
      !currentDay ||
      !professional ||
      selectedServices.length === 0
    ) {
      setSlots([]);
      setSelectedDayClosed(false);
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const key = `${shop.id}|${selectedLocationId ?? 'default-location'}|${professional.id}|${selectedServiceIds.join(',')}|${JSON.stringify(serviceQuantities)}|${currentDay.dateStr}`;
    const cached = cacheRef.current.get(key);
    if (cached && Date.now() - cached.timestamp < 8000) {
      const cachedSlots = cached.data.availableSlots ?? [];
      setSlots(cachedSlots);
      setSelectedDayClosed(cached.data.closedDay === true);
      setSelectedSlot(
        selectedDate === currentDay.dateStr &&
          selectedTime &&
          cachedSlots.includes(selectedTime)
          ? selectedTime
          : null,
      );
      setLoadingAvailability(false);
      return () => controller.abort();
    }
    setLoadingAvailability(true);
    setSelectedDayClosed(false);
    setError('');
    const slotQuery = new URLSearchParams({
      date: currentDay.dateStr,
      professionalId: professional.id,
      serviceId: service.id,
      serviceIds: selectedServiceIds.join(','),
      serviceQuantities: JSON.stringify(serviceQuantities),
    });
    if (selectedLocationId) slotQuery.set('locationId', selectedLocationId);
    if (integrationKey) slotQuery.set('integrationKey', integrationKey);
    const availabilityUrl = integrationKey
      ? `/api/v1/booking-integrations/${encodeURIComponent(integrationKey)}/availability?${slotQuery.toString()}`
      : `/api/shops/${shop.id}/booking-data?${slotQuery.toString()}`;
    void fetch(availabilityUrl, {
      signal: controller.signal,
      cache: 'no-store',
      ...(integrationToken
        ? { headers: { 'X-Silentra-Embed-Session': integrationToken } }
        : {}),
    })
      .then(async (response) => {
        const responseData = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            responseData?.error || t('bookingDrawer.loadTimesError'),
          );
        return responseData as MarketplaceBookingResponse;
      })
      .then((responseData) => {
        if (controller.signal.aborted) return;
        cacheRef.current.set(key, {
          data: responseData,
          timestamp: Date.now(),
        });
        const availableSlots = responseData.availableSlots ?? [];
        setSlots(availableSlots);
        setSelectedDayClosed(responseData.closedDay === true);
        setSelectedSlot(
          selectedDate === currentDay.dateStr &&
            selectedTime &&
            availableSlots.includes(selectedTime)
            ? selectedTime
            : null,
        );
      })
      .catch((reason) => {
        if (reason?.name !== 'AbortError')
          setError(
            reason instanceof Error
              ? reason.message
              : t('bookingDrawer.loadTimesError'),
          );
      })
      .finally(
        () => !controller.signal.aborted && setLoadingAvailability(false),
      );
    return () => controller.abort();
  }, [
    currentDay?.dateStr,
    isOpen,
    professional,
    retryKey,
    selectedDate,
    selectedLocationId,
    selectedTime,
    service,
    selectedServiceIds,
    serviceQuantities,
    selectedLocationId,
    shop,
    step,
  ]);

  const customerLookupValue = phone.trim();
  const customerProfileReady =
    waitlistOnly ||
    customerState === 'new' ||
    customerState === 'error' ||
    customerState === 'matched';
  const customerDetailsVisible =
    waitlistOnly ||
    customerState === 'new' ||
    customerState === 'error' ||
    (customerState === 'matched' && customerDetailsEditing);

  useEffect(() => {
    if (!isOpen || step !== 4 || !shop) return;
    const normalizedPhone = customerLookupValue;
    const validLookup = normalizedPhone.replace(/\D/g, '').length >= 7;

    if (!validLookup) {
      customerControllerRef.current?.abort();
      setCustomerSuggestion(null);
      setCustomerState('idle');
      return;
    }

    const timeout = window.setTimeout(() => {
      customerControllerRef.current?.abort();
      const controller = new AbortController();
      customerControllerRef.current = controller;
      setCustomerSuggestion(null);
      setCustomerState('checking');
      void fetch('/api/bookings/customer-profile', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'lookup',
          shopId: shop.id,
          lookupBy: 'phone',
          value: normalizedPhone,
        }),
      })
        .then(async (response) => {
          const responseData = await response.json().catch(() => ({}));
          if (!response.ok || !responseData.success)
            throw new Error(
              responseData?.error || t('bookingDrawer.verifyCustomerError'),
            );
          return responseData as {
            matched?: boolean;
            matchedBy?: CustomerLookupField;
            lookupToken?: string;
            customerName?: string | null;
            customerEmailHint?: string | null;
          };
        })
        .then((responseData) => {
          if (controller.signal.aborted) return;
          if (
            responseData.matched &&
            responseData.lookupToken &&
            responseData.matchedBy
          ) {
            setCustomerSuggestion({
              lookupToken: responseData.lookupToken,
              matchedBy: responseData.matchedBy,
              customerName: responseData.customerName ?? null,
              customerEmailHint: responseData.customerEmailHint ?? null,
            });
            setCustomerState('suggestion');
          } else {
            setCustomerSuggestion(null);
            setCustomerState('new');
          }
        })
        .catch((reason) => {
          if (reason?.name !== 'AbortError') {
            setCustomerSuggestion(null);
            setCustomerState('error');
          }
        });
    }, 500);

    return () => {
      window.clearTimeout(timeout);
      customerControllerRef.current?.abort();
    };
  }, [customerLookupValue, isOpen, shop?.id, step]);

  useEffect(() => {
    if (!isOpen || step !== 4 || !shop || !service || !hasScopedPrepayment) {
      setPrepaymentPreview(null);
      setPrepaymentPreviewStatus('idle');
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    if (
      (!customerProfileLookupToken && !EMAIL_PATTERN.test(normalizedEmail)) ||
      normalizedPhone.replace(/\D/g, '').length < 7
    ) {
      setPrepaymentPreview(null);
      setPrepaymentPreviewStatus('idle');
      return;
    }

    const lookupKey = [
      shop.id,
      selectedServiceIds.join(','),
      JSON.stringify(serviceQuantities),
      selectedBundle?.id ?? '',
      selectedBundle?.price ?? '',
      selectedBundle?.serviceIds.join(',') ?? '',
      customerProfileLookupToken ?? normalizedEmail,
      normalizedPhone.replace(/\D/g, ''),
    ].join('|');
    const controller = new AbortController();
    setPrepaymentPreview(null);
    setPrepaymentPreviewStatus('loading');
    const timeout = window.setTimeout(() => {
      void fetch('/api/bookings/customer-profile', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'prepayment-preview',
          shopId: shop.id,
          serviceIds: selectedServiceIds,
          serviceQuantities,
          ...(selectedBundle
            ? {
                bundleId: selectedBundle.id,
                bundlePrice: selectedBundle.price,
                bundleServiceIds: selectedBundle.serviceIds,
              }
            : {}),
          ...(customerProfileLookupToken
            ? { lookupToken: customerProfileLookupToken }
            : { email: normalizedEmail }),
          phone: normalizedPhone,
        }),
      })
        .then(async (response) => {
          const responseData = await response.json().catch(() => ({}));
          if (!response.ok || !responseData.success)
            throw new Error(
              responseData?.error || t('bookingDrawer.verifyCustomerError'),
            );
          return responseData as {
            required?: boolean;
            amount?: number;
          };
        })
        .then((responseData) => {
          if (controller.signal.aborted) return;
          setPrepaymentPreview({
            lookupKey,
            required: responseData.required === true,
            amount: Number(responseData.amount ?? 0),
          });
          setPrepaymentPreviewStatus('ready');
        })
        .catch((reason) => {
          if (reason?.name !== 'AbortError') {
            setPrepaymentPreview(null);
            setPrepaymentPreviewStatus('error');
          }
        });
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    customerProfileLookupToken,
    email,
    isOpen,
    phone,
    selectedServiceIds,
    hasScopedPrepayment,
    shop?.id,
    step,
    t,
  ]);

  async function confirmCustomerProfile() {
    if (!shop || !customerSuggestion || customerProfileConfirming) return;
    customerControllerRef.current?.abort();
    const controller = new AbortController();
    customerControllerRef.current = controller;
    let confirmationTimedOut = false;
    const timeout = window.setTimeout(() => {
      confirmationTimedOut = true;
      controller.abort();
    }, 15_000);
    setCustomerProfileConfirming(true);
    setCustomerState('checking');

    try {
      const response = await fetch('/api/bookings/customer-profile', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          shopId: shop.id,
          lookupToken: customerSuggestion.lookupToken,
        }),
      });
      const responseData = await response.json().catch(() => ({}));
      if (!response.ok || !responseData.success || !responseData.profile) {
        const message =
          responseData?.error || t('bookingDrawer.verifyCustomerError');
        if (response.status === 410 || response.status === 404) {
          setCustomerSuggestion(null);
          setCustomerState('new');
          toast.error(message);
          return;
        }
        throw new Error(message);
      }

      const profile = responseData.profile as {
        name?: string;
        hasEmail?: boolean;
        hasBirthDate?: boolean;
      };
      const canUseStoredProfile =
        Boolean(profile.name?.trim()) &&
        profile.hasEmail === true &&
        (!requireBirthDate || profile.hasBirthDate === true);
      setName(profile.name?.trim() || customerSuggestion.customerName || '');
      setCustomerProfileEmailHint(customerSuggestion.customerEmailHint);
      setCustomerProfileHasBirthDate(profile.hasBirthDate === true);
      setEmail('');
      setBirthDate('');
      setCustomerProfileLookupToken(
        canUseStoredProfile ? customerSuggestion.lookupToken : null,
      );
      setCustomerSuggestion(null);
      setCustomerState('matched');
      setCustomerDetailsEditing(!canUseStoredProfile);
      setAccountAutofilled(canUseStoredProfile);
      toast.success(t('bookingDrawer.profileAutofilled'));
    } catch (reason) {
      if (reason instanceof Error && reason.name === 'AbortError') {
        if (confirmationTimedOut) {
          setCustomerState('suggestion');
          toast.error(
            locale === 'pt'
              ? 'A confirmação demorou demasiado. Tenta novamente.'
              : 'Confirmation timed out. Please try again.',
          );
        }
        return;
      }
      setCustomerState('suggestion');
      toast.error(
        reason instanceof Error
          ? reason.message
          : t('bookingDrawer.verifyCustomerError'),
      );
    } finally {
      window.clearTimeout(timeout);
      if (customerControllerRef.current === controller) {
        customerControllerRef.current = null;
      }
      setCustomerProfileConfirming(false);
    }
  }

  function declineCustomerProfile() {
    if (customerProfileConfirming) return;
    setCustomerSuggestion(null);
    setCustomerProfileLookupToken(null);
    setCustomerProfileEmailHint(null);
    setCustomerProfileHasBirthDate(false);
    setCustomerState('new');
    setCustomerDetailsEditing(true);
  }

  const canContinueOne = Boolean(
    (!requiresLocationSelection || Boolean(selectedLocationId)) &&
    selectedServices.length > 0 &&
    (locations.length === 0 || Boolean(selectedLocationId)) &&
    !loadingBookingData,
  );
  const canContinueTwo = Boolean(
    professional &&
    currentDay &&
    selectedSlot &&
    !currentDayUnavailable &&
    !loadingDayAvailability &&
    dayAvailabilityReady &&
    !dayAvailabilityError,
  );

  function continueOne() {
    if (requiresLocationSelection && !selectedLocationId)
      return toast.error(
        locale === 'pt'
          ? 'Escolhe primeiro a localização.'
          : 'Choose a location first.',
      );
    if (selectedServices.length === 0)
      return toast.error(t('bookingDrawer.chooseService'));
    setStep(2);
  }

  function continueProfessional() {
    if (selectedServices.length === 0)
      return toast.error(t('bookingDrawer.chooseService'));
    if (serviceTotalDuration > 1440)
      return toast.error(
        locale === 'pt'
          ? 'A duração total não pode ultrapassar 24 horas.'
          : 'The total duration cannot exceed 24 hours.',
      );
    setStep(3);
  }

  function continueTwo() {
    if (loadingDayAvailability || !dayAvailabilityReady || dayAvailabilityError)
      return toast.error(
        locale === 'pt'
          ? 'Ainda não foi possível confirmar todas as vagas. Tenta novamente.'
          : 'Availability has not been fully verified yet. Please retry.',
      );
    if (currentDayUnavailable)
      return toast.error(
        currentDayClosed
          ? locale === 'pt'
            ? 'O barbeiro está de folga neste dia. Escolhe outra data.'
            : 'This barber is off on this day. Choose another date.'
          : locale === 'pt'
            ? 'Este dia já não tem horários disponíveis. Escolhe outra data.'
            : 'There are no available times on this day. Choose another date.',
      );
    if (!selectedSlot)
      return toast.error(t('bookingDrawer.chooseAvailableTime'));
    setStep(4);
  }

  function continueToReview() {
    if (
      !phone.trim() ||
      ((!customerProfileLookupToken || waitlistOnly) &&
        (!name.trim() || !email.trim()))
    )
      return toast.error(t('bookingDrawer.requiredFields'));
    if (email.trim() && !EMAIL_PATTERN.test(email.trim().toLowerCase()))
      return toast.error(
        locale === 'pt'
          ? 'Introduz um email válido.'
          : 'Enter a valid email address.',
      );
    if (phone.replace(/\D/g, '').length < 7)
      return toast.error(
        locale === 'pt'
          ? 'Introduz um número de telemóvel válido.'
          : 'Enter a valid phone number.',
      );
    if (waitlistOnly && !waitlistConsent)
      return toast.error(
        locale === 'en'
          ? 'Please accept the waitlist contact notice.'
          : 'Aceita o aviso de contacto para entrares na lista de espera.',
      );
    const birthDateIso = birthDateToIso(birthDate);
    if (
      !waitlistOnly &&
      !specialHourMode &&
      requireBirthDate &&
      !birthDateIso &&
      !customerProfileLookupToken
    )
      return toast.error(t('bookingDrawer.validBirthDate'));
    if (!waitlistOnly && !specialHourMode && prepaymentPolicyPending)
      return toast.error(
        locale === 'pt'
          ? 'Confirma o teu telemóvel para verificarmos as condições de pré-pagamento.'
          : 'Confirm your phone number so we can verify the prepayment terms.',
      );
    if (
      !waitlistOnly &&
      !specialHourMode &&
      prepaymentIsMandatory &&
      !manualPrepayment?.enabled
    )
      return toast.error(
        locale === 'pt'
          ? 'A barbearia ainda não tem o pré-pagamento MB WAY disponível. Contacta a barbearia antes de reservar.'
          : 'This barbershop has not enabled MB WAY prepayments. Contact the shop before booking.',
      );
    void submit();
  }

  async function submit() {
    if (
      !shop ||
      (!professional && !(waitlistOnly && waitlistAnyProfessional)) ||
      selectedServices.length === 0 ||
      !currentDay ||
      (!waitlistOnly && !selectedSlot)
    )
      return;
    if (
      !phone.trim() ||
      ((!customerProfileLookupToken || waitlistOnly) &&
        (!name.trim() || !email.trim()))
    )
      return toast.error(t('bookingDrawer.requiredFields'));
    if (!waitlistOnly && !specialHourMode && prepaymentPolicyPending)
      return toast.error(
        locale === 'pt'
          ? 'Confirma o teu telemóvel para verificarmos as condições de pré-pagamento.'
          : 'Confirm your phone number so we can verify the prepayment terms.',
      );
    if (
      !waitlistOnly &&
      !specialHourMode &&
      prepaymentIsMandatory &&
      !manualPrepayment?.enabled
    )
      return toast.error(
        locale === 'pt'
          ? 'A barbearia ainda não tem o pré-pagamento MB WAY disponível. Contacta a barbearia antes de reservar.'
          : 'This barbershop has not enabled MB WAY prepayments. Contact the shop before booking.',
      );
    if (waitlistOnly && !waitlistConsent)
      return toast.error(
        locale === 'en'
          ? 'Please accept the waitlist contact notice.'
          : 'Aceita o aviso de contacto para entrares na lista de espera.',
      );
    const birthDateIso = birthDateToIso(birthDate);
    if (
      !waitlistOnly &&
      !specialHourMode &&
      requireBirthDate &&
      !birthDateIso &&
      !customerProfileLookupToken
    )
      return toast.error(t('bookingDrawer.validBirthDate'));
    if (!waitlistOnly && !termsAccepted)
      return toast.error(
        locale === 'pt'
          ? 'Aceita os termos e condições para concluir a marcação.'
          : 'Please accept the booking terms to complete your appointment.',
      );
    setSubmitting(true);
    setError('');
    try {
      const bookingPayload = specialHourMode
        ? {
            shopId: shop.id,
            ...(selectedLocationId ? { locationId: selectedLocationId } : {}),
            serviceId: service.id,
            professionalId: professional?.id,
            date: currentDay.dateStr,
            slot: selectedSlot,
            customerName: name.trim(),
            customerPhone: phone.trim(),
            customerEmail: email.trim(),
            customerNote: customerNote.trim(),
            customerTermsAccepted: termsAccepted,
          }
        : waitlistOnly
          ? {
              serviceId: service.id,
              professionalId: waitlistAnyProfessional
                ? null
                : (professional?.id ?? null),
              ...(integrationKey ? {} : { integrationKey }),
              locationId: selectedLocationId,
              date: currentDay.dateStr,
              ...(waitlistTimeWindow !== 'any'
                ? {
                    preferredTimeStart:
                      waitlistTimeWindow === 'morning'
                        ? '08:00'
                        : waitlistTimeWindow === 'afternoon'
                          ? '12:00'
                          : '17:00',
                    preferredTimeEnd:
                      waitlistTimeWindow === 'morning'
                        ? '12:00'
                        : waitlistTimeWindow === 'afternoon'
                          ? '17:00'
                          : '22:00',
                  }
                : {}),
              customerName: name.trim(),
              customerPhone: phone.trim(),
              customerEmail: email.trim(),
              consent: true,
            }
          : {
              ...(integrationKey ? {} : { shopId: shop.id, integrationKey }),
              ...(selectedLocationId ? { locationId: selectedLocationId } : {}),
              service: service.id,
              serviceIds: selectedServiceIds,
              serviceQuantities,
              ...(selectedBundle
                ? {
                    bundleId: selectedBundle.id,
                    bundlePrice: selectedBundle.price,
                    bundleServiceIds: selectedBundle.serviceIds,
                  }
                : {}),
              date: currentDay.dateStr,
              slot: selectedSlot,
              professionalId: professional?.id ?? null,
              customerName: name.trim(),
              customerPhone: phone.trim(),
              customerEmail: email.trim(),
              customerNote: customerNote.trim(),
              ...(birthDateIso ? { customerBirthDate: birthDateIso } : {}),
              ...(customerProfileLookupToken
                ? { customerProfileLookupToken }
                : {}),
              customerTermsAccepted: termsAccepted,
              prepayment: prepaymentActionSelected,
            };
      const serializedBookingPayload = JSON.stringify(bookingPayload);
      const bookingHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (integrationToken)
        bookingHeaders['X-Silentra-Embed-Session'] = integrationToken;
      if (integrationKey) {
        // Embed retries are protected for the lifetime of this drawer without
        // persisting customer data or fingerprints in browser storage.
        const fingerprint = serializedBookingPayload;
        if (
          !bookingIdempotencyRef.current ||
          bookingIdempotencyRef.current.fingerprint !== fingerprint
        ) {
          bookingIdempotencyRef.current = {
            fingerprint,
            key: crypto.randomUUID(),
          };
        }
        bookingHeaders['Idempotency-Key'] = bookingIdempotencyRef.current.key;
      }
      const response = await fetch(
        specialHourMode
          ? '/api/special-hour-requests'
          : integrationKey
            ? `/api/v1/booking-integrations/${encodeURIComponent(integrationKey)}/${waitlistOnly ? 'waitlist' : 'bookings'}`
            : waitlistOnly
              ? `/api/shops/${shop.id}/waitlist`
              : '/api/bookings',
        {
          method: 'POST',
          headers: bookingHeaders,
          body: serializedBookingPayload,
        },
      );
      const responseData = await response.json().catch(() => ({}));
      if (!response.ok || !responseData.success)
        throw new Error(responseData?.error || t('bookingDrawer.bookingError'));
      cacheRef.current.clear();
      if (integrationKey) {
        bookingIdempotencyRef.current = null;
      }
      if (waitlistOnly) {
        trackWaitlistJoined(appearance);
        setPaymentInstructions(null);
        setBookingReceipt(null);
        toast.success(
          locale === 'en'
            ? 'You are on the waitlist.'
            : 'Ficaste na lista de espera.',
        );
        setStep(5);
        return;
      }
      if (specialHourMode) {
        setPaymentInstructions(null);
        setBookingReceipt({
          id:
            typeof responseData.request?.id === 'string'
              ? responseData.request.id
              : null,
          status: 'pending',
        });
        toast.success(
          locale === 'en'
            ? 'Special-hour request sent.'
            : 'Pedido de horário especial enviado.',
        );
        setStep(5);
        return;
      }
      const bookingData =
        responseData.booking && typeof responseData.booking === 'object'
          ? responseData.booking
          : null;
      setBookingReceipt({
        id: typeof bookingData?.id === 'string' ? bookingData.id : null,
        status: bookingData?.status === 'scheduled' ? 'scheduled' : 'pending',
      });
      const paymentMethod = responseData.payment?.method ?? null;
      trackBookingCompleted(
        appearance,
        prepaymentActionSelected,
        paymentMethod,
      );
      if (paymentMethod === 'mbway') {
        setPaymentInstructions({
          bookingId: String(responseData.booking?.id ?? ''),
          amount: Number(responseData.payment.amount),
          mbwayPhone: String(responseData.payment.mbwayPhone),
          expiresAt: String(responseData.payment.expiresAt),
        });
        toast.success(t('bookingDrawer.prepaymentSubmitted'));
      } else {
        setPaymentInstructions(null);
        if (bookingData?.status === 'scheduled') {
          toast.success(t('bookingDrawer.bookingSuccess'));
        } else {
          toast.success(
            locale === 'en'
              ? 'Booking request received. Waiting for the barbershop to confirm.'
              : 'Pedido de marcação recebido. Aguarda a confirmação da barbearia.',
          );
        }
      }
      setStep(5);
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : t('bookingDrawer.bookingError');
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!shop) return null;
  const bookingConfirmed =
    !waitlistOnly &&
    !paymentInstructions &&
    bookingReceipt?.status === 'scheduled';

  function addBookingToCalendar() {
    if (!bookingConfirmed || !currentDay || !selectedSlot) return;
    const toIcsDate = (date: Date) =>
      date
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');
    const escapeIcs = (value: string) =>
      value
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
    const appointments = [
      {
        id: bookingReceipt?.id ?? crypto.randomUUID(),
        serviceName: selectedServices
          .map((item) => `${serviceQuantities[item.id] ?? 1}× ${item.name}`)
          .join(' + '),
        date: currentDay.dateStr,
        time: selectedSlot,
        professionalId: professional?.id ?? '',
        durationMinutes: serviceTotalDuration,
        bufferMinutes: effectiveProfessionalBuffer,
      },
    ];
    const events = appointments
      .map((appointment) => {
        const start = toZonedDateTimeUtc(
          appointment.date,
          appointment.time,
          selectedLocationTimeZone,
        );
        if (!start) return null;
        const end = new Date(
          start.getTime() +
            (appointment.durationMinutes + appointment.bufferMinutes) * 60_000,
        );
        const assignedProfessional = professionals.find(
          (item) => item.id === appointment.professionalId,
        );
        const customerName = name.trim();
        const description = escapeIcs(
          (locale === 'pt' ? 'Profissional' : 'Professional') +
            ': ' +
            (assignedProfessional?.name ?? '') +
            '\n' +
            (locale === 'pt' ? 'Cliente' : 'Customer') +
            ': ' +
            customerName +
            '\n' +
            (locale === 'pt' ? 'Referência' : 'Reference') +
            ': ' +
            appointment.id,
        );
        return [
          'BEGIN:VEVENT',
          `UID:${appointment.id}@silentra.me`,
          `DTSTAMP:${toIcsDate(new Date())}`,
          `DTSTART:${toIcsDate(start)}`,
          `DTEND:${toIcsDate(end)}`,
          `SUMMARY:${escapeIcs(appointment.serviceName + ' — ' + (shop?.name ?? 'Barbershop'))}`,
          `DESCRIPTION:${description}`,
          'END:VEVENT',
        ].join('\r\n');
      })
      .filter((event): event is string => Boolean(event));
    if (events.length !== appointments.length) {
      return toast.error(
        locale === 'pt'
          ? 'Não foi possível preparar todos os eventos de calendário.'
          : 'Could not prepare every calendar event.',
      );
    }
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Silentra//Booking//PT',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(
      new Blob([ics], { type: 'text/calendar;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'silentra-marcacoes.ics';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {/* Keep Vaul modal mode stable across customer-lookup state changes. */}
      <Drawer
        open={isOpen}
        modal
        repositionInputs={false}
        dismissible={!customerProfileConfirming}
        onOpenChange={(open) => {
          if (!open && !customerProfileConfirming) onClose();
        }}
      >
        <DrawerContent
          data-booking-theme={appearance}
          data-booking-color-scheme={colorScheme}
          style={drawerTheme as CSSProperties}
          className="mx-auto flex h-[min(92svh,52rem)] max-h-[92svh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-[var(--bk-line)] bg-[var(--bk-canvas)] text-[var(--bk-text)] shadow-none"
        >
          <DrawerTitle className="sr-only">
            {locale === 'pt' ? 'Marcação online' : 'Online booking'}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            {locale === 'pt'
              ? 'Escolhe o serviço, o profissional, a data e o horário da tua marcação.'
              : 'Choose the service, professional, date and time for your booking.'}
          </DrawerDescription>
          <style>{DRAWER_CONTROLS}</style>
          <header className="shrink-0 border-b border-[var(--bk-line)] px-4 pb-4 pt-5 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-semibold tracking-[-0.04em]">
                  {step === 5
                    ? paymentInstructions
                      ? t('bookingDrawer.prepaymentPendingTitle')
                      : waitlistOnly
                        ? locale === 'en'
                          ? 'You are on the waitlist'
                          : 'Estás na lista de espera'
                        : specialHourMode
                          ? locale === 'en'
                            ? 'Special-hour request sent'
                            : 'Pedido de horário especial enviado'
                          : bookingConfirmed
                            ? t('bookingDrawer.bookingConfirmed')
                            : locale === 'en'
                              ? 'Request received — awaiting confirmation'
                              : 'Pedido recebido — aguarda confirmação'
                    : shop.name}
                </h2>
                <p className="mt-1 text-base text-[var(--bk-muted)]">
                  {step === 1
                    ? locale === 'pt'
                      ? 'Escolhe o serviço'
                      : 'Choose a service'
                    : step === 2
                      ? locale === 'pt'
                        ? 'Define as quantidades e adiciona serviços'
                        : 'Set quantities and add services'
                      : step === 3
                        ? locale === 'pt'
                          ? 'Escolhe uma data e hora disponíveis'
                          : 'Choose an available date and time'
                        : step === 4
                          ? waitlistOnly
                            ? locale === 'en'
                              ? 'Leave your contact details to be notified about an opening.'
                              : 'Deixa os teus contactos para receberes um aviso quando surgir uma vaga.'
                            : t('bookingDrawer.confirmYourDetails')
                          : step === 5
                            ? locale === 'pt'
                              ? 'Revê os detalhes antes de confirmar'
                              : 'Review the details before confirming'
                            : paymentInstructions
                              ? t('bookingDrawer.prepaymentPendingDescription')
                              : waitlistOnly
                                ? locale === 'en'
                                  ? 'The barbershop may contact you if a suitable opening becomes available.'
                                  : 'A barbearia poderá contactar-te se surgir uma vaga adequada.'
                                : specialHourMode
                                  ? locale === 'en'
                                    ? 'The barber has up to 2 hours to accept or decline. This request is not a confirmed appointment.'
                                    : 'O barbeiro tem até 2 horas para aceitar ou recusar. Este pedido ainda não é uma marcação confirmada.'
                                  : bookingConfirmed
                                    ? locale === 'en'
                                      ? 'The barbershop has confirmed your appointment.'
                                      : 'A barbearia confirmou a tua marcação.'
                                    : locale === 'en'
                                      ? 'Your request was received. The appointment is not confirmed yet.'
                                      : 'Recebemos o teu pedido. A marcação ainda não está confirmada.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('bookingDrawer.closeBooking')}
                className="-mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--bk-muted)] hover:bg-[var(--bk-surface)] hover:text-[var(--bk-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {step < 6 && (
              <div
                className="mt-4 grid grid-cols-5 gap-1.5"
                role="img"
                aria-label={
                  locale === 'pt' ? `Passo ${step} de 5` : `Step ${step} of 5`
                }
              >
                {[1, 2, 3, 4, 5].map((item) => (
                  <span
                    key={item}
                    className={`h-1 rounded-full ${step >= item ? 'bg-[var(--bk-action)]' : 'bg-[var(--bk-line)]'}`}
                  />
                ))}
              </div>
            )}
          </header>

          <div
            ref={scrollAreaRef}
            data-booking-scroll-area
            className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain scroll-pb-28 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 [-webkit-overflow-scrolling:touch] sm:px-5 sm:pb-5"
          >
            {error ? (
              <div
                className="flex min-h-56 flex-col items-center justify-center gap-4 text-center"
                role="alert"
              >
                <div className="mt-0.5 shrink-0 text-[var(--bk-error)]">
                  <XCircle className="size-7" aria-hidden="true" />
                </div>
                <p className="max-w-sm text-base text-[var(--bk-muted)]">
                  {error}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setError('');
                    if (step < 5) setRetryKey((value) => value + 1);
                    else setStep(4);
                  }}
                >
                  {step < 5
                    ? t('bookingDrawer.retry')
                    : t('bookingDrawer.backToDetails')}
                </Button>
              </div>
            ) : step === 1 ? (
              <section className="space-y-6" aria-labelledby="booking-step-one">
                {loadingBookingData ? (
                  <div
                    className="silentra-tile flex items-center gap-2 text-sm text-[var(--bk-muted)]"
                    role="status"
                    aria-live="polite"
                  >
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    {locale === 'pt'
                      ? 'A carregar barbeiros e serviços…'
                      : 'Loading barbers and services…'}
                  </div>
                ) : null}
                {locations.length > 0 && (
                  <div className="silentra-panel">
                    <div className="mb-2 flex items-center gap-2">
                      <MapPin
                        className="size-4 text-[var(--bk-text)]"
                        aria-hidden="true"
                      />
                      <label
                        htmlFor="public-booking-location"
                        className="text-base font-semibold text-[var(--bk-text)]"
                      >
                        {locale === 'pt'
                          ? 'Localização da marcação'
                          : 'Booking location'}
                      </label>
                    </div>
                    <select
                      id="public-booking-location"
                      value={selectedLocationId ?? ''}
                      onChange={(event) => {
                        const nextLocationId = event.target.value || null;
                        setSelectedLocationId(nextLocationId);
                        setProfessional(null);
                        setServiceId(null);
                        setSelectedServiceIds([]);
                        setServiceQuantities({});
                        setSelectedSlot(null);
                        setSlots([]);
                        setDayIndex(0);
                        setDayAvailability({});
                        setVerifiedDayAvailabilityKey(null);
                        cacheRef.current.clear();
                      }}
                      disabled={loadingBookingData || locations.length === 1}
                      required={locations.length > 1}
                      className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] bg-[var(--bk-canvas)] px-3 text-base text-[var(--bk-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] disabled:opacity-70"
                    >
                      {locations.length > 1 && (
                        <option value="">
                          {locale === 'pt'
                            ? 'Escolhe uma localização'
                            : 'Choose a location'}
                        </option>
                      )}
                      {locations.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                    </select>
                    {locations.length > 1 && !selectedLocationId && (
                      <p
                        className="mt-2 text-sm text-[var(--bk-text)]"
                        role="status"
                      >
                        {locale === 'pt'
                          ? 'Escolhe primeiro a localização. Os serviços e profissionais serão filtrados automaticamente.'
                          : 'Choose a location first. Services and professionals will be filtered automatically.'}
                      </p>
                    )}
                  </div>
                )}
                {locations.length > 1 && !selectedLocationId ? (
                  <p className="rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-4 text-base text-[var(--bk-muted)]">
                    {locale === 'pt'
                      ? 'Depois de escolheres a localização, poderás selecionar o serviço, o profissional e o horário.'
                      : 'After choosing a location, you can select the service, professional and time.'}
                  </p>
                ) : (
                  <>
                    <div className="silentra-panel">
                      <div className="mb-3 flex items-center gap-2">
                        <Scissors
                          className="size-4 text-[var(--bk-muted)]"
                          aria-hidden="true"
                        />
                        <h3
                          id="booking-step-one"
                          className="text-base font-semibold"
                        >
                          {t('bookingDrawer.stepThreeService')}
                        </h3>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {services.map((item) => {
                          const selected = selectedServiceIds.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                setSelectedServiceIds([item.id]);
                                setServiceQuantities({ [item.id]: 1 });
                                setServiceId(item.id);
                                setProfessional(null);
                                setWaitlistOnly(false);
                                setWaitlistConsent(false);
                                setSelectedSlot(null);
                                setSlots([]);
                                setDayAvailability({});
                                setVerifiedDayAvailabilityKey(null);
                                cacheRef.current.clear();
                              }}
                              className={`flex min-h-[76px] items-center justify-between gap-3 rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] ${selected ? 'border-[var(--bk-text)] bg-[var(--bk-surface)]' : 'border-[var(--bk-line)] hover:border-[var(--bk-line-strong)] hover:bg-[var(--bk-surface)]'}`}
                            >
                              <span className="min-w-0">
                                <span className="line-clamp-2 break-words text-base font-semibold text-[var(--bk-text)]">
                                  {item.name}
                                </span>
                                <span className="mt-1 block text-sm text-[var(--bk-muted)]">
                                  {item.durationMinutes} min
                                  {Number(item.bufferMinutes ?? 0) > 0
                                    ? ` · + ${Number(item.bufferMinutes)} min ${locale === 'pt' ? 'preparação' : 'buffer'}`
                                    : ''}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                <span className="text-base font-semibold tabular-nums text-[var(--bk-text)]">
                                  {new Intl.NumberFormat(
                                    locale === 'pt' ? 'pt-PT' : 'en-GB',
                                    { style: 'currency', currency: 'EUR' },
                                  ).format(Number(item.price))}
                                </span>
                                {selected ? (
                                  <CheckCircle2
                                    className="size-5 text-[var(--bk-text)]"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-sm text-[var(--bk-muted)]">
                        {locale === 'pt'
                          ? 'Escolhe primeiro o serviço principal. No passo seguinte podes adicionar outros serviços à mesma marcação.'
                          : 'Choose the main service first. You can add more services to the same booking in the next step.'}
                      </p>
                      {selectedBundle ? (
                        <div className="mt-3 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-base font-semibold text-[var(--bk-text)]">
                              {selectedBundle.name}
                            </p>
                            <span className="text-sm font-medium text-[var(--bk-text)]">
                              {locale === 'pt'
                                ? 'Bundle aplicado'
                                : 'Bundle applied'}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-[var(--bk-muted)]">
                            {locale === 'pt' ? 'Preço normal' : 'Regular price'}
                            :{' '}
                            <span className="line-through">
                              {formattedRegularServicePrice}
                            </span>{' '}
                            ·{' '}
                            <span className="font-semibold text-[var(--bk-text)]">
                              {locale === 'pt' ? 'Poupa' : 'Save'}{' '}
                              {formattedBundleSavings}
                            </span>
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <div
                      className={`sticky z-10 -mx-4 mt-5 border-t px-4 py-4 sm:-mx-5 sm:px-5 ${stickyActionBarClass}`}
                    >
                      <Button
                        type="button"
                        disabled={!canContinueOne || loadingBookingData}
                        aria-label={
                          locale === 'pt'
                            ? `Continuar com ${serviceQuantityTotal} unidade(s), total ${serviceTotalPrice.toFixed(2).replace('.', ',')} euros`
                            : `Continue with ${serviceQuantityTotal} service unit(s), total €${serviceTotalPrice.toFixed(2)}`
                        }
                        onClick={continueOne}
                        className="min-h-12 w-full rounded-[var(--silentra-radius-control)] text-base font-semibold"
                      >
                        {locale === 'pt'
                          ? `Continuar · ${serviceQuantityTotal} unidade${serviceQuantityTotal === 1 ? '' : 's'} · ${serviceTotalPrice.toFixed(2).replace('.', ',')} €`
                          : `Continue · ${serviceQuantityTotal} unit${serviceQuantityTotal === 1 ? '' : 's'} · €${serviceTotalPrice.toFixed(2)}`}
                        <ArrowRight
                          className="ml-2 size-4"
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  </>
                )}
              </section>
            ) : step === 2 ? (
              <section className="space-y-5" aria-labelledby="booking-step-two">
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep(1)}
                    className="-ml-2 min-h-11 px-2"
                  >
                    <ArrowLeft className="mr-1 size-4" aria-hidden="true" />
                    {locale === 'pt' ? 'Voltar' : 'Back'}
                  </Button>
                  <h3
                    id="booking-step-two"
                    className="text-xl font-semibold tracking-[-0.03em]"
                  >
                    {locale === 'pt'
                      ? 'Quantidade / adicionar outro serviço'
                      : 'Quantity / add another service'}
                  </h3>
                  <p className="text-base text-[var(--bk-muted)]">
                    {locale === 'pt'
                      ? 'Adiciona os serviços que pretendes incluir nesta mesma marcação.'
                      : 'Add the services you want included in this same booking.'}
                  </p>
                </div>
                <div className="border-t border-[var(--bk-line)] pt-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-base font-semibold text-[var(--bk-text)]">
                      {locale === 'pt'
                        ? 'Serviços selecionados'
                        : 'Selected services'}
                    </span>
                    <span className="rounded-full px-2.5 py-1 text-sm font-semibold text-[var(--bk-muted)]">
                      {serviceQuantityTotal}/10
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {services.map((item) => {
                      const quantity = serviceQuantities[item.id] ?? 0;
                      const selected = quantity > 0;
                      return (
                        <div
                          key={item.id}
                          className={`flex min-h-[76px] items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border p-3 transition ${selected ? 'border-[var(--bk-text)] bg-[var(--bk-surface)]' : 'border-[var(--bk-line)]'}`}
                        >
                          <div className="min-w-0">
                            <p className="line-clamp-2 break-words text-base font-semibold text-[var(--bk-text)]">
                              {item.name}
                            </p>
                            <p className="mt-1 text-sm text-[var(--bk-muted)]">
                              {item.durationMinutes} min ·{' '}
                              {new Intl.NumberFormat(
                                locale === 'pt' ? 'pt-PT' : 'en-GB',
                                { style: 'currency', currency: 'EUR' },
                              ).format(Number(item.price))}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              aria-label={
                                locale === 'pt'
                                  ? `Remover uma unidade de ${item.name}`
                                  : `Remove one ${item.name}`
                              }
                              disabled={
                                quantity === 0 ||
                                (serviceQuantityTotal === 1 && quantity === 1)
                              }
                              onClick={() =>
                                updateServiceQuantity(item.id, quantity - 1)
                              }
                              className="flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] border text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-30 border-[var(--bk-line)] text-[var(--bk-text)] hover:bg-[var(--bk-surface)]"
                            >
                              −
                            </button>
                            <span className="min-w-5 text-center text-base font-semibold tabular-nums text-[var(--bk-text)]">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={
                                locale === 'pt'
                                  ? `Adicionar uma unidade de ${item.name}`
                                  : `Add one ${item.name}`
                              }
                              disabled={
                                quantity >= 5 ||
                                serviceQuantityTotal >= 10 ||
                                serviceTotalDuration +
                                  Math.max(
                                    1,
                                    Number(item.durationMinutes ?? 30),
                                  ) >
                                  1440
                              }
                              onClick={() =>
                                updateServiceQuantity(item.id, quantity + 1)
                              }
                              className="flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] border text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-30 border-[var(--bk-line-strong)] text-[var(--bk-text)] hover:bg-[var(--bk-surface)]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--bk-line)] pt-5">
                  <div className="min-w-0">
                    <p className="text-sm text-[var(--bk-muted)]">
                      {locale === 'pt' ? 'Total da marcação' : 'Booking total'}
                    </p>
                    <p className="mt-1 text-base font-semibold text-[var(--bk-text)]">
                      {selectedServices
                        .map(
                          (item) =>
                            `${serviceQuantities[item.id] ?? 1}× ${item.name}`,
                        )
                        .join(' + ')}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-semibold tabular-nums text-[var(--bk-text)]">
                      {formattedServicePrice}
                    </p>
                    <p className="text-sm text-[var(--bk-muted)]">
                      {serviceTotalDuration} min
                    </p>
                  </div>
                </div>
                {selectedBundle ? (
                  <div className="silentra-panel">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-base font-semibold text-[var(--bk-text)]">
                        {selectedBundle.name}
                      </p>
                      <span className="text-sm font-semibold text-[var(--bk-text)]">
                        ×{selectedBundle.bundleCount}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--bk-muted)]">
                      {locale === 'pt'
                        ? 'Aplicado automaticamente (máx. 3 vezes)'
                        : 'Applied automatically (up to 3 times)'}{' '}
                      ·{' '}
                      {locale === 'pt'
                        ? 'Unidades restantes ao preço normal'
                        : 'Remaining units at regular price'}{' '}
                      · {locale === 'pt' ? 'Poupas' : 'You save'}{' '}
                      {formattedBundleSavings}
                    </p>
                  </div>
                ) : null}
                <div
                  className={`sticky z-10 -mx-4 mt-5 border-t px-4 py-4 sm:-mx-5 sm:px-5 ${stickyActionBarClass}`}
                >
                  <Button
                    type="button"
                    disabled={
                      selectedServices.length === 0 ||
                      serviceTotalDuration > 1440 ||
                      loadingBookingData
                    }
                    onClick={continueProfessional}
                    className="min-h-12 w-full rounded-[var(--silentra-radius-control)] text-base font-semibold"
                  >
                    {locale === 'pt'
                      ? 'Continuar para data e hora'
                      : 'Continue to date & time'}
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Button>
                </div>
              </section>
            ) : step === 3 ? (
              <section
                className="space-y-5"
                aria-labelledby="booking-step-three"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3
                      id="booking-step-three"
                      className="text-xl font-semibold tracking-[-0.03em]"
                    >
                      {locale === 'pt'
                        ? 'Escolhe a data e a hora'
                        : 'Choose date & time'}
                    </h3>
                    <p className="mt-1 text-base text-[var(--bk-muted)]">
                      {selectedServices
                        .map(
                          (item) =>
                            `${serviceQuantities[item.id] ?? 1}× ${item.name}`,
                        )
                        .join(' + ')}{' '}
                      {professional ? ` · ${professional.name}` : ''}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep(2)}
                    className="shrink-0"
                  >
                    <ArrowLeft className="mr-1 size-4" aria-hidden="true" />
                    {locale === 'pt' ? 'Voltar' : 'Back'}
                  </Button>
                </div>
                <div className="border-t border-[var(--bk-line)] pt-5">
                  <div className="mb-3 flex items-center gap-2">
                    <UserRound
                      className="size-4 text-[var(--bk-text)]"
                      aria-hidden="true"
                    />
                    <h3 className="text-base font-semibold text-[var(--bk-text)]">
                      {locale === 'pt'
                        ? 'Escolhe o profissional'
                        : 'Choose your professional'}
                    </h3>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {professionals
                      .filter(
                        (item) =>
                          item.acceptsMultipleServices !== false ||
                          selectedServiceIds.length === 1,
                      )
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={professional?.id === item.id}
                          onClick={() => {
                            setProfessional(item);
                            setSelectedSlot(null);
                            setSlots([]);
                            setDayAvailability({});
                            setVerifiedDayAvailabilityKey(null);
                            cacheRef.current.clear();
                          }}
                          className={`flex min-h-16 items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] ${professional?.id === item.id ? 'border-[var(--bk-text)] bg-[var(--bk-surface)]' : 'border-[var(--bk-line)] hover:border-[var(--bk-line-strong)]'}`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--bk-line)] text-[var(--bk-muted)]"
                              aria-hidden="true"
                              style={
                                item.avatar_url
                                  ? {
                                      backgroundImage: `url("${item.avatar_url}")`,
                                      backgroundSize: 'cover',
                                      backgroundPosition: 'center',
                                    }
                                  : undefined
                              }
                            >
                              {!item.avatar_url ? (
                                <UserRound className="size-5" />
                              ) : null}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-base font-semibold text-[var(--bk-text)]">
                                {item.name}
                              </span>
                              <span className="mt-0.5 block text-sm text-[var(--bk-muted)]">
                                {item.role ||
                                  t('bookingDrawer.professionalDefault')}
                              </span>
                            </span>
                          </span>
                          {professional?.id === item.id ? (
                            <CheckCircle2
                              className="size-5 shrink-0 text-[var(--bk-text)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      ))}
                  </div>
                  {professionals.length > 0 &&
                  !professionals.some(
                    (item) =>
                      item.acceptsMultipleServices !== false ||
                      selectedServiceIds.length === 1,
                  ) ? (
                    <p className="text-sm text-[var(--bk-warn)]">
                      {locale === 'pt'
                        ? 'Nenhum profissional disponível realiza todos os serviços selecionados.'
                        : 'No available professional can perform all selected services.'}
                    </p>
                  ) : null}
                  {!loadingBookingData && professionals.length === 0 ? (
                    <p className="text-sm text-[var(--bk-warn)]">
                      {t('bookingDrawer.noBarbers')}
                    </p>
                  ) : null}
                </div>
                {selectedServices.length ? (
                  <div className="silentra-panel flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="space-y-1">
                        {selectedServices.map((item) => (
                          <p
                            key={item.id}
                            className="line-clamp-2 break-words text-base font-semibold text-[var(--bk-text)]"
                          >
                            {item.name}
                          </p>
                        ))}
                      </div>
                      <p className="mt-1 text-sm text-[var(--bk-muted)]">
                        {professional ? `${professional.name} · ` : ''}
                        {serviceTotalDuration} min
                        {effectiveProfessionalBuffer > 0
                          ? ` · + ${effectiveProfessionalBuffer} min ${locale === 'pt' ? 'de preparação' : 'buffer'}`
                          : ''}
                      </p>
                    </div>
                    <p className="shrink-0 text-base font-semibold tabular-nums text-[var(--bk-text)]">
                      {new Intl.NumberFormat(
                        locale === 'pt' ? 'pt-PT' : 'en-GB',
                        { style: 'currency', currency: 'EUR' },
                      ).format(serviceTotalPrice)}
                    </p>
                  </div>
                ) : null}
                <section
                  className="space-y-4"
                  aria-labelledby="booking-date-time-title"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CalendarDays
                        className="size-4 text-[var(--bk-text)]"
                        aria-hidden="true"
                      />
                      <h3
                        id="booking-date-time-title"
                        className="text-base font-semibold"
                      >
                        {locale === 'pt' ? 'Data e hora' : 'Date and time'}
                      </h3>
                    </div>
                    {currentDay ? (
                      <span className="text-sm font-medium text-[var(--bk-muted)]">
                        {currentDay.fullDateFormatted}
                      </span>
                    ) : null}
                  </div>
                  {availableDays.length ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-5 gap-1.5 pb-1 sm:flex sm:snap-x sm:gap-2 sm:overflow-x-auto sm:[scrollbar-width:thin]">
                        {availableDays
                          .slice(
                            0,
                            showAllBookingDays ? availableDays.length : 5,
                          )
                          .map((day, index) => {
                            const dayStatus = getDayStatus(day);
                            const isUnavailable = dayStatus.unavailable;
                            return (
                              <button
                                key={day.dateStr}
                                type="button"
                                aria-pressed={dayIndex === index}
                                aria-label={
                                  day.fullDateFormatted +
                                  (dayStatus.dayOff
                                    ? locale === 'pt'
                                      ? ', folga do profissional'
                                      : ', professional day off'
                                    : dayStatus.noSlots
                                      ? locale === 'pt'
                                        ? ', agenda ocupada, sem horários livres'
                                        : ', schedule full, no free times'
                                      : dayStatus.needsService
                                        ? locale === 'pt'
                                          ? ', escolhe primeiro um serviço'
                                          : ', choose a service first'
                                        : dayStatus.disabled
                                          ? locale === 'pt'
                                            ? ', disponibilidade por confirmar'
                                            : ', availability not yet verified'
                                          : locale === 'pt'
                                            ? `, ${dayStatus.availableSlotsCount} horários disponíveis`
                                            : `, ${dayStatus.availableSlotsCount} available times`)
                                }
                                onClick={() => {
                                  if (dayStatus.disabled) return;
                                  setDayIndex(index);
                                  setSelectedSlot(null);
                                }}
                                disabled={dayStatus.disabled}
                                className={`min-w-0 min-h-[88px] w-full rounded-[var(--silentra-radius-control)] border px-1.5 py-2 text-center transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] sm:min-w-[76px] sm:min-h-0 sm:w-auto sm:shrink-0 sm:snap-start sm:px-2 sm:py-3 ${
                                  isUnavailable
                                    ? 'cursor-not-allowed border-[var(--bk-line)] text-[var(--bk-error)] opacity-65'
                                    : dayStatus.disabled
                                      ? 'cursor-not-allowed border-[var(--bk-line)] text-[var(--bk-muted)] opacity-60'
                                      : dayIndex === index
                                        ? 'border-[var(--bk-text)] bg-[var(--bk-action)] text-[var(--bk-action-text)] '
                                        : 'border-[var(--bk-line)] text-[var(--bk-text)] hover:border-[var(--bk-line-strong)] hover:bg-[var(--bk-surface)]'
                                }`}
                              >
                                <span
                                  className={`block text-sm font-semibold ${dayIndex === index && !dayStatus.disabled ? 'text-[var(--bk-action-text)]' : 'text-[var(--bk-muted)]'}`}
                                >
                                  {day.isToday
                                    ? t(
                                        'bookingDrawer.today',
                                      ).toLocaleUpperCase(
                                        locale === 'pt' ? 'pt-PT' : 'en-GB',
                                      )
                                    : day.weekdayShort}
                                </span>
                                <span className="mt-0.5 block text-lg font-semibold tabular-nums">
                                  {day.dayNumeric}
                                </span>
                                <span
                                  className={`mt-1 block text-[0.8125rem] font-medium leading-4 ${isUnavailable ? 'text-[var(--bk-error)]' : dayIndex === index && !dayStatus.disabled ? 'text-[var(--bk-action-text)]' : 'text-[var(--bk-muted)]'}`}
                                >
                                  {dayStatus.dayOff
                                    ? locale === 'pt'
                                      ? 'Folga'
                                      : 'Day off'
                                    : dayStatus.noSlots
                                      ? locale === 'pt'
                                        ? 'Sem vagas'
                                        : 'No slots'
                                      : dayStatus.needsService
                                        ? locale === 'pt'
                                          ? 'Escolhe serviço'
                                          : 'Choose service'
                                        : dayStatus.checking ||
                                            dayStatus.unverified
                                          ? locale === 'pt'
                                            ? 'A verificar'
                                            : 'Checking'
                                          : dayStatus.verificationFailed
                                            ? locale === 'pt'
                                              ? 'Por confirmar'
                                              : 'Unconfirmed'
                                            : locale === 'pt'
                                              ? `${dayStatus.availableSlotsCount} ${dayStatus.availableSlotsCount === 1 ? 'vaga' : 'vagas'}`
                                              : `${dayStatus.availableSlotsCount} ${dayStatus.availableSlotsCount === 1 ? 'slot' : 'slots'}`}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                      {availableDays.length > 5 ? (
                        <button
                          type="button"
                          aria-expanded={showAllBookingDays}
                          onClick={() =>
                            setShowAllBookingDays((value) => !value)
                          }
                          className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] px-3 text-sm font-semibold text-[var(--bk-text)] transition hover:border-[var(--bk-line-strong)] hover:bg-[var(--bk-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] sm:hidden"
                        >
                          {showAllBookingDays
                            ? locale === 'pt'
                              ? 'Ver menos dias'
                              : 'Show fewer days'
                            : locale === 'pt'
                              ? 'Ver mais dias'
                              : 'Show more days'}
                        </button>
                      ) : null}
                      {selectedServiceIds.length === 0 ? (
                        <p
                          className="text-sm text-[var(--bk-muted)]"
                          role="note"
                        >
                          {locale === 'pt'
                            ? 'Escolhe primeiro um serviço para consultar as vagas.'
                            : 'Choose a service first to check availability.'}
                        </p>
                      ) : null}
                      {loadingDayAvailability ? (
                        <p
                          className="flex items-center gap-2 text-sm text-[var(--bk-muted)]"
                          role="status"
                          aria-live="polite"
                        >
                          <Loader2
                            className="size-3 animate-spin"
                            aria-hidden="true"
                          />
                          {locale === 'pt'
                            ? 'A verificar disponibilidade…'
                            : 'Checking availability…'}
                        </p>
                      ) : null}
                      {availableDays.some(
                        (day) => getDayStatus(day).unavailable,
                      ) ? (
                        <p
                          className="flex items-center gap-2 text-sm text-[var(--bk-error)]"
                          role="note"
                        >
                          <span
                            className="size-2 shrink-0 rounded-full bg-[var(--bk-error)]"
                            aria-hidden="true"
                          />
                          {locale === 'pt'
                            ? 'Dias a vermelho: folga ou sem vagas'
                            : 'Red days: day off or fully booked'}
                        </p>
                      ) : null}
                      {dayAvailabilityError ? (
                        <div className="flex flex-col gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 text-sm text-[var(--bk-warn)]">
                          <p role="status" aria-live="polite">
                            {locale === 'pt'
                              ? 'Não foi possível confirmar todas as vagas. Tenta novamente.'
                              : 'Could not verify all openings. Please retry.'}
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 w-fit border-[var(--bk-line)] text-[var(--bk-warn)] hover:bg-[var(--bk-surface)]"
                            onClick={() => setRetryKey((value) => value + 1)}
                            disabled={loadingDayAvailability}
                          >
                            {t('bookingDrawer.retry')}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-4 text-base text-[var(--bk-muted)]">
                      {t('bookingDrawer.noOpenDays')}
                    </p>
                  )}

                  <div className="border-t border-[var(--bk-line)] pt-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-base font-semibold text-[var(--bk-text)]">
                          {locale === 'pt'
                            ? 'Horários disponíveis'
                            : 'Available times'}
                        </h4>
                        <p className="mt-1 text-sm text-[var(--bk-muted)]">
                          {currentDay?.fullDateFormatted ??
                            (locale === 'pt'
                              ? 'Seleciona um dia'
                              : 'Select a day')}
                        </p>
                        {currentDayWorkEnd ? (
                          <p
                            className="mt-1 flex items-center gap-1 text-sm text-[var(--bk-muted)]"
                            role="note"
                          >
                            <span>
                              {locale === 'pt'
                                ? 'Fim do horário de trabalho'
                                : 'Workday ends at'}
                            </span>
                            <time
                              dateTime={currentDayWorkEnd}
                              className="font-semibold tabular-nums text-[var(--bk-text)]"
                            >
                              {currentDayWorkEnd}
                            </time>
                          </p>
                        ) : null}
                      </div>
                      {selectedSlot ? (
                        <span className="text-sm font-semibold text-[var(--bk-text)]">
                          {selectedSlot}
                        </span>
                      ) : null}
                    </div>
                    {loadingAvailability ? (
                      <div
                        className="space-y-3"
                        role="status"
                        aria-live="polite"
                      >
                        <p className="flex items-center justify-center gap-2 text-sm text-[var(--bk-muted)]">
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                          {locale === 'pt'
                            ? 'A consultar horários…'
                            : 'Checking times…'}
                        </p>
                        <div
                          className="grid grid-cols-3 gap-2 sm:grid-cols-4"
                          aria-hidden="true"
                        >
                          {Array.from({ length: 8 }, (_, index) => (
                            <div
                              key={index}
                              className="h-11 animate-pulse rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)]"
                            />
                          ))}
                        </div>
                      </div>
                    ) : slots.length ? (
                      <div className="space-y-4">
                        {recommendedSlot ? (
                          <div className="recommended-slot-banner flex items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] px-3 py-2.5">
                            <div className="min-w-0">
                              <p className="recommended-slot-label text-sm font-semibold text-[var(--bk-muted)]">
                                {locale === 'pt'
                                  ? 'Primeira disponibilidade'
                                  : 'Next available'}
                              </p>
                              <p className="mt-0.5 text-base font-semibold text-[var(--bk-text)]">
                                {recommendedSlot}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSlot(recommendedSlot);
                                setSpecialHourMode(false);
                              }}
                              className="min-h-11 shrink-0 rounded-[var(--silentra-radius-control)] bg-[var(--bk-action)] px-3 text-sm font-semibold text-[var(--bk-action-text)] transition hover:opacity-85"
                            >
                              {locale === 'pt' ? 'Escolher' : 'Select'}
                            </button>
                          </div>
                        ) : null}
                        {specialHourEnabled &&
                        !integrationKey &&
                        serviceQuantityTotal === 1 &&
                        selectedServiceIds.length === 1 ? (
                          <div className="rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 text-left">
                            <p className="text-base font-semibold text-[var(--bk-text)]">
                              {locale === 'pt'
                                ? 'Precisas de outro horário?'
                                : 'Need a different time?'}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-[var(--bk-muted)]">
                              {locale === 'pt'
                                ? 'Pede ao barbeiro para te receber fora do horário habitual. A resposta pode demorar até 2 horas.'
                                : 'Ask the barber to see you outside regular hours. Replies can take up to 2 hours.'}
                            </p>
                            {specialHourMode ? (
                              <div className="mt-3 space-y-3">
                                <label
                                  className="block text-sm font-medium text-[var(--bk-text)]"
                                  htmlFor="special-hour-time"
                                >
                                  {locale === 'pt'
                                    ? 'Hora pretendida'
                                    : 'Requested time'}
                                </label>
                                <Input
                                  id="special-hour-time"
                                  type="time"
                                  value={specialHourTime}
                                  onChange={(event) =>
                                    setSpecialHourTime(event.target.value)
                                  }
                                  className="min-h-11"
                                />
                                <Button
                                  type="button"
                                  className="w-full"
                                  disabled={
                                    !/^([01]\d|2[0-3]):[0-5]\d$/.test(
                                      specialHourTime,
                                    )
                                  }
                                  onClick={() => {
                                    setSelectedSlot(specialHourTime);
                                    setWaitlistOnly(false);
                                    setStep(4);
                                  }}
                                >
                                  {locale === 'pt'
                                    ? 'Pedir este horário'
                                    : 'Request this time'}
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                className="mt-3 min-h-11 w-full border-[var(--bk-line)] text-[var(--bk-text)] hover:bg-[var(--bk-surface)]"
                                onClick={() => {
                                  setSpecialHourMode(true);
                                  setWaitlistOnly(false);
                                  setSelectedSlot(null);
                                }}
                              >
                                {locale === 'pt'
                                  ? 'Pedir horário especial'
                                  : 'Request special hours'}
                              </Button>
                            )}
                          </div>
                        ) : null}
                        {slotPeriods.map((period) => (
                          <section
                            key={period.key}
                            className="space-y-2"
                            aria-label={period.label}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-semibold text-[var(--bk-text)]">
                                {period.label}
                              </h4>
                              <span className="text-sm text-[var(--bk-muted)]">
                                {period.slots.length}{' '}
                                {locale === 'pt'
                                  ? period.slots.length === 1
                                    ? 'horário'
                                    : 'horários'
                                  : period.slots.length === 1
                                    ? 'time'
                                    : 'times'}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                              {period.slots.map((slot) => (
                                <button
                                  key={slot}
                                  type="button"
                                  aria-pressed={selectedSlot === slot}
                                  onClick={() => {
                                    setSelectedSlot(slot);
                                    setSpecialHourMode(false);
                                  }}
                                  className={`min-h-11 rounded-[var(--silentra-radius-control)] border px-2 text-base font-semibold tabular-nums transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] ${selectedSlot === slot ? 'border-[var(--bk-text)] bg-[var(--bk-action)] text-[var(--bk-action-text)] ' : 'border-[var(--bk-line)] text-[var(--bk-text)] hover:border-[var(--bk-line-strong)] hover:bg-[var(--bk-surface)]'}`}
                                >
                                  {slot}
                                </button>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : (
                      <div className="silentra-panel text-center">
                        <Clock3
                          className="mx-auto size-5 text-[var(--bk-muted)]"
                          aria-hidden="true"
                        />
                        <p className="mt-2 text-base font-medium text-[var(--bk-text)]">
                          {selectedServiceIds.length === 0
                            ? locale === 'pt'
                              ? 'Seleciona um serviço primeiro'
                              : 'Select a service first'
                            : selectedDayClosed || currentDayUnavailable
                              ? locale === 'pt'
                                ? 'Não há horários neste dia'
                                : 'No times on this day'
                              : t('bookingDrawer.noSlots')}
                        </p>
                        <p className="mt-1 text-sm text-[var(--bk-muted)]">
                          {locale === 'pt'
                            ? 'Escolhe outro dia para veres as próximas disponibilidades.'
                            : 'Choose another day to see the next available times.'}
                        </p>
                        {specialHourEnabled &&
                        !integrationKey &&
                        serviceQuantityTotal === 1 &&
                        selectedServiceIds.length === 1 ? (
                          <div className="mt-4 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 text-left">
                            <p className="text-base font-semibold text-[var(--bk-text)]">
                              {locale === 'pt'
                                ? 'Precisas de outro horário?'
                                : 'Need a different time?'}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-[var(--bk-muted)]">
                              {locale === 'pt'
                                ? 'Pede ao barbeiro para te receber fora do horário habitual. A resposta pode demorar até 2 horas.'
                                : 'Ask the barber to see you outside regular hours. Replies can take up to 2 hours.'}
                            </p>
                            {specialHourMode ? (
                              <div className="mt-3 space-y-3">
                                <label
                                  className="block text-sm font-medium text-[var(--bk-text)]"
                                  htmlFor="special-hour-time"
                                >
                                  {locale === 'pt'
                                    ? 'Hora pretendida'
                                    : 'Requested time'}
                                </label>
                                <Input
                                  id="special-hour-time"
                                  type="time"
                                  value={specialHourTime}
                                  onChange={(event) =>
                                    setSpecialHourTime(event.target.value)
                                  }
                                  className="min-h-11"
                                />
                                <Button
                                  type="button"
                                  className="w-full"
                                  disabled={
                                    !/^([01]\d|2[0-3]):[0-5]\d$/.test(
                                      specialHourTime,
                                    )
                                  }
                                  onClick={() => {
                                    setSelectedSlot(specialHourTime);
                                    setWaitlistOnly(false);
                                    setStep(4);
                                  }}
                                >
                                  {locale === 'pt'
                                    ? 'Pedir este horário'
                                    : 'Request this time'}
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                className="mt-3 min-h-11 w-full border-[var(--bk-line)] text-[var(--bk-text)] hover:bg-[var(--bk-surface)]"
                                onClick={() => {
                                  setSpecialHourMode(true);
                                  setWaitlistOnly(false);
                                  setSelectedSlot(null);
                                }}
                              >
                                {locale === 'pt'
                                  ? 'Pedir horário especial'
                                  : 'Request special hours'}
                              </Button>
                            )}
                          </div>
                        ) : null}
                        {isPaidPlan(shopPlan) && serviceQuantityTotal === 1 ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="mt-4 min-h-11 border-[var(--bk-line)] text-[var(--bk-text)] hover:bg-[var(--bk-surface)]"
                            onClick={() => {
                              setWaitlistOnly(true);
                              setSpecialHourMode(false);
                              setWaitlistConsent(false);
                              setStep(4);
                            }}
                          >
                            <Clock3
                              className="mr-2 size-4"
                              aria-hidden="true"
                            />
                            {locale === 'pt'
                              ? 'Entrar na lista de espera'
                              : 'Join the waitlist'}
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </section>
                <div
                  className={`sticky z-10 -mx-4 mt-5 space-y-3 border-t px-4 py-3 sm:-mx-5 sm:px-5 ${stickyActionBarClass}`}
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--bk-text)]">
                        {serviceQuantityTotal}{' '}
                        {locale === 'pt'
                          ? serviceQuantityTotal === 1
                            ? 'serviço'
                            : 'serviços'
                          : serviceQuantityTotal === 1
                            ? 'service'
                            : 'services'}{' '}
                        · {serviceTotalDuration} min
                      </p>
                      <p className="truncate text-[var(--bk-muted)]">
                        {professional?.name ||
                          (locale === 'pt'
                            ? 'Profissional por selecionar'
                            : 'Professional not selected')}{' '}
                        · {currentDay?.fullDateFormatted || ''}
                        {selectedSlot ? ` · ${selectedSlot}` : ''}
                      </p>
                    </div>
                    <strong className="shrink-0 tabular-nums font-semibold text-[var(--bk-text)]">
                      {formattedServicePrice}
                    </strong>
                  </div>
                  <Button
                    type="button"
                    disabled={!canContinueTwo}
                    onClick={continueTwo}
                    className="min-h-12 w-full rounded-[var(--silentra-radius-control)] text-base font-semibold"
                  >
                    {locale === 'pt'
                      ? 'Continuar para os teus dados'
                      : 'Continue to your details'}
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Button>
                </div>
              </section>
            ) : step === 4 ? (
              <section aria-labelledby="booking-step-four">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <h3
                      id="booking-step-four"
                      className="text-base font-semibold"
                    >
                      {waitlistOnly
                        ? locale === 'en'
                          ? 'Join the waitlist'
                          : 'Entrar na lista de espera'
                        : locale === 'pt'
                          ? 'Dados e conclusão'
                          : 'Your details & confirmation'}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--bk-muted)]">
                      {selectedServices
                        .map(
                          (item) =>
                            `${serviceQuantities[item.id] ?? 1}× ${item.name}`,
                        )
                        .join(' + ')}{' '}
                      · {currentDay?.fullDateFormatted} ·{' '}
                      {waitlistOnly
                        ? locale === 'en'
                          ? 'Any time'
                          : 'Qualquer horário'
                        : selectedSlot}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setWaitlistOnly(false);
                      setWaitlistConsent(false);
                      setStep(3);
                    }}
                  >
                    <ArrowLeft className="mr-1 size-4" aria-hidden="true" />
                    Voltar
                  </Button>
                </div>
                {!waitlistOnly && service ? (
                  <div
                    className="mb-5 rounded-2xl bg-[var(--bk-surface)] p-5"
                    role="note"
                    aria-label={
                      locale === 'en'
                        ? 'Booking summary and cancellation policy'
                        : 'Resumo da marcação e política de cancelamento'
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--bk-muted)]">
                          {locale === 'en'
                            ? 'Booking summary'
                            : 'Resumo da marcação'}
                        </p>
                        <p className="mt-1 line-clamp-2 break-words text-base font-semibold text-[var(--bk-text)]">
                          {selectedServices
                            .map((item) => item.name)
                            .join(' + ')}
                        </p>
                        <p className="mt-1 text-sm text-[var(--bk-text)]">
                          {professional?.name ? `${professional.name} · ` : ''}
                          {serviceTotalDuration}{' '}
                          {locale === 'en' ? 'min' : 'min'}
                          {effectiveProfessionalBuffer > 0 ? (
                            <span className="ml-1 text-[var(--bk-warn)]">
                              · + {effectiveProfessionalBuffer}{' '}
                              {locale === 'en'
                                ? 'min buffer'
                                : 'min de preparação'}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <p className="shrink-0 text-base font-semibold tabular-nums text-[var(--bk-text)]">
                        {new Intl.NumberFormat(
                          locale === 'en' ? 'en-GB' : 'pt-PT',
                          {
                            style: 'currency',
                            currency: 'EUR',
                          },
                        ).format(serviceTotalPrice)}
                      </p>
                    </div>
                    <div className="mt-3 space-y-2 border-t border-[var(--bk-line)] pt-3 text-sm leading-relaxed text-[var(--bk-text)]">
                      <p>
                        <span className="font-semibold text-[var(--bk-text)]">
                          {locale === 'en' ? 'Cancellation:' : 'Cancelamento:'}
                        </span>{' '}
                        {safeCancellationWindowHours === 0
                          ? locale === 'en'
                            ? 'You can cancel online until the appointment starts.'
                            : 'Podes cancelar online até à hora de início da marcação.'
                          : locale === 'en'
                            ? `You can cancel online up to ${safeCancellationWindowHours} h before. After that, contact the barbershop directly.`
                            : `Podes cancelar online até ${safeCancellationWindowHours} h antes. Depois, contacta diretamente a barbearia.`}
                      </p>
                      {safeMinimumBookingNoticeMinutes > 0 ? (
                        <p>
                          <span className="font-semibold text-[var(--bk-text)]">
                            {locale === 'en'
                              ? 'Minimum notice:'
                              : 'Antecedência mínima:'}
                          </span>{' '}
                          {locale === 'en'
                            ? `At least ${minimumNoticeLabel} is required for new bookings. Times that do not meet this rule are hidden.`
                            : `São necessárias pelo menos ${minimumNoticeLabel} de antecedência para novas marcações. Os horários que não cumprem esta regra não são apresentados.`}
                        </p>
                      ) : null}
                      {requireBirthDate ? (
                        <p>
                          {locale === 'en'
                            ? 'A date of birth is required to complete this booking.'
                            : 'É necessária uma data de nascimento para concluir a marcação.'}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                <div className="space-y-4">
                  <label className="grid gap-1.5 text-sm text-[var(--bk-muted)]">
                    <span>{t('bookingDrawer.phone')} *</span>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--bk-muted)]"
                        aria-hidden="true"
                      />
                      <Input
                        className="pl-10"
                        type="tel"
                        value={phone}
                        onChange={(event) => {
                          setPhone(event.target.value);
                          setName('');
                          setEmail('');
                          setBirthDate('');
                          setCustomerProfileLookupToken(null);
                          setCustomerProfileEmailHint(null);
                          setCustomerProfileHasBirthDate(false);
                          setCustomerDetailsEditing(false);
                          setCustomerSuggestion(null);
                          setCustomerState('idle');
                        }}
                        autoComplete="tel"
                        inputMode="tel"
                        placeholder="912 345 678"
                      />
                    </div>
                  </label>
                  {customerState === 'matched' && !customerDetailsEditing ? (
                    <div className="flex items-start justify-between gap-3 rounded-[var(--silentra-radius-control)] border p-3 border-[var(--bk-line)] bg-[var(--bk-surface)]">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-semibold leading-5 text-[var(--bk-text)]">
                          <CheckCircle2
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {locale === 'en'
                              ? 'Your details are confirmed.'
                              : 'Os teus dados estão confirmados.'}
                          </span>
                        </p>
                        <div className="mt-2 grid gap-x-4 gap-y-1 text-sm leading-relaxed sm:grid-cols-2 text-[var(--bk-text)]">
                          <p>
                            <span className="font-semibold">
                              {locale === 'en' ? 'Name:' : 'Nome:'}
                            </span>{' '}
                            {name}
                          </p>
                          <p>
                            <span className="font-semibold">
                              {locale === 'en' ? 'Phone:' : 'Telemóvel:'}
                            </span>{' '}
                            {phone}
                          </p>
                          <p>
                            <span className="font-semibold">
                              {locale === 'en' ? 'Email:' : 'Email:'}
                            </span>{' '}
                            {customerProfileEmailHint ||
                              (locale === 'en'
                                ? 'Saved in profile'
                                : 'Guardado no perfil')}
                          </p>
                          {customerProfileHasBirthDate ? (
                            <p>
                              {locale === 'en'
                                ? 'Date of birth saved in profile'
                                : 'Data de nascimento guardada no perfil'}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCustomerProfileLookupToken(null);
                          setAccountAutofilled(false);
                          setCustomerDetailsEditing(true);
                        }}
                        className="shrink-0"
                      >
                        {locale === 'en' ? 'Edit details' : 'Alterar dados'}
                      </Button>
                    </div>
                  ) : null}
                  {customerDetailsVisible && (
                    <>
                      <label className="grid gap-1.5 text-sm text-[var(--bk-muted)]">
                        <span>{t('bookingDrawer.name')} *</span>
                        <Input
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          autoComplete="name"
                          placeholder={t('bookingDrawer.yourName')}
                        />
                      </label>

                      <label className="grid gap-1.5 text-sm text-[var(--bk-muted)]">
                        <span>{t('bookingDrawer.email')} *</span>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--bk-muted)]"
                            aria-hidden="true"
                          />
                          <Input
                            className="pl-10"
                            type="email"
                            value={email}
                            onChange={(event) => {
                              setEmail(event.target.value);
                              setCustomerProfileLookupToken(null);
                              setCustomerSuggestion(null);
                              setCustomerState('new');
                            }}
                            autoComplete="email"
                            placeholder="nome@email.com"
                          />
                        </div>
                      </label>
                    </>
                  )}
                  {!waitlistOnly &&
                    requireBirthDate &&
                    customerDetailsVisible && (
                      <label className="grid gap-1.5 text-sm text-[var(--bk-muted)]">
                        <span>{t('bookingDrawer.birthDate')} *</span>
                        <Input
                          value={birthDate}
                          onChange={(event) =>
                            setBirthDate(formatBirthDate(event.target.value))
                          }
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="DD/MM/AAAA"
                          autoComplete="bday"
                        />
                      </label>
                    )}

                  {waitlistOnly && (
                    <div className="silentra-tile grid gap-3">
                      <label className="grid gap-1.5 text-sm text-[var(--bk-text)]">
                        <span>
                          {locale === 'en'
                            ? 'Preferred time window'
                            : 'Preferência horária'}
                        </span>
                        <select
                          value={waitlistTimeWindow}
                          onChange={(event) =>
                            setWaitlistTimeWindow(
                              event.target.value as typeof waitlistTimeWindow,
                            )
                          }
                          className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] bg-[var(--bk-canvas)] px-3 text-base text-[var(--bk-text)]"
                        >
                          <option value="any">
                            {locale === 'en' ? 'Any time' : 'Qualquer horário'}
                          </option>
                          <option value="morning">
                            {locale === 'en'
                              ? 'Morning (08:00–12:00)'
                              : 'Manhã (08:00–12:00)'}
                          </option>
                          <option value="afternoon">
                            {locale === 'en'
                              ? 'Afternoon (12:00–17:00)'
                              : 'Tarde (12:00–17:00)'}
                          </option>
                          <option value="evening">
                            {locale === 'en'
                              ? 'Evening (17:00–22:00)'
                              : 'Fim do dia (17:00–22:00)'}
                          </option>
                        </select>
                      </label>
                      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-[var(--bk-text)]">
                        <input
                          type="checkbox"
                          checked={waitlistAnyProfessional}
                          onChange={(event) =>
                            setWaitlistAnyProfessional(event.target.checked)
                          }
                          className="mt-0.5 size-4 shrink-0 accent-[var(--bk-text)]"
                        />
                        <span>
                          {locale === 'en'
                            ? 'Notify me if any professional is available'
                            : 'Aceito qualquer profissional disponível'}
                        </span>
                      </label>
                    </div>
                  )}
                  {waitlistOnly && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 text-sm leading-relaxed text-[var(--bk-text)]">
                      <input
                        type="checkbox"
                        checked={waitlistConsent}
                        onChange={(event) =>
                          setWaitlistConsent(event.target.checked)
                        }
                        className="mt-0.5 size-4 shrink-0 accent-[var(--bk-text)]"
                      />
                      <span>
                        {locale === 'en'
                          ? 'I agree to be contacted by this barbershop about an available time for this request. This is not marketing consent.'
                          : 'Aceito que esta barbearia me contacte caso surja uma vaga para este pedido. Este consentimento não inclui mensagens de marketing.'}
                      </span>
                    </label>
                  )}

                  {!waitlistOnly && customerProfileReady ? (
                    <div className="space-y-2">
                      <label
                        htmlFor="public-booking-customer-note"
                        className="text-base font-medium text-[var(--bk-text)]"
                      >
                        {locale === 'pt'
                          ? 'Nota sobre o serviço (opcional)'
                          : 'Note about the service (optional)'}
                      </label>
                      <textarea
                        id="public-booking-customer-note"
                        value={customerNote}
                        onChange={(event) =>
                          setCustomerNote(event.target.value.slice(0, 500))
                        }
                        maxLength={500}
                        rows={3}
                        placeholder={
                          locale === 'pt'
                            ? 'Ex.: preferência de corte, detalhes ou algum pedido especial…'
                            : 'E.g. haircut preference, details or a special request…'
                        }
                        className="min-h-24 w-full resize-y rounded-[var(--silentra-radius-control)] border px-3 py-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-[var(--bk-text)] border-[var(--bk-line)] text-[var(--bk-text)] placeholder:text-[var(--bk-muted)]"
                      />
                      <p className="text-right text-sm text-[var(--bk-muted)]">
                        {customerNote.length}/500
                      </p>
                    </div>
                  ) : null}

                  <div
                    className={`rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 ${customerState === 'suggestion' || customerState === 'idle' ? 'hidden' : ''}`}
                    aria-live="polite"
                  >
                    {customerState === 'checking' && (
                      <p className="flex items-center gap-2 text-sm text-[var(--bk-muted)]">
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        {t('bookingDrawer.checkingDetails')}
                      </p>
                    )}
                    {customerState === 'matched' && (
                      <p className="flex items-center gap-2 text-sm text-[var(--bk-text)]">
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        {customerDetailsEditing && !accountAutofilled
                          ? locale === 'pt'
                            ? 'Encontrámos o teu perfil, mas faltam dados. Completa os campos abaixo.'
                            : 'We found your profile, but some details are missing. Complete the fields below.'
                          : t('bookingDrawer.profileAutofilled')}
                      </p>
                    )}
                    {customerState === 'new' && (
                      <p className="text-sm text-[var(--bk-muted)]">
                        {t('bookingDrawer.profileNew')}
                      </p>
                    )}
                    {customerState === 'error' && (
                      <p className="text-sm text-[var(--bk-warn)]">
                        {t('bookingDrawer.profileError')}
                      </p>
                    )}
                  </div>

                  {!waitlistOnly && customerSuggestion && (
                    <section
                      aria-labelledby="booking-customer-profile-confirmation-title"
                      aria-busy={customerProfileConfirming}
                      aria-live="polite"
                      className="border-t border-[var(--bk-line)] pt-5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3
                            id="booking-customer-profile-confirmation-title"
                            className="text-base font-semibold text-[var(--bk-text)]"
                          >
                            {t('bookingDrawer.profileSuggestionCustomer')}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--bk-muted)]">
                            {customerSuggestion.matchedBy === 'email'
                              ? t('bookingDrawer.profileSuggestionEmail')
                              : t('bookingDrawer.profileSuggestionPhone')}
                          </p>
                        </div>
                      </div>

                      <div className="silentra-tile mt-4">
                        <p className="text-sm font-semibold text-[var(--bk-muted)]">
                          {t('bookingDrawer.profileSuggestionCustomer')}
                        </p>
                        <p className="mt-1 break-words text-base font-semibold text-[var(--bk-text)]">
                          {customerSuggestion.customerName ||
                            t('bookingDrawer.profileSuggestionNameUnavailable')}
                        </p>
                        {customerSuggestion.customerEmailHint ? (
                          <p className="mt-2 text-base text-[var(--bk-muted)]">
                            {locale === 'en'
                              ? 'Saved email:'
                              : 'Email guardado:'}{' '}
                            <span className="font-medium text-[var(--bk-text)]">
                              {customerSuggestion.customerEmailHint}
                            </span>
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={customerProfileConfirming}
                          onClick={declineCustomerProfile}
                          className="min-h-11 w-full sm:w-auto"
                        >
                          {t('bookingDrawer.profileReject')}
                        </Button>
                        <Button
                          type="button"
                          disabled={customerProfileConfirming}
                          onClick={() => void confirmCustomerProfile()}
                          className="min-h-11 w-full sm:w-auto"
                        >
                          {customerProfileConfirming ? (
                            <Loader2
                              className="mr-2 size-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2
                              className="mr-2 size-4"
                              aria-hidden="true"
                            />
                          )}
                          {customerProfileConfirming
                            ? t('bookingDrawer.checkingDetails')
                            : t('bookingDrawer.profileConfirm')}
                        </Button>
                      </div>
                    </section>
                  )}

                  {!waitlistOnly &&
                    customerProfileReady &&
                    prepaymentPolicyPending &&
                    !manualPrepayment?.enabled && (
                      <div className="rounded-2xl border border-[var(--bk-line)] p-4 text-sm leading-relaxed text-[var(--bk-warn)]">
                        {locale === 'pt'
                          ? 'Este serviço tem condições de pré-pagamento para determinados clientes. Completa o email nos dados acima para verificarmos se se aplicam. A barbearia terá de ativar o MB WAY para concluir uma reserva que exija pagamento.'
                          : 'This service has prepayment terms for selected customers. Complete the email field above so we can check whether they apply. The barbershop must enable MB WAY to complete a booking that requires payment.'}
                        {prepaymentPreviewStatus === 'loading' && (
                          <span className="mt-2 flex items-center gap-2 text-[var(--bk-warn)]">
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                            {locale === 'pt'
                              ? 'A verificar condições…'
                              : 'Checking terms…'}
                          </span>
                        )}
                        {prepaymentPreviewStatus === 'error' && (
                          <span className="mt-2 block text-[var(--bk-warn)]">
                            {locale === 'pt'
                              ? 'Não foi possível verificar as condições. Atualiza os contactos e tenta novamente.'
                              : 'Could not verify the terms. Update the contact details and try again.'}
                          </span>
                        )}
                      </div>
                    )}

                  {!waitlistOnly &&
                    customerProfileReady &&
                    manualPrepayment?.enabled && (
                      <div className="overflow-hidden rounded-2xl border border-[var(--bk-line)]">
                        {prepaymentPolicyPending ? (
                          <div className="p-4 text-sm leading-relaxed text-[var(--bk-muted)]">
                            {locale === 'pt'
                              ? 'Um ou mais serviços podem exigir pré-pagamento. Completa o email nos dados acima para confirmar as condições.'
                              : 'One or more services may require prepayment. Complete the email field above to check the terms.'}
                            {prepaymentPreviewStatus === 'loading' && (
                              <span className="mt-2 flex items-center gap-2 text-[var(--bk-text)]">
                                <Loader2
                                  className="size-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                                {locale === 'pt'
                                  ? 'A verificar condições…'
                                  : 'Checking terms…'}
                              </span>
                            )}
                            {prepaymentPreviewStatus === 'error' && (
                              <span className="mt-2 block text-[var(--bk-warn)]">
                                {locale === 'pt'
                                  ? 'Não foi possível verificar as condições. Atualiza os contactos e tenta novamente.'
                                  : 'Could not verify the terms. Update the contact details and try again.'}
                              </span>
                            )}
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-pressed={prepaymentActionSelected}
                              disabled={prepaymentIsMandatory}
                              onClick={() =>
                                setPrepaymentSelected((value) => !value)
                              }
                              className={`flex min-h-14 w-full items-start gap-3 p-4 text-left transition-colors ${prepaymentActionSelected ? 'bg-[var(--bk-surface)]' : 'hover:bg-[var(--bk-surface)]'} ${prepaymentIsMandatory ? 'cursor-default' : ''}`}
                            >
                              <span
                                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border ${prepaymentActionSelected ? 'border-[var(--bk-text)] bg-[var(--bk-action)] text-[var(--bk-action-text)]' : 'border-[var(--bk-line)]'}`}
                              >
                                {prepaymentActionSelected && (
                                  <Check
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-base font-semibold text-[var(--bk-text)]">
                                  {prepaymentIsMandatory
                                    ? locale === 'pt'
                                      ? 'Pré-pagamento obrigatório'
                                      : 'Prepayment required'
                                    : t('bookingDrawer.prepaymentOption')}
                                </span>
                                <span className="mt-1 block text-sm leading-relaxed text-[var(--bk-muted)]">
                                  {prepaymentIsMandatory
                                    ? locale === 'pt'
                                      ? 'Um ou mais serviços exigem pagamento MB WAY antes da confirmação da marcação.'
                                      : 'One or more services require MB WAY payment before the appointment is confirmed.'
                                    : t(
                                        'bookingDrawer.prepaymentOptionDescription',
                                      )}
                                </span>
                              </span>
                              <span className="shrink-0 text-base font-semibold tabular-nums text-[var(--bk-text)]">
                                {formatDecimal(
                                  prepaymentIsMandatory
                                    ? servicePrepaymentAmount
                                    : serviceTotalPrice,
                                  locale,
                                  2,
                                )}{' '}
                                €
                              </span>
                            </button>
                            {prepaymentActionSelected && (
                              <div className="grid gap-2 border-t border-[var(--bk-line)] px-4 py-3 text-sm">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-[var(--bk-muted)]">
                                    {t('bookingDrawer.prepaymentAmount')}
                                  </span>
                                  <strong className="text-[var(--bk-text)]">
                                    {formatDecimal(
                                      prepaymentIsMandatory
                                        ? servicePrepaymentAmount
                                        : serviceTotalPrice,
                                      locale,
                                      2,
                                    )}{' '}
                                    €
                                  </strong>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-[var(--bk-muted)]">
                                    {t('bookingDrawer.prepaymentNumber')}
                                  </span>
                                  <strong className="text-[var(--bk-text)]">
                                    {manualPrepayment.mbwayPhone}
                                  </strong>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  {!waitlistOnly &&
                    customerProfileReady &&
                    prepaymentIsMandatory &&
                    !manualPrepayment?.enabled && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-[var(--bk-line)] p-4 text-sm leading-relaxed text-[var(--bk-warn)]"
                      >
                        {locale === 'pt'
                          ? 'Este serviço exige pré-pagamento, mas a barbearia ainda não tem o MB WAY configurado e disponível. Contacta a barbearia para concluir a reserva.'
                          : 'This service requires prepayment, but the barbershop has not configured MB WAY. Contact the shop to complete your booking.'}
                      </div>
                    )}

                  {!waitlistOnly && customerProfileReady && (
                    <>
                      <label className="flex cursor-pointer items-start gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] p-3 text-sm leading-relaxed text-[var(--bk-text)]">
                        <input
                          type="checkbox"
                          checked={termsAccepted}
                          required
                          onChange={(event) =>
                            setTermsAccepted(event.target.checked)
                          }
                          className="mt-0.5 size-4 shrink-0 accent-[var(--bk-text)]"
                        />
                        <span>
                          {locale === 'en'
                            ? 'I accept the Booking Policy and understand that my contact details will be used to manage this booking and send booking-related messages.'
                            : 'Aceito a Política de Reservas e reconheço que os meus contactos serão utilizados para gerir esta marcação e enviar comunicações relacionadas com a mesma.'}{' '}
                          <a
                            href="/booking-terms"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[var(--bk-text)] underline underline-offset-2 hover:text-[var(--bk-text)]"
                          >
                            {locale === 'en'
                              ? 'Read the Booking Policy'
                              : 'Consultar a Política de Reservas'}
                          </a>
                          {locale === 'en' ? ' and the ' : ' e a '}
                          <a
                            href="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[var(--bk-text)] underline underline-offset-2 hover:text-[var(--bk-text)]"
                          >
                            {locale === 'en'
                              ? 'Privacy Policy'
                              : 'Política de Privacidade'}
                          </a>
                          .
                        </span>
                      </label>
                    </>
                  )}

                  <div
                    className={`sticky z-10 -mx-4 mt-5 border-t px-4 py-3 sm:-mx-5 sm:px-5 ${stickyActionBarClass}`}
                  >
                    <Button
                      type="button"
                      disabled={
                        submitting ||
                        (!waitlistOnly &&
                          (!customerProfileReady ||
                            prepaymentPolicyPending ||
                            (prepaymentIsMandatory &&
                              !manualPrepayment?.enabled)))
                      }
                      onClick={continueToReview}
                      className="min-h-12 w-full rounded-[var(--silentra-radius-control)] text-base font-semibold"
                    >
                      {submitting ? (
                        <Loader2
                          className="mr-2 size-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      {submitting
                        ? t('bookingDrawer.reserving')
                        : locale === 'pt'
                          ? 'Confirmar marcação'
                          : 'Confirm booking'}
                    </Button>
                  </div>
                </div>
              </section>
            ) : (
              <section
                className="flex min-h-80 flex-col items-center justify-center text-center"
                aria-labelledby="booking-success-title"
              >
                <div
                  className={`flex size-16 items-center justify-center rounded-full border ${bookingConfirmed || waitlistOnly ? 'border-[var(--bk-line)] bg-[var(--bk-surface)]' : 'border-[var(--bk-line)]'}`}
                >
                  {bookingConfirmed || waitlistOnly ? (
                    <CheckCircle2
                      className="size-8 text-[var(--bk-text)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Clock3
                      className="size-8 text-[var(--bk-warn)]"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <h3
                  id="booking-success-title"
                  className="mt-5 text-xl font-semibold"
                >
                  {paymentInstructions
                    ? t('bookingDrawer.prepaymentPendingTitle')
                    : waitlistOnly
                      ? locale === 'en'
                        ? 'You are on the waitlist'
                        : 'Estás na lista de espera'
                      : bookingConfirmed
                        ? t('bookingDrawer.bookingConfirmed')
                        : locale === 'en'
                          ? 'Request received — awaiting confirmation'
                          : 'Pedido recebido — aguarda confirmação'}
                </h3>
                <p className="mt-2 max-w-sm text-base leading-6 text-[var(--bk-muted)]">
                  {waitlistOnly ? (
                    locale === 'en' ? (
                      `Your request for ${service?.name} on ${currentDay?.fullDateFormatted} has been saved. The barbershop may contact you if a suitable opening becomes available.`
                    ) : (
                      `O teu pedido para ${service?.name} em ${currentDay?.fullDateFormatted} ficou registado. A barbearia poderá contactar-te se surgir uma vaga adequada.`
                    )
                  ) : (
                    <>
                      {selectedServices
                        .map(
                          (item) =>
                            `${serviceQuantities[item.id] ?? 1}× ${item.name}`,
                        )
                        .join(' + ')}{' '}
                      {t('bookingDrawer.with')} {professional?.name},{' '}
                      {currentDay?.fullDateFormatted}, {t('bookingDrawer.at')}{' '}
                      {selectedSlot}.
                    </>
                  )}
                </p>
                {!waitlistOnly ? (
                  <>
                    <div
                      className={`mt-5 w-full rounded-2xl border p-4 text-left ${bookingConfirmed ? 'border-[var(--bk-line)] bg-[var(--bk-surface)]' : 'border-[var(--bk-line)]'}`}
                      role="status"
                      aria-live="polite"
                    >
                      <p
                        className={`text-base font-semibold ${bookingConfirmed ? 'text-[var(--bk-text)]' : 'text-[var(--bk-warn)]'}`}
                      >
                        {paymentInstructions
                          ? locale === 'en'
                            ? 'Waiting for payment'
                            : 'À espera do pagamento'
                          : bookingConfirmed
                            ? locale === 'en'
                              ? 'Your appointment is confirmed'
                              : 'A tua marcação está confirmada'
                            : locale === 'en'
                              ? 'Waiting for the barbershop to confirm'
                              : 'À espera da confirmação da barbearia'}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--bk-muted)]">
                        {paymentInstructions
                          ? locale === 'en'
                            ? 'Pay within 15 minutes. After paying, open your customer area and select “I have made the payment”. Your time slot remains held while the barbershop reviews it.'
                            : 'Efetua o pagamento no prazo de 15 minutos. Depois de pagar, abre a tua área de cliente e seleciona «Já efetuei o pagamento». O teu horário mantém-se reservado enquanto a barbearia valida a receção.'
                          : bookingConfirmed
                            ? locale === 'en'
                              ? 'The selected time is reserved for you.'
                              : 'O horário escolhido está reservado para ti.'
                            : locale === 'en'
                              ? 'Your request has been recorded, but the selected time is not confirmed yet. You can follow its status in your customer area.'
                              : 'Recebemos o teu pedido. A marcação ainda não está confirmada. Podes acompanhar o estado na tua área de cliente.'}
                      </p>
                      {bookingReceipt?.id ? (
                        <div className="mt-3 space-y-1 break-all border-t border-[var(--bk-line)] pt-3 text-sm text-[var(--bk-muted)]">
                          <p>
                            {specialHourMode
                              ? locale === 'en'
                                ? 'Request reference'
                                : 'Referência do pedido'
                              : locale === 'en'
                                ? 'Booking reference'
                                : 'Referência da marcação'}
                            :{' '}
                            <span className="font-mono text-[var(--bk-text)]">
                              {bookingReceipt.id}
                            </span>
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <div
                      className="mt-3 grid w-full grid-cols-2 gap-2 text-left"
                      aria-label={
                        locale === 'pt'
                          ? 'Resumo do serviço e da marcação'
                          : 'Service summary and booking details'
                      }
                    >
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--bk-muted)]">
                          {locale === 'en' ? 'Date' : 'Data'}
                        </p>
                        <p className="mt-1 text-base font-medium text-[var(--bk-text)]">
                          {currentDay?.fullDateFormatted}
                        </p>
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--bk-muted)]">
                          {locale === 'en' ? 'Time' : 'Hora'}
                        </p>
                        <p className="mt-1 text-base font-medium text-[var(--bk-text)]">
                          {selectedSlot}
                        </p>
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--bk-muted)]">
                          {locale === 'en' ? 'Duration' : 'Duração'}
                        </p>
                        <p className="mt-1 text-base font-medium text-[var(--bk-text)]">
                          {serviceTotalDuration} min
                        </p>
                        {effectiveProfessionalBuffer > 0 ? (
                          <p className="mt-1 text-sm text-[var(--bk-warn)]">
                            + {serviceTotalBuffer} min{' '}
                            {locale === 'pt' ? 'de preparação' : 'buffer'}
                          </p>
                        ) : null}
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--bk-muted)]">
                          {locale === 'en'
                            ? 'Service price'
                            : 'Preço do serviço'}
                        </p>
                        <p className="mt-1 text-base font-medium text-[var(--bk-text)]">
                          {selectedServices.length
                            ? formatDecimal(serviceTotalPrice, locale, 2)
                            : '—'}{' '}
                          €
                        </p>
                      </div>
                    </div>

                    {bookingConfirmed ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-3 min-h-12 w-full"
                        onClick={addBookingToCalendar}
                      >
                        <CalendarDays
                          className="mr-2 size-4"
                          aria-hidden="true"
                        />
                        {locale === 'pt'
                          ? 'Adicionar ao calendário'
                          : 'Add to calendar'}
                      </Button>
                    ) : null}
                    {bookingReceipt?.id ? (
                      <a
                        href={
                          email.trim()
                            ? `/my-bookings?email=${encodeURIComponent(email.trim())}`
                            : '/my-bookings'
                        }
                        className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--bk-line)] px-4 py-3 text-base font-semibold text-[var(--bk-text)] transition hover:bg-[var(--bk-surface)]"
                      >
                        {paymentInstructions
                          ? locale === 'en'
                            ? 'Open customer area to report payment'
                            : 'Abrir área de cliente para comunicar pagamento'
                          : locale === 'en'
                            ? 'Open customer area'
                            : 'Abrir área de cliente'}
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </a>
                    ) : null}
                    <p className="mt-2 text-center text-sm leading-relaxed text-[var(--bk-muted)]">
                      {customerProfileLookupToken
                        ? locale === 'en'
                          ? 'Your booking details were sent to the email saved in your barbershop profile.'
                          : 'Enviámos os detalhes da marcação para o email guardado no teu perfil da barbearia.'
                        : locale === 'en'
                          ? 'Use the same email to access your bookings. We will send a one-time code to verify it.'
                          : 'Usa o mesmo email para consultar as tuas marcações. Enviaremos um código de utilização única para o confirmar.'}
                    </p>
                  </>
                ) : null}
                {paymentInstructions && (
                  <div className="silentra-panel mt-5 w-full space-y-3 text-left">
                    <div className="flex items-center justify-between gap-3 text-base">
                      <span className="text-[var(--bk-muted)]">
                        {t('bookingDrawer.prepaymentAmount')}
                      </span>
                      <strong className="text-lg tabular-nums text-[var(--bk-text)]">
                        {paymentInstructions.amount
                          .toFixed(2)
                          .replace('.', ',')}{' '}
                        €
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-base">
                      <span className="text-[var(--bk-muted)]">
                        {t('bookingDrawer.prepaymentNumber')}
                      </span>
                      <strong className="text-[var(--bk-text)]">
                        {paymentInstructions.mbwayPhone}
                      </strong>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--bk-muted)]">
                      {t('bookingDrawer.prepaymentExpiry', {
                        time: new Date(
                          paymentInstructions.expiresAt,
                        ).toLocaleTimeString(
                          locale === 'pt' ? 'pt-PT' : 'en-GB',
                          {
                            timeZone: selectedLocationTimeZone,
                            hour: '2-digit',
                            minute: '2-digit',
                          },
                        ),
                      })}
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--bk-muted)]">
                      {t('bookingDrawer.prepaymentEmailNotice')}
                    </p>
                  </div>
                )}
                <Button
                  type="button"
                  className="mt-6 w-full"
                  onClick={() => {
                    if (!waitlistOnly) {
                      onSuccess?.({
                        shopName: shop.name,
                        serviceName: service?.name || 'Serviço',
                        date: currentDay?.dateStr || '',
                        time: selectedSlot || '',
                        customerEmail: email.trim(),
                      });
                    }
                    onClose();
                  }}
                >
                  {t('bookingDrawer.finish')}
                </Button>
              </section>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
