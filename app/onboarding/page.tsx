'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ArrowRight, Loader2 } from 'lucide-react';
import { BarberIcon } from '@/components/BarberIcon';
import { accountSubmit } from '@/components/auth/account-shell';
import { NextStepsPanel } from '@/components/auth/next-steps-panel';
import { LightPanel, publicLink } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { captureProductEvent } from '@/lib/observability/posthog';
import { toast } from 'sonner';
import {
  WEEKDAY_KEYS,
  createDefaultWeeklySchedule,
  validateWeeklySchedule,
  type WeeklySchedule,
  type WeekdayKey,
} from '@/lib/scheduling/weekly-schedule';

type Step = 'selection' | 'create' | 'join';
type OnboardingCreateStep = 1 | 2 | 3 | 4 | 5;
const ONBOARDING_CREATE_STEP_COUNT = 5;
type DraftSaveStatus = 'loading' | 'idle' | 'saving' | 'saved' | 'error';

type OnboardingDraft = {
  createStep: OnboardingCreateStep;
  businessMode: 'solo' | 'team';
  shopName: string;
  address: string;
  doorNumber: string;
  postalCode: string;
  city: string;
  weeklySchedule: WeeklySchedule;
  price: number | '';
  firstServiceName: string;
  firstServiceDuration: string;
  tagsInput: string;
  lat: number | null;
  lng: number | null;
};

interface AddressSuggestion {
  id: string;
  streetWithNumber: string;
  fullAddress: string;
  city: string;
  postalCode: string;
  lat: number;
  lng: number;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Ocorreu um erro inesperado.';
}

function normalizeInviteCode(value: string): string {
  const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('SIL')) {
    const token = cleaned.slice(3);
    return token.length ? `SIL-${token.slice(0, 32)}` : 'SIL-';
  }

  if (cleaned.startsWith('BARB')) {
    const body = cleaned.slice(4, 16);
    const groups = body.match(/.{1,4}/g) ?? [];
    return groups.length ? `BARB-${groups.join('-')}` : 'BARB-';
  }

  if (/^[0-9A-F]{10}$/.test(cleaned)) return cleaned;
  if (/^[0-9A-Z]{1,12}$/.test(cleaned)) {
    const groups = cleaned.match(/.{1,4}/g) ?? [];
    return `BARB-${groups.join('-')}`;
  }

  return cleaned.slice(0, 46);
}

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]';
const inputClass =
  '!h-14 !min-h-14 rounded-[var(--silentra-radius-control)] border-[var(--border-strong)] bg-[#191919] px-4 !text-base text-[var(--text-primary)] placeholder:text-[#8A8A8A] hover:border-[#6F6F6F] dark:bg-[#191919]';
const timeClass =
  '!h-12 !min-h-12 min-w-0 flex-1 rounded-[var(--silentra-radius-control)] border-[var(--border-strong)] bg-[#191919] px-3 !text-base tabular-nums dark:bg-[#191919]';
const labelClass = 'flex min-h-11 items-center text-base font-medium';
const headingClass =
  'text-balance text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.055em]';
const introClass =
  'mt-5 max-w-xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)]';
const choiceClass =
  'flex w-full items-center justify-between gap-6 border-t border-[var(--border-subtle)] py-7 text-left transition-colors hover:bg-[#191919] disabled:cursor-wait disabled:opacity-60 ' +
  focusRing;

export default function OnboardingPage() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [step, setStep] = useState<Step>('selection');
  const [createStep, setCreateStep] = useState<OnboardingCreateStep>(1);
  const [businessMode, setBusinessMode] = useState<'solo' | 'team'>('solo');
  const [loading, setLoading] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState<DraftSaveStatus>('loading');
  const [draftWasRestored, setDraftWasRestored] = useState(false);
  const [shopName, setShopName] = useState('');
  const [address, setAddress] = useState('');
  const [doorNumber, setDoorNumber] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(() =>
    createDefaultWeeklySchedule(),
  );
  const [price, setPrice] = useState<number | ''>(15);
  const [firstServiceName, setFirstServiceName] = useState('Corte de cabelo');
  const [firstServiceDuration, setFirstServiceDuration] = useState('30');
  const [tagsInput, setTagsInput] = useState('Corte, Barba');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [isAddressSelected, setIsAddressSelected] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const draftSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const draftSaveTimerRef = useRef<number | null>(null);
  const draftSequenceRef = useRef(0);
  const draftCompletedRef = useRef(false);
  const onboardingStartedRef = useRef(false);
  const lastOnboardingStepRef = useRef<string | null>(null);
  const weekdayLabels: Record<WeekdayKey, string> =
    locale === 'pt'
      ? {
          monday: 'Segunda-feira',
          tuesday: 'Terça-feira',
          wednesday: 'Quarta-feira',
          thursday: 'Quinta-feira',
          friday: 'Sexta-feira',
          saturday: 'Sábado',
          sunday: 'Domingo',
        }
      : {
          monday: 'Monday',
          tuesday: 'Tuesday',
          wednesday: 'Wednesday',
          thursday: 'Thursday',
          friday: 'Friday',
          saturday: 'Saturday',
          sunday: 'Sunday',
        };

  const updateWorkingTime = (
    dayKey: WeekdayKey,
    field: 'start' | 'end',
    value: string,
  ) => {
    setWeeklySchedule((current) => {
      const interval = current[dayKey].work_intervals[0] ?? {
        start: '09:00',
        end: '19:00',
      };
      return {
        ...current,
        [dayKey]: {
          ...current[dayKey],
          work_intervals: [{ ...interval, [field]: value }],
        },
      };
    });
  };

  const updateDayOff = (dayKey: WeekdayKey, dayOff: boolean) => {
    setWeeklySchedule((current) => ({
      ...current,
      [dayKey]: {
        ...current[dayKey],
        day_off: dayOff,
        work_intervals: dayOff
          ? current[dayKey].work_intervals
          : current[dayKey].work_intervals.length
            ? current[dayKey].work_intervals
            : [{ start: '09:00', end: '19:00' }],
      },
    }));
  };

  useEffect(() => {
    if (!draftReady) return;
    if (!onboardingStartedRef.current) {
      onboardingStartedRef.current = true;
      captureProductEvent('onboarding_started');
    }

    const stepKey = step === 'create' ? `create_${createStep}` : step;
    if (lastOnboardingStepRef.current === stepKey) return;
    lastOnboardingStepRef.current = stepKey;
    captureProductEvent('onboarding_step_viewed', {
      step: stepKey,
      business_mode: businessMode,
    });
  }, [businessMode, createStep, draftReady, step]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (!invite) return;

    const normalized = normalizeInviteCode(invite);
    if (!normalized) return;
    setInviteCode(normalized);
    setStep('join');
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has('invite')) {
      setDraftStatus('idle');
      setDraftReady(true);
      return () => {
        active = false;
      };
    }

    const restoreDraft = async () => {
      try {
        const response = await fetch('/api/onboarding/draft', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || payload?.success !== true) {
          throw new Error('DRAFT_RESTORE_FAILED');
        }

        const draft = payload.draft as OnboardingDraft | null;
        if (!active) return;
        if (draft) {
          setCreateStep(draft.createStep ?? 1);
          setBusinessMode(draft.businessMode);
          setShopName(draft.shopName);
          setAddress(draft.address);
          setDoorNumber(draft.doorNumber);
          setPostalCode(draft.postalCode);
          setCity(draft.city);
          setWeeklySchedule(draft.weeklySchedule);
          setPrice(draft.price);
          setFirstServiceName(draft.firstServiceName);
          setFirstServiceDuration(draft.firstServiceDuration);
          setTagsInput(draft.tagsInput);
          setLat(draft.lat);
          setLng(draft.lng);
          setIsAddressSelected(draft.lat !== null && draft.lng !== null);
          setStep('create');
          setDraftWasRestored(true);
          setDraftStatus('saved');
        } else {
          setDraftStatus('idle');
        }
      } catch {
        if (active) setDraftStatus('error');
      } finally {
        if (active) setDraftReady(true);
      }
    };

    void restoreDraft();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!address || address.length < 3 || isAddressSelected) {
      setSuggestions([]);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingAddress(true);
      try {
        const response = await fetch(
          `/api/address/search?q=${encodeURIComponent(address)}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        );
        const data = await response.json();
        if (!active) return;
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      } catch (error) {
        if (active && !controller.signal.aborted) {
          console.error('Address search error', error);
        }
      } finally {
        if (active) setSearchingAddress(false);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [address, isAddressSelected]);

  useEffect(() => {
    if (isAddressSelected || !postalCode || postalCode.length < 4) return;

    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingAddress(true);
      try {
        const params = new URLSearchParams({
          postalCode,
          houseNumber: doorNumber,
          city,
        });
        const response = await fetch(
          `/api/address/search?${params.toString()}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        );
        const data = await response.json();
        if (!active) return;

        const results = Array.isArray(data.suggestions) ? data.suggestions : [];
        const best = results[0] as AddressSuggestion | undefined;
        if (best) {
          if (best.streetWithNumber || best.fullAddress) {
            setAddress((currentAddress) =>
              currentAddress.trim()
                ? currentAddress
                : best.streetWithNumber || best.fullAddress,
            );
          }
          if (best.city) {
            setCity((currentCity) =>
              currentCity.trim() ? currentCity : best.city,
            );
          }
          if (best.lat != null) setLat(best.lat);
          if (best.lng != null) setLng(best.lng);
          setIsAddressSelected(true);
        }
      } catch (error) {
        if (active && !controller.signal.aborted) {
          console.error('Postal search error', error);
        }
      } finally {
        if (active) setSearchingAddress(false);
      }
    }, 400);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [postalCode, doorNumber, city, isAddressSelected, address]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setSuggestions([]);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const parsedTags = useMemo(
    () =>
      tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    [tagsInput],
  );

  const previewWorkingDays = WEEKDAY_KEYS.filter(
    (dayKey) => !weeklySchedule[dayKey].day_off,
  );
  const previewScheduleError = validateWeeklySchedule(
    weeklySchedule,
    locale === 'pt' ? 'pt' : 'en',
  );
  const previewServicePrice = price === '' ? 15 : Number(price);
  const previewServiceDuration = Number(firstServiceDuration);
  const previewChecks = [
    {
      id: 'identity',
      label: locale === 'pt' ? 'Perfil da barbearia' : 'Barbershop profile',
      complete: Boolean(shopName.trim()),
    },
    {
      id: 'location',
      label: locale === 'pt' ? 'Localização' : 'Location',
      complete: Boolean(address.trim() && city.trim()),
    },
    {
      id: 'service',
      label: locale === 'pt' ? 'Primeiro serviço' : 'First service',
      complete: Boolean(
        firstServiceName.trim() &&
        Number.isFinite(previewServicePrice) &&
        previewServicePrice >= 0 &&
        previewServicePrice <= 10000 &&
        Number.isInteger(previewServiceDuration) &&
        previewServiceDuration >= 1 &&
        previewServiceDuration <= 1440,
      ),
    },
    {
      id: 'hours',
      label: locale === 'pt' ? 'Horário semanal' : 'Weekly hours',
      complete: previewWorkingDays.length > 0 && !previewScheduleError,
    },
  ];
  const previewCompletedCount = previewChecks.filter(
    (item) => item.complete,
  ).length;
  const previewProgress = Math.round(
    (previewCompletedCount / previewChecks.length) * 100,
  );
  const previewReady = previewCompletedCount === previewChecks.length;
  const previewAddress = [
    [address.trim(), doorNumber.trim()].filter(Boolean).join(' '),
    postalCode.trim(),
  ]
    .filter(Boolean)
    .join(', ');
  const previewFullLocation = [previewAddress, city.trim()]
    .filter(Boolean)
    .join(' · ');

  const onboardingDraft = useMemo<OnboardingDraft>(
    () => ({
      createStep,
      businessMode,
      shopName,
      address,
      doorNumber,
      postalCode,
      city,
      weeklySchedule,
      price,
      firstServiceName,
      firstServiceDuration,
      tagsInput,
      lat,
      lng,
    }),
    [
      createStep,
      businessMode,
      shopName,
      address,
      doorNumber,
      postalCode,
      city,
      weeklySchedule,
      price,
      firstServiceName,
      firstServiceDuration,
      tagsInput,
      lat,
      lng,
    ],
  );

  const enqueueDraftSave = useCallback(
    (snapshot: OnboardingDraft, sequence: number): Promise<boolean> => {
      let saved = false;
      const queued = draftSaveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          try {
            const response = await fetch('/api/onboarding/draft', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ draft: snapshot }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || payload?.success !== true) {
              throw new Error('DRAFT_SAVE_FAILED');
            }
            saved = true;
            if (sequence === draftSequenceRef.current) {
              setDraftStatus('saved');
            }
          } catch {
            if (sequence === draftSequenceRef.current) {
              setDraftStatus('error');
            }
          }
        });

      draftSaveQueueRef.current = queued;
      return queued.then(() => saved);
    },
    [],
  );

  useEffect(() => {
    if (
      !draftReady ||
      step !== 'create' ||
      loading ||
      draftCompletedRef.current
    ) {
      return;
    }

    const snapshot = onboardingDraft;
    const sequence = ++draftSequenceRef.current;
    const timeoutId = window.setTimeout(() => {
      if (draftSaveTimerRef.current === timeoutId) {
        draftSaveTimerRef.current = null;
      }
      if (sequence === draftSequenceRef.current) {
        setDraftStatus('saving');
      }
      void enqueueDraftSave(snapshot, sequence);
    }, 750);
    draftSaveTimerRef.current = timeoutId;

    return () => {
      window.clearTimeout(timeoutId);
      if (draftSaveTimerRef.current === timeoutId) {
        draftSaveTimerRef.current = null;
      }
    };
  }, [draftReady, step, loading, onboardingDraft, enqueueDraftSave]);

  const progress =
    step === 'join'
      ? inviteCode.trim()
        ? 100
        : 0
      : step === 'create'
        ? Math.round((createStep / ONBOARDING_CREATE_STEP_COUNT) * 100)
        : 0;

  const progressDescription =
    step === 'join'
      ? inviteCode.trim()
        ? locale === 'pt'
          ? 'Convite introduzido'
          : 'Invite entered'
        : locale === 'pt'
          ? 'Código de convite'
          : 'Invite code'
      : locale === 'pt'
        ? `Passo ${createStep} de ${ONBOARDING_CREATE_STEP_COUNT}`
        : `Step ${createStep} of ${ONBOARDING_CREATE_STEP_COUNT}`;


  const createStepDescription = {
    1: t('onboarding.createStepIdentityDescription'),
    2: t('onboarding.createStepLocationDescription'),
    3: t('onboarding.createStepServiceDescription'),
    4: t('onboarding.createStepHoursDescription'),
    5: t('onboarding.createStepPresenceDescription'),
  }[createStep];

  const selectStep = (next: Exclude<Step, 'selection'>) => {
    setStep(next);
    window.requestAnimationFrame(() =>
      document
        .getElementById(next === 'create' ? 'shop-name' : 'invite-code')
        ?.focus(),
    );
  };

  const handleSelectAddress = (item: AddressSuggestion) => {
    setAddress(item.streetWithNumber || item.fullAddress);
    if (item.city) setCity(item.city);
    if (item.postalCode) setPostalCode(item.postalCode);
    setLat(item.lat);
    setLng(item.lng);
    setIsAddressSelected(true);
    setSuggestions([]);
  };

  async function handleCreateShop(event: React.FormEvent) {
    event.preventDefault();
    const serviceDuration = Number(firstServiceDuration);
    const servicePrice = price === '' ? 15 : Number(price);
    if (!shopName.trim() || !address.trim() || !city.trim()) {
      toast.error(
        'Indique o nome e a localização da sua barbearia para continuar.',
      );
      return;
    }
    if (!firstServiceName.trim() || firstServiceName.trim().length > 100) {
      toast.error(
        locale === 'pt'
          ? 'Indica o nome do primeiro serviço (até 100 caracteres).'
          : 'Enter the first service name (up to 100 characters).',
      );
      return;
    }
    if (
      !Number.isFinite(servicePrice) ||
      servicePrice < 0 ||
      servicePrice > 10000 ||
      !Number.isInteger(serviceDuration) ||
      serviceDuration < 1 ||
      serviceDuration > 1440
    ) {
      toast.error(
        locale === 'pt'
          ? 'Confirma o preço e uma duração entre 1 e 1440 minutos.'
          : 'Check the price and a duration between 1 and 1440 minutes.',
      );
      return;
    }
    const scheduleError = validateWeeklySchedule(
      weeklySchedule,
      locale === 'pt' ? 'pt' : 'en',
    );
    if (scheduleError) {
      toast.error(scheduleError);
      return;
    }
    if (!WEEKDAY_KEYS.some((dayKey) => !weeklySchedule[dayKey].day_off)) {
      toast.error(
        locale === 'pt'
          ? 'Define pelo menos um dia de funcionamento.'
          : 'Set at least one working day.',
      );
      return;
    }

    setLoading(true);
    try {
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      const finalDraftSequence = ++draftSequenceRef.current;
      const draftSaved = await enqueueDraftSave(
        onboardingDraft,
        finalDraftSequence,
      );
      if (!draftSaved) setDraftStatus('error');

      const formattedTags = parsedTags.slice(0, 8);
      const fullAddress = `${address.trim()}${doorNumber.trim() ? ` ${doorNumber.trim()}` : ''}${postalCode.trim() ? `, ${postalCode.trim()}` : ''}`;
      const response = await fetch('/api/onboarding/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shopName.trim(),
          address: fullAddress,
          city: city.trim(),
          weeklySchedule,
          price: servicePrice,
          serviceName: firstServiceName.trim(),
          serviceDuration,
          tags: formattedTags,
          lat,
          lng,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : t('onboarding.unexpectedError'),
        );
      }

      draftCompletedRef.current = true;
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      await fetch('/api/onboarding/draft', { method: 'DELETE' }).catch(
        () => undefined,
      );

      captureProductEvent('onboarding_shop_created', {
        business_mode: businessMode,
      });
      toast.success('Barbearia criada. Vamos abrir o seu painel.');
      router.push(
        businessMode === 'team' ? '/dashboard/equipa?tab=invite' : '/dashboard',
      );
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  function changeCreateStep(nextStep: OnboardingCreateStep) {
    setCreateStep(nextStep);
    if (draftReady && step === 'create' && !draftCompletedRef.current) {
      const sequence = ++draftSequenceRef.current;
      void enqueueDraftSave(
        { ...onboardingDraft, createStep: nextStep },
        sequence,
      );
    }
    const focusIds: Record<OnboardingCreateStep, string> = {
      1: 'shop-name',
      2: 'address',
      3: 'first-service-name',
      4: 'onboarding-monday-start',
      5: 'tags',
    };
    const firstWorkingDay = WEEKDAY_KEYS.find(
      (dayKey) => !weeklySchedule[dayKey].day_off,
    );
    const focusId =
      nextStep === 4 && firstWorkingDay
        ? 'onboarding-' + firstWorkingDay + '-start'
        : focusIds[nextStep];
    window.requestAnimationFrame(() => {
      document.getElementById(focusId)?.focus();
    });
  }

  function handleCreateBack() {
    if (createStep > 1) {
      changeCreateStep((createStep - 1) as OnboardingCreateStep);
      return;
    }
    goBack();
  }

  function validateCreateStep(targetStep: OnboardingCreateStep): boolean {
    if (targetStep === 1 && !shopName.trim()) {
      toast.error(t('onboarding.validationShopName'));
      return false;
    }
    if (targetStep === 2 && (!address.trim() || !city.trim())) {
      toast.error(t('onboarding.validationLocation'));
      return false;
    }
    if (targetStep === 3) {
      const serviceDuration = Number(firstServiceDuration);
      const servicePrice = price === '' ? 15 : Number(price);
      if (!firstServiceName.trim() || firstServiceName.trim().length > 100) {
        toast.error(t('onboarding.validationServiceName'));
        return false;
      }
      if (
        !Number.isFinite(servicePrice) ||
        servicePrice < 0 ||
        servicePrice > 10000 ||
        !Number.isInteger(serviceDuration) ||
        serviceDuration < 1 ||
        serviceDuration > 1440
      ) {
        toast.error(t('onboarding.validationPriceDuration'));
        return false;
      }
    }
    if (targetStep === 4) {
      const scheduleError = validateWeeklySchedule(
        weeklySchedule,
        locale === 'pt' ? 'pt' : 'en',
      );
      if (scheduleError) {
        toast.error(scheduleError);
        return false;
      }
      if (!WEEKDAY_KEYS.some((dayKey) => !weeklySchedule[dayKey].day_off)) {
        toast.error(t('onboarding.validationWorkingDay'));
        return false;
      }
    }
    return true;
  }

  function handleCreateWizardSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validateCreateStep(createStep)) return;
    if (createStep < ONBOARDING_CREATE_STEP_COUNT) {
      changeCreateStep((createStep + 1) as OnboardingCreateStep);
      return;
    }
    void handleCreateShop(event);
  }

  async function handleJoinShop(event: React.FormEvent) {
    event.preventDefault();
    if (!inviteCode.trim()) {
      toast.error(t('onboarding.inviteRequired'));
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/onboarding/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: normalizeInviteCode(inviteCode) }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : t('onboarding.unexpectedError'),
        );
      }

      captureProductEvent('onboarding_team_joined');
      toast.success(t('onboarding.inviteSuccess'));
      router.push('/dashboard');
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  const goBack = () => setStep('selection');

  const pt = locale !== 'en';
  const stepHeading: Record<OnboardingCreateStep, string> = {
    1: t('onboarding.prepareYourShop'),
    2: t('onboarding.stepLocationTitle'),
    3: pt ? 'Qual é o primeiro serviço?' : 'What is your first service?',
    4: t('onboarding.stepHoursTitle'),
    5: pt ? 'O que faz a tua barbearia?' : 'What does your barbershop do?',
  };
  const draftMessage =
    draftStatus === 'saving'
      ? pt
        ? 'A guardar o rascunho'
        : 'Saving draft'
      : draftStatus === 'saved'
        ? pt
          ? 'Rascunho guardado'
          : 'Draft saved'
        : draftStatus === 'error'
          ? pt
            ? 'Não foi possível guardar. Vamos tentar novamente ao editar.'
            : 'Could not save. We will retry when you edit.'
          : pt
            ? 'Podes continuar mais tarde'
            : 'You can continue later';
  const previewPrice =
    Number.isFinite(previewServicePrice) && previewServicePrice >= 0
      ? previewServicePrice.toLocaleString(pt ? 'pt-PT' : 'en-GB', {
          style: 'currency',
          currency: 'EUR',
          maximumFractionDigits: 2,
        })
      : '—';

  return (
    <main
      data-draft-ready={draftReady ? 'true' : 'false'}
      aria-busy={!draftReady}
      className="min-h-dvh overflow-x-clip bg-[#101010] text-[var(--text-primary)] antialiased"
    >
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 pt-6 sm:px-6 lg:px-8">
        <Link
          href="/"
          className={
            'inline-flex min-h-11 items-center gap-2.5 rounded-md text-base font-semibold tracking-[-0.02em] ' +
            focusRing
          }
        >
          <BarberIcon className="size-6" aria-hidden="true" />
          Silentra for Barbers
        </Link>
        <div className="flex items-center gap-4">
          {step === 'create' && draftReady ? (
            <p
              className="hidden text-sm text-[var(--text-secondary)] sm:block"
              role="status"
              aria-live="polite"
            >
              {draftMessage}
            </p>
          ) : null}
          <LanguageSwitcher />
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16 lg:px-8 lg:pb-24 lg:pt-16">
        <div className="min-w-0">
          {step === 'selection' && (
            <div>
              <h1 className={headingClass}>{t('onboarding.startToday')}</h1>
              <p className={introClass}>{t('onboarding.startDescription')}</p>

              <div className="mt-10 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={!draftReady}
                  onClick={() => selectStep('create')}
                  className={choiceClass}
                >
                  <span className="min-w-0">
                    <span className="block text-2xl font-semibold tracking-[-0.04em]">
                      {t('onboarding.createMyShop')}
                    </span>
                    <span className="mt-2 block text-base leading-relaxed text-[var(--text-secondary)]">
                      {t('onboarding.createMyShopDescription')}{' '}
                      {t('onboarding.estimatedTime')}.
                    </span>
                  </span>
                  <ArrowRight
                    className="size-6 shrink-0 text-[var(--color-primary)]"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  disabled={!draftReady}
                  onClick={() => selectStep('join')}
                  className={choiceClass}
                >
                  <span className="min-w-0">
                    <span className="block text-2xl font-semibold tracking-[-0.04em]">
                      {t('onboarding.joinShop')}
                    </span>
                    <span className="mt-2 block text-base leading-relaxed text-[var(--text-secondary)]">
                      {t('onboarding.joinShopDescription')}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-6 shrink-0 text-[var(--text-secondary)]"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <p className="mt-8 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
                {t('onboarding.customerAccessTitle')}{' '}
                <Link href="/my-bookings" className={publicLink}>
                  {t('onboarding.customerAccessLink')}
                </Link>
              </p>
            </div>
          )}

          {step === 'create' && (
            <form onSubmit={handleCreateWizardSubmit}>
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={handleCreateBack}
                  className={'min-h-11 ' + publicLink}
                >
                  {t('onboarding.back')}
                </button>
                <p className="text-base text-[var(--text-secondary)]">
                  {pt ? 'Passo' : 'Step'} {createStep} {pt ? 'de' : 'of'}{' '}
                  {ONBOARDING_CREATE_STEP_COUNT}
                </p>
              </div>
              <div
                className="mt-4 h-0.5 bg-[#292929]"
                aria-label={
                  (pt ? 'Progresso: ' : 'Progress: ') + progressDescription
                }
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="h-full bg-[var(--color-primary)] transition-[width] duration-300 motion-reduce:transition-none"
                  style={{
                    width:
                      (createStep / ONBOARDING_CREATE_STEP_COUNT) * 100 + '%',
                  }}
                />
              </div>

              <h1 className={'mt-10 ' + headingClass}>
                {stepHeading[createStep]}
              </h1>
              <p className={introClass}>{createStepDescription}</p>
              {draftWasRestored ? (
                <p className="mt-4 text-base leading-relaxed">
                  {pt
                    ? 'Recuperámos o teu rascunho. Podes continuar de onde ficaste.'
                    : 'We restored your draft. You can continue where you left off.'}
                </p>
              ) : null}

              <div className="mt-10">
                {createStep === 1 && (
                  <div className="grid gap-8">
                    <div>
                      <Label htmlFor="shop-name" className={labelClass}>
                        {t('onboarding.barbershopName')}
                      </Label>
                      <Input
                        id="shop-name"
                        required
                        maxLength={120}
                        value={shopName}
                        onChange={(event) => setShopName(event.target.value)}
                        placeholder={t('onboarding.shopNamePlaceholder')}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <h2 className="text-base font-medium">
                        {t('onboarding.workModeTitle')}
                      </h2>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {(['solo', 'team'] as const).map((mode) => {
                          const selected = businessMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setBusinessMode(mode)}
                              className={
                                'min-h-28 rounded-[var(--silentra-radius-control)] border p-5 text-left transition-colors ' +
                                focusRing +
                                (selected
                                  ? ' border-[#F5F5F5] bg-[#F5F5F5] text-[#101010]'
                                  : ' border-[var(--border-strong)] bg-[#191919] hover:border-[#6F6F6F]')
                              }
                            >
                              <span className="block text-lg font-semibold tracking-[-0.02em]">
                                {t(
                                  mode === 'solo'
                                    ? 'onboarding.soloMode'
                                    : 'onboarding.teamMode',
                                )}
                              </span>
                              <span
                                className={
                                  'mt-1 block text-base leading-snug ' +
                                  (selected
                                    ? 'text-[#5C5C5C]'
                                    : 'text-[var(--text-secondary)]')
                                }
                              >
                                {t(
                                  mode === 'solo'
                                    ? 'onboarding.soloModeDescription'
                                    : 'onboarding.teamModeDescription',
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {createStep === 2 && (
                  <div className="grid gap-5">
                    <div ref={dropdownRef} className="relative">
                      <div className="flex min-h-11 items-center justify-between gap-4">
                        <Label
                          htmlFor="address"
                          className="text-base font-medium"
                        >
                          {t('onboarding.shopAddress')}
                        </Label>
                        {isAddressSelected ? (
                          <span className="text-sm text-[var(--text-secondary)]">
                            {t('onboarding.addressConfirmed')}
                          </span>
                        ) : null}
                      </div>
                      <div className="relative">
                        <Input
                          id="address"
                          required
                          value={address}
                          onChange={(event) => {
                            setAddress(event.target.value);
                            setIsAddressSelected(false);
                            setLat(null);
                            setLng(null);
                          }}
                          placeholder={t('onboarding.addressPlaceholder')}
                          className={inputClass + ' pr-12'}
                        />
                        {searchingAddress ? (
                          <Loader2
                            className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-[var(--text-secondary)]"
                            aria-label={t('onboarding.searchingAddress')}
                          />
                        ) : null}
                      </div>
                      {suggestions.length > 0 ? (
                        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] bg-[#202020] p-1.5">
                          <p className="px-3 py-2 text-sm text-[var(--text-secondary)]">
                            {t('onboarding.chooseAddress')}
                          </p>
                          {suggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectAddress(item)}
                              className={
                                'flex min-h-14 w-full flex-col items-start justify-center rounded-md px-3 py-2 text-left hover:bg-[#292929] ' +
                                focusRing
                              }
                            >
                              <span className="w-full truncate text-base font-medium">
                                {item.streetWithNumber || item.fullAddress}
                              </span>
                              <span className="w-full truncate text-sm text-[var(--text-secondary)]">
                                {item.fullAddress}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
                      <div>
                        <Label htmlFor="city" className={labelClass}>
                          {t('onboarding.cityTown')}
                        </Label>
                        <Input
                          id="city"
                          required
                          value={city}
                          onChange={(event) => setCity(event.target.value)}
                          placeholder={t('onboarding.cityPlaceholder')}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <Label htmlFor="door-number" className={labelClass}>
                          {t('onboarding.doorNumber')}
                        </Label>
                        <Input
                          id="door-number"
                          value={doorNumber}
                          onChange={(event) => {
                            setDoorNumber(event.target.value);
                            setIsAddressSelected(false);
                          }}
                          placeholder={pt ? 'Opcional' : 'Optional'}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {createStep === 3 && (
                  <div className="grid gap-5">
                    <div>
                      <Label
                        htmlFor="first-service-name"
                        className={labelClass}
                      >
                        {t('onboarding.firstServiceName')}
                      </Label>
                      <Input
                        id="first-service-name"
                        required
                        maxLength={100}
                        value={firstServiceName}
                        onChange={(event) =>
                          setFirstServiceName(event.target.value)
                        }
                        placeholder={
                          pt ? 'Ex.: Corte de cabelo' : 'e.g. Haircut'
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="price" className={labelClass}>
                          {t('onboarding.firstServicePrice')}
                        </Label>
                        <Input
                          id="price"
                          type="number"
                          min="0"
                          max="10000"
                          step="0.5"
                          value={price}
                          onChange={(event) =>
                            setPrice(
                              event.target.value === ''
                                ? ''
                                : Number(event.target.value),
                            )
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="first-service-duration"
                          className={labelClass}
                        >
                          {t('onboarding.firstServiceDuration')}
                        </Label>
                        <Input
                          id="first-service-duration"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="1440"
                          step="1"
                          required
                          value={firstServiceDuration}
                          onChange={(event) =>
                            setFirstServiceDuration(event.target.value)
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                      {pt
                        ? 'Fica logo disponível para receber marcações. Podes acrescentar os restantes depois.'
                        : 'It becomes available for bookings right away. You can add the rest later.'}
                    </p>
                  </div>
                )}

                {createStep === 4 && (
                  <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {WEEKDAY_KEYS.map((dayKey) => {
                      const day = weeklySchedule[dayKey];
                      const interval = day.work_intervals[0] ?? {
                        start: '09:00',
                        end: '19:00',
                      };
                      const label = weekdayLabels[dayKey];
                      return (
                        <div
                          key={dayKey}
                          className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-lg font-semibold tracking-[-0.02em]">
                              {label}
                            </span>
                            <label
                              htmlFor={'onboarding-' + dayKey + '-day-off'}
                              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-base text-[var(--text-secondary)]"
                            >
                              <input
                                id={'onboarding-' + dayKey + '-day-off'}
                                type="checkbox"
                                checked={day.day_off}
                                onChange={(event) =>
                                  updateDayOff(dayKey, event.target.checked)
                                }
                                className="size-5 accent-[#36E6A0]"
                              />
                              {pt ? 'Folga' : 'Closed'}
                            </label>
                          </div>
                          {day.day_off ? (
                            <p className="flex min-h-11 items-center text-base text-[var(--text-secondary)] sm:w-[18rem] sm:justify-end">
                              {pt ? 'Sem atendimento' : 'Closed all day'}
                            </p>
                          ) : (
                            <div className="flex items-center gap-3 sm:w-[18rem]">
                              <Input
                                id={'onboarding-' + dayKey + '-start'}
                                type="time"
                                aria-label={
                                  label + ', ' + (pt ? 'abre' : 'opens')
                                }
                                value={interval.start}
                                onChange={(event) =>
                                  updateWorkingTime(
                                    dayKey,
                                    'start',
                                    event.target.value,
                                  )
                                }
                                className={timeClass}
                              />
                              <span
                                aria-hidden="true"
                                className="text-[var(--text-secondary)]"
                              >
                                –
                              </span>
                              <Input
                                id={'onboarding-' + dayKey + '-end'}
                                type="time"
                                aria-label={
                                  label + ', ' + (pt ? 'fecha' : 'closes')
                                }
                                value={interval.end}
                                onChange={(event) =>
                                  updateWorkingTime(
                                    dayKey,
                                    'end',
                                    event.target.value,
                                  )
                                }
                                className={timeClass}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {createStep === 5 && (
                  <div>
                    <Label htmlFor="tags" className={labelClass}>
                      {t('onboarding.publicTagsLabel')}
                    </Label>
                    <Input
                      id="tags"
                      value={tagsInput}
                      onChange={(event) => setTagsInput(event.target.value)}
                      placeholder={t('onboarding.publicTagsPlaceholder')}
                      className={inputClass}
                    />
                    <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                      {t('onboarding.publicTagsOptionalHint')}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-10 flex flex-col gap-4 sm:flex-row-reverse sm:items-center sm:justify-between">
                <Button
                  type="submit"
                  disabled={loading}
                  className={accountSubmit + ' sm:w-auto sm:min-w-56'}
                >
                  {loading ? (
                    <Spinner className="size-4" aria-hidden="true" />
                  ) : null}
                  {createStep === ONBOARDING_CREATE_STEP_COUNT
                    ? t('onboarding.createMyShop')
                    : t('onboarding.continue')}
                </Button>
                <p className="max-w-xs text-sm leading-relaxed text-[var(--text-secondary)]">
                  {t('onboarding.stepSaveHint')}
                </p>
              </div>
            </form>
          )}

          {step === 'join' && (
            <form onSubmit={handleJoinShop}>
              <button
                type="button"
                onClick={goBack}
                className={'min-h-11 ' + publicLink}
              >
                {t('onboarding.back')}
              </button>
              <h1 className={'mt-8 ' + headingClass}>
                {t('onboarding.joinShop')}
              </h1>
              <p className={introClass}>{t('onboarding.enterInvite')}.</p>
              <div className="mt-10">
                <Label htmlFor="invite-code" className={labelClass}>
                  {t('onboarding.inviteCode')}
                </Label>
                <Input
                  id="invite-code"
                  required
                  value={inviteCode}
                  onChange={(event) =>
                    setInviteCode(normalizeInviteCode(event.target.value))
                  }
                  placeholder="BARB-ABCD-EFGH-JKLM"
                  maxLength={46}
                  inputMode="text"
                  autoComplete="one-time-code"
                  className={inputClass + ' tracking-[0.06em] tabular-nums'}
                />
              </div>
              <Button
                aria-label={
                  loading ? 'A validar convite' : 'Continuar com convite'
                }
                type="submit"
                disabled={loading || !inviteCode.trim()}
                className={'mt-6 ' + accountSubmit}
              >
                {loading ? (
                  <Spinner className="size-4" aria-hidden="true" />
                ) : null}
                {t('onboarding.joinTeam')}
              </Button>
              <p className="mt-6 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
                <span className="text-[var(--text-primary)]">
                  {t('onboarding.noInvite')}
                </span>{' '}
                {t('onboarding.askOwner')}
              </p>
            </form>
          )}
        </div>

        <aside
          aria-label={pt ? 'Pré-visualização' : 'Preview'}
          className="min-w-0 lg:sticky lg:top-8 lg:self-start"
        >
          {step === 'create' ? (
            <>
              <LightPanel>
                <div className="flex items-baseline justify-between gap-4 text-base text-[#5C5C5C]">
                  <p>{pt ? 'A tua página' : 'Your page'}</p>
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#101010]">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-[#36E6A0]"
                    />
                    {pt ? 'AO VIVO' : 'LIVE'}
                  </p>
                </div>
                <p className="mt-6 break-words text-[2rem] font-semibold leading-[1.05] tracking-[-0.05em] lg:text-[2.75rem]">
                  {shopName.trim() ||
                    (pt ? 'Nome da barbearia' : 'Barbershop name')}
                </p>
                <p className="mt-3 break-words text-base leading-relaxed text-[#5C5C5C]">
                  {previewFullLocation ||
                    (pt
                      ? 'A morada aparece aqui'
                      : 'Your address will appear here')}
                </p>

                <div className="mt-8 flex items-baseline justify-between gap-6 border-t border-[#D4D4D4] py-5">
                  <div className="min-w-0">
                    <p className="break-words text-xl font-semibold tracking-[-0.03em]">
                      {firstServiceName.trim() ||
                        (pt ? 'Nome do serviço' : 'Service name')}
                    </p>
                    <p className="mt-1 text-base text-[#5C5C5C]">
                      {firstServiceDuration || '—'} {pt ? 'minutos' : 'minutes'}
                    </p>
                  </div>
                  <p className="shrink-0 text-xl font-semibold tabular-nums tracking-[-0.03em]">
                    {previewPrice}
                  </p>
                </div>

                <dl className="grid gap-2 border-t border-[#D4D4D4] pt-5 text-base">
                  {WEEKDAY_KEYS.map((dayKey) => {
                    const day = weeklySchedule[dayKey];
                    const hours = (
                      intervals: ReadonlyArray<{ start: string; end: string }>,
                    ) =>
                      intervals
                        .map((item) => item.start + '–' + item.end)
                        .join(', ');
                    const workHours = hours(day.work_intervals);
                    const breakHours = hours(day.break_intervals);
                    return (
                      <div
                        key={dayKey}
                        className="flex items-baseline justify-between gap-4"
                      >
                        <dt className="text-[#5C5C5C]">
                          {weekdayLabels[dayKey]}
                        </dt>
                        <dd className="text-right font-medium tabular-nums">
                          {day.day_off
                            ? pt
                              ? 'Encerrado'
                              : 'Closed'
                            : workHours || (pt ? 'Por definir' : 'Not set')}
                          {!day.day_off && workHours && breakHours ? (
                            <span className="block text-sm font-normal text-[#5C5C5C]">
                              {pt ? 'Pausa' : 'Break'} {breakHours}
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                {parsedTags.length > 0 ? (
                  <p className="mt-5 break-words border-t border-[#D4D4D4] pt-5 text-base text-[#5C5C5C]">
                    {parsedTags.slice(0, 8).join(', ')}
                  </p>
                ) : null}
              </LightPanel>

              <div className="mt-8">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-lg font-semibold tracking-[-0.02em]">
                    {previewReady
                      ? pt
                        ? 'O essencial está pronto'
                        : 'The essentials are ready'
                      : pt
                        ? 'O que falta'
                        : 'Still to do'}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {previewCompletedCount}/{previewChecks.length}
                  </p>
                </div>
                <div
                  className="mt-3 h-0.5 bg-[#292929]"
                  role="progressbar"
                  aria-label={
                    pt ? 'Preparação da barbearia' : 'Barbershop readiness'
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={previewProgress}
                >
                  <div
                    className="h-full bg-[var(--color-primary)] transition-[width] duration-300 motion-reduce:transition-none"
                    style={{ width: previewProgress + '%' }}
                  />
                </div>
                <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
                  {previewChecks.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-baseline justify-between gap-4 py-3 text-base"
                    >
                      <span>{item.label}</span>
                      <span className="text-[var(--text-secondary)]">
                        {item.complete
                          ? pt
                            ? 'Concluído'
                            : 'Complete'
                          : pt
                            ? 'Por preencher'
                            : 'To complete'}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pt
                    ? 'Só tu vês esta pré-visualização. A página fica pública quando criares a barbearia, e podes alterar tudo nas Definições.'
                    : 'Only you can see this preview. The page goes public when you create the barbershop, and you can change everything in Settings.'}
                </p>
              </div>
            </>
          ) : (
            <NextStepsPanel confirmed invited={step === 'join'} />
          )}
        </aside>
      </section>
    </main>
  );
}
