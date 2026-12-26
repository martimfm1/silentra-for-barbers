'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Globe2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Building2,
  CalendarCheck,
  Scissors,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { createClient } from '@/lib/supabase/client';
import { createDefaultWeeklySchedule } from '@/lib/scheduling/weekly-schedule';

type StepId =
  | 'organization'
  | 'business_profile'
  | 'first_location'
  | 'more_locations'
  | 'professionals'
  | 'assignments'
  | 'services_hours'
  | 'team_permissions'
  | 'website_booking'
  | 'external_integration'
  | 'test_booking'
  | 'final_review';

type Location = { id: string; name: string; slug: string; active: boolean; address?: string | null };
type Integration = { id: string; active: boolean };

type Draft = {
  organizationName?: string;
  legalName?: string;
  taxNumber?: string;
  businessEmail?: string;
  businessPhone?: string;
  website?: string;
  selectedTemplate?: string;
  lastVisitedStep?: StepId;
  firstLocation?: {
    name?: string;
    slug?: string;
    address?: string;
    phone?: string;
    timezone?: string;
  };
};

const STEP_IDS: StepId[] = [
  'organization',
  'business_profile',
  'first_location',
  'more_locations',
  'professionals',
  'assignments',
  'services_hours',
  'team_permissions',
  'website_booking',
  'external_integration',
  'test_booking',
  'final_review',
];

const REQUIRED_STEP_IDS: StepId[] = STEP_IDS.filter(
  (step) =>
    !['more_locations', 'external_integration', 'test_booking'].includes(step),
);
const COPY = {
  pt: {
    title: 'Configurar organização Enterprise',
    subtitle:
      'Prepara todas as localizações, a equipa e o booking num único fluxo. Podes guardar e continuar mais tarde.',
    loading: 'A carregar configuração…',
    unavailable:
      'Esta área está disponível para organizações com o plano Enterprise.',
    upgrade: 'Ver opções de plano',
    progress: 'Progresso',
    completed: 'concluídas',
    save: 'Guardar progresso',
    saved: 'Progresso guardado.',
    continue: 'Continuar',
    finish: 'Concluir revisão',
    complete: 'Marcar como concluído',
    open: 'Abrir configuração',
    refresh: 'Atualizar',
    firstLocation: 'Primeira localização',
    createLocation: 'Criar localização',
    locationName: 'Nome da localização',
    slug: 'Identificador público',
    address: 'Morada',
    phone: 'Contacto telefónico',
    timezone: 'Fuso horário IANA',
    createHint:
      'A primeira localização será definida como localização principal. Podes alterar horários e disponibilidade depois.',
    template: 'Modelo de horários',
    standard: 'Horário standard',
    extended: 'Horário alargado',
    templateHint:
      'O modelo aplica-se à primeira localização. Ajusta os horários posteriormente nas definições.',
    steps: 'Etapas de configuração',
    suggestions: 'Sugestão',
    optional: 'Opcional',
    required: 'Obrigatório',
    noLocations: 'Ainda não existe uma localização ativa.',
    noIntegrations: 'Ainda não existe uma integração externa ativa.',
    createFirst:
      'Cria a primeira localização para desbloquear as restantes etapas.',
    testHint:
      'Abre o booking público, faz uma marcação real de teste e regressa aqui para confirmar. Cancela-a depois, se necessário.',
    testConfirm: 'Confirmei uma marcação de teste',
    finalHint:
      'Revê as etapas anteriores. Quando tudo estiver pronto, conclui o onboarding.',
    locationCreated: 'Localização criada.',
    error: 'Não foi possível guardar a configuração.',
    org: 'Organização',
    profile: 'Dados empresariais',
    first: 'Primeira localização',
    more: 'Localizações adicionais',
    team: 'Profissionais',
    assign: 'Associar profissionais a localizações',
    services: 'Serviços e disponibilidade',
    permissions: 'Permissões e equipa',
    website: 'Website e booking',
    integration: 'Integração com website externo',
    test: 'Marcação de teste',
    review: 'Checklist final',
    orgDesc:
      'A organização é criada através do registo atual. O onboarding não cria uma conta nem uma organização paralela.',
    profileDesc:
      'Confirma o nome público, dados empresariais e contactos da organização.',
    firstDesc:
      'Define a primeira localização, a morada, o contacto e o fuso horário.',
    moreDesc:
      'Adiciona outras localizações e mantém cada uma isolada dentro da mesma organização.',
    teamDesc: 'Adiciona os profissionais que vão trabalhar nas localizações.',
    assignDesc:
      'Define em que localizações cada profissional pode receber marcações.',
    servicesDesc:
      'Confirma o catálogo, os horários e a disponibilidade por localização.',
    permissionsDesc: 'Define administradores, gestores e permissões da equipa.',
    websiteDesc: 'Configura a presença pública e as opções de marcação online.',
    integrationDesc:
      'Autoriza os domínios externos e instala o widget de booking.',
    testDesc: 'Valida o percurso de marcação antes de abrir ao público.',
    reviewDesc: 'Confirma que a organização está pronta para operar.',
    businessName: 'Nome comercial',
    legalName: 'Denominação social',
    taxNumber: 'NIF',
    email: 'Email empresarial',
    businessPhone: 'Telefone empresarial',
    websiteUrl: 'Website',
    saveBusiness: 'Guardar dados empresariais',
    businessSaved:
      'Dados guardados no progresso. Atualiza os dados oficiais nas definições do perfil.',
    existingOrg: 'Organização Enterprise ativa',
    firstExists: 'Já existe uma localização ativa.',
    copyTip:
      'Para acelerar a configuração, usa o mesmo modelo de horários e replica os serviços e profissionais através das definições de disponibilidade de cada localização.',
    copyLocation: 'Criar a partir de uma localização existente',
    copyFrom: 'Copiar configuração de',
    copyName: 'Nome da nova localização',
    copySlug: 'Identificador da nova localização',
    copied: 'Localização criada com as configurações copiadas.',
    empty: 'Sem dados',
  },
  en: {
    title: 'Set up your Enterprise organization',
    subtitle:
      'Prepare locations, staff and booking in one guided flow. Save your progress and return later.',
    loading: 'Loading setup…',
    unavailable: 'This area is available to Enterprise organizations.',
    upgrade: 'View plan options',
    progress: 'Progress',
    completed: 'completed',
    save: 'Save progress',
    saved: 'Progress saved.',
    continue: 'Continue',
    finish: 'Finish review',
    complete: 'Mark as complete',
    open: 'Open setup',
    refresh: 'Refresh',
    firstLocation: 'First location',
    createLocation: 'Create location',
    locationName: 'Location name',
    slug: 'Public identifier',
    address: 'Address',
    phone: 'Phone contact',
    timezone: 'IANA time zone',
    createHint:
      'The first location becomes the primary location. You can adjust hours and availability later.',
    template: 'Schedule template',
    standard: 'Standard hours',
    extended: 'Extended hours',
    templateHint:
      'The template applies to the first location. Adjust exact hours later in settings.',
    steps: 'Setup steps',
    suggestions: 'Suggestion',
    optional: 'Optional',
    required: 'Required',
    noLocations: 'There is no active location yet.',
    noIntegrations: 'There is no active external integration yet.',
    createFirst: 'Create the first location to unlock the remaining steps.',
    testHint:
      'Open public booking, create a real test appointment and return here to confirm. Cancel it afterwards if needed.',
    testConfirm: 'I completed a test booking',
    finalHint:
      'Review the previous steps and finish onboarding when everything is ready.',
    locationCreated: 'Location created.',
    error: 'Could not save setup.',
    org: 'Organization',
    profile: 'Business details',
    first: 'First location',
    more: 'Additional locations',
    team: 'Professionals',
    assign: 'Assign professionals to locations',
    services: 'Services and availability',
    permissions: 'Team and permissions',
    website: 'Website and booking',
    integration: 'External website integration',
    test: 'Test booking',
    review: 'Final checklist',
    orgDesc:
      'Your organization is created through the existing registration flow. This wizard never creates a parallel account.',
    profileDesc:
      'Confirm the public name, business details and organization contacts.',
    firstDesc: 'Set up the first location, address, contact and time zone.',
    moreDesc:
      'Add other locations while keeping them isolated inside the same organization.',
    teamDesc: 'Add the professionals who will work across your locations.',
    assignDesc:
      'Choose which locations each professional can receive bookings at.',
    servicesDesc:
      'Confirm your catalog, opening hours and availability per location.',
    permissionsDesc: 'Set up administrators, managers and team permissions.',
    websiteDesc: 'Configure your public presence and online booking options.',
    integrationDesc:
      'Authorize external domains and install the booking widget.',
    testDesc: 'Validate the booking journey before opening to customers.',
    reviewDesc: 'Confirm the organization is ready to operate.',
    businessName: 'Trading name',
    legalName: 'Legal name',
    taxNumber: 'Tax number',
    email: 'Business email',
    businessPhone: 'Business phone',
    websiteUrl: 'Website',
    saveBusiness: 'Save business details',
    businessSaved:
      'Details saved to progress. Update official profile details in settings.',
    existingOrg: 'Active Enterprise organization',
    firstExists: 'An active location already exists.',
    copyTip:
      'Speed up setup by reusing the schedule template and replicating services and professionals in each location availability settings.',
    copyLocation: 'Create from an existing location',
    copyFrom: 'Copy configuration from',
    copyName: 'New location name',
    copySlug: 'New location identifier',
    copied: 'Location created with copied settings.',
    empty: 'No data',
  },
} as const;

export default function EnterpriseOnboardingPage() {
  const { barbershopId } = useBarbershop();
  const { locale } = useLanguage();
  const { plan, loading: planLoading } = useFeatureAccess();
  const t = COPY[locale === 'en' ? 'en' : 'pt'];
  const pt = locale !== 'en';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeStep, setActiveStep] = useState<StepId>('organization');
  const [completedSteps, setCompletedSteps] = useState<StepId[]>([]);
  const [draft, setDraft] = useState<Draft>({});
  const [locations, setLocations] = useState<Location[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [locationName, setLocationName] = useState('');
  const [locationSlug, setLocationSlug] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [locationPhone, setLocationPhone] = useState('');
  const [timezone, setTimezone] = useState('Europe/Lisbon');
  const [template, setTemplate] = useState<'standard' | 'extended'>('standard');
  const [copySourceId, setCopySourceId] = useState('');
  const [copyName, setCopyName] = useState('');
  const [copySlug, setCopySlug] = useState('');

  const authHeaders = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token)
      throw new Error(
        pt
          ? 'A sessão expirou. Inicia sessão novamente.'
          : 'Session expired. Sign in again.',
      );
    return { Authorization: `Bearer ${session.access_token}` };
  }, [pt]);

  const load = useCallback(async () => {
    if (!barbershopId) return;
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [progressResponse, locationsResponse, integrationsResponse] =
        await Promise.all([
          fetch('/api/enterprise/onboarding', { headers, cache: 'no-store' }),
          fetch('/api/enterprise/locations', { headers, cache: 'no-store' }),
          fetch('/api/enterprise/booking-integrations', {
            headers,
            cache: 'no-store',
          }),
        ]);
      const [progressJson, locationsJson, integrationsJson] = await Promise.all(
        [
          progressResponse.json(),
          locationsResponse.json(),
          integrationsResponse.json(),
        ],
      );
      if (!progressResponse.ok) throw new Error(progressJson.error ?? t.error);
      if (!locationsResponse.ok)
        throw new Error(locationsJson.error ?? t.error);
      if (!integrationsResponse.ok)
        throw new Error(integrationsJson.error ?? t.error);

      const nextLocations = (
        (locationsJson.locations ?? []) as Location[]
      ).filter((item) => item.active);
      const nextIntegrations = (
        (integrationsJson.integrations ?? []) as Integration[]
      ).filter((item) => item.active);
      const progress = progressJson.progress;
      const nextCompleted: StepId[] = Array.isArray(progress?.completedSteps)
        ? progress.completedSteps.filter(
            (step: unknown): step is StepId =>
              typeof step === 'string' && STEP_IDS.includes(step as StepId),
          )
        : [];
      if (plan === 'enterprise') nextCompleted.push('organization');
      if (nextLocations.length) nextCompleted.push('first_location');
      if (nextIntegrations.length) nextCompleted.push('external_integration');
      const uniqueCompleted = [...new Set(nextCompleted)];
      setCompletedSteps(uniqueCompleted);
      const restoredDraft = (progress?.draft ?? {}) as Draft;
      setDraft(restoredDraft);
      setLocationName(restoredDraft.firstLocation?.name ?? '');
      setLocationSlug(restoredDraft.firstLocation?.slug ?? '');
      setLocationAddress(restoredDraft.firstLocation?.address ?? '');
      setLocationPhone(restoredDraft.firstLocation?.phone ?? '');
      setTimezone(restoredDraft.firstLocation?.timezone ?? 'Europe/Lisbon');
      setTemplate(
        restoredDraft.selectedTemplate === 'extended' ? 'extended' : 'standard',
      );
      setLocations(nextLocations);
      setCopySourceId((current) =>
        current && nextLocations.some((item) => item.id === current)
          ? current
          : (nextLocations[0]?.id ?? ''),
      );
      setIntegrations(nextIntegrations);
      const restored = progress?.draft?.lastVisitedStep;
      if (typeof restored === 'string' && STEP_IDS.includes(restored as StepId))
        setActiveStep(restored as StepId);
      else {
        const firstPending = STEP_IDS.find(
          (step) => !uniqueCompleted.includes(step),
        );
        setActiveStep(firstPending ?? 'final_review');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.error);
    } finally {
      setLoading(false);
    }
  }, [authHeaders, barbershopId, plan, t.error]);

  useEffect(() => {
    if (!planLoading && plan === 'enterprise' && barbershopId) void load();
    else if (!planLoading && (plan !== 'enterprise' || !barbershopId))
      setLoading(false);
  }, [barbershopId, load, plan, planLoading]);

  useEffect(() => {
    if (loading || planLoading || plan !== 'enterprise' || !barbershopId)
      return;
    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const headers = await authHeaders();
          const response = await fetch('/api/enterprise/onboarding', {
            method: 'PUT',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft }),
          });
          if (!response.ok) throw new Error('DRAFT_SAVE_FAILED');
        } catch {
          toast.error(
            pt
              ? 'Não foi possível guardar automaticamente. Usa Guardar progresso para tentar novamente.'
              : 'Automatic save failed. Use Save progress to retry.',
          );
        }
      })();
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [authHeaders, barbershopId, draft, loading, plan, planLoading, pt]);

  const isComplete = completedSteps.includes('final_review');
  const completedCount = completedSteps.filter(
    (step) => step !== 'final_review' && REQUIRED_STEP_IDS.includes(step),
  ).length;
  const requiredCount = REQUIRED_STEP_IDS.length - 1;
  const progress = Math.round((completedCount / requiredCount) * 100);

  const persist = useCallback(
    async (nextDraft: Draft, nextSteps: StepId[]) => {
      setSaving(true);
      try {
        const headers = await authHeaders();
        const response = await fetch('/api/enterprise/onboarding', {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            draft: nextDraft,
            completedSteps: [...new Set(nextSteps)],
          }),
        });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error ?? t.error);
        setDraft(nextDraft);
        setCompletedSteps([...new Set(nextSteps)]);
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t.error);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [authHeaders, t.error],
  );

  const saveDraft = async (updates: Partial<Draft>) => {
    const nextDraft = { ...draft, ...updates, lastVisitedStep: activeStep };
    const saved = await persist(nextDraft, completedSteps);
    if (saved) toast.success(t.saved);
  };

  const markComplete = async (step: StepId) => {
    if (step === 'first_location' && locations.length === 0) {
      toast.error(t.createFirst);
      return;
    }
    if (step === 'external_integration' && integrations.length === 0) {
      toast.error(t.noIntegrations);
      return;
    }
    if (step === 'final_review') {
      const missing = REQUIRED_STEP_IDS.filter(
        (item) => item !== 'final_review' && !completedSteps.includes(item),
      );
      if (missing.length) {
        toast.error(
          pt
            ? 'Conclui primeiro todas as etapas anteriores.'
            : 'Complete all previous steps first.',
        );
        return;
      }
    }
    const next = [...new Set([...completedSteps, step])];
    const ok = await persist({ ...draft, lastVisitedStep: activeStep }, next);
    if (ok) toast.success(pt ? 'Etapa concluída.' : 'Step completed.');
  };

  const createFirstLocation = async () => {
    const name = locationName.trim();
    const slug = (locationSlug || name)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (name.length < 2 || !slug || !locationAddress.trim()) {
      toast.error(
        pt
          ? 'Indica o nome, identificador e morada da localização.'
          : 'Enter a location name, identifier and address.',
      );
      return;
    }
    setSaving(true);
    try {
      const headers = await authHeaders();
      const weeklySchedule = createDefaultWeeklySchedule();
      weeklySchedule.sunday = {
        day_off: true,
        work_intervals: [],
        break_intervals: [],
      };
      weeklySchedule.saturday = {
        day_off: false,
        work_intervals: [
          { start: '09:00', end: template === 'extended' ? '21:00' : '14:00' },
        ],
        break_intervals: [],
      };
      if (template === 'extended') {
        for (const day of [
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
        ] as const) {
          weeklySchedule[day] = {
            day_off: false,
            work_intervals: [{ start: '08:00', end: '21:00' }],
            break_intervals: [],
          };
        }
        weeklySchedule.sunday = {
          day_off: false,
          work_intervals: [{ start: '10:00', end: '16:00' }],
          break_intervals: [],
        };
      }
      const response = await fetch('/api/enterprise/locations', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          slug,
          address: locationAddress.trim(),
          phone: locationPhone.trim() || null,
          timezone,
          weekly_schedule: weeklySchedule,
          is_default: true,
          booking_enabled: true,
          public_visibility: true,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? t.error);
      setLocationName('');
      setLocationSlug('');
      toast.success(t.locationCreated);
      await load();
      setActiveStep('more_locations');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.error);
    } finally {
      setSaving(false);
    }
  };

  const copyLocation = async () => {
    const sourceLocationId = copySourceId;
    const name = copyName.trim();
    const slug = copySlug.trim().toLowerCase();
    if (
      !sourceLocationId ||
      name.length < 2 ||
      !/^[a-z0-9-]{1,120}$/.test(slug)
    ) {
      toast.error(
        pt
          ? 'Escolhe uma localização e indica um nome e identificador válidos.'
          : 'Choose a location and enter a valid name and identifier.',
      );
      return;
    }
    setSaving(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/onboarding', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'copy_location',
          sourceLocationId,
          name,
          slug,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? t.error);
      setCopyName('');
      setCopySlug('');
      toast.success(t.copied);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.error);
    } finally {
      setSaving(false);
    }
  };

  const stepMeta = useMemo(
    () => [
      {
        id: 'organization' as const,
        title: t.org,
        description: t.orgDesc,
        icon: Building2,
        href: '/dashboard/settings/billing',
      },
      {
        id: 'business_profile' as const,
        title: t.profile,
        description: t.profileDesc,
        icon: ClipboardCheck,
        href: '/dashboard/settings/public-profile',
      },
      {
        id: 'first_location' as const,
        title: t.first,
        description: t.firstDesc,
        icon: MapPin,
        href: null,
      },
      {
        id: 'more_locations' as const,
        title: t.more,
        description: t.moreDesc,
        icon: MapPin,
        href: '/dashboard/settings/locations',
      },
      {
        id: 'professionals' as const,
        title: t.team,
        description: t.teamDesc,
        icon: Users,
        href: '/dashboard/equipa',
      },
      {
        id: 'assignments' as const,
        title: t.assign,
        description: t.assignDesc,
        icon: Users,
        href: '/dashboard/settings/locations',
      },
      {
        id: 'services_hours' as const,
        title: t.services,
        description: t.servicesDesc,
        icon: Scissors,
        href: '/dashboard/servicos',
      },
      {
        id: 'team_permissions' as const,
        title: t.permissions,
        description: t.permissionsDesc,
        icon: ShieldCheck,
        href: '/dashboard/settings/team-access',
      },
      {
        id: 'website_booking' as const,
        title: t.website,
        description: t.websiteDesc,
        icon: Globe2,
        href: '/dashboard/website',
      },
      {
        id: 'external_integration' as const,
        title: t.integration,
        description: t.integrationDesc,
        icon: ExternalLink,
        href: '/dashboard/settings/booking-integrations',
      },
      {
        id: 'test_booking' as const,
        title: t.test,
        description: t.testDesc,
        icon: CalendarCheck,
        href: '/dashboard/settings/public-profile',
      },
      {
        id: 'final_review' as const,
        title: t.review,
        description: t.reviewDesc,
        icon: ClipboardCheck,
        href: null,
      },
    ],
    [t],
  );

  const activeMeta =
    stepMeta.find((item) => item.id === activeStep) ?? stepMeta[0];
  const activeIndex = STEP_IDS.indexOf(activeStep);
  const previousStep = activeIndex > 0 ? STEP_IDS[activeIndex - 1] : null;
  const nextStep =
    activeIndex < STEP_IDS.length - 1 ? STEP_IDS[activeIndex + 1] : null;

  if (planLoading || loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-3 w-full" />
        <div className="grid gap-4 md:grid-cols-[280px_1fr]">
          <Skeleton className="h-[480px]" />
          <Skeleton className="h-[480px]" />
        </div>
      </div>
    );
  }

  if (plan !== 'enterprise' || !barbershopId) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <Card className="border-white/10 bg-[#191919]">
          <CardContent className="space-y-4 p-6">
            <Building2 className="size-8 text-emerald-400" />
            <h1 className="text-xl font-semibold text-white">{t.title}</h1>
            <p className="text-sm text-zinc-400">{t.unavailable}</p>
            <Button asChild>
              <Link href="/dashboard/settings/billing">{t.upgrade}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 pb-12 sm:p-6 xl:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/dashboard/enterprise"
            className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs text-zinc-400 transition-colors hover:bg-[#202020] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <ArrowLeft className="size-3.5" />
            {pt ? 'Painel Enterprise' : 'Enterprise dashboard'}
          </Link>
          <div className="flex items-center gap-2">
            <Sparkles className="size-5 text-emerald-400" />
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {t.title}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            {t.subtitle}
          </p>
        </div>
        <Button
          variant="outline"
          className="border-white/10 bg-[#202020]"
          onClick={() => void load()}
          disabled={saving}
        >
          <RefreshCw className="mr-2 size-4" />
          {t.refresh}
        </Button>
      </div>

      <Card className="overflow-hidden border-white/[0.08] bg-[#191919]">
        <CardContent className="space-y-3 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-emerald-300">
                {t.progress}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                {progress}%
              </p>
            </div>
            <div className="text-right text-xs text-zinc-400">
              {completedCount}/{requiredCount} {t.completed}
            </div>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#292929]" role="progressbar" aria-label={t.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <div
              className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
              style={{ width: progress + '%' }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span>
              {isComplete
                ? pt
                  ? 'Configuração concluída'
                  : 'Setup complete'
                : pt
                  ? 'O progresso é guardado automaticamente quando concluis uma etapa.'
                  : 'Progress is saved when you complete a step.'}
            </span>
            <span>{saving ? (pt ? 'A guardar…' : 'Saving…') : t.saved}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_320px]">
        <Card className="border-white/[0.08] bg-[#191919] xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-white">{t.steps}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 p-2 pt-0">
            {stepMeta.map((step, index) => {
              const done = completedSteps.includes(step.id);
              const active = activeStep === step.id;
              const Icon = step.icon;
              return (
                <button
                  key={step.id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => {
                    setActiveStep(step.id);
                    void persist(
                      { ...draft, lastVisitedStep: step.id },
                      completedSteps,
                    );
                  }}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${active ? 'bg-[#202020] text-white ring-1 ring-emerald-400/20' : 'text-zinc-400 hover:bg-[#202020] hover:text-zinc-200'}`}
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full ${done ? 'bg-emerald-400/15 text-emerald-300' : 'bg-[#202020] text-zinc-500'}`}
                  >
                    {done ? (
                      <Check className="size-4" />
                    ) : (
                      <span className="text-[11px] tabular-nums">
                        {index + 1}
                      </span>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-xs font-medium">
                    {step.title}
                    {!REQUIRED_STEP_IDS.includes(step.id) &&
                      step.id !== 'final_review' && (
                        <span className="shrink-0 rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-medium text-zinc-500">
                          {t.optional}
                        </span>
                      )}
                  </span>
                  {active && (
                    <span className="size-1.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card className="min-w-0 border-white/[0.08] bg-[#191919]">
          <CardHeader className="space-y-2 border-b border-white/[0.06] pb-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-300">
                {pt
                  ? `Etapa ${activeIndex + 1} de 12`
                  : `Step ${activeIndex + 1} of 12`}
              </span>
              {completedSteps.includes(activeStep) && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                  <CheckCircle2 className="size-4" />
                  {pt ? 'Concluída' : 'Completed'}
                </span>
              )}
            </div>
            <CardTitle className="text-xl text-white">
              {activeMeta.title}
            </CardTitle>
            <p className="text-sm leading-6 text-zinc-400">
              {activeMeta.description}
            </p>
          </CardHeader>
          <CardContent className="space-y-5 p-5 sm:p-6">
            {activeStep === 'organization' && (
              <div className="rounded-xl border border-emerald-400/15 bg-[#202020] p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-200">
                  <CheckCircle2 className="size-4" />
                  {t.existingOrg}
                </div>
                <p className="mt-2 text-xs leading-5 text-zinc-400">
                  {t.orgDesc}
                </p>
              </div>
            )}

            {activeStep === 'business_profile' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#191919] p-4">
                  <p className="text-sm font-medium text-zinc-200">
                    {pt
                      ? 'Atualiza os dados oficiais da organização nas definições do perfil público.'
                      : 'Update the organization’s official details in public profile settings.'}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-zinc-500">
                    {pt
                      ? 'Confirma o nome comercial, contactos, morada e presença online antes de avançares. O onboarding não mantém uma cópia paralela destes dados.'
                      : 'Confirm your trading name, contacts, address and online presence before continuing. Onboarding does not keep a separate copy of this information.'}
                  </p>
                </div>
                <Button asChild>
                  <Link href="/dashboard/settings/public-profile">
                    {pt ? 'Abrir dados empresariais' : 'Open business details'}
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
              </div>
            )}

            {activeStep === 'first_location' && (
              <div className="space-y-4">
                {locations.length > 0 ? (
                  <div className="rounded-xl border border-emerald-400/15 bg-[#202020] p-4 text-sm text-emerald-200">
                    <CheckCircle2 className="mr-2 inline size-4" />
                    {t.firstExists} {locations[0].name}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.locationName}
                        </Label>
                        <Input
                          value={locationName}
                          onChange={(event) => {
                            const value = event.target.value;
                            setLocationName(value);
                            setDraft((current) => ({
                              ...current,
                              firstLocation: {
                                ...current.firstLocation,
                                name: value,
                              },
                            }));
                            if (!locationSlug) {
                              const slug = value
                                .toLowerCase()
                                .normalize('NFKD')
                                .replace(/[\u0300-\u036f]/g, '')
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/^-|-$/g, '');
                              setLocationSlug(slug);
                              setDraft((current) => ({
                                ...current,
                                firstLocation: {
                                  ...current.firstLocation,
                                  slug,
                                },
                              }));
                            }
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                          placeholder={
                            pt ? 'Ex.: Loja de Braga' : 'e.g. Braga store'
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.slug}
                        </Label>
                        <Input
                          value={locationSlug}
                          onChange={(event) => {
                            const value = event.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9-]/g, '-');
                            setLocationSlug(value);
                            setDraft((current) => ({
                              ...current,
                              firstLocation: {
                                ...current.firstLocation,
                                slug: value,
                              },
                            }));
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                          placeholder="loja-braga"
                        />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label className="text-xs text-zinc-300">
                          {t.address}
                        </Label>
                        <Input
                          value={locationAddress}
                          onChange={(event) => {
                            const value = event.target.value;
                            setLocationAddress(value);
                            setDraft((current) => ({
                              ...current,
                              firstLocation: {
                                ...current.firstLocation,
                                address: value,
                              },
                            }));
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.phone}
                        </Label>
                        <Input
                          value={locationPhone}
                          onChange={(event) => {
                            const value = event.target.value;
                            setLocationPhone(value);
                            setDraft((current) => ({
                              ...current,
                              firstLocation: {
                                ...current.firstLocation,
                                phone: value,
                              },
                            }));
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.timezone}
                        </Label>
                        <Input
                          value={timezone}
                          onChange={(event) => {
                            const value = event.target.value;
                            setTimezone(value);
                            setDraft((current) => ({
                              ...current,
                              firstLocation: {
                                ...current.firstLocation,
                                timezone: value,
                              },
                            }));
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-zinc-300">
                        {t.template}
                      </Label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTemplate('standard');
                            setDraft((current) => ({
                              ...current,
                              selectedTemplate: 'standard',
                            }));
                          }}
                          className={`rounded-xl border p-3 text-left text-sm ${template === 'standard' ? 'border-emerald-400/40 bg-emerald-400/[0.08] text-white' : 'border-white/10 bg-[#191919] text-zinc-400'}`}
                        >
                          {t.standard}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTemplate('extended');
                            setDraft((current) => ({
                              ...current,
                              selectedTemplate: 'extended',
                            }));
                          }}
                          className={`rounded-xl border p-3 text-left text-sm ${template === 'extended' ? 'border-emerald-400/40 bg-emerald-400/[0.08] text-white' : 'border-white/10 bg-[#191919] text-zinc-400'}`}
                        >
                          {t.extended}
                        </button>
                      </div>
                      <p className="text-xs text-zinc-500">{t.templateHint}</p>
                    </div>
                    <p className="text-xs leading-5 text-zinc-500">
                      {t.createHint}
                    </p>
                    <Button
                      onClick={() => void createFirstLocation()}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      <Plus className="mr-2 size-4" />
                      {t.createLocation}
                    </Button>
                  </>
                )}
              </div>
            )}

            {activeStep === 'more_locations' && (
              <div className="space-y-5">
                <p className="text-sm text-zinc-300">
                  {locations.length}{' '}
                  {pt ? 'localização(ões) ativa(s)' : 'active location(s)'}
                </p>
                <p className="text-xs leading-5 text-zinc-500">{t.copyTip}</p>
                <Button asChild variant="outline" className="border-white/10">
                  <Link href="/dashboard/settings/locations">
                    {t.open}
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
                {locations.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#191919] p-4">
                    <div>
                      <p className="text-sm font-medium text-white">
                        {t.copyLocation}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {pt
                          ? 'Copia horários, regras de booking e associações de serviços e profissionais. A morada e o contacto ficam em branco para configurares os dados próprios da nova localização.'
                          : 'Copies hours, booking rules, and service and professional assignments. Address and contact details are left blank so you can enter the new location’s own details.'}
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2 sm:col-span-2">
                        <Label className="text-xs text-zinc-300">
                          {t.copyFrom}
                        </Label>
                        <select
                          value={copySourceId}
                          onChange={(event) =>
                            setCopySourceId(event.target.value)
                          }
                          className="h-11 w-full rounded-xl border border-white/10 bg-[#202020] px-3 text-sm text-white"
                        >
                          {locations.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.copyName}
                        </Label>
                        <Input
                          value={copyName}
                          onChange={(event) => {
                            const value = event.target.value;
                            setCopyName(value);
                            if (!copySlug)
                              setCopySlug(
                                value
                                  .toLowerCase()
                                  .normalize('NFKD')
                                  .replace(/[\\u0300-\\u036f]/g, '')
                                  .replace(/[^a-z0-9]+/g, '-')
                                  .replace(/^-|-$/g, ''),
                              );
                          }}
                          className="border-white/10 bg-[#202020] text-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs text-zinc-300">
                          {t.copySlug}
                        </Label>
                        <Input
                          value={copySlug}
                          onChange={(event) =>
                            setCopySlug(
                              event.target.value
                                .toLowerCase()
                                .replace(/[^a-z0-9-]/g, '-'),
                            )
                          }
                          className="border-white/10 bg-[#202020] text-white"
                        />
                      </div>
                    </div>
                    <Button
                      onClick={() => void copyLocation()}
                      disabled={saving || !copySourceId}
                    >
                      <Plus className="mr-2 size-4" />
                      {t.copyLocation}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {activeStep === 'external_integration' && (
              <div className="space-y-3">
                <p className="text-sm text-zinc-300">
                  {integrations.length}{' '}
                  {pt ? 'integração(ões) ativa(s)' : 'active integration(s)'}
                </p>
                {integrations.length === 0 && (
                  <p className="text-xs text-zinc-500">{t.noIntegrations}</p>
                )}
                <Button asChild>
                  <Link href="/dashboard/settings/booking-integrations">
                    {t.open}
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
              </div>
            )}

            {activeStep === 'test_booking' && (
              <div className="space-y-4">
                <p className="text-sm leading-6 text-zinc-300">{t.testHint}</p>
                <Button variant="outline" asChild className="border-white/10">
                  <Link href="/dashboard/settings/public-profile">
                    {pt ? 'Abrir perfil público' : 'Open public profile'}
                    <ExternalLink className="ml-2 size-4" />
                  </Link>
                </Button>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#202020] p-4 text-sm text-zinc-200">
                  <input
                    type="checkbox"
                    checked={completedSteps.includes('test_booking')}
                    onChange={(event) => {
                      if (event.target.checked)
                        void markComplete('test_booking');
                      else
                        void persist(
                          draft,
                          completedSteps.filter(
                            (step) => step !== 'test_booking',
                          ),
                        );
                    }}
                    className="mt-0.5 size-4 accent-emerald-400"
                  />
                  {t.testConfirm}
                </label>
              </div>
            )}

            {activeStep === 'final_review' && (
              <div className="space-y-4">
                <p className="text-sm text-zinc-400">{t.finalHint}</p>
                <div className="space-y-2">
                  {stepMeta
                    .filter((item) => item.id !== 'final_review')
                    .map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 rounded-lg border border-white/[0.06] px-3 py-2.5"
                      >
                        <CheckCircle2
                          className={`size-4 ${completedSteps.includes(item.id) ? 'text-emerald-400' : 'text-zinc-600'}`}
                        />
                        <span className="flex-1 text-xs text-zinc-300">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {completedSteps.includes(item.id)
                            ? pt
                              ? 'Concluído'
                              : 'Done'
                            : pt
                              ? 'Pendente'
                              : 'Pending'}
                        </span>
                      </div>
                    ))}
                </div>
                <Button
                  onClick={() => void markComplete('final_review')}
                  disabled={
                    saving ||
                    completedSteps.filter(
                      (step) =>
                        step !== 'final_review' &&
                        REQUIRED_STEP_IDS.includes(step),
                    ).length !== requiredCount
                  }
                >
                  {t.finish}
                  <Check className="ml-2 size-4" />
                </Button>
              </div>
            )}

            {![
              'organization',
              'business_profile',
              'first_location',
              'more_locations',
              'external_integration',
              'test_booking',
              'final_review',
            ].includes(activeStep) && (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/[0.08] bg-[#191919] p-4">
                  <p className="text-xs font-medium text-zinc-200">
                    {t.suggestions}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    {activeStep === 'assignments'
                      ? t.copyTip
                      : activeMeta.description}
                  </p>
                </div>
                {activeMeta.href && (
                  <Button asChild>
                    <Link href={activeMeta.href}>
                      {t.open}
                      <ArrowRight className="ml-2 size-4" />
                    </Link>
                  </Button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <Button
                variant="ghost"
                className="text-zinc-400 hover:text-white"
                disabled={!previousStep || saving}
                onClick={() => previousStep && setActiveStep(previousStep)}
              >
                {pt ? 'Anterior' : 'Previous'}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="border-white/10"
                  onClick={() => void saveDraft({})}
                  disabled={saving}
                >
                  {t.save}
                </Button>
                {activeStep !== 'first_location' &&
                  activeStep !== 'test_booking' &&
                  activeStep !== 'final_review' && (
                    <Button
                      onClick={() => void markComplete(activeStep)}
                      disabled={saving || completedSteps.includes(activeStep)}
                    >
                      {completedSteps.includes(activeStep) ? (
                        <Check className="mr-2 size-4" />
                      ) : null}
                      {t.complete}
                    </Button>
                  )}
                {nextStep && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setActiveStep(nextStep);
                      void persist(
                        { ...draft, lastVisitedStep: nextStep },
                        completedSteps,
                      );
                    }}
                    disabled={saving}
                  >
                    {t.continue}
                    <ArrowRight className="ml-2 size-4" />
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <aside className="space-y-4 xl:sticky xl:top-6" aria-label={pt ? 'Pré-visualização da organização' : 'Organization preview'}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-400">
              {pt ? 'Pré-visualização da organização' : 'Organization preview'}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 px-2.5 py-1 text-[10px] font-medium text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              {pt ? 'ATUALIZADO' : 'LIVE'}
            </span>
          </div>

          <Card className="overflow-hidden border-white/[0.08] bg-[#191919]">
            <CardHeader className="border-b border-white/[0.07] p-5">
              <div className="flex items-center gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#242424] text-zinc-300">
                  <Building2 className="size-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <CardTitle className="truncate text-base text-white">
                    {draft.organizationName?.trim() || (pt ? 'A tua organização' : 'Your organization')}
                  </CardTitle>
                  <p className="mt-1 text-xs text-zinc-500">Enterprise</p>
                </div>
              </div>
              <p className="mt-4 text-xs leading-5 text-zinc-400">
                {draft.businessEmail?.trim() || draft.businessPhone?.trim()
                  ? [draft.businessEmail, draft.businessPhone].filter(Boolean).join(' · ')
                  : pt
                    ? 'Os contactos empresariais aparecem aqui quando forem configurados.'
                    : 'Business contact details will appear here once configured.'}
              </p>
            </CardHeader>

            <CardContent className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.07] bg-[#202020] p-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                    {pt ? 'Localizações' : 'Locations'}
                  </p>
                  <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">
                    {locations.length}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {pt ? 'Ativas' : 'Active'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#202020] p-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                    {pt ? 'Integrações' : 'Integrations'}
                  </p>
                  <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">
                    {integrations.length}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {pt ? 'Ativas' : 'Active'}
                  </p>
                </div>
              </div>

              <div className="border-t border-white/[0.07] pt-4">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-zinc-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                      {pt ? 'Primeira localização' : 'First location'}
                    </p>
                    <p className="mt-1 truncate text-sm font-medium text-zinc-200">
                      {locations[0]?.name || locationName || (pt ? 'Por configurar' : 'Not configured')}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">
                      {locations[0]?.address?.trim() || locationAddress || (locations[0]?.slug ? `/${locations[0].slug}` : (pt ? 'A morada será apresentada aqui.' : 'The address will appear here.'))}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/[0.07] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-zinc-400">
                    {pt ? 'Etapa atual' : 'Current step'}
                  </p>
                  <p className="text-[11px] tabular-nums text-zinc-500">
                    {activeIndex + 1}/12
                  </p>
                </div>
                <p className="mt-1.5 text-sm font-medium text-white">
                  {activeMeta.title}
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#292929]">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
                    style={{ width: progress + '%' }}
                  />
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  {completedCount}/{requiredCount} {t.completed}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-white/[0.08] bg-[#191919]">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-white">
                {pt ? 'Resumo da configuração' : 'Setup summary'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {stepMeta.slice(0, 5).map((item) => {
                const done = completedSteps.includes(item.id);
                return (
                  <div key={item.id} className="flex items-center gap-2.5">
                    <span className={done ? 'text-emerald-300' : 'text-zinc-600'}>
                      {done ? <CheckCircle2 className="size-4" /> : <span className="block size-1.5 rounded-full bg-current" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-zinc-400">
                      {item.title}
                    </span>
                    <span className="text-[10px] text-zinc-600">
                      {done ? (pt ? 'Concluído' : 'Done') : (pt ? 'Pendente' : 'Pending')}
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <p className="px-1 text-xs leading-5 text-zinc-500">
            {pt
              ? 'Este resumo acompanha o progresso e os dados da organização. Podes guardar e continuar mais tarde.'
              : 'This summary follows your organization details and progress. You can save and continue later.'}
          </p>
        </aside>
      </div>
    </div>
  );
}
