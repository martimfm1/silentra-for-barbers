'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Check,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  Phone,
  UserRound,
  Wallet,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { StatusBadge } from '@/app/state/_components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppointmentCompletionDialog } from './appointment-completion-dialog';
import { CompletedAppointmentProducts } from './completed-appointment-products';
import type {
  Appointment,
  LocationOption,
  Professional,
  Service,
} from '@/types';
import { toZonedDateTimeUtc } from '@/lib/bookings/time-zone';

type AppointmentActivity = {
  id: string;
  action: string;
  actorName: string;
  actorType: string;
  createdAt: string;
  metadata: Record<string, unknown>;
};

type AppointmentAttendance = {
  outcome: 'no_show' | 'late_cancelled';
  note: string;
  recordedAt: string;
  recordedByName: string;
};

type AttendanceAction = 'no_show' | 'late_cancelled' | 'remove';

function activityLabel(action: string, isEnglish: boolean): string {
  const labels: Record<string, [string, string]> = {
    'appointment.created': ['Marcação criada', 'Booking created'],
    'appointment.confirmed': ['Marcação confirmada', 'Booking confirmed'],
    'appointment.rescheduled': ['Marcação atualizada', 'Booking updated'],
    'appointment.payment_reported': ['Pagamento MB WAY comunicado', 'MB WAY payment reported'],
    'appointment.cancelled': ['Marcação cancelada', 'Booking cancelled'],
    'appointment.completed': ['Atendimento concluído', 'Appointment completed'],
    'appointment.corrected': [
      'Dados da marcação atualizados',
      'Booking details updated',
    ],
    'appointment.notification_delivery': [
      'Estado de comunicação',
      'Notification delivery status',
    ],
    'appointment.attendance_classified': [
      'Falta ou cancelamento assinalado',
      'Attendance updated',
    ],
    'appointment.attendance_classification_removed': [
      'Registo de falta ou cancelamento corrigido',
      'Attendance record corrected',
    ],
    professional_appointment_reschedule: [
      'Marcação atualizada pelo barbeiro',
      'Booking updated by barber',
    ],
    customer_portal_reschedule: [
      'Marcação atualizada pelo cliente',
      'Booking updated by customer',
    ],
    customer_portal_cancel: [
      'Marcação cancelada pelo cliente',
      'Booking cancelled by customer',
    ],
  };
  const value = labels[action];
  return value
    ? value[isEnglish ? 1 : 0]
    : isEnglish
      ? 'Booking updated'
      : 'Marcação atualizada';
}

function activityDetail(
  event: AppointmentActivity,
  isEnglish: boolean,
): string | null {
  if (event.action === 'appointment.attendance_classified') {
    const outcome =
      event.metadata.outcome === 'no_show'
        ? isEnglish
          ? 'No-show recorded'
          : 'Falta registada'
        : event.metadata.outcome === 'late_cancelled'
          ? isEnglish
            ? 'Late cancellation recorded'
            : 'Cancelamento tardio registado'
          : null;
    const reason =
      typeof event.metadata.reason === 'string' ? event.metadata.reason : '';
    return [outcome, reason].filter(Boolean).join(' · ') || null;
  }
  if (event.action === 'appointment.attendance_classification_removed') {
    const previous =
      event.metadata.previousOutcome === 'no_show'
        ? isEnglish
          ? 'No-show'
          : 'Falta'
        : event.metadata.previousOutcome === 'late_cancelled'
          ? isEnglish
            ? 'Late cancellation'
            : 'Cancelamento tardio'
          : isEnglish
            ? 'Previous classification'
            : 'Classificação anterior';
    const reason =
      typeof event.metadata.reason === 'string' ? event.metadata.reason : '';
    return [
      isEnglish ? `Removed: ${previous}` : `Removida: ${previous}`,
      reason,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (event.action === 'appointment.notification_delivery') {
    const channel =
      event.metadata.notificationChannel === 'web_push'
        ? isEnglish
          ? 'Push notification'
          : 'Notificação push'
        : 'Email';
    const status = event.metadata.notificationStatus;
    const result =
      status === 'accepted'
        ? isEnglish
          ? 'Accepted by provider'
          : 'Aceite pelo fornecedor'
        : status === 'sent'
          ? isEnglish
            ? 'Sent'
            : 'Enviado'
          : status === 'failed'
            ? isEnglish
              ? 'Failed'
              : 'Falhou'
            : status === 'skipped'
              ? isEnglish
                ? 'Not sent'
                : 'Não enviado'
              : isEnglish
                ? 'Unknown delivery status'
                : 'Estado de entrega desconhecido';
    const provider =
      typeof event.metadata.notificationProvider === 'string'
        ? event.metadata.notificationProvider
        : '';
    const providerDetail = provider ? ` · ${provider}` : '';
    const subscriptionCount = Number(
      event.metadata.notificationSubscriptionCount,
    );
    const subscriptionDetail =
      event.metadata.notificationChannel === 'web_push' &&
      subscriptionCount === 0
        ? isEnglish
          ? ' · No active subscription'
          : ' · Sem subscrição ativa'
        : Number.isFinite(subscriptionCount) && subscriptionCount > 0
          ? isEnglish
            ? ` · ${subscriptionCount} active subscription(s)`
            : ` · ${subscriptionCount} subscrição(ões) ativa(s)`
          : '';
    const errorCode =
      typeof event.metadata.notificationErrorCode === 'string'
        ? event.metadata.notificationErrorCode
        : '';
    const errorDetail = errorCode
      ? isEnglish
        ? ` · Code: ${errorCode}`
        : ` · Código: ${errorCode}`
      : '';
    return `${channel}: ${result}${providerDetail}${subscriptionDetail}${errorDetail}`;
  }
  const from = event.metadata.from;
  const to = event.metadata.to;
  const changes: string[] = [];
  if (
    typeof event.metadata.previousLocationName === 'string' &&
    typeof event.metadata.locationName === 'string' &&
    event.metadata.previousLocationName !== event.metadata.locationName
  ) {
    changes.push(
      isEnglish
        ? `Location: ${event.metadata.previousLocationName} → ${event.metadata.locationName}`
        : `Localização: ${event.metadata.previousLocationName} → ${event.metadata.locationName}`,
    );
  }
  if (
    typeof event.metadata.reason === 'string' &&
    event.metadata.reason.trim()
  ) {
    changes.push(
      isEnglish
        ? `Reason: ${event.metadata.reason}`
        : `Motivo: ${event.metadata.reason}`,
    );
  }
  if (
    typeof event.metadata.previousServiceName === 'string' &&
    typeof event.metadata.serviceName === 'string' &&
    event.metadata.previousServiceName !== event.metadata.serviceName
  ) {
    changes.push(
      isEnglish
        ? `Service: ${event.metadata.previousServiceName} → ${event.metadata.serviceName}`
        : `Serviço: ${event.metadata.previousServiceName} → ${event.metadata.serviceName}`,
    );
  }
  if (
    typeof event.metadata.previousProfessionalName === 'string' &&
    typeof event.metadata.professionalName === 'string' &&
    event.metadata.previousProfessionalName !== event.metadata.professionalName
  ) {
    changes.push(
      isEnglish
        ? `Barber: ${event.metadata.previousProfessionalName} → ${event.metadata.professionalName}`
        : `Barbeiro: ${event.metadata.previousProfessionalName} → ${event.metadata.professionalName}`,
    );
  }
  if (event.metadata.productsUpdated === true) {
    const count = Number(event.metadata.productsCount ?? 0);
    const total = Number(event.metadata.productsTotal ?? 0);
    changes.push(
      isEnglish
        ? `${count} products · ${total.toFixed(2)} €`
        : `${count} produtos · ${total.toFixed(2)} €`,
    );
  }
  if (typeof from === 'string' && typeof to === 'string') {
    const format = (value: string, timeZone: string) =>
      new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }).format(new Date(value));
    const previousTimeZone =
      typeof event.metadata.previousTimeZone === 'string'
        ? event.metadata.previousTimeZone
        : 'Europe/Lisbon';
    const timeZone =
      typeof event.metadata.timeZone === 'string'
        ? event.metadata.timeZone
        : previousTimeZone;
    const timeChange =
      from !== to
        ? `${format(from, previousTimeZone)} → ${format(to, timeZone)}`
        : null;
    return [timeChange, ...changes].filter(Boolean).join(' · ') || null;
  }
  if (changes.length > 0) return changes.join(' · ');
  // Internal status codes are intentionally not shown in the staff-facing history.
  return null;
}

type Props = {
  appointment: Appointment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmBooking: (appointmentId: string) => Promise<boolean>;
  onResendBookingEmail: (appointmentId: string) => Promise<boolean>;
  onReschedule: (
    appointmentId: string,
    date: string,
    time: string,
    serviceId: string,
    professionalId: string,
    locationId: string,
    reason: string,
  ) => Promise<boolean>;
  locations?: LocationOption[];
  services: Service[];
  professionals: Professional[];
  onCancel: (appointmentId: string) => Promise<boolean>;
  onCancelSeries?: (
    appointmentId: string,
    scope: 'future' | 'all',
  ) => Promise<boolean>;
  valueProducts: string;
  setValueProducts: (value: string) => void;
  descriptionProducts: string;
  setDescriptionProducts: (value: string) => void;
  finalizeBooking: (
    appointmentId: string,
    paymentMethod: string,
  ) => Promise<boolean>;
  addCompletedAppointmentClient: (
    appointmentId: string,
  ) => void | Promise<void>;
  addingClientAppointmentId: string | null;
  locale?: string;
  onRefreshData?: () => Promise<void>;
};

function DetailItem({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/8 bg-[#191919] p-4 transition-colors hover:border-white/12 hover:bg-[#202020]">
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
        <span className="shrink-0 text-zinc-400" aria-hidden="true">
          {icon}
        </span>
        <span>{label}</span>
      </div>
      <div className="mt-2 min-w-0 break-words text-sm leading-6 text-zinc-100">
        {children}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `appointment-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function PaymentSummary({
  appointment,
  servicePrice,
  extra,
  total,
  timeZone,
}: {
  appointment: Appointment;
  servicePrice: number;
  extra: number;
  total: number;
  timeZone: string;
}) {
  const paymentLabel =
    appointment.payment_method === 'cash'
      ? 'Dinheiro'
      : appointment.payment_method === 'mbway'
        ? 'MB WAY'
        : appointment.payment_method === 'card'
          ? 'Cartão'
          : appointment.payment_method || 'Ainda não registado';
  return (
    <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
        <Wallet className="size-4 text-zinc-400" aria-hidden="true" />
        Resumo financeiro
      </div>
      <div className="mt-4 overflow-hidden rounded-xl border border-white/8 bg-[#202020]">
        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
          <span className="text-zinc-500">Serviço</span>
          <span className="font-medium tabular-nums text-zinc-200">
            {servicePrice.toFixed(2)} €
          </span>
        </div>
        <div className="border-t border-white/8 px-4 py-3">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-zinc-500">Produtos</span>
            <span className="font-medium tabular-nums text-zinc-200">
              {extra.toFixed(2)} €
            </span>
          </div>
        </div>
        <div className="border-t border-white/8 bg-[#202020] px-4 py-4">
          <div className="flex items-end justify-between gap-4">
            <span className="text-sm font-semibold text-zinc-300">Total</span>
            <span className="text-xl font-semibold tabular-nums text-white">
              {total.toFixed(2)} €
            </span>
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-xl border border-white/8 bg-[#202020] p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Pagamento
        </p>
        <p className="mt-1.5 text-sm font-medium text-zinc-200">
          {paymentLabel}
        </p>
        {appointment.payment_status && (
          <div className="mt-3 rounded-xl border border-amber-400/15 bg-amber-400/[.04] p-3">
            <p className="text-xs font-semibold text-amber-200">
              {appointment.payment_status === 'awaiting_review'
                ? 'Pré-pagamento MB WAY por validar'
                : appointment.payment_status === 'confirmed'
                  ? 'Pré-pagamento MB WAY confirmado'
                  : appointment.payment_status === 'expired'
                    ? 'Pré-pagamento expirado'
                    : 'Pré-pagamento rejeitado'}
            </p>
            {appointment.payment_amount !== null &&
              appointment.payment_amount !== undefined && (
                <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-100">
                  {Number(appointment.payment_amount).toFixed(2)} €
                </p>
              )}
            {appointment.payment_status === 'awaiting_review' && (
              <div className="mt-2 space-y-2 text-xs leading-5 text-zinc-400">
                {appointment.payment_reported_at ? (
                  <>
                    <p className="font-semibold text-sky-200">
                      O cliente comunicou que efetuou o pagamento.
                    </p>
                    <p>
                      Comunicação recebida em{' '}
                      <span className="font-medium tabular-nums text-zinc-200">
                        {new Intl.DateTimeFormat('pt-PT', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                          timeZone,
                        }).format(new Date(appointment.payment_reported_at))}
                      </span>
                      . A vaga continua reservada e podes validar o pagamento
                      até à hora de início da marcação.
                    </p>
                    {new Date(appointment.date_hour).getTime() <= Date.now() ? (
                      <p className="font-semibold text-amber-200">
                        A hora da marcação já chegou. O pagamento continua por
                        validar; contacta o cliente para resolver a situação.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p>
                    O cliente tem 15 minutos para pagar e comunicar o pagamento.
                    Se não o comunicar dentro desse prazo, o pedido expira e o
                    horário é libertado.
                  </p>
                )}
                <p>
                  Confirma apenas depois de verificares a entrada do valor na
                  conta MB WAY da barbearia.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function toLocalDateInputValue(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toLocalTimeInputValue(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getTimeZoneInputValues(value: string | Date, timeZone: string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  try {
    const values = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(date)
        .map((part) => [part.type, part.value]),
    );
    return {
      date: `${values.year}-${values.month}-${values.day}`,
      time: `${values.hour}:${values.minute}`,
    };
  } catch {
    return {
      date: toLocalDateInputValue(date),
      time: toLocalTimeInputValue(date),
    };
  }
}

export function AppointmentDetailDialog({
  appointment,
  open,
  onOpenChange,
  confirmBooking,
  onResendBookingEmail,
  onReschedule,
  locations = [],
  services,
  professionals,
  onCancel,
  onCancelSeries,
  valueProducts,
  setValueProducts,
  descriptionProducts,
  setDescriptionProducts,
  finalizeBooking,
  addCompletedAppointmentClient,
  addingClientAppointmentId,
  locale = 'pt',
  onRefreshData,
}: Props) {
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editServiceId, setEditServiceId] = useState('');
  const [editProfessionalId, setEditProfessionalId] = useState('');
  const [editLocationId, setEditLocationId] = useState('');
  const [editReason, setEditReason] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isCancelConfirmationOpen, setIsCancelConfirmationOpen] =
    useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isCompletionOpen, setIsCompletionOpen] = useState(false);
  const [isBookingConfirmationOpen, setIsBookingConfirmationOpen] =
    useState(false);
  const [isConfirmingBooking, setIsConfirmingBooking] = useState(false);
  const [isResendingBookingEmail, setIsResendingBookingEmail] = useState(false);
  const [seriesCancelScope, setSeriesCancelScope] = useState<
    'future' | 'all' | null
  >(null);
  const [activityEvents, setActivityEvents] = useState<AppointmentActivity[]>(
    [],
  );
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState(false);
  const [activityRetryKey, setActivityRetryKey] = useState(0);
  const [retryingActivityId, setRetryingActivityId] = useState<string | null>(
    null,
  );
  const [activityRetryErrorId, setActivityRetryErrorId] = useState<
    string | null
  >(null);
  const visibleActivityEvents = activityEvents.filter((event) =>
    [
      'appointment.created',
      'appointment.confirmed',
      'appointment.rescheduled',
      'appointment.cancelled',
      'appointment.completed',
      'appointment.corrected',
      'appointment.attendance_classified',
      'appointment.attendance_classification_removed',
      'professional_appointment_reschedule',
      'customer_portal_reschedule',
      'customer_portal_cancel',
    ].includes(event.action),
  );
  const [attendanceRecord, setAttendanceRecord] =
    useState<AppointmentAttendance | null>(null);
  const [attendanceLoaded, setAttendanceLoaded] = useState(false);
  const [attendanceAction, setAttendanceAction] =
    useState<AttendanceAction | null>(null);
  const [attendanceNote, setAttendanceNote] = useState('');
  const [attendanceSubmitting, setAttendanceSubmitting] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  useEffect(() => {
    if (!appointment) return;
    const currentTimeZone = appointment.locations?.timezone || 'Europe/Lisbon';
    const zonedInput = getTimeZoneInputValues(
      appointment.date_hour,
      currentTimeZone,
    );
    setEditDate(zonedInput.date);
    setEditTime(zonedInput.time);
    setEditServiceId(appointment.service_id ?? '');
    setEditProfessionalId(appointment.professional_id ?? '');
    setEditLocationId(appointment.location_id ?? '');
    setEditReason('');
    setIsEditingSchedule(false);
    setIsCompletionOpen(false);
    setIsBookingConfirmationOpen(false);
    setIsConfirmingBooking(false);
    setIsResendingBookingEmail(false);
    setAttendanceAction(null);
    setAttendanceNote('');
    setAttendanceError(null);
  }, [appointment?.id, appointment?.date_hour, open]);

  useEffect(() => {
    let active = true;
    if (!open || !appointment?.id) {
      setActivityEvents([]);
      setAttendanceRecord(null);
      setAttendanceLoaded(false);
      setActivityError(false);
      return () => {
        active = false;
      };
    }

    setActivityLoading(true);
    setActivityError(false);
    setAttendanceLoaded(false);
    fetch(`/api/appointments/${encodeURIComponent(appointment.id)}/activity`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || payload.success !== true) {
          throw new Error('Unable to load appointment activity');
        }
        return payload;
      })
      .then((payload) => {
        if (active) {
          setActivityEvents(
            Array.isArray(payload.events) ? payload.events : [],
          );
          setAttendanceRecord(payload.attendance ?? null);
          setAttendanceLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setActivityError(true);
          setAttendanceLoaded(true);
        }
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    appointment?.id,
    appointment?.date_hour,
    appointment?.service_id,
    appointment?.professional_id,
    appointment?.products_sold,
    open,
    activityRetryKey,
  ]);

  useEffect(() => {
    const hasInProgressRetry = activityEvents.some(
      (event) => event.metadata.notificationRetryInProgress === true,
    );
    if (!open || !appointment?.id || !hasInProgressRetry) return;

    let active = true;
    const refreshActivity = async () => {
      try {
        const response = await fetch(
          `/api/appointments/${encodeURIComponent(appointment.id)}/activity`,
          { cache: 'no-store', headers: { Accept: 'application/json' } },
        );
        const payload = await response.json().catch(() => null);
        if (
          active &&
          response.ok &&
          payload?.success === true &&
          Array.isArray(payload.events)
        ) {
          setActivityEvents(payload.events);
          setAttendanceRecord(payload.attendance ?? null);
          setAttendanceLoaded(true);
        }
      } catch {
        // Keep the last known activity state and retry on the next interval.
      }
    };

    let intervalId: number | null = null;
    const stopPolling = () => {
      if (intervalId === null) return;
      window.clearInterval(intervalId);
      intervalId = null;
    };
    const startPolling = (refreshNow = false) => {
      if (document.visibilityState !== 'visible' || intervalId !== null) return;
      if (refreshNow) void refreshActivity();
      intervalId = window.setInterval(() => {
        void refreshActivity();
      }, 15_000);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') startPolling(true);
      else stopPolling();
    };

    startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activityEvents, appointment?.id, open]);

  const handleRetryActivityNotification = async (
    event: AppointmentActivity,
  ) => {
    if (!appointment || retryingActivityId) return;
    const action =
      event.action === 'appointment.rescheduled'
        ? 'rescheduled'
        : event.action === 'appointment.cancelled'
          ? 'cancelled'
          : null;
    const audience = event.actorType === 'customer' ? 'barbershop' : 'customer';
    if (
      !action ||
      (audience === 'customer' && event.actorType !== 'staff') ||
      (audience === 'barbershop' && event.actorType !== 'customer')
    )
      return;

    setRetryingActivityId(event.id);
    setActivityRetryErrorId(null);
    setActivityEvents((current) =>
      current.map((item) =>
        item.id === event.id
          ? {
              ...item,
              metadata: {
                ...item.metadata,
                ...(audience === 'customer'
                  ? {
                      notificationRetryInProgress: true,
                      notificationRetryFailed: false,
                    }
                  : {
                      barberNotificationRetryInProgress: true,
                      barberNotificationRetryFailed: false,
                    }),
              },
            }
          : item,
      ),
    );
    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/notifications/retry`,
        {
          method: 'POST',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action, audience }),
        },
      );
      const payload = await response.json().catch(() => null);
      const deliveryConfirmed =
        audience === 'barbershop'
          ? Number(payload?.emailsSent ?? 0) + Number(payload?.pushSent ?? 0) >
            0
          : payload?.emailSent === true;
      if (!response.ok || payload?.success !== true || !deliveryConfirmed) {
        throw new Error(
          typeof payload?.error === 'string'
            ? payload.error
            : audience === 'barbershop'
              ? isEnglish
                ? 'The push notification could not be resent.'
                : 'Não foi possível repetir a notificação push.'
              : isEnglish
                ? 'The customer email could not be resent.'
                : 'Não foi possível reenviar o email ao cliente.',
        );
      }

      setActivityEvents((current) =>
        current.map((item) =>
          item.id === event.id
            ? {
                ...item,
                metadata:
                  audience === 'barbershop'
                    ? {
                        ...item.metadata,
                        ...(payload.emailRetried === true
                          ? {
                              barberEmailsAttempted:
                                Number(
                                  item.metadata.barberEmailsAttempted ?? 0,
                                ) + Number(payload.emailsAttempted ?? 0),
                              barberEmailsSent:
                                Number(item.metadata.barberEmailsSent ?? 0) +
                                Number(payload.emailsSent ?? 0),
                              barberEmailsFailed: Number(
                                payload.emailsFailed ?? 0,
                              ),
                              barberEmailsUnknown: Number(
                                payload.emailsUnknown ?? 0,
                              ),
                              barberEmailStatus:
                                Number(payload.emailsUnknown ?? 0) > 0
                                  ? 'unknown'
                                  : Number(payload.emailsFailed ?? 0) > 0
                                    ? Number(payload.emailsSent ?? 0) > 0
                                      ? 'partial'
                                      : 'failed'
                                    : Number(payload.emailsAttempted ?? 0) === 0
                                      ? 'no_target'
                                      : 'sent',
                            }
                          : {}),
                        ...(payload.pushRetried === true
                          ? {
                              barberPushSent:
                                Number(item.metadata.barberPushSent ?? 0) +
                                Number(payload.pushSent ?? 0),
                              barberPushFailed: Number(payload.pushFailed ?? 0),
                              barberPushStatus:
                                Number(payload.pushFailed ?? 0) > 0
                                  ? Number(payload.pushSent ?? 0) > 0
                                    ? 'partial'
                                    : 'failed'
                                  : Number(payload.pushSent ?? 0) > 0
                                    ? 'sent'
                                    : 'no_delivery',
                            }
                          : {}),
                        barberNotificationRetryInProgress: false,
                        barberNotificationRetryFailed:
                          (payload.emailRetried === true &&
                            (Number(payload.emailsFailed ?? 0) > 0 ||
                              Number(payload.emailsUnknown ?? 0) > 0)) ||
                          (payload.pushRetried === true &&
                            Number(payload.pushFailed ?? 0) > 0),
                        barberNotificationRetryCount: Number(
                          payload.retryCount ??
                            item.metadata.barberNotificationRetryCount ??
                            0,
                        ),
                      }
                    : {
                        ...item.metadata,
                        notificationSent: true,
                        notificationSkipped: false,
                        notificationRetryCount: Number(
                          payload.retryCount ??
                            item.metadata.notificationRetryCount ??
                            0,
                        ),
                        notificationRetryFailed: false,
                      },
              }
            : item,
        ),
      );
    } catch (error) {
      console.error(
        '[APPOINTMENT_NOTIFICATION_RETRY_ERROR]',
        error instanceof Error ? error.name : 'UNKNOWN',
      );
      setActivityRetryErrorId(event.id);
      setActivityEvents((current) =>
        current.map((item) =>
          item.id === event.id
            ? {
                ...item,
                metadata: {
                  ...item.metadata,
                  ...(audience === 'customer'
                    ? {
                        notificationRetryFailed: true,
                        notificationRetryInProgress: false,
                      }
                    : {
                        barberNotificationRetryFailed: true,
                        barberNotificationRetryInProgress: false,
                      }),
                },
              }
            : item,
        ),
      );
    } finally {
      try {
        const refreshResponse = await fetch(
          `/api/appointments/${encodeURIComponent(appointment.id)}/activity`,
          { cache: 'no-store', headers: { Accept: 'application/json' } },
        );
        const refreshPayload = await refreshResponse.json().catch(() => null);
        if (
          refreshResponse.ok &&
          refreshPayload?.success === true &&
          Array.isArray(refreshPayload.events)
        ) {
          setActivityEvents(refreshPayload.events);
        }
      } catch {
        // Keep the last known activity snapshot if the refresh is unavailable.
      }
      setRetryingActivityId(null);
    }
  };

  const handleAttendanceSubmit = async () => {
    if (!appointment || !attendanceAction || attendanceSubmitting) return;
    const normalizedNote = attendanceNote.trim();
    if (normalizedNote.length < 3 || normalizedNote.length > 500) {
      setAttendanceError(
        isEnglish
          ? 'Enter a reason between 3 and 500 characters.'
          : 'Indica uma justificação entre 3 e 500 caracteres.',
      );
      return;
    }

    setAttendanceSubmitting(true);
    setAttendanceError(null);
    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/attendance`,
        {
          method: 'POST',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            outcome: attendanceAction,
            note: normalizedNote,
          }),
        },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success !== true) {
        throw new Error(
          typeof payload?.error === 'string'
            ? payload.error
            : isEnglish
              ? 'The attendance record could not be saved.'
              : 'Não foi possível guardar o registo de assiduidade.',
        );
      }

      setAttendanceRecord(payload.attendance ?? null);
      setAttendanceAction(null);
      setAttendanceNote('');
      setAttendanceError(null);
      setActivityRetryKey((current) => current + 1);
      if (onRefreshData) void onRefreshData().catch(() => undefined);
    } catch (error) {
      setAttendanceError(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'The attendance record could not be saved.'
            : 'Não foi possível guardar o registo de assiduidade.',
      );
    } finally {
      setAttendanceSubmitting(false);
    }
  };

  if (!appointment) return null;
  const date = new Date(appointment.date_hour);
  const clientName =
    appointment.users?.name_complete || appointment.manual_name || 'Cliente';
  const phone = appointment.users?.num_phone || appointment.manual_phone;
  const email = appointment.users?.email || appointment.manual_email || '';
  const birthDate =
    appointment.users?.birth_date || appointment.manual_birth_date;
  const serviceName = appointment.appointment_service_items?.length
    ? appointment.appointment_service_items
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((item) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`)
        .join(' + ')
    : appointment.services?.name || 'Serviço';
  const professionalName = appointment.professionals?.name || 'Sem barbeiro';
  const extra = Number(appointment.value_products ?? 0);
  const servicePrice = Number(
    appointment.service_price ?? appointment.services?.price ?? 0,
  );
  const total = servicePrice + extra;
  const isEnglish = locale === 'en';
  const canReschedule =
    appointment.status === 'pending' || appointment.status === 'scheduled';
  const canEditSchedule = canReschedule || appointment.status === 'completed';
  const isMbwayPrepaymentReview =
    appointment.payment_method === 'mbway' &&
    appointment.payment_status === 'awaiting_review';
  const appointmentStartHasPassed =
    new Date(appointment.date_hour).getTime() <= Date.now();
  const canConfirmBooking =
    appointment.status === 'pending' &&
    (!isMbwayPrepaymentReview ||
      (Boolean(appointment.payment_reported_at) && !appointmentStartHasPassed));
  const canCancel = canReschedule;
  const canRecordNoShow =
    attendanceLoaded &&
    !activityError &&
    !attendanceRecord &&
    appointment.status === 'scheduled' &&
    appointmentStartHasPassed;
  const canRecordLateCancellation =
    attendanceLoaded &&
    !activityError &&
    !attendanceRecord &&
    appointment.status === 'cancelled' &&
    Boolean(appointment.cancelled_at);
  const canCancelSeries =
    canCancel &&
    Boolean(appointment.recurrence_series_id) &&
    Boolean(onCancelSeries);
  const appointmentTimeZone =
    appointment.locations?.timezone || 'Europe/Lisbon';
  const originalZonedInput = getTimeZoneInputValues(
    appointment.date_hour,
    appointmentTimeZone,
  );
  const originalDate = originalZonedInput.date;
  const originalTime = originalZonedInput.time;
  const hasScheduleChanges =
    editDate !== originalDate ||
    editTime !== originalTime ||
    editServiceId !== (appointment.service_id ?? '') ||
    editProfessionalId !== (appointment.professional_id ?? '') ||
    editLocationId !== (appointment.location_id ?? '');
  // A justification is only required by the API when the booking moves to
  // another location. Date, time, service and professional edits need no reason.
  const requiresLocationChangeReason =
    appointment.status !== 'completed' &&
    editLocationId !== (appointment.location_id ?? '');
  const today = getTimeZoneInputValues(new Date(), appointmentTimeZone).date;
  const scheduleStatusHint =
    appointment.status === 'completed'
      ? isEnglish
        ? 'Correct the historical date, time, service or barber who performed the appointment. No customer reschedule notifications are sent.'
        : 'Corrige a data, hora, serviço ou barbeiro que realizou o atendimento. Não são enviadas notificações de reagendamento ao cliente.'
      : appointment.status === 'scheduled'
        ? isEnglish
          ? 'The booking stays confirmed. The customer receives the updated service, barber and appointment time.'
          : 'A marcação mantém-se confirmada. O cliente recebe o serviço, barbeiro e horário atualizados.'
        : isEnglish
          ? 'The booking stays pending. The customer receives the updated details without an automatic confirmation.'
          : 'A marcação mantém-se pendente. O cliente recebe os detalhes atualizados, sem confirmação automática.';
  const dateLabel = date.toLocaleDateString(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeZone: appointmentTimeZone,
  });
  const timeLabel = date.toLocaleTimeString(isEnglish ? 'en-GB' : 'pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: appointmentTimeZone,
  });

  const handleScheduleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEditSchedule || !editDate || !editTime) return;
    if (!hasScheduleChanges) return;
    if (requiresLocationChangeReason && editReason.trim().length < 3) return;
    setIsSavingSchedule(true);
    try {
      const completed = await onReschedule(
        appointment.id,
        editDate,
        editTime,
        editServiceId,
        editProfessionalId,
        editLocationId,
        editReason.trim(),
      );
      if (completed) setIsEditingSchedule(false);
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleSeriesCancellation = async () => {
    if (!seriesCancelScope || !canCancelSeries || isCancelling) return;
    setIsCancelling(true);
    try {
      const cancelled = await onCancelSeries?.(
        appointment.id,
        seriesCancelScope,
      );
      if (cancelled) {
        setSeriesCancelScope(null);
        onOpenChange(false);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancellation = async () => {
    if (!canCancel || isCancelling) return;
    setIsCancelling(true);
    try {
      const cancelled = await onCancel(appointment.id);
      if (cancelled) {
        setIsCancelConfirmationOpen(false);
        onOpenChange(false);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const canResendBookingEmail =
    ['pending', 'scheduled'].includes(appointment.status) &&
    Boolean(appointment.manual_email?.trim());

  const handleResendBookingEmail = async () => {
    if (!canResendBookingEmail || isResendingBookingEmail) return;
    setIsResendingBookingEmail(true);
    try {
      await onResendBookingEmail(appointment.id);
    } finally {
      setIsResendingBookingEmail(false);
    }
  };

  const handleBookingConfirmation = async () => {
    if (!canConfirmBooking || isConfirmingBooking) return;
    setIsConfirmingBooking(true);
    try {
      const confirmed = await confirmBooking(appointment.id);
      if (confirmed) {
        setIsBookingConfirmationOpen(false);
        onOpenChange(false);
      }
    } finally {
      setIsConfirmingBooking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="appointment-detail-description"
        className="ph-no-capture !max-w-6xl flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden rounded-2xl border-white/10 bg-[#101010] p-0 text-white sm:rounded-3xl"
      >
        <DialogHeader className="shrink-0 border-b border-white/10 px-4 py-4  sm:px-6 sm:py-5">
          <div className="pr-9">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <DialogTitle className="break-words text-lg font-semibold tracking-[-0.02em] text-white sm:text-2xl">
                  {clientName}
                </DialogTitle>
                <DialogDescription
                  id="appointment-detail-description"
                  className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400 sm:text-sm sm:leading-6"
                >
                  Detalhes da marcação, cliente, profissional e pagamento.
                </DialogDescription>
              </div>
              <div className="shrink-0 self-start">
                <StatusBadge status={appointment.status} />
              </div>
            </div>
            <div
              className="mt-3 flex flex-wrap gap-2"
              aria-label="Resumo da marcação"
            >
              <span className="max-w-full truncate rounded-full border border-white/10 bg-[#202020] px-2.5 py-1.5 text-[11px] text-zinc-300">
                {dateLabel}
              </span>
              <span className="rounded-full border border-white/10 bg-[#202020] px-2.5 py-1.5 text-[11px] text-zinc-300">
                {timeLabel}
              </span>
              <span className="max-w-full truncate rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                {serviceName}
              </span>
              {appointment.locations?.name ? (
                <span
                  className="max-w-full truncate rounded-full border border-white/10 bg-[#202020] px-2.5 py-1.5 text-[11px] text-zinc-300"
                  title={appointment.locations.address ?? undefined}
                >
                  {appointment.locations.name}
                  {appointment.locations.address
                    ? ` · ${appointment.locations.address}`
                    : ''}
                </span>
              ) : null}
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6">
          <div className="space-y-6 md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:items-start md:gap-8 md:space-y-0">
            <div className="min-w-0 space-y-6">
              <Section title="Marcação">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <DetailItem
                    icon={<CalendarDays className="size-3.5" />}
                    label="Data"
                  >
                    {dateLabel}
                  </DetailItem>
                  <DetailItem
                    icon={<Clock3 className="size-3.5" />}
                    label="Hora"
                  >
                    {timeLabel}
                  </DetailItem>
                  <DetailItem
                    icon={<UserRound className="size-3.5" />}
                    label="Profissional"
                  >
                    {professionalName}
                  </DetailItem>
                  <DetailItem
                    icon={<Clock3 className="size-3.5" />}
                    label="Serviço"
                  >
                    {serviceName}
                  </DetailItem>
                  {appointment.locations?.name ? (
                    <DetailItem
                      icon={<MapPin className="size-3.5" />}
                      label={isEnglish ? 'Location' : 'Localização'}
                    >
                      <span>{appointment.locations.name}</span>
                      {appointment.locations.address ? (
                        <span className="mt-1 block text-[11px] text-zinc-500">
                          {appointment.locations.address}
                        </span>
                      ) : null}
                    </DetailItem>
                  ) : null}
                </div>
              </Section>
              {canConfirmBooking ? (
                <Section
                  title={
                    isMbwayPrepaymentReview
                      ? isEnglish
                        ? 'MB WAY prepayment review'
                        : 'Validar pré-pagamento MB WAY'
                      : isEnglish
                        ? 'Confirm booking'
                        : 'Confirmar agendamento'
                  }
                >
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 ${isMbwayPrepaymentReview ? 'border-amber-400/20 bg-amber-400/[0.035]' : 'border-sky-400/15 bg-sky-400/[0.035]'}`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-100">
                          {isMbwayPrepaymentReview
                            ? isEnglish
                              ? 'Confirm the MB WAY payment request'
                              : 'Confirmar o pedido de pré-pagamento MB WAY'
                            : isEnglish
                              ? 'This booking is waiting for confirmation'
                              : 'Esta marcação está à espera de confirmação'}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-zinc-400">
                          {isMbwayPrepaymentReview
                            ? isEnglish
                              ? 'Only confirm after checking that the amount has arrived in the barbershop’s MB WAY account.'
                              : 'Só confirma depois de verificares que o valor entrou na conta MB WAY da barbearia.'
                            : isEnglish
                              ? 'Confirm the booking to move it to the confirmed schedule and send the customer a confirmation email, when an email is available.'
                              : 'Confirma a marcação para a passar para a agenda confirmada e enviar um email ao cliente, caso tenha email associado.'}
                        </p>
                      </div>
                      <AlertDialog
                        open={isBookingConfirmationOpen}
                        onOpenChange={setIsBookingConfirmationOpen}
                      >
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            disabled={isConfirmingBooking}
                            className={`min-h-11 shrink-0 ${isMbwayPrepaymentReview ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300' : 'bg-sky-500 text-zinc-950 hover:bg-sky-400'}`}
                          >
                            {isConfirmingBooking ? (
                              <Loader2
                                className="mr-2 size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Check
                                className="mr-2 size-4"
                                aria-hidden="true"
                              />
                            )}
                            {isMbwayPrepaymentReview
                              ? isEnglish
                                ? 'Confirm MB WAY prepayment'
                                : 'Confirmar pré-pagamento MB WAY'
                              : isEnglish
                                ? 'Confirm booking'
                                : 'Confirmar agendamento'}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="w-[92vw] max-w-[440px] rounded-xl border-white/10 bg-[#101010]">
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              {isMbwayPrepaymentReview
                                ? isEnglish
                                  ? 'Confirm receipt of the MB WAY prepayment?'
                                  : 'Confirmar a receção do pré-pagamento MB WAY?'
                                : isEnglish
                                  ? 'Confirm this booking?'
                                  : 'Confirmar este agendamento?'}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-sm leading-6 text-zinc-400">
                              {isMbwayPrepaymentReview
                                ? isEnglish
                                  ? `Only continue after verifying that ${Number(appointment.payment_amount ?? 0).toFixed(2)} € has been received in the barbershop’s MB WAY account. The payment and booking will both be marked as confirmed.`
                                  : `Continua apenas depois de confirmares que recebeste ${Number(appointment.payment_amount ?? 0).toFixed(2)} € na conta MB WAY da barbearia. O pagamento e a marcação ficarão confirmados.`
                                : isEnglish
                                  ? 'The booking will move to the confirmed schedule. A confirmation email will be sent if the customer has an email address.'
                                  : 'A marcação passará para a agenda confirmada. Será enviado um email de confirmação se o cliente tiver um endereço associado.'}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter className="flex-row justify-end gap-2">
                            <AlertDialogCancel
                              disabled={isConfirmingBooking}
                              className="m-0 min-h-[44px] flex-1 border-white/10 bg-transparent text-white"
                            >
                              {' '}
                              {isEnglish ? 'Cancel' : 'Voltar'}
                            </AlertDialogCancel>
                            <AlertDialogAction
                              disabled={isConfirmingBooking}
                              onClick={(event) => {
                                event.preventDefault();
                                void handleBookingConfirmation();
                              }}
                              className="m-0 min-h-[44px] flex-1 bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                            >
                              {isConfirmingBooking
                                ? isEnglish
                                  ? 'Confirming…'
                                  : 'A confirmar…'
                                : isEnglish
                                  ? 'Confirm'
                                  : 'Confirmar'}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </Section>
              ) : null}
              {appointment.status === 'scheduled' ? (
                <Section
                  title={
                    isEnglish ? 'Complete appointment' : 'Concluir marcação'
                  }
                >
                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-100">
                          {isEnglish
                            ? 'Has the service been completed?'
                            : 'O atendimento já foi realizado?'}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-zinc-400">
                          {isEnglish
                            ? 'Mark it as completed, record the payment method and any extra products.'
                            : 'Marca o atendimento como concluído e regista o método de pagamento e eventuais produtos adicionais.'}
                        </p>
                      </div>
                      <Button
                        type="button"
                        onClick={() => setIsCompletionOpen(true)}
                        className="min-h-11 shrink-0 bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                      >
                        <Check className="mr-2 size-4" aria-hidden="true" />
                        {isEnglish ? 'Complete booking' : 'Concluir marcação'}
                      </Button>
                    </div>
                  </div>
                </Section>
              ) : null}
              {canEditSchedule ? (
                <Section
                  title={
                    appointment.status === 'completed'
                      ? isEnglish
                        ? 'Correct appointment'
                        : 'Corrigir atendimento'
                      : isEnglish
                        ? 'Change booking'
                        : 'Alterar marcação'
                  }
                >
                  <div className="relative min-w-0 w-full overflow-hidden rounded-[1.4rem] border border-white/10 bg-[#191919]">
                    
                    {!isEditingSchedule ? (
                      <div className="relative flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200/20 bg-emerald-300/10 text-emerald-200">
                            <CalendarClock
                              className="size-[18px]"
                              aria-hidden="true"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold tracking-[-0.01em] text-zinc-50">
                              {appointment.status === 'completed'
                                ? isEnglish
                                  ? 'Need to correct this appointment?'
                                  : 'Precisas de corrigir este atendimento?'
                                : isEnglish
                                  ? 'Need to change this booking?'
                                  : 'Precisas de alterar esta marcação?'}
                            </p>
                            <p className="mt-1.5 text-xs leading-5 text-zinc-400">
                              {scheduleStatusHint}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsEditingSchedule(true)}
                          className="min-h-11 w-full shrink-0 border-emerald-200/25 bg-emerald-300/[0.08] text-emerald-100 focus-visible:ring-4 focus-visible:ring-emerald-200/20 sm:w-auto"
                        >
                          <CalendarClock
                            className="mr-2 size-4"
                            aria-hidden="true"
                          />
                          {appointment.status === 'completed'
                            ? isEnglish
                              ? 'Correct appointment'
                              : 'Corrigir atendimento'
                            : isEnglish
                              ? 'Edit booking details'
                              : 'Editar dados da marcação'}
                        </Button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleScheduleSubmit}
                        className="relative min-w-0 w-full space-y-5 p-4 sm:p-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200/25 bg-emerald-300/12 text-emerald-100">
                            <CalendarClock
                              className="size-[18px]"
                              aria-hidden="true"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold tracking-[-0.02em] text-zinc-50">
                                {appointment.status === 'completed'
                                  ? isEnglish
                                    ? 'Correct appointment details'
                                    : 'Corrigir dados da marcação'
                                  : isEnglish
                                    ? 'Edit booking details'
                                    : 'Editar dados da marcação'}
                              </h3>
                              <span className="inline-flex min-h-6 items-center rounded-full border border-emerald-200/25 bg-emerald-300/10 px-2.5 text-[10px] font-semibold tracking-wide text-emerald-100">
                                {isEnglish ? 'EDITING' : 'EM EDIÇÃO'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-zinc-400">
                              {appointment.status === 'completed'
                                ? isEnglish
                                  ? 'Correct the actual service, barber, date and time. The completed status remains unchanged.'
                                  : 'Corrige o serviço, barbeiro, data e hora reais. O estado de concluído mantém-se.'
                                : isEnglish
                                  ? 'Update the service, barber or schedule. Availability and duration are checked before saving.'
                                  : 'Atualiza o serviço, barbeiro ou horário. A disponibilidade e a duração são validadas antes de guardar.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#202020] px-3.5 py-3">
                          <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-emerald-300" />
                          <p className="min-w-0 text-xs leading-5 text-zinc-300">
                            {appointment.status === 'completed'
                              ? isEnglish
                                ? 'Historical corrections do not send reschedule notifications to the customer.'
                                : 'As correções históricas não enviam notificações de reagendamento ao cliente.'
                              : scheduleStatusHint}
                          </p>
                        </div>

                        {appointment.status !== 'completed' &&
                        locations.length > 1 ? (
                          <div className="min-w-0 space-y-2 rounded-2xl border border-white/[0.07] bg-[#202020] p-3.5">
                            <label
                              htmlFor={`reschedule-location-${appointment.id}`}
                              className="block text-xs font-semibold text-zinc-300"
                            >
                              {isEnglish
                                ? 'Destination location'
                                : 'Localização de destino'}
                            </label>
                            <select
                              id={`reschedule-location-${appointment.id}`}
                              value={editLocationId}
                              onChange={(event) => {
                                const nextLocationId = event.target.value;
                                const currentZone =
                                  locations.find(
                                    (location) =>
                                      location.id === editLocationId,
                                  )?.timezone ||
                                  appointment.locations?.timezone ||
                                  'Europe/Lisbon';
                                const nextZone =
                                  locations.find(
                                    (location) =>
                                      location.id === nextLocationId,
                                  )?.timezone || 'Europe/Lisbon';
                                const currentInstant = toZonedDateTimeUtc(
                                  editDate,
                                  editTime,
                                  currentZone,
                                );
                                if (currentInstant) {
                                  const converted = getTimeZoneInputValues(
                                    currentInstant,
                                    nextZone,
                                  );
                                  setEditDate(converted.date);
                                  setEditTime(converted.time);
                                }
                                setEditLocationId(nextLocationId);
                              }}
                              className="min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3.5 text-sm text-zinc-100 outline-none transition-colors hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                            >
                              {locations
                                .filter(
                                  (location) =>
                                    location.active !== false ||
                                    location.id === appointment.location_id,
                                )
                                .map((location) => (
                                  <option key={location.id} value={location.id}>
                                    {location.name}
                                    {location.address
                                      ? ` · ${location.address}`
                                      : ''}
                                  </option>
                                ))}
                            </select>
                            <p className="text-[11px] leading-4 text-zinc-500">
                              {isEnglish
                                ? 'Date and time use the destination location time zone.'
                                : 'A data e a hora usam o fuso horário da localização de destino.'}
                            </p>
                          </div>
                        ) : null}

                        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="min-w-0 space-y-2">
                            <label
                              htmlFor={`reschedule-service-${appointment.id}`}
                              className="block text-xs font-semibold text-zinc-300"
                            >
                              {isEnglish ? 'Service' : 'Serviço'}
                            </label>
                            <select
                              id={`reschedule-service-${appointment.id}`}
                              value={editServiceId}
                              onChange={(event) =>
                                setEditServiceId(event.target.value)
                              }
                              className="min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3.5 text-sm text-zinc-100 outline-none transition-colors hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                            >
                              {appointment.service_id &&
                              !services.some(
                                (service) =>
                                  service.id === appointment.service_id,
                              ) ? (
                                <option value={appointment.service_id} disabled>
                                  {isEnglish
                                    ? 'Current service unavailable'
                                    : 'Serviço atual indisponível'}
                                </option>
                              ) : null}
                              {services
                                .filter(
                                  (service) =>
                                    service.is_active !== false ||
                                    service.id === appointment.service_id,
                                )
                                .map((service) => (
                                  <option
                                    key={service.id}
                                    value={service.id}
                                    disabled={
                                      service.is_active === false &&
                                      service.id !== appointment.service_id
                                    }
                                  >
                                    {service.name} ·{' '}
                                    {Number(
                                      service.id === appointment.service_id
                                        ? (appointment.service_price ??
                                            service.price ??
                                            0)
                                        : (service.price ?? 0),
                                    ).toFixed(2)}{' '}
                                    € ·{' '}
                                    {Number(
                                      service.id === appointment.service_id
                                        ? (appointment.duration_minutes ??
                                            service.duration ??
                                            30)
                                        : (service.duration ?? 30),
                                    )}{' '}
                                    min
                                    {service.is_active === false
                                      ? isEnglish
                                        ? ' (inactive)'
                                        : ' (inativo)'
                                      : ''}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div className="min-w-0 space-y-2">
                            <label
                              htmlFor={`reschedule-professional-${appointment.id}`}
                              className="block text-xs font-semibold text-zinc-300"
                            >
                              {appointment.status === 'completed'
                                ? isEnglish
                                  ? 'Barber who performed the cut'
                                  : 'Barbeiro que realizou o corte'
                                : isEnglish
                                  ? 'Barber'
                                  : 'Barbeiro'}
                            </label>
                            <select
                              id={`reschedule-professional-${appointment.id}`}
                              value={editProfessionalId}
                              onChange={(event) =>
                                setEditProfessionalId(event.target.value)
                              }
                              className="min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3.5 text-sm text-zinc-100 outline-none transition-colors hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                            >
                              <option value="">
                                {isEnglish
                                  ? 'No preference'
                                  : 'Sem preferência'}
                              </option>
                              {appointment.professional_id &&
                              !professionals.some(
                                (professional) =>
                                  professional.id ===
                                  appointment.professional_id,
                              ) ? (
                                <option
                                  value={appointment.professional_id}
                                  disabled
                                >
                                  {isEnglish
                                    ? 'Current barber unavailable'
                                    : 'Barbeiro atual indisponível'}
                                </option>
                              ) : null}
                              {professionals
                                .filter(
                                  (professional) =>
                                    professional.active !== false ||
                                    professional.id ===
                                      appointment.professional_id,
                                )
                                .map((professional) => (
                                  <option
                                    key={professional.id}
                                    value={professional.id}
                                    disabled={
                                      professional.active === false &&
                                      professional.id !==
                                        appointment.professional_id
                                    }
                                  >
                                    {professional.name}
                                    {professional.active === false
                                      ? isEnglish
                                        ? ' (inactive)'
                                        : ' (inativo)'
                                      : ''}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </div>

                        <div className="min-w-0 rounded-2xl border border-white/[0.07] bg-[#202020] p-3.5 sm:p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-zinc-200">
                              {isEnglish ? 'Schedule' : 'Horário'}
                            </p>
                            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                              {isEnglish ? 'Local time' : 'Hora local'}
                            </span>
                          </div>
                          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="min-w-0 space-y-2">
                              <label
                                htmlFor={`reschedule-date-${appointment.id}`}
                                className="block text-xs font-semibold text-zinc-300"
                              >
                                {appointment.status === 'completed'
                                  ? isEnglish
                                    ? 'Actual date'
                                    : 'Data real'
                                  : isEnglish
                                    ? 'New date'
                                    : 'Nova data'}
                              </label>
                              <input
                                id={`reschedule-date-${appointment.id}`}
                                type="date"
                                required
                                min={
                                  appointment.status === 'completed'
                                    ? undefined
                                    : today
                                }
                                value={editDate}
                                onChange={(event) =>
                                  setEditDate(event.target.value)
                                }
                                className="silentra-datetime-input min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3 text-sm text-zinc-100 outline-none transition-colors hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                              />
                            </div>
                            <div className="min-w-0 space-y-2">
                              <label
                                htmlFor={`reschedule-time-${appointment.id}`}
                                className="block text-xs font-semibold text-zinc-300"
                              >
                                {appointment.status === 'completed'
                                  ? isEnglish
                                    ? 'Actual time'
                                    : 'Hora real'
                                  : isEnglish
                                    ? 'New time'
                                    : 'Nova hora'}
                              </label>
                              <input
                                id={`reschedule-time-${appointment.id}`}
                                type="time"
                                required
                                step={300}
                                value={editTime}
                                onChange={(event) =>
                                  setEditTime(event.target.value)
                                }
                                className="silentra-datetime-input min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3 text-sm text-zinc-100 outline-none transition-colors hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        {appointment.status !== 'completed' ? (
                          <div className="min-w-0 space-y-2">
                            <label
                              htmlFor={`reschedule-reason-${appointment.id}`}
                              className="block text-xs font-semibold text-zinc-300"
                            >
                              {isEnglish
                                ? 'Reason for change'
                                : 'Motivo da alteração'}
                              {requiresLocationChangeReason
                                ? ' *'
                                : isEnglish
                                  ? ' (optional)'
                                  : ' (opcional)'}
                            </label>
                            <input
                              id={`reschedule-reason-${appointment.id}`}
                              required={requiresLocationChangeReason}
                              minLength={
                                requiresLocationChangeReason ? 3 : undefined
                              }
                              maxLength={500}
                              value={editReason}
                              onChange={(event) =>
                                setEditReason(event.target.value)
                              }
                              placeholder={
                                requiresLocationChangeReason
                                  ? isEnglish
                                    ? 'Explain why this booking is moving location'
                                    : 'Indica o motivo da transferência'
                                  : isEnglish
                                    ? 'Optional note about this change'
                                    : 'Nota opcional sobre a alteração'
                              }
                              className="min-h-12 w-full min-w-0 max-w-full rounded-xl border border-white/10 bg-[#101815] px-3.5 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 hover:border-white/20 focus:border-emerald-200/70 focus:bg-emerald-300/[0.06] focus:ring-4 focus:ring-emerald-300/10 focus-visible:outline-none"
                            />
                          </div>
                        ) : null}

                        <div className="flex min-w-0 flex-col-reverse gap-2 border-t border-white/[0.07] pt-4 sm:flex-row sm:justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isSavingSchedule}
                            onClick={() => {
                              setEditDate(originalDate);
                              setEditTime(originalTime);
                              setEditServiceId(appointment.service_id ?? '');
                              setEditProfessionalId(
                                appointment.professional_id ?? '',
                              );
                              setEditLocationId(appointment.location_id ?? '');
                              setEditReason('');
                              setIsEditingSchedule(false);
                            }}
                            className="min-h-11 w-full border-white/10 bg-[#191919] text-zinc-300 hover:border-white/20 hover:bg-[#292929] hover:text-white active:bg-[#292929] focus-visible:ring-4 focus-visible:ring-white/10 sm:w-auto"
                          >
                            {isEnglish ? 'Cancel' : 'Cancelar'}
                          </Button>
                          <Button
                            type="submit"
                            disabled={
                              isSavingSchedule ||
                              !editDate ||
                              !editTime ||
                              !hasScheduleChanges ||
                              (requiresLocationChangeReason &&
                                editReason.trim().length < 3)
                            }
                            className="min-h-11 w-full border border-[#36E6A0] bg-[#36E6A0] text-[#101010] transition-colors hover:bg-[#48E8AA] disabled:opacity-45 focus-visible:ring-2 focus-visible:ring-emerald-300/40 sm:w-auto"
                          >
                            {isSavingSchedule ? (
                              <Loader2
                                className="mr-2 size-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <CalendarClock
                                className="mr-2 size-4"
                                aria-hidden="true"
                              />
                            )}
                            {isSavingSchedule
                              ? isEnglish
                                ? 'Saving…'
                                : 'A guardar…'
                              : isEnglish
                                ? 'Save changes'
                                : 'Guardar alterações'}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </Section>
              ) : null}
              <Section title="Cliente">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <DetailItem
                    icon={<Phone className="size-3.5" />}
                    label="Telefone"
                  >
                    {phone ? (
                      <span className="inline-flex min-h-11 max-w-full items-center text-zinc-100">
                        {phone}
                      </span>
                    ) : (
                      <span className="text-zinc-500">Não indicado</span>
                    )}
                  </DetailItem>
                  <DetailItem
                    icon={<Mail className="size-3.5" />}
                    label="Email"
                  >
                    {email ? (
                      <span className="inline-flex min-h-11 max-w-full break-all items-center text-zinc-100">
                        {email}
                      </span>
                    ) : (
                      <span className="text-zinc-500">Não indicado</span>
                    )}
                  </DetailItem>
                  <DetailItem
                    icon={<CalendarDays className="size-3.5" />}
                    label="Nascimento"
                  >
                    {birthDate ? (
                      new Date(birthDate).toLocaleDateString('pt-PT')
                    ) : (
                      <span className="text-zinc-500">Não indicado</span>
                    )}
                  </DetailItem>
                  <DetailItem
                    icon={<UserRound className="size-3.5" />}
                    label="Cliente registado"
                  >
                    {appointment.client_id ? 'Sim' : 'Não'}
                  </DetailItem>
                </div>
                {canResendBookingEmail ? (
                  <div className="mt-3 flex flex-col gap-2 rounded-xl border border-white/8 bg-[#202020] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-5 text-zinc-400">
                      {isEnglish
                        ? 'Need to send the booking details again? This will not change the appointment.'
                        : 'Precisas de voltar a enviar os detalhes? Esta ação não altera a marcação.'}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => void handleResendBookingEmail()}
                      disabled={isResendingBookingEmail}
                    >
                      {isResendingBookingEmail ? (
                        <Loader2
                          className="mr-2 size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Mail className="mr-2 size-3.5" aria-hidden="true" />
                      )}
                      {isEnglish ? 'Resend booking email' : 'Reenviar email'}
                    </Button>
                  </div>
                ) : null}
              </Section>
              {canCancel ? (
                <Section
                  title={isEnglish ? 'Cancel booking' : 'Cancelar marcação'}
                >
                  <div className="rounded-2xl border border-rose-400/15 bg-rose-400/[0.035] p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-100">
                          {isEnglish
                            ? 'Need to cancel this booking?'
                            : 'Precisas de cancelar esta marcação?'}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-zinc-400">
                          {appointment.payment_status === 'awaiting_review'
                            ? isEnglish
                              ? 'The MB WAY prepayment will be rejected and the customer will be notified by email.'
                              : 'O pré-pagamento MB WAY será rejeitado e o cliente será notificado por email.'
                            : isEnglish
                              ? 'The booking will be cancelled and the customer will be notified by email.'
                              : 'A marcação será cancelada e o cliente será notificado por email.'}
                        </p>
                      </div>
                      <AlertDialog
                        open={isCancelConfirmationOpen}
                        onOpenChange={(nextOpen) => {
                          if (!isCancelling) {
                            setIsCancelConfirmationOpen(nextOpen);
                          }
                        }}
                      >
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11 shrink-0 border border-rose-400/20 bg-rose-400/[0.08] text-rose-200 hover:bg-rose-400/[0.14]"
                          >
                            <CalendarX2
                              className="mr-2 size-4"
                              aria-hidden="true"
                            />
                            {isEnglish ? 'Cancel booking' : 'Cancelar marcação'}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md border-white/10 bg-[#101010] text-white">
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              {appointment.payment_status === 'awaiting_review'
                                ? isEnglish
                                  ? 'Reject the prepayment and cancel?'
                                  : 'Rejeitar o pré-pagamento e cancelar?'
                                : isEnglish
                                  ? 'Cancel this booking?'
                                  : 'Cancelar esta marcação?'}
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-sm leading-6 text-zinc-400">
                              {appointment.payment_status === 'awaiting_review'
                                ? isEnglish
                                  ? 'This action rejects the MB WAY prepayment, cancels the booking and sends a cancellation email to the customer.'
                                  : 'Esta ação rejeita o pré-pagamento MB WAY, cancela a marcação e envia um email de cancelamento ao cliente.'
                                : isEnglish
                                  ? 'This action cannot be undone. The booking will be cancelled and the customer will receive an email.'
                                  : 'Esta ação não pode ser anulada. A marcação será cancelada e o cliente receberá um email.'}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter className="flex-col-reverse sm:flex-row">
                            <AlertDialogCancel
                              disabled={isCancelling}
                              className="min-h-11 border-white/10 bg-transparent text-zinc-200 hover:bg-[#292929]"
                            >
                              {isEnglish ? 'Keep booking' : 'Manter marcação'}
                            </AlertDialogCancel>
                            <AlertDialogAction
                              disabled={isCancelling}
                              onClick={(event) => {
                                event.preventDefault();
                                void handleCancellation();
                              }}
                              className="min-h-11 bg-rose-600 text-white hover:bg-rose-500"
                            >
                              {isCancelling ? (
                                <Loader2
                                  className="mr-2 size-4 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CalendarX2
                                  className="mr-2 size-4"
                                  aria-hidden="true"
                                />
                              )}
                              {isCancelling
                                ? isEnglish
                                  ? 'Cancelling…'
                                  : 'A cancelar…'
                                : appointment.payment_status ===
                                    'awaiting_review'
                                  ? isEnglish
                                    ? 'Reject and cancel'
                                    : 'Rejeitar e cancelar'
                                  : isEnglish
                                    ? 'Confirm cancellation'
                                    : 'Confirmar cancelamento'}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                    {canCancelSeries ? (
                      <div className="mt-4 flex flex-col gap-2 border-t border-rose-400/10 pt-4 sm:flex-row">
                        <AlertDialog
                          open={seriesCancelScope !== null}
                          onOpenChange={(nextOpen) => {
                            if (!isCancelling && !nextOpen)
                              setSeriesCancelScope(null);
                          }}
                        >
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isCancelling}
                              className="min-h-11 border-white/10 bg-[#202020] text-zinc-200"
                              onClick={() => setSeriesCancelScope('future')}
                            >
                              {isEnglish
                                ? 'This and following'
                                : 'Esta e as seguintes'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isCancelling}
                              className="min-h-11 border-rose-400/20 bg-rose-400/[0.06] text-rose-200"
                              onClick={() => setSeriesCancelScope('all')}
                            >
                              {isEnglish
                                ? 'Cancel entire series'
                                : 'Cancelar série completa'}
                            </Button>
                          </div>
                          <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md border-white/10 bg-[#101010] text-white">
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                {seriesCancelScope === 'all'
                                  ? isEnglish
                                    ? 'Cancel the entire series?'
                                    : 'Cancelar a série completa?'
                                  : isEnglish
                                    ? 'Cancel this and all following bookings?'
                                    : 'Cancelar esta e todas as seguintes?'}
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-sm leading-6 text-zinc-400">
                                {seriesCancelScope === 'all'
                                  ? isEnglish
                                    ? 'All active bookings in this recurring series, including earlier dates, will be cancelled.'
                                    : 'Todas as marcações ativas desta série, incluindo datas anteriores, serão canceladas.'
                                  : isEnglish
                                    ? 'This booking and every later active booking in this recurring series will be cancelled.'
                                    : 'Esta marcação e todas as marcações futuras ativas desta série serão canceladas.'}{' '}
                                {isEnglish
                                  ? 'No cancellation emails will be sent for series cancellations.'
                                  : 'Não serão enviados emails de cancelamento quando cancelares uma série.'}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="flex-col-reverse sm:flex-row">
                              <AlertDialogCancel
                                disabled={isCancelling}
                                className="min-h-11 border-white/10 bg-transparent"
                              >
                                {isEnglish
                                  ? 'Keep bookings'
                                  : 'Manter marcações'}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                disabled={isCancelling}
                                onClick={(event) => {
                                  event.preventDefault();
                                  void handleSeriesCancellation();
                                }}
                                className="min-h-11 bg-rose-600 text-white hover:bg-rose-500"
                              >
                                {isCancelling ? (
                                  <Loader2 className="mr-2 size-4 animate-spin" />
                                ) : (
                                  <CalendarX2 className="mr-2 size-4" />
                                )}
                                {isEnglish
                                  ? 'Confirm series cancellation'
                                  : 'Confirmar cancelamento da série'}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    ) : null}
                  </div>
                </Section>
              ) : null}
              {appointment.status === 'cancelled' ? (
                <Section
                  title={
                    isEnglish
                      ? 'Cancellation history'
                      : 'Histórico de cancelamento'
                  }
                >
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <DetailItem
                      icon={<Clock3 className="size-3.5" />}
                      label={isEnglish ? 'Cancelled at' : 'Cancelada em'}
                    >
                      {appointment.cancelled_at
                        ? new Date(appointment.cancelled_at).toLocaleString(
                            isEnglish ? 'en-GB' : 'pt-PT',
                            { dateStyle: 'medium', timeStyle: 'short' },
                          )
                        : isEnglish
                          ? 'Date not recorded'
                          : 'Data não registada'}
                    </DetailItem>
                    <DetailItem
                      icon={<UserRound className="size-3.5" />}
                      label={isEnglish ? 'Cancelled by' : 'Cancelada por'}
                    >
                      {appointment.cancellation_actor_name ||
                        (appointment.cancellation_actor === 'customer'
                          ? isEnglish
                            ? 'Customer'
                            : 'Cliente'
                          : appointment.cancellation_actor === 'staff'
                            ? isEnglish
                              ? 'Barbershop team'
                              : 'Equipa da barbearia'
                            : isEnglish
                              ? 'Not recorded'
                              : 'Não registado')}
                    </DetailItem>
                    <div className="sm:col-span-2">
                      <DetailItem
                        icon={<CalendarClock className="size-3.5" />}
                        label={
                          isEnglish
                            ? 'Cancellation reason'
                            : 'Motivo do cancelamento'
                        }
                      >
                        {appointment.cancellation_reason ||
                          (isEnglish
                            ? 'No reason provided.'
                            : 'Não foi indicado um motivo.')}
                      </DetailItem>
                    </div>
                  </div>
                </Section>
              ) : null}
              <Section
                title={
                  isEnglish ? 'Attendance record' : 'Registo de assiduidade'
                }
              >
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <p className="text-sm leading-6 text-zinc-400">
                    {isEnglish
                      ? 'Silentra never marks an absence or late cancellation automatically. A team member must make this classification and provide a reason.'
                      : 'A Silentra nunca regista faltas ou cancelamentos tardios automaticamente. A classificação é sempre feita por um membro da equipa e exige uma justificação.'}
                  </p>
                  {activityLoading || !attendanceLoaded ? (
                    <p className="mt-3 text-xs text-zinc-500">
                      {isEnglish
                        ? 'Loading attendance record…'
                        : 'A carregar registo de assiduidade…'}
                    </p>
                  ) : activityError ? (
                    <p className="mt-3 text-xs text-rose-300">
                      {isEnglish
                        ? 'The current attendance record is unavailable. Retry the activity history before changing it.'
                        : 'O registo atual de assiduidade não está disponível. Volta a carregar o histórico antes de o alterar.'}
                    </p>
                  ) : attendanceRecord ? (
                    <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.045] p-4">
                      <span className="inline-flex rounded-full border border-amber-300/20 bg-amber-300/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                        {attendanceRecord.outcome === 'no_show'
                          ? isEnglish
                            ? 'No-show recorded'
                            : 'Falta registada'
                          : isEnglish
                            ? 'Late cancellation recorded'
                            : 'Cancelamento tardio registado'}
                      </span>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-200">
                        {attendanceRecord.note}
                      </p>
                      <p className="mt-2 text-xs text-zinc-500">
                        {isEnglish ? 'Recorded by' : 'Registado por'}{' '}
                        {attendanceRecord.recordedByName}
                        {' · '}
                        {new Date(attendanceRecord.recordedAt).toLocaleString(
                          isEnglish ? 'en-GB' : 'pt-PT',
                          { dateStyle: 'medium', timeStyle: 'short' },
                        )}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-4 min-h-11 border-white/10 bg-transparent text-zinc-200 hover:bg-[#292929]"
                        onClick={() => {
                          setAttendanceAction('remove');
                          setAttendanceNote('');
                          setAttendanceError(null);
                        }}
                        disabled={attendanceSubmitting}
                      >
                        {isEnglish
                          ? 'Remove classification'
                          : 'Remover classificação'}
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                      {canRecordNoShow ? (
                        <Button
                          type="button"
                          className="min-h-11 bg-amber-300 text-zinc-950 hover:bg-amber-200"
                          onClick={() => {
                            setAttendanceAction('no_show');
                            setAttendanceNote('');
                            setAttendanceError(null);
                          }}
                        >
                          {isEnglish ? 'Record no-show' : 'Registar falta'}
                        </Button>
                      ) : null}
                      {canRecordLateCancellation ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11 border-amber-300/20 bg-amber-300/[0.06] text-amber-100 hover:bg-amber-300/[0.1]"
                          onClick={() => {
                            setAttendanceAction('late_cancelled');
                            setAttendanceNote('');
                            setAttendanceError(null);
                          }}
                        >
                          {isEnglish
                            ? 'Classify as late cancellation'
                            : 'Assinalar cancelamento tardio'}
                        </Button>
                      ) : null}
                      {!canRecordNoShow && !canRecordLateCancellation ? (
                        <p className="text-xs leading-5 text-zinc-500">
                          {appointment.status === 'scheduled' &&
                          !appointmentStartHasPassed
                            ? isEnglish
                              ? 'A no-show can only be recorded after the scheduled start time.'
                              : 'Uma falta só pode ser registada depois da hora prevista para a marcação.'
                            : appointment.status === 'cancelled'
                              ? isEnglish
                                ? 'A late-cancellation classification is available for this cancelled booking.'
                                : 'Podes classificar este cancelamento como tardio quando isso se justificar.'
                              : isEnglish
                                ? 'No attendance classification is available for this booking state.'
                                : 'Não existe uma classificação de assiduidade disponível para este estado da marcação.'}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
                <AlertDialog
                  open={attendanceAction !== null}
                  onOpenChange={(nextOpen) => {
                    if (!attendanceSubmitting && !nextOpen) {
                      setAttendanceAction(null);
                      setAttendanceNote('');
                      setAttendanceError(null);
                    }
                  }}
                >
                  <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md border-white/10 bg-[#101010] text-white">
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {attendanceAction === 'no_show'
                          ? isEnglish
                            ? 'Record this customer as a no-show?'
                            : 'Registar esta marcação como falta?'
                          : attendanceAction === 'late_cancelled'
                            ? isEnglish
                              ? 'Classify this as a late cancellation?'
                              : 'Assinalar este cancelamento como tardio?'
                            : isEnglish
                              ? 'Remove this attendance classification?'
                              : 'Remover esta classificação de assiduidade?'}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="text-sm leading-6 text-zinc-400">
                        {attendanceAction === 'no_show'
                          ? isEnglish
                            ? 'This does not cancel the booking or change its status. It records a manual no-show decision in the activity history.'
                            : 'Isto não cancela a marcação nem altera o seu estado. Regista apenas a decisão manual de falta no histórico.'
                          : attendanceAction === 'late_cancelled'
                            ? isEnglish
                              ? 'The booking is already cancelled. This adds a manual late-cancellation classification and reason.'
                              : 'A marcação já está cancelada. Esta ação acrescenta uma classificação manual de cancelamento tardio e a respetiva justificação.'
                            : isEnglish
                              ? 'The current classification will be removed, but its original entry and this correction will remain in the activity history.'
                              : 'A classificação atual será removida, mas o registo original e esta correção ficam guardados no histórico de atividade.'}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-2">
                      <label
                        htmlFor="attendance-classification-note"
                        className="text-xs font-medium text-zinc-300"
                      >
                        {attendanceAction === 'remove'
                          ? isEnglish
                            ? 'Reason for correction'
                            : 'Justificação da correção'
                          : isEnglish
                            ? 'Reason'
                            : 'Justificação'}
                      </label>
                      <textarea
                        id="attendance-classification-note"
                        rows={3}
                        maxLength={500}
                        value={attendanceNote}
                        onChange={(event) => {
                          setAttendanceNote(event.target.value);
                          setAttendanceError(null);
                        }}
                        placeholder={
                          attendanceAction === 'no_show'
                            ? isEnglish
                              ? 'e.g. Customer did not arrive or contact the shop.'
                              : 'Ex.: O cliente não compareceu nem contactou a barbearia.'
                            : attendanceAction === 'late_cancelled'
                              ? isEnglish
                                ? 'e.g. Customer cancelled too close to the appointment.'
                                : 'Ex.: O cliente cancelou demasiado perto da hora marcada.'
                              : isEnglish
                                ? 'Explain why this classification is being removed.'
                                : 'Explica por que motivo estás a remover esta classificação.'
                        }
                        className="min-h-24 w-full resize-y rounded-xl border border-white/10 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-emerald-400/40 focus:ring-2 focus:ring-emerald-400/10"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {attendanceNote.trim().length}/500
                      </p>
                      {attendanceError ? (
                        <p
                          role="alert"
                          className="text-xs leading-5 text-rose-300"
                        >
                          {attendanceError}
                        </p>
                      ) : null}
                    </div>
                    <AlertDialogFooter className="flex-col-reverse sm:flex-row">
                      <AlertDialogCancel
                        disabled={attendanceSubmitting}
                        className="min-h-11 border-white/10 bg-transparent text-zinc-200 hover:bg-[#292929]"
                      >
                        {isEnglish ? 'Keep as is' : 'Manter como está'}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        disabled={
                          attendanceSubmitting ||
                          attendanceNote.trim().length < 3
                        }
                        onClick={(event) => {
                          event.preventDefault();
                          void handleAttendanceSubmit();
                        }}
                        className="min-h-11 bg-amber-300 text-zinc-950 hover:bg-amber-200"
                      >
                        {attendanceSubmitting ? (
                          <Loader2
                            className="mr-2 size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Check className="mr-2 size-4" aria-hidden="true" />
                        )}
                        {attendanceSubmitting
                          ? isEnglish
                            ? 'Saving…'
                            : 'A guardar…'
                          : isEnglish
                            ? 'Save classification'
                            : 'Guardar classificação'}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </Section>
              <Section
                title={
                  isEnglish ? 'Activity history' : 'Histórico de atividade'
                }
              >
                {activityLoading ? (
                  <div
                    className="space-y-3 rounded-2xl border border-white/8 bg-[#191919] p-4"
                    aria-live="polite"
                  >
                    <div className="h-3 w-2/5 animate-pulse rounded bg-[#292929]" />
                    <div className="h-3 w-3/5 animate-pulse rounded bg-[#292929]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-white/10" />
                  </div>
                ) : activityError ? (
                  <div
                    role="alert"
                    className="flex flex-col gap-3 rounded-2xl border border-rose-400/15 bg-rose-400/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-sm leading-6 text-rose-200">
                      {isEnglish
                        ? 'Activity history could not be loaded.'
                        : 'Não foi possível carregar o histórico de atividade.'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setActivityRetryKey((current) => current + 1)
                      }
                      className="min-h-11 shrink-0 border-rose-300/20 text-rose-100 hover:bg-rose-400/[0.08]"
                    >
                      {isEnglish ? 'Try again' : 'Tentar novamente'}
                    </Button>
                  </div>
                ) : visibleActivityEvents.length === 0 ? (
                  <p className="rounded-2xl border border-white/8 bg-[#191919] p-4 text-sm leading-6 text-zinc-400">
                    {isEnglish
                      ? 'No activity has been recorded for this booking yet.'
                      : 'Ainda não existe atividade registada para esta marcação.'}
                  </p>
                ) : (
                  <ol className="relative space-y-0 rounded-2xl border border-white/8 bg-[#191919] p-4">
                    {visibleActivityEvents.map((event, index) => (
                      <li
                        key={event.id}
                        className="relative flex gap-3 pb-5 last:pb-0"
                      >
                        {index < visibleActivityEvents.length - 1 ? (
                          <span
                            className="absolute left-[7px] top-5 h-[calc(100%-0.25rem)] w-px bg-white/10"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="relative mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                          <span className="size-1.5 rounded-full bg-emerald-300" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                            <p className="text-sm font-medium text-zinc-100">
                              {activityLabel(event.action, isEnglish)}
                            </p>
                            <time className="text-[11px] tabular-nums text-zinc-500">
                              {new Date(event.createdAt).toLocaleString(
                                isEnglish ? 'en-GB' : 'pt-PT',
                                { dateStyle: 'medium', timeStyle: 'short' },
                              )}
                            </time>
                          </div>
                          <p className="mt-1 text-xs text-zinc-400">
                            {isEnglish ? 'By' : 'Por'} {event.actorName}
                          </p>
                          {activityDetail(event, isEnglish) ? (
                            <p className="mt-1 text-xs text-zinc-500">
                              {activityDetail(event, isEnglish)}
                            </p>
                          ) : null}
                          {event.id ===
                            visibleActivityEvents[
                              visibleActivityEvents.length - 1
                            ]?.id &&
                          [
                            'appointment.rescheduled',
                            'appointment.cancelled',
                          ].includes(event.action) &&
                          ((event.actorType === 'staff' &&
                            event.metadata.notificationSent === false &&
                            event.metadata.notificationSkipped !== true) ||
                            (event.actorType === 'customer' &&
                              (event.metadata.barberPushStatus === 'failed' ||
                                event.metadata.barberEmailStatus ===
                                  'failed'))) ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={
                                  retryingActivityId !== null ||
                                  event.metadata.notificationRetryInProgress ===
                                    true ||
                                  event.metadata
                                    .barberNotificationRetryInProgress === true
                                }
                                onClick={() =>
                                  void handleRetryActivityNotification(event)
                                }
                              >
                                {retryingActivityId === event.id ||
                                event.metadata.notificationRetryInProgress ===
                                  true ||
                                event.metadata
                                  .barberNotificationRetryInProgress ===
                                  true ? (
                                  <Loader2
                                    className="mr-2 size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Mail
                                    className="mr-2 size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                {event.metadata
                                  .barberNotificationRetryInProgress === true
                                  ? isEnglish
                                    ? 'Retrying push…'
                                    : 'A repetir push…'
                                  : event.metadata
                                        .notificationRetryInProgress === true
                                    ? isEnglish
                                      ? 'Confirming email…'
                                      : 'A confirmar envio…'
                                    : event.actorType === 'customer'
                                      ? event.metadata.barberEmailStatus ===
                                          'failed' &&
                                        event.metadata.barberPushStatus ===
                                          'failed'
                                        ? isEnglish
                                          ? 'Retry email and push'
                                          : 'Repetir email e push'
                                        : event.metadata.barberEmailStatus ===
                                            'failed'
                                          ? isEnglish
                                            ? 'Retry team email'
                                            : 'Repetir email à equipa'
                                          : isEnglish
                                            ? 'Retry push notification'
                                            : 'Repetir notificação push'
                                      : isEnglish
                                        ? 'Resend email'
                                        : 'Reenviar email'}
                              </Button>
                              {activityRetryErrorId === event.id ? (
                                <span className="text-xs text-rose-300">
                                  {isEnglish
                                    ? 'Retry failed. You can try again.'
                                    : 'O reenvio falhou. Podes tentar novamente.'}
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
              {appointment.customer_note || appointment.users?.style_notes ? (
                <Section title="Notas">
                  <div className="space-y-3">
                    {appointment.customer_note ? (
                      <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.035] p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                          Nota desta marcação
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-100">
                          {appointment.customer_note}
                        </p>
                      </div>
                    ) : null}
                    {appointment.users?.style_notes ? (
                      <div className="rounded-2xl border border-white/8 bg-[#191919] p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                          Preferências / notas do cliente
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                          {appointment.users.style_notes}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </Section>
              ) : null}
            </div>
            <div className="min-w-0 md:sticky md:top-0">
              {appointment.status === 'completed' ? (
                <CompletedAppointmentProducts
                  appointment={appointment}
                  locale={locale}
                  onSaved={onRefreshData}
                />
              ) : null}
              <PaymentSummary
                appointment={appointment}
                servicePrice={servicePrice}
                extra={extra}
                total={total}
                timeZone={appointmentTimeZone}
              />
            </div>
          </div>
        </div>
      </DialogContent>
      <AppointmentCompletionDialog
        appointment={appointment}
        open={isCompletionOpen}
        onOpenChange={setIsCompletionOpen}
        valueProducts={valueProducts}
        setValueProducts={setValueProducts}
        descriptionProducts={descriptionProducts}
        setDescriptionProducts={setDescriptionProducts}
        finalizeBooking={finalizeBooking}
        addCompletedAppointmentClient={addCompletedAppointmentClient}
        addingClientAppointmentId={addingClientAppointmentId}
        locale={locale}
        onCompleted={() => onOpenChange(false)}
      />
    </Dialog>
  );
}
