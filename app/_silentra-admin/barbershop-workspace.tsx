'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BellRing,
  Building2,
  CalendarDays,
  Loader2,
  Save,
  Settings2,
  ShieldCheck,
  Scissors,
  UsersRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  normalizeWeeklySchedule,
  validateWeeklySchedule,
  WEEKDAY_KEYS,
  type DailySchedule,
  type ScheduleInterval,
  type WeekdayKey,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';
import { cn } from '@/lib/utils';

type TabId =
  | 'profile'
  | 'schedule'
  | 'professionals'
  | 'services'
  | 'bookings'
  | 'notifications';

type ServiceOption = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  color: string;
  price: number;
  duration: number;
  buffer_minutes: number;
  is_active: boolean;
  popular: boolean;
};

type ServiceDraft = {
  id: string | null;
  name: string;
  description: string;
  category: string;
  color: string;
  price: number;
  duration: number;
  buffer_minutes: number;
  is_active: boolean;
  popular: boolean;
};

const NEW_SERVICE_DRAFT: ServiceDraft = {
  id: null,
  name: '',
  description: '',
  category: '',
  color: '#36E6A0',
  price: 15,
  duration: 30,
  buffer_minutes: 0,
  is_active: true,
  popular: false,
};

type Workspace = {
  id: string;
  name: string;
  slug: string | null;
  address: string;
  phone: string;
  opening_time: string;
  closing_time: string;
  lunch_start: string;
  lunch_end: string;
  closed_days: string;
  weekly_schedule: WeeklySchedule;
  default_language: 'pt' | 'en';
  allow_online_bookings: boolean;
  is_public_in_directory: boolean;
  auto_reminders: boolean;
  auto_reminders_two_hours: boolean;
  auto_confirm_bookings: boolean;
  auto_confirm_manual_bookings: boolean;
  auto_complete_bookings: boolean;
  customer_reschedule_limit: number;
  time_limit_cancellation_hours: number;
  minimum_booking_notice_minutes: number;
  require_birth_date: boolean;
  periodic_reports_daily_enabled: boolean;
  periodic_reports_weekly_enabled: boolean;
  periodic_reports_monthly_enabled: boolean;
  updated_at: string | null;
};

const DAY_LABELS: Record<WeekdayKey, string> = {
  monday: 'Segunda-feira',
  tuesday: 'Terça-feira',
  wednesday: 'Quarta-feira',
  thursday: 'Quinta-feira',
  friday: 'Sexta-feira',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

const TAB_ITEMS: Array<{
  id: TabId;
  label: string;
  description: string;
  icon: typeof Building2;
}> = [
  {
    id: 'profile',
    label: 'Perfil',
    description: 'Identidade e contactos públicos da barbearia.',
    icon: Building2,
  },
  {
    id: 'schedule',
    label: 'Horário',
    description: 'Períodos de trabalho, pausas e dias de descanso.',
    icon: CalendarDays,
  },
  {
    id: 'professionals',
    label: 'Equipa',
    description:
      'Perfis públicos, horários e serviços atribuídos a cada profissional.',
    icon: UsersRound,
  },
  {
    id: 'services',
    label: 'Serviços',
    description: 'Catálogo, preços, durações e disponibilidade dos serviços.',
    icon: Scissors,
  },
  {
    id: 'bookings',
    label: 'Marcações',
    description: 'Regras e comportamento das reservas.',
    icon: Settings2,
  },
  {
    id: 'notifications',
    label: 'Notificações',
    description: 'Lembretes e resumos automáticos.',
    icon: BellRing,
  },
];

function normalizeWorkspace(
  value: Partial<Workspace> & Record<string, unknown>,
): Workspace {
  const opening =
    typeof value.opening_time === 'string'
      ? value.opening_time.slice(0, 5)
      : '09:00';
  const closing =
    typeof value.closing_time === 'string'
      ? value.closing_time.slice(0, 5)
      : '19:00';
  const lunchStart =
    typeof value.lunch_start === 'string' ? value.lunch_start.slice(0, 5) : '';
  const lunchEnd =
    typeof value.lunch_end === 'string' ? value.lunch_end.slice(0, 5) : '';
  return {
    id: String(value.id ?? ''),
    name: typeof value.name === 'string' ? value.name : '',
    slug: typeof value.slug === 'string' ? value.slug : null,
    address: typeof value.address === 'string' ? value.address : '',
    phone: typeof value.phone === 'string' ? value.phone : '',
    opening_time: opening,
    closing_time: closing,
    lunch_start: lunchStart,
    lunch_end: lunchEnd,
    closed_days: typeof value.closed_days === 'string' ? value.closed_days : '',
    weekly_schedule: normalizeWeeklySchedule(value.weekly_schedule, {
      opening_time: opening,
      closing_time: closing,
      lunch_start: lunchStart,
      lunch_end: lunchEnd,
      closed_days:
        typeof value.closed_days === 'string' ? value.closed_days : '',
    }),
    default_language: value.default_language === 'en' ? 'en' : 'pt',
    allow_online_bookings: value.allow_online_bookings !== false,
    is_public_in_directory: value.is_public_in_directory !== false,
    auto_reminders: value.auto_reminders === true,
    auto_reminders_two_hours: value.auto_reminders_two_hours === true,
    auto_confirm_bookings: value.auto_confirm_bookings === true,
    auto_confirm_manual_bookings: value.auto_confirm_manual_bookings !== false,
    auto_complete_bookings: value.auto_complete_bookings === true,
    customer_reschedule_limit: Number(value.customer_reschedule_limit ?? 0),
    time_limit_cancellation_hours: Number(
      value.time_limit_cancellation_hours ?? 24,
    ),
    minimum_booking_notice_minutes: Number(
      value.minimum_booking_notice_minutes ?? 0,
    ),
    require_birth_date: value.require_birth_date !== false,
    periodic_reports_daily_enabled:
      value.periodic_reports_daily_enabled !== false,
    periodic_reports_weekly_enabled:
      value.periodic_reports_weekly_enabled !== false,
    periodic_reports_monthly_enabled:
      value.periodic_reports_monthly_enabled !== false,
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : null,
  };
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="silentra-panel silentra-panel-flush">
      <div className="border-b border-[var(--border-subtle)] px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  type = 'text',
  hint,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  type?: string;
  hint?: string;
}) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-medium text-[var(--text-primary)]">
        {label}
      </span>
      <Input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className="min-h-11 border-[var(--border-subtle)] bg-[#101010] text-sm text-[var(--text-primary)]"
      />
      {hint ? (
        <span className="text-sm leading-5 text-[var(--text-secondary)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="silentra-tile flex min-w-0 items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[var(--text-primary)]">
          {title}
        </p>
        <p className="mt-0.5 text-sm leading-5 text-[var(--text-secondary)]">
          {description}
        </p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

type ProfessionalOption = {
  id: string;
  name: string;
  active: boolean;
  weekly_schedule: WeeklySchedule | null;
  buffer_minutes: number | null;
  accepts_multiple_services: boolean;
  service_ids: string[];
};

type ProfessionalDraft = {
  id: string;
  name: string;
  active: boolean;
  weekly_schedule: WeeklySchedule;
  use_shop_schedule: boolean;
  buffer_minutes: number | null;
  accepts_multiple_services: boolean;
  service_ids: string[];
};

function isWeeklySchedule(value: unknown): value is WeeklySchedule {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return WEEKDAY_KEYS.every((dayKey) => {
    const day = candidate[dayKey];
    return Boolean(
      day &&
      typeof day === 'object' &&
      !Array.isArray(day) &&
      typeof (day as Record<string, unknown>).day_off === 'boolean' &&
      Array.isArray((day as Record<string, unknown>).work_intervals) &&
      Array.isArray((day as Record<string, unknown>).break_intervals),
    );
  });
}

function ProfessionalWeeklyScheduleEditor({
  schedule,
  onChange,
}: {
  schedule: WeeklySchedule;
  onChange: (value: WeeklySchedule) => void;
}) {
  const updateDay = (
    dayKey: WeekdayKey,
    updater: (day: DailySchedule) => DailySchedule,
  ) => onChange({ ...schedule, [dayKey]: updater(schedule[dayKey]) });

  const updateInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
    index: number,
    patch: Partial<ScheduleInterval>,
  ) => {
    updateDay(dayKey, (day) => ({
      ...day,
      [kind]: day[kind].map((interval, currentIndex) =>
        currentIndex === index ? { ...interval, ...patch } : interval,
      ),
    }));
  };

  const addInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
  ) => {
    updateDay(dayKey, (day) => {
      if (day[kind].length >= 8) return day;
      const previous = day[kind][day[kind].length - 1];
      const next: ScheduleInterval =
        kind === 'work_intervals'
          ? { start: previous?.end ?? '09:00', end: '19:00' }
          : { start: previous?.end ?? '13:00', end: '14:00' };
      return { ...day, [kind]: [...day[kind], next] };
    });
  };

  const removeInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
    index: number,
  ) =>
    updateDay(dayKey, (day) => ({
      ...day,
      [kind]: day[kind].filter((_, currentIndex) => currentIndex !== index),
    }));

  return (
    <div className="space-y-2">
      {WEEKDAY_KEYS.map((dayKey) => {
        const day = schedule[dayKey];
        return (
          <section key={dayKey} className="silentra-tile">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                {DAY_LABELS[dayKey]}
              </h4>
              <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
                <span>Folga</span>
                <Switch
                  checked={day.day_off}
                  onCheckedChange={(checked) =>
                    updateDay(dayKey, (current) => ({
                      ...current,
                      day_off: checked,
                    }))
                  }
                />
              </label>
            </div>
            {!day.day_off ? (
              <div className="mt-3 grid gap-3 xl:grid-cols-2">
                {(
                  [
                    ['work_intervals', 'Trabalho'],
                    ['break_intervals', 'Pausas'],
                  ] as const
                ).map(([kind, label]) => (
                  <div key={kind} className="min-w-0">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        {label}
                      </span>
                      <button
                        type="button"
                        onClick={() => addInterval(dayKey, kind)}
                        disabled={day[kind].length >= 8}
                        className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 text-sm text-[var(--text-primary)] disabled:opacity-40"
                      >
                        + Adicionar
                      </button>
                    </div>
                    {day[kind].map((interval, index) => (
                      <div
                        key={index}
                        className="mb-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-1.5"
                      >
                        <Input
                          type="time"
                          value={interval.start}
                          onChange={(event) =>
                            updateInterval(dayKey, kind, index, {
                              start: event.target.value,
                            })
                          }
                          className="h-9 min-w-0 border-[var(--border-subtle)] bg-[#191919] px-2 text-sm text-[var(--text-primary)]"
                          aria-label={label + ' início ' + DAY_LABELS[dayKey]}
                        />
                        <span className="text-sm text-[var(--text-secondary)]">
                          –
                        </span>
                        <Input
                          type="time"
                          value={interval.end}
                          onChange={(event) =>
                            updateInterval(dayKey, kind, index, {
                              end: event.target.value,
                            })
                          }
                          className="h-9 min-w-0 border-[var(--border-subtle)] bg-[#191919] px-2 text-sm text-[var(--text-primary)]"
                          aria-label={label + ' fim ' + DAY_LABELS[dayKey]}
                        />
                        <button
                          type="button"
                          onClick={() => removeInterval(dayKey, kind, index)}
                          aria-label={
                            'Remover ' + label + ' ' + DAY_LABELS[dayKey]
                          }
                          className="flex size-9 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[#FDA4A4]"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Sem horário neste dia.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ProfessionalSettingsPanel({
  barbershopId,
  services,
  shopSchedule,
}: {
  barbershopId: string;
  services: ServiceOption[];
  shopSchedule: WeeklySchedule;
}) {
  const [professionals, setProfessionals] = useState<ProfessionalOption[]>([]);
  const [draft, setDraft] = useState<ProfessionalDraft | null>(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/professionals?barbershopId=' +
          encodeURIComponent(barbershopId),
        { cache: 'no-store' },
      );
      const payload = await response.json().catch(() => null);
      if (
        !response.ok ||
        !payload?.ok ||
        !Array.isArray(payload.professionals)
      ) {
        throw new Error(
          payload?.error || 'Não foi possível carregar a equipa.',
        );
      }
      setProfessionals(payload.professionals as ProfessionalOption[]);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Erro ao carregar a equipa.',
      );
    } finally {
      setLoading(false);
    }
  }, [barbershopId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!draft || saving) return;
    if (reason.trim().length < 8) {
      toast.error('Indica um motivo com pelo menos 8 caracteres.');
      return;
    }
    const validation = draft.use_shop_schedule
      ? null
      : validateWeeklySchedule(draft.weekly_schedule, 'pt');
    if (validation) {
      toast.error(validation);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/silentra-admin/professionals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId,
          professionalId: draft.id,
          name: draft.name.trim(),
          active: draft.active,
          weeklySchedule: draft.use_shop_schedule
            ? null
            : draft.weekly_schedule,
          bufferMinutes: draft.buffer_minutes,
          acceptsMultipleServices: draft.accepts_multiple_services,
          serviceIds: draft.service_ids,
          reason: reason.trim(),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !payload.professional) {
        throw new Error(
          payload?.error || 'Não foi possível guardar o profissional.',
        );
      }
      const saved = payload.professional as Record<string, unknown>;
      const next: ProfessionalOption = {
        id: String(saved.id),
        name: String(saved.name ?? ''),
        active: saved.active !== false,
        weekly_schedule: isWeeklySchedule(saved.weekly_schedule)
          ? saved.weekly_schedule
          : null,
        buffer_minutes:
          typeof saved.buffer_minutes === 'number'
            ? saved.buffer_minutes
            : null,
        accepts_multiple_services: saved.accepts_multiple_services !== false,
        service_ids: Array.isArray(saved.service_ids)
          ? saved.service_ids.filter(
              (id: unknown): id is string => typeof id === 'string',
            )
          : [],
      };
      setProfessionals((current) =>
        current.map((item) => (item.id === next.id ? next : item)),
      );
      setDraft(null);
      setReason('');
      toast.success('Profissional atualizado.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Erro ao guardar o profissional.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Equipa e profissionais"
      description="Configura os perfis públicos, os horários e os serviços atribuídos. Contas associadas, contactos pessoais e comissões não são apresentados."
    >
      {loading ? (
        <div
          role="status"
          className="flex items-center gap-2 py-4 text-sm text-[var(--text-secondary)]"
        >
          <Loader2 className="size-4 animate-spin" /> A carregar equipa…
        </div>
      ) : loadError ? (
        <div role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
          {loadError}
          <Button
            type="button"
            onClick={() => void load()}
            variant="outline"
            className="ml-3 min-h-11 border-[var(--border-subtle)]"
          >
            Tentar novamente
          </Button>
        </div>
      ) : (
        <>
          {draft ? (
            <div className="silentra-panel space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {draft.name}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Definições operacionais do perfil.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDraft(null)}
                  disabled={saving}
                  className="min-h-11 border-[var(--border-subtle)]"
                >
                  Fechar
                </Button>
              </div>
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  Nome público
                </span>
                <Input
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) =>
                    setDraft((current) =>
                      current
                        ? { ...current, name: event.target.value }
                        : current,
                    )
                  }
                  className="min-h-11 border-[var(--border-subtle)] bg-[#191919] text-sm text-[var(--text-primary)]"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <ToggleRow
                  title="Perfil ativo"
                  description="Pode receber novas marcações."
                  checked={draft.active}
                  onCheckedChange={(checked) =>
                    setDraft((current) =>
                      current ? { ...current, active: checked } : current,
                    )
                  }
                />
                <ToggleRow
                  title="Aceitar vários serviços"
                  description="Permite combinar vários serviços na mesma marcação."
                  checked={draft.accepts_multiple_services}
                  onCheckedChange={(checked) =>
                    setDraft((current) =>
                      current
                        ? { ...current, accepts_multiple_services: checked }
                        : current,
                    )
                  }
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    Intervalo após serviços
                  </span>
                  <select
                    value={
                      draft.buffer_minutes === null
                        ? 'inherit'
                        : String(draft.buffer_minutes)
                    }
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              buffer_minutes:
                                event.target.value === 'inherit'
                                  ? null
                                  : Number(event.target.value),
                            }
                          : current,
                      )
                    }
                    className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)]"
                  >
                    <option value="inherit">Herdar do serviço</option>
                    {[0, 5, 10, 15, 20, 30, 45, 60, 90, 120].map((value) => (
                      <option key={value} value={value}>
                        {value} min
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={draft.use_shop_schedule}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              use_shop_schedule: event.target.checked,
                            }
                          : current,
                      )
                    }
                    className="size-4 h-4 w-4 shrink-0 accent-[#36E6A0]"
                  />
                  Herdar o horário da barbearia
                </label>
              </div>
              {!draft.use_shop_schedule ? (
                <div className="space-y-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Horário individual
                    </h4>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Configura períodos de trabalho e pausas deste
                      profissional.
                    </p>
                  </div>
                  <ProfessionalWeeklyScheduleEditor
                    schedule={draft.weekly_schedule}
                    onChange={(weekly_schedule) =>
                      setDraft((current) =>
                        current ? { ...current, weekly_schedule } : current,
                      )
                    }
                  />
                </div>
              ) : null}
              <div className="space-y-2">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    Serviços atribuídos
                  </h4>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Sem seleção, o profissional mantém acesso a todos os
                    serviços ativos.
                  </p>
                </div>
                {services.filter((service) => service.is_active).length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {services
                      .filter((service) => service.is_active)
                      .map((service) => (
                        <label
                          key={service.id}
                          className="flex min-h-11 items-center gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 py-2 text-sm text-[var(--text-primary)]"
                        >
                          <input
                            type="checkbox"
                            checked={draft.service_ids.includes(service.id)}
                            onChange={(event) =>
                              setDraft((current) =>
                                current
                                  ? {
                                      ...current,
                                      service_ids: event.target.checked
                                        ? [...current.service_ids, service.id]
                                        : current.service_ids.filter(
                                            (id) => id !== service.id,
                                          ),
                                    }
                                  : current,
                              )
                            }
                            className="size-4 h-4 w-4 shrink-0 accent-[#36E6A0]"
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {service.name}
                          </span>
                          <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                            {new Intl.NumberFormat('pt-PT', {
                              style: 'currency',
                              currency: 'EUR',
                            }).format(service.price)}
                          </span>
                        </label>
                      ))}
                  </div>
                ) : (
                  <p className="silentra-empty text-sm text-[var(--text-secondary)]">
                    Não existem serviços ativos para atribuir.
                  </p>
                )}
              </div>
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  Motivo da alteração (obrigatório)
                </span>
                <Input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={300}
                  placeholder="Ex.: Ajuste pedido pelo proprietário"
                  className="min-h-11 border-[var(--border-subtle)] bg-[#191919] text-sm text-[var(--text-primary)]"
                />
              </label>
              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={() => void save()}
                  disabled={
                    saving ||
                    draft.name.trim().length < 2 ||
                    reason.trim().length < 8
                  }
                  className="min-h-11 bg-primary text-[#101010] hover:bg-primary/85"
                >
                  {saving ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 size-4" />
                  )}
                  {saving ? 'A guardar…' : 'Guardar profissional'}
                </Button>
              </div>
            </div>
          ) : null}

          {professionals.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {professionals.map((professional) => (
                <article key={professional.id} className="silentra-tile">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {professional.name}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {professional.service_ids.length === 0
                          ? 'Todos os serviços ativos'
                          : professional.service_ids.length +
                            (professional.service_ids.length === 1
                              ? ' serviço atribuído'
                              : ' serviços atribuídos')}
                        {' · '}
                        {professional.weekly_schedule
                          ? 'Horário individual'
                          : 'Horário da barbearia'}
                      </p>
                    </div>
                    <span
                      className={
                        professional.active
                          ? 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2 py-1 text-sm text-[var(--text-primary)]'
                          : 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2 py-1 text-sm text-[var(--text-secondary)]'
                      }
                    >
                      {professional.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <div className="mt-3 flex justify-end border-t border-[var(--border-subtle)] pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          id: professional.id,
                          name: professional.name,
                          active: professional.active,
                          use_shop_schedule:
                            professional.weekly_schedule === null,
                          weekly_schedule:
                            professional.weekly_schedule ?? shopSchedule,
                          buffer_minutes: professional.buffer_minutes,
                          accepts_multiple_services:
                            professional.accepts_multiple_services,
                          service_ids: professional.service_ids,
                        })
                      }
                      disabled={saving}
                      className="min-h-11 border-[var(--border-subtle)]"
                    >
                      Gerir profissional
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="silentra-empty text-sm text-[var(--text-secondary)]">
              Ainda não existem profissionais nesta barbearia.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

export default function SilentraAdminBarbershopWorkspace({
  barbershopId,
}: {
  barbershopId: string;
}) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [initial, setInitial] = useState<Workspace | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [serviceDraft, setServiceDraft] = useState<ServiceDraft | null>(null);
  const [serviceSaving, setServiceSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [settingsResponse, servicesResponse] = await Promise.all([
        fetch(
          '/api/silentra-admin/barbershop-workspace?barbershopId=' +
            encodeURIComponent(barbershopId),
          { cache: 'no-store' },
        ),
        fetch(
          '/api/silentra-admin/services?barbershopId=' +
            encodeURIComponent(barbershopId),
          { cache: 'no-store' },
        ),
      ]);
      const [payload, servicesPayload] = await Promise.all([
        settingsResponse.json().catch(() => null),
        servicesResponse.json().catch(() => null),
      ]);
      if (!settingsResponse.ok || !payload?.ok || !payload.workspace) {
        throw new Error(
          payload?.error || 'Não foi possível carregar a barbearia.',
        );
      }
      if (
        !servicesResponse.ok ||
        !servicesPayload?.ok ||
        !Array.isArray(servicesPayload.services)
      ) {
        throw new Error(
          servicesPayload?.error || 'Não foi possível carregar os serviços.',
        );
      }
      const normalized = normalizeWorkspace(payload.workspace);
      setWorkspace(normalized);
      setInitial(normalized);
      setServices(
        servicesPayload.services.map((service: Record<string, unknown>) => ({
          id: String(service.id),
          name: String(service.name ?? ''),
          description:
            typeof service.description === 'string'
              ? service.description
              : null,
          category:
            typeof service.category === 'string' ? service.category : null,
          color: typeof service.color === 'string' ? service.color : '#36E6A0',
          price: Number(service.price ?? 0),
          duration: Number(service.duration ?? 30),
          buffer_minutes: Number(service.buffer_minutes ?? 0),
          is_active: service.is_active !== false,
          popular: service.popular === true,
        })),
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro ao carregar a barbearia.';
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [barbershopId]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(
    () =>
      Boolean(
        workspace &&
        initial &&
        JSON.stringify(workspace) !== JSON.stringify(initial),
      ),
    [initial, workspace],
  );

  const update = <K extends keyof Workspace>(key: K, value: Workspace[K]) => {
    setWorkspace((current) =>
      current ? { ...current, [key]: value } : current,
    );
  };

  const updateDay = (
    dayKey: WeekdayKey,
    updater: (day: DailySchedule) => DailySchedule,
  ) => {
    setWorkspace((current) => {
      if (!current) return current;
      return {
        ...current,
        weekly_schedule: {
          ...current.weekly_schedule,
          [dayKey]: updater(current.weekly_schedule[dayKey]),
        },
      };
    });
  };

  const updateInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
    index: number,
    patch: Partial<ScheduleInterval>,
  ) => {
    updateDay(dayKey, (day) => ({
      ...day,
      [kind]: day[kind].map((interval, currentIndex) =>
        currentIndex === index ? { ...interval, ...patch } : interval,
      ),
    }));
  };

  const addInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
  ) => {
    updateDay(dayKey, (day) => {
      const intervals = day[kind];
      if (intervals.length >= 8) return day;
      const previous = intervals[intervals.length - 1];
      const next: ScheduleInterval =
        kind === 'work_intervals'
          ? { start: previous?.end ?? '09:00', end: '19:00' }
          : { start: previous?.end ?? '13:00', end: '14:00' };
      return { ...day, [kind]: [...intervals, next] };
    });
  };

  const removeInterval = (
    dayKey: WeekdayKey,
    kind: 'work_intervals' | 'break_intervals',
    index: number,
  ) => {
    updateDay(dayKey, (day) => ({
      ...day,
      [kind]: day[kind].filter((_, currentIndex) => currentIndex !== index),
    }));
  };

  const save = async () => {
    if (!workspace || !initial || saving || !dirty) return;
    if (reason.trim().length < 8) {
      toast.error('Indica um motivo com pelo menos 8 caracteres.');
      return;
    }

    const changes: Record<string, unknown> = {};
    const editableKeys: Array<keyof Workspace> = [
      'name',
      'address',
      'phone',
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
      'closed_days',
      'weekly_schedule',
      'default_language',
      'allow_online_bookings',
      'is_public_in_directory',
      'auto_reminders',
      'auto_reminders_two_hours',
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'auto_complete_bookings',
      'customer_reschedule_limit',
      'time_limit_cancellation_hours',
      'minimum_booking_notice_minutes',
      'require_birth_date',
      'periodic_reports_daily_enabled',
      'periodic_reports_weekly_enabled',
      'periodic_reports_monthly_enabled',
    ];

    for (const key of editableKeys) {
      if (JSON.stringify(workspace[key]) !== JSON.stringify(initial[key])) {
        changes[key] = workspace[key];
      }
    }

    if (Object.keys(changes).length === 0) return;
    if (changes.weekly_schedule) {
      const validation = validateWeeklySchedule(
        workspace.weekly_schedule,
        'pt',
      );
      if (validation) {
        toast.error(validation);
        setActiveTab('schedule');
        return;
      }
    }

    setSaving(true);
    try {
      const response = await fetch('/api/silentra-admin/barbershop-workspace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId,
          changes,
          reason: reason.trim(),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !payload.workspace) {
        throw new Error(
          payload?.error || 'Não foi possível guardar as alterações.',
        );
      }
      const normalized = normalizeWorkspace(payload.workspace);
      setWorkspace(normalized);
      setInitial(normalized);
      setReason('');
      toast.success('Definições da barbearia atualizadas.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Erro ao guardar as definições.',
      );
    } finally {
      setSaving(false);
    }
  };

  const saveService = async () => {
    if (!serviceDraft || serviceSaving) return;
    if (reason.trim().length < 8) {
      toast.error('Indica um motivo com pelo menos 8 caracteres.');
      return;
    }
    const name = serviceDraft.name.trim();
    if (name.length < 2) {
      toast.error('O nome do serviço deve ter pelo menos 2 caracteres.');
      return;
    }
    setServiceSaving(true);
    try {
      const response = await fetch('/api/silentra-admin/services', {
        method: serviceDraft.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId,
          ...(serviceDraft.id ? { serviceId: serviceDraft.id } : {}),
          name,
          description: serviceDraft.description.trim(),
          category: serviceDraft.category.trim(),
          color: serviceDraft.color,
          price: serviceDraft.price,
          duration: serviceDraft.duration,
          bufferMinutes: serviceDraft.buffer_minutes,
          isActive: serviceDraft.is_active,
          popular: serviceDraft.popular,
          reason: reason.trim(),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !payload.service) {
        throw new Error(
          payload?.error || 'Não foi possível guardar o serviço.',
        );
      }
      const saved = payload.service as ServiceOption;
      setServices((current) =>
        serviceDraft.id
          ? current.map((service) =>
              service.id === saved.id ? saved : service,
            )
          : [...current, saved].sort((a, b) =>
              a.name.localeCompare(b.name, 'pt-PT'),
            ),
      );
      setServiceDraft(null);
      setReason('');
      toast.success(
        serviceDraft.id ? 'Serviço atualizado.' : 'Serviço criado.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao guardar o serviço.',
      );
    } finally {
      setServiceSaving(false);
    }
  };

  const activeTabInfo = TAB_ITEMS.find((item) => item.id === activeTab)!;

  return (
    <main className="min-h-screen bg-[#101010] text-[var(--text-primary)]">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <Link
          href="/silentra-admin"
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Voltar à Silentra Admin
        </Link>

        <header className="mt-5 flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="silentra-page-title">
              {workspace?.name || 'Gestão da barbearia'}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              Configurações operacionais da barbearia, sem entrar na conta do
              proprietário.
            </p>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[#202020] px-3 py-2 text-sm font-medium text-[var(--text-primary)]">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Acesso limitado por privacidade
          </div>
        </header>

        <div className="silentra-panel mt-5 flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-[var(--text-primary)]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Dados privados protegidos
            </p>
            <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
              Este espaço só devolve definições e informação operacional
              necessária à configuração. Não apresenta clientes, marcações
              individuais, mensagens, notas, documentos, pagamentos, faturação
              nem palavras-passe ou segredos de integrações.
            </p>
          </div>
        </div>

        {loading ? (
          <div
            className="mt-6 grid gap-3 lg:grid-cols-[240px_minmax(0,1fr)]"
            role="status"
            aria-busy="true"
          >
            <div className="h-64 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[#191919]" />
            <div className="h-[460px] animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[#191919]" />
          </div>
        ) : loadError ? (
          <div role="alert" className="silentra-panel mt-6">
            <p className="text-sm font-medium text-[#FDA4A4]">{loadError}</p>
            <Button
              type="button"
              onClick={() => void load()}
              variant="outline"
              className="mt-4 min-h-11 border-[var(--border-subtle)]"
            >
              Tentar novamente
            </Button>
          </div>
        ) : workspace ? (
          <div className="mt-6 grid min-w-0 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="h-fit rounded-2xl border border-[var(--border-subtle)] bg-[#191919] p-2">
              <nav
                aria-label="Definições da barbearia"
                className="grid grid-cols-2 gap-1 lg:grid-cols-1"
              >
                {TAB_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const selected = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      aria-current={selected ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 min-w-0 items-center gap-2 rounded-[var(--silentra-radius-control)] px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]',
                        selected
                          ? 'bg-[#202020] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="mt-3 hidden border-t border-[var(--border-subtle)] px-3 pt-3 lg:block">
                <p className="text-sm leading-5 text-[var(--text-secondary)]">
                  {activeTabInfo.description}
                </p>
              </div>
            </aside>

            <div className="min-w-0 space-y-4">
              {activeTab === 'profile' ? (
                <>
                  <Panel
                    title="Identidade e contacto"
                    description="Dados apresentados no perfil público da barbearia."
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Nome da barbearia"
                        value={workspace.name}
                        maxLength={120}
                        onChange={(value) => update('name', value)}
                      />
                      <Field
                        label="Telefone público"
                        value={workspace.phone}
                        maxLength={40}
                        onChange={(value) => update('phone', value)}
                      />
                      <div className="sm:col-span-2">
                        <Field
                          label="Morada"
                          value={workspace.address}
                          maxLength={300}
                          onChange={(value) => update('address', value)}
                        />
                      </div>
                      <label className="grid gap-1.5">
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          Idioma predefinido
                        </span>
                        <select
                          value={workspace.default_language}
                          onChange={(event) =>
                            update(
                              'default_language',
                              event.target.value as 'pt' | 'en',
                            )
                          }
                          className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                        >
                          <option value="pt">Português</option>
                          <option value="en">English</option>
                        </select>
                      </label>
                      <div className="flex items-end">
                        <p className="text-sm leading-5 text-[var(--text-secondary)]">
                          O identificador público permanece controlado pelo
                          sistema nesta primeira versão.
                        </p>
                      </div>
                    </div>
                  </Panel>
                  <Panel
                    title="Presença pública"
                    description="Controlos reversíveis da presença e disponibilidade online."
                  >
                    <ToggleRow
                      title="Visível no diretório"
                      description="Permite que a barbearia apareça no diretório público."
                      checked={workspace.is_public_in_directory}
                      onCheckedChange={(checked) =>
                        update('is_public_in_directory', checked)
                      }
                    />
                    <ToggleRow
                      title="Aceitar marcações online"
                      description="Ativa ou suspende novas reservas feitas através da página pública."
                      checked={workspace.allow_online_bookings}
                      onCheckedChange={(checked) =>
                        update('allow_online_bookings', checked)
                      }
                    />
                  </Panel>
                </>
              ) : null}

              {activeTab === 'schedule' ? (
                <Panel
                  title="Horário semanal"
                  description="Mantém os períodos e pausas existentes. Podes adicionar vários períodos por dia."
                >
                  <div className="space-y-3">
                    {WEEKDAY_KEYS.map((dayKey) => {
                      const day = workspace.weekly_schedule[dayKey];
                      return (
                        <section key={dayKey} className="silentra-tile">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              {DAY_LABELS[dayKey]}
                            </h3>
                            <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
                              <span>Dia de folga</span>
                              <Switch
                                checked={day.day_off}
                                onCheckedChange={(checked) =>
                                  updateDay(dayKey, (current) => ({
                                    ...current,
                                    day_off: checked,
                                  }))
                                }
                              />
                            </label>
                          </div>
                          {!day.day_off ? (
                            <div className="mt-3 grid gap-4 xl:grid-cols-2">
                              {(
                                [
                                  ['work_intervals', 'Períodos de trabalho'],
                                  ['break_intervals', 'Pausas'],
                                ] as const
                              ).map(([kind, title]) => (
                                <div key={kind} className="min-w-0">
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                    <p className="text-sm font-medium text-[var(--text-primary)]">
                                      {title}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => addInterval(dayKey, kind)}
                                      disabled={day[kind].length >= 8}
                                      className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-40"
                                    >
                                      Adicionar
                                    </button>
                                  </div>
                                  {day[kind].length ? (
                                    <div className="space-y-2">
                                      {day[kind].map((interval, index) => (
                                        <div
                                          key={index}
                                          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2"
                                        >
                                          <Input
                                            type="time"
                                            value={interval.start}
                                            onChange={(event) =>
                                              updateInterval(
                                                dayKey,
                                                kind,
                                                index,
                                                { start: event.target.value },
                                              )
                                            }
                                            className="h-10 min-w-0 border-[var(--border-subtle)] bg-[#191919] px-2 text-sm text-[var(--text-primary)]"
                                            aria-label={
                                              title +
                                              ' início ' +
                                              DAY_LABELS[dayKey]
                                            }
                                          />
                                          <span className="text-sm text-[var(--text-secondary)]">
                                            até
                                          </span>
                                          <Input
                                            type="time"
                                            value={interval.end}
                                            onChange={(event) =>
                                              updateInterval(
                                                dayKey,
                                                kind,
                                                index,
                                                { end: event.target.value },
                                              )
                                            }
                                            className="h-10 min-w-0 border-[var(--border-subtle)] bg-[#191919] px-2 text-sm text-[var(--text-primary)]"
                                            aria-label={
                                              title +
                                              ' fim ' +
                                              DAY_LABELS[dayKey]
                                            }
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeInterval(
                                                dayKey,
                                                kind,
                                                index,
                                              )
                                            }
                                            aria-label={
                                              'Remover período de ' +
                                              DAY_LABELS[dayKey]
                                            }
                                            className="flex size-10 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[#FDA4A4]"
                                          >
                                            ×
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="silentra-empty text-sm text-[var(--text-secondary)]">
                                      Sem{' '}
                                      {kind === 'work_intervals'
                                        ? 'períodos de trabalho'
                                        : 'pausas'}{' '}
                                      definidos.
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-sm text-[var(--text-secondary)]">
                              A barbearia está fechada neste dia.
                            </p>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </Panel>
              ) : null}

              {activeTab === 'professionals' ? (
                <ProfessionalSettingsPanel
                  barbershopId={barbershopId}
                  services={services}
                  shopSchedule={workspace.weekly_schedule}
                />
              ) : null}

              {activeTab === 'services' ? (
                <Panel
                  title="Catálogo de serviços"
                  description="Gere os serviços públicos da barbearia. Os dados de pagamento, pré-pagamentos e histórico de marcações não são disponibilizados nesta área."
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {services.length}{' '}
                        {services.length === 1
                          ? 'serviço configurado'
                          : 'serviços configurados'}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Serviços inativos são arquivados e mantêm o histórico.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setServiceDraft({ ...NEW_SERVICE_DRAFT })}
                      disabled={serviceSaving}
                      className="min-h-11 border-[var(--border-subtle)]"
                    >
                      Novo serviço
                    </Button>
                  </div>

                  {serviceDraft ? (
                    <div className="silentra-panel">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                            {serviceDraft.id
                              ? 'Editar serviço'
                              : 'Novo serviço'}
                          </h3>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Os campos são guardados no catálogo público da
                            barbearia.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setServiceDraft(null)}
                          disabled={serviceSaving}
                          className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)]"
                        >
                          Fechar
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field
                          label="Nome"
                          value={serviceDraft.name}
                          maxLength={255}
                          onChange={(value) =>
                            setServiceDraft((current) =>
                              current ? { ...current, name: value } : current,
                            )
                          }
                        />
                        <Field
                          label="Categoria"
                          value={serviceDraft.category}
                          maxLength={80}
                          onChange={(value) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, category: value }
                                : current,
                            )
                          }
                        />
                        <Field
                          label="Preço (€)"
                          type="number"
                          value={serviceDraft.price}
                          onChange={(value) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, price: Number(value) }
                                : current,
                            )
                          }
                        />
                        <Field
                          label="Duração (minutos)"
                          type="number"
                          value={serviceDraft.duration}
                          onChange={(value) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, duration: Number(value) }
                                : current,
                            )
                          }
                        />
                        <Field
                          label="Intervalo após o serviço (minutos)"
                          type="number"
                          value={serviceDraft.buffer_minutes}
                          onChange={(value) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, buffer_minutes: Number(value) }
                                : current,
                            )
                          }
                          hint="Entre 0 e 120 minutos."
                        />
                        <label className="grid gap-1.5">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            Cor
                          </span>
                          <div className="silentra-tile flex min-h-11 items-center gap-3">
                            <input
                              type="color"
                              value={serviceDraft.color}
                              onChange={(event) =>
                                setServiceDraft((current) =>
                                  current
                                    ? { ...current, color: event.target.value }
                                    : current,
                                )
                              }
                              className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
                              aria-label="Cor do serviço"
                            />
                            <span className="text-sm tabular-nums text-[var(--text-secondary)]">
                              {serviceDraft.color.toUpperCase()}
                            </span>
                          </div>
                        </label>
                        <label className="grid gap-1.5 sm:col-span-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            Descrição
                          </span>
                          <textarea
                            value={serviceDraft.description}
                            onChange={(event) =>
                              setServiceDraft((current) =>
                                current
                                  ? {
                                      ...current,
                                      description: event.target.value,
                                    }
                                  : current,
                              )
                            }
                            rows={3}
                            maxLength={500}
                            className="min-h-20 w-full resize-y rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                          />
                        </label>
                      </div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        <ToggleRow
                          title="Serviço ativo"
                          description="Os clientes podem selecionar este serviço nas marcações."
                          checked={serviceDraft.is_active}
                          onCheckedChange={(checked) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, is_active: checked }
                                : current,
                            )
                          }
                        />
                        <ToggleRow
                          title="Serviço popular"
                          description="Destaca o serviço como opção popular."
                          checked={serviceDraft.popular}
                          onCheckedChange={(checked) =>
                            setServiceDraft((current) =>
                              current
                                ? { ...current, popular: checked }
                                : current,
                            )
                          }
                        />
                      </div>
                      <div className="mt-4 flex justify-end">
                        <Button
                          type="button"
                          onClick={() => void saveService()}
                          disabled={
                            serviceSaving ||
                            serviceDraft.name.trim().length < 2 ||
                            reason.trim().length < 8
                          }
                          className="min-h-11 bg-primary text-[#101010] hover:bg-primary/85"
                        >
                          {serviceSaving ? (
                            <Loader2 className="mr-2 size-4 animate-spin" />
                          ) : (
                            <Save className="mr-2 size-4" />
                          )}
                          {serviceSaving ? 'A guardar…' : 'Guardar serviço'}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {services.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {services.map((service) => (
                        <article
                          key={service.id}
                          className="silentra-tile min-w-0"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <span
                                className="mt-0.5 size-3 shrink-0 rounded-full"
                                style={{ backgroundColor: service.color }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-medium text-[var(--text-primary)]">
                                  {service.name}
                                </h3>
                                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                  {new Intl.NumberFormat('pt-PT', {
                                    style: 'currency',
                                    currency: 'EUR',
                                  }).format(service.price)}{' '}
                                  · {service.duration} min
                                </p>
                                {service.category ? (
                                  <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                                    {service.category}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                            <span
                              className={
                                service.is_active
                                  ? 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2 py-1 text-sm text-[var(--text-primary)]'
                                  : 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2 py-1 text-sm text-[var(--text-secondary)]'
                              }
                            >
                              {service.is_active ? 'Ativo' : 'Arquivado'}
                            </span>
                          </div>
                          {service.description ? (
                            <p className="mt-3 line-clamp-2 text-sm leading-5 text-[var(--text-secondary)]">
                              {service.description}
                            </p>
                          ) : null}
                          <div className="mt-3 flex justify-end border-t border-[var(--border-subtle)] pt-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setServiceDraft({
                                  id: service.id,
                                  name: service.name,
                                  description: service.description ?? '',
                                  category: service.category ?? '',
                                  color: service.color,
                                  price: service.price,
                                  duration: service.duration,
                                  buffer_minutes: service.buffer_minutes,
                                  is_active: service.is_active,
                                  popular: service.popular,
                                })
                              }
                              disabled={serviceSaving}
                              className="min-h-11 border-[var(--border-subtle)]"
                            >
                              Editar
                            </Button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="silentra-empty text-sm text-[var(--text-secondary)]">
                      Ainda não existem serviços configurados.
                    </p>
                  )}
                </Panel>
              ) : null}

              {activeTab === 'bookings' ? (
                <>
                  <Panel
                    title="Comportamento das marcações"
                    description="Regras aplicadas ao processo de reserva e confirmação."
                  >
                    <ToggleRow
                      title="Confirmação automática de marcações online"
                      description="Confirma automaticamente as reservas feitas pelos clientes."
                      checked={workspace.auto_confirm_bookings}
                      onCheckedChange={(checked) =>
                        update('auto_confirm_bookings', checked)
                      }
                    />
                    <ToggleRow
                      title="Confirmação automática de marcações manuais"
                      description="Confirma automaticamente as marcações registadas pela equipa."
                      checked={workspace.auto_confirm_manual_bookings}
                      onCheckedChange={(checked) =>
                        update('auto_confirm_manual_bookings', checked)
                      }
                    />
                    <ToggleRow
                      title="Conclusão automática"
                      description="Conclui automaticamente as marcações depois do horário previsto."
                      checked={workspace.auto_complete_bookings}
                      onCheckedChange={(checked) =>
                        update('auto_complete_bookings', checked)
                      }
                    />
                    <ToggleRow
                      title="Pedir data de nascimento"
                      description="Solicita a data de nascimento no processo de marcação."
                      checked={workspace.require_birth_date}
                      onCheckedChange={(checked) =>
                        update('require_birth_date', checked)
                      }
                    />
                  </Panel>
                  <Panel
                    title="Limites e antecedências"
                    description="Controlos para cancelamentos, alterações e antecedência de reserva."
                  >
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field
                        label="Antecedência mínima (minutos)"
                        type="number"
                        value={workspace.minimum_booking_notice_minutes}
                        onChange={(value) =>
                          update(
                            'minimum_booking_notice_minutes',
                            Number(value),
                          )
                        }
                        hint="0 permite reservas sem antecedência mínima."
                      />
                      <Field
                        label="Limite de cancelamento (horas)"
                        type="number"
                        value={workspace.time_limit_cancellation_hours}
                        onChange={(value) =>
                          update('time_limit_cancellation_hours', Number(value))
                        }
                      />
                      <Field
                        label="Limite de reagendamentos"
                        type="number"
                        value={workspace.customer_reschedule_limit}
                        onChange={(value) =>
                          update('customer_reschedule_limit', Number(value))
                        }
                        hint="Entre 0 e 10."
                      />
                    </div>
                  </Panel>
                </>
              ) : null}

              {activeTab === 'notifications' ? (
                <>
                  <Panel
                    title="Lembretes de marcações"
                    description="Ativa os lembretes automáticos configurados para esta barbearia."
                  >
                    <ToggleRow
                      title="Lembrete automático"
                      description="Ativa os lembretes automáticos antes da marcação."
                      checked={workspace.auto_reminders}
                      onCheckedChange={(checked) => {
                        update('auto_reminders', checked);
                        if (!checked) update('auto_reminders_two_hours', false);
                      }}
                    />
                    <ToggleRow
                      title="Lembrete de 2 horas"
                      description="Envia também um lembrete próximo da hora da marcação."
                      checked={workspace.auto_reminders_two_hours}
                      onCheckedChange={(checked) => {
                        if (checked) update('auto_reminders', true);
                        update('auto_reminders_two_hours', checked);
                      }}
                    />
                  </Panel>
                  <Panel
                    title="Resumos automáticos"
                    description="Controla a apresentação dos resumos de atividade na dashboard da barbearia."
                  >
                    <ToggleRow
                      title="Resumo diário"
                      description="Disponibiliza o resumo diário."
                      checked={workspace.periodic_reports_daily_enabled}
                      onCheckedChange={(checked) =>
                        update('periodic_reports_daily_enabled', checked)
                      }
                    />
                    <ToggleRow
                      title="Resumo semanal"
                      description="Disponibiliza o resumo semanal."
                      checked={workspace.periodic_reports_weekly_enabled}
                      onCheckedChange={(checked) =>
                        update('periodic_reports_weekly_enabled', checked)
                      }
                    />
                    <ToggleRow
                      title="Resumo mensal"
                      description="Disponibiliza o resumo mensal."
                      checked={workspace.periodic_reports_monthly_enabled}
                      onCheckedChange={(checked) =>
                        update('periodic_reports_monthly_enabled', checked)
                      }
                    />
                  </Panel>
                </>
              ) : null}

              <section className="silentra-panel">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(250px,340px)] sm:items-end">
                  <label className="grid min-w-0 gap-1.5">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      Motivo da alteração (obrigatório)
                    </span>
                    <Input
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={300}
                      placeholder="Ex.: Ajuste pedido pelo proprietário"
                      className="min-h-11 border-[var(--border-subtle)] bg-[#101010] text-sm text-[var(--text-primary)]"
                    />
                  </label>
                  <div className="flex flex-col gap-2 sm:items-end">
                    <p className="text-sm leading-5 text-[var(--text-secondary)] sm:text-right">
                      {dirty
                        ? 'Existem alterações por guardar.'
                        : 'As definições estão atualizadas.'}
                    </p>
                    <Button
                      type="button"
                      onClick={() => void save()}
                      disabled={!dirty || saving || reason.trim().length < 8}
                      className="min-h-11 w-full bg-primary font-semibold text-[#101010] hover:bg-primary/85 disabled:opacity-40 sm:w-auto"
                    >
                      {saving ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 size-4" />
                      )}
                      {saving ? 'A guardar…' : 'Guardar alterações'}
                    </Button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
