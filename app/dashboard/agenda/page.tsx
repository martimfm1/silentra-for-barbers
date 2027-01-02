'use client';

import { AnimatedNumber } from '@/components/motion/animated-number';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarOff, Plus, Search, Scissors, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { useLocationFilter } from '@/context/DashboardLocationContext';
import { useBarbershop } from '@/context/BarbershopContext';
import type {
  Appointment,
  BookingFormData,
  BookingRecurrence,
  Client,
  LocationOption,
  Professional,
  Service,
} from '@/types';
import { appointmentService } from '@/app/dashboard/_services/appointments.service';
import { servicesService } from '@/app/dashboard/_services/services.service';
import { professionalService } from '@/app/dashboard/_services/professionals.service';
import { useAppointments } from '@/app/state/_hooks/dashboard/useAppointments';
import { BookingForm } from '@/app/dashboard/_components/cards/BookingFormCard';
import { BlockScheduleForm } from '@/app/dashboard/_components/cards/BlockFormCard';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { AppointmentDetailDialog } from '@/components/dashboard/appointment-detail-dialog';
import { RegisterCompletedAppointmentDialog } from '@/components/dashboard/register-completed-appointment-dialog';
import { AppointmentMobileCard } from '@/components/dashboard/appointment-mobile-card';
import { ManagementAppointmentsTable } from '@/components/dashboard/appointments-table';
import { AgendaLinesSkeleton } from './agenda-view-skeletons';
import { CalendarRelinkNotice } from '@/components/dashboard/calendar-relink-notice';
import { CalendarSyncCard } from '@/components/dashboard/calendar-sync-card';
import { AgendaCalendarView } from './agenda-calendar-view';
import { useAgendaViewPreference } from '@/app/dashboard/settings/agenda-view-settings';
import { WalkInQueuePanel } from '@/components/dashboard/walk-in-queue-panel';

const STATUS_FILTERS = [
  { id: 'all', label: 'agenda.all' },
  { id: 'pending', label: 'agenda.pending' },
  { id: 'scheduled', label: 'agenda.confirmed' },
  { id: 'completed', label: 'agenda.completed' },
  { id: 'cancelled', label: 'agenda.cancelled' },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]['id'];

function getLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addMonthsToDateValue(value: string, months: number) {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const targetMonth = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(day, lastDay));
  return [
    targetMonth.getUTCFullYear(),
    String(targetMonth.getUTCMonth() + 1).padStart(2, '0'),
    String(targetMonth.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function sameLocalDay(value: string, reference: Date) {
  const date = new Date(value);
  return (
    date.getFullYear() === reference.getFullYear() &&
    date.getMonth() === reference.getMonth() &&
    date.getDate() === reference.getDate()
  );
}

function getLisbonAppointmentParts(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute),
  };
}

export default function AgendaPage() {
  const { locale, t } = useLanguage();
  const { view: agendaView } = useAgendaViewPreference();
  const isCalendarView = agendaView === 'calendar';
  const { barbershopId, loading: isLoadingBarbershop } = useBarbershop();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [hasLoadedInitialData, setHasLoadedInitialData] = useState(false);
  const [agendaLoadError, setAgendaLoadError] = useState<string | null>(null);
  const [calendarBlocksRefreshKey, setCalendarBlocksRefreshKey] = useState(0);
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false);
  const [completedAppointmentDialogOpen, setCompletedAppointmentDialogOpen] =
    useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [editingScheduleBlockId, setEditingScheduleBlockId] = useState<
    string | null
  >(null);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [locationFilter, setLocationFilter] = useLocationFilter();
  const locationFilterId = locationFilter || 'all';
  const [todayOnly, setTodayOnly] = useState(false);
  const requestSequenceRef = useRef(0);

  const fetchInitialData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!barbershopId) return;
      const requestId = ++requestSequenceRef.current;
      if (!options?.silent) setLoadingInitial(true);
      try {
        const [appointmentsRes, servicesRes, professionalsRes, clientsRes] =
          await Promise.all([
            appointmentService.getAll(barbershopId),
            servicesService.getAll(barbershopId),
            professionalService.getAll(barbershopId),
            appointmentService.getClients(barbershopId),
          ]);
        if (requestId !== requestSequenceRef.current) return;
        if (appointmentsRes.error) throw appointmentsRes.error;
        if (servicesRes.error) throw servicesRes.error;
        if (professionalsRes.error) throw professionalsRes.error;
        if (clientsRes.error) throw clientsRes.error;
        const nextAppointments = appointmentsRes.data ?? [];
        setAppointments(nextAppointments);
        setSelectedAppointment((current) =>
          current
            ? (nextAppointments.find(
                (appointment) => appointment.id === current.id,
              ) ?? current)
            : current,
        );
        setServices(servicesRes.data ?? []);
        setProfessionals(professionalsRes.data ?? []);
        setClients(clientsRes.data ?? []);
        setHasLoadedInitialData(true);
        setAgendaLoadError(null);
      } catch (error) {
        if (requestId !== requestSequenceRef.current) return;
        console.error('[Agenda Sync Error]:', error);
        setAgendaLoadError(t('agenda.loadingError'));
        if (!options?.silent) toast.error(t('agenda.loadingError'));
      } finally {
        if (requestId === requestSequenceRef.current) setLoadingInitial(false);
      }
    },
    [barbershopId, t],
  );

  useEffect(() => {
    if (isLoadingBarbershop) return;
    if (barbershopId) void fetchInitialData();
  }, [barbershopId, fetchInitialData, isLoadingBarbershop]);

  useEffect(() => {
    if (!hasLoadedInitialData || appointments.length === 0) return;
    const url = new URL(window.location.href);
    const appointmentId = url.searchParams.get('appointmentId');
    if (!appointmentId) return;
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;
    setSelectedAppointment(appointment);
    url.searchParams.delete('appointmentId');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [appointments, hasLoadedInitialData]);

  const {
    loadingAppointments,
    finishingBookingId,
    setFinishingBookingId,
    addingClientAppointmentId,
    valueProducts,
    setValueProducts,
    descriptionProducts,
    setDescriptionProducts,
    setBookingFormData,
    blockFormData,
    setBlockFormData,
    handleCreateBooking,
    confirmBooking,
    resendBookingEmail,
    finalizeBooking,
    addCompletedAppointmentClient,
    handleCreateBlock: createBlockAction,
    handleUpdateBlock: updateBlockAction,
    handleDeleteBlock: deleteBlockAction,
    handleCancelBooking,
  } = useAppointments(barbershopId, fetchInitialData);

  useEffect(() => {
    if (!barbershopId) {
      setLocations([]);
      return;
    }
    let active = true;
    void fetch('/api/enterprise/locations', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!active) return;
        const nextLocations = Array.isArray(payload?.locations)
          ? payload.locations.filter(
              (location: unknown): location is LocationOption =>
                Boolean(
                  location &&
                  typeof location === 'object' &&
                  typeof (location as LocationOption).id === 'string' &&
                  typeof (location as LocationOption).name === 'string',
                ),
            )
          : [];
        setLocations(nextLocations);
      })
      .catch(() => {
        if (active) setLocations([]);
      });
    return () => {
      active = false;
    };
  }, [barbershopId]);

  const [formData, setFormData] = useState<BookingFormData>({
    clientId: undefined as string | undefined,
    name_complete: '',
    num_phone: '',
    email: '',
    service_id: '',
    location_id: '',
    birth_date: '',
  });
  const [selectedProfessionalId, setSelectedProfessionalId] = useState('');
  const [selectedDate, setSelectedDate] = useState(getLocalDateInputValue);
  const [selectedTime, setSelectedTime] = useState('');
  const [bookingRecurrence, setBookingRecurrence] =
    useState<BookingRecurrence>('none');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');

  useEffect(() => {
    if (formData.location_id || locations.length === 0) return;
    const defaultLocation =
      locationFilterId !== 'all'
        ? locations.find((location) => location.id === locationFilterId)
        : (locations.find((location) => location.is_default) ?? locations[0]);
    if (defaultLocation) {
      setFormData((previous) => ({
        ...previous,
        location_id: defaultLocation.id,
      }));
    }
  }, [formData.location_id, locationFilterId, locations]);

  const handleBookingRecurrenceChange = (frequency: BookingRecurrence) => {
    setBookingRecurrence(frequency);
    if (frequency === 'none') {
      setRecurrenceEndDate('');
      return;
    }
    setRecurrenceEndDate((current) =>
      current > selectedDate ? current : addMonthsToDateValue(selectedDate, 6),
    );
  };

  useEffect(() => {
    if (bookingRecurrence === 'none') return;
    if (!recurrenceEndDate || recurrenceEndDate <= selectedDate) {
      setRecurrenceEndDate(addMonthsToDateValue(selectedDate, 6));
    }
  }, [bookingRecurrence, recurrenceEndDate, selectedDate]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('create') === '1') {
      window.dispatchEvent(new Event('silentra:open-create-booking'));
      url.searchParams.delete('create');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, []);

  useEffect(() => {
    const refreshAppointments = () => {
      void fetchInitialData({ silent: true });
    };
    window.addEventListener(
      'silentra:appointments-updated',
      refreshAppointments,
    );
    return () =>
      window.removeEventListener(
        'silentra:appointments-updated',
        refreshAppointments,
      );
  }, [fetchInitialData]);

  useEffect(() => {
    const clientId = new URLSearchParams(window.location.search).get(
      'clientId',
    );
    if (!clientId || clients.length === 0) return;
    const client = clients.find((item) => item.id === clientId);
    if (!client) return;
    setFormData({
      clientId: client.id,
      name_complete: client.name_complete,
      num_phone: client.num_phone ?? '',
      email: client.email ?? '',
      service_id: '',
      location_id:
        locations.find((location) => location.is_default)?.id ??
        (locations.length === 1 ? locations[0].id : ''),
      birth_date: client.birth_date ?? '',
    });
    setBookingDialogOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete('clientId');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, [clients]);

  useEffect(() => {
    setBookingFormData((prev) => {
      const next = {
        ...prev,
        clientId: formData.clientId || '',
        serviceId: formData.service_id,
        locationId: formData.location_id,
        timeZone:
          locations.find((location) => location.id === formData.location_id)
            ?.timezone || 'Europe/Lisbon',
        professionalId: selectedProfessionalId,
        date: selectedDate,
        time: selectedTime,
        manualName: formData.name_complete,
        manualPhone: formData.num_phone,
        manualEmail: formData.email.trim().toLowerCase(),
        birthDate: formData.birth_date ?? '',
      };
      const changed =
        prev.clientId !== next.clientId ||
        prev.serviceId !== next.serviceId ||
        prev.locationId !== next.locationId ||
        prev.timeZone !== next.timeZone ||
        prev.professionalId !== next.professionalId ||
        prev.date !== next.date ||
        prev.time !== next.time ||
        prev.manualName !== next.manualName ||
        prev.manualPhone !== next.manualPhone ||
        prev.manualEmail !== next.manualEmail ||
        prev.birthDate !== next.birthDate;
      return changed ? next : prev;
    });
  }, [
    formData.clientId,
    formData.name_complete,
    formData.num_phone,
    formData.email,
    formData.birth_date,
    formData.service_id,
    formData.location_id,
    selectedProfessionalId,
    selectedDate,
    selectedTime,
    setBookingFormData,
  ]);

  const locationScopedAppointments = useMemo(
    () =>
      appointments.filter(
        (appointment) =>
          locationFilterId === 'all' ||
          !appointment.location_id ||
          appointment.location_id === locationFilterId,
      ),
    [appointments, locationFilterId],
  );

  const now = useMemo(() => new Date(), []);
  const todayAppointments = useMemo(
    () =>
      locationScopedAppointments.filter((appointment) =>
        sameLocalDay(appointment.date_hour, now),
      ),
    [locationScopedAppointments, now],
  );
  const metrics = useMemo(() => {
    const upcomingToday = todayAppointments.filter(
      (appointment) =>
        new Date(appointment.date_hour).getTime() >= Date.now() &&
        appointment.status !== 'cancelled' &&
        appointment.status !== 'completed',
    ).length;
    return {
      today: todayAppointments.length,
      pending: locationScopedAppointments.filter(
        (item) => item.status === 'pending',
      ).length,
      scheduled: locationScopedAppointments.filter(
        (item) => item.status === 'scheduled',
      ).length,
      completed: locationScopedAppointments.filter(
        (item) => item.status === 'completed',
      ).length,
      cancelled: locationScopedAppointments.filter(
        (item) => item.status === 'cancelled',
      ).length,
      upcomingToday,
    };
  }, [locationScopedAppointments, todayAppointments]);

  const orderedAppointments = useMemo(
    () =>
      [...appointments]
        .filter((appointment) => {
          if (
            locationFilterId !== 'all' &&
            appointment.location_id &&
            appointment.location_id !== locationFilterId
          )
            return false;
          if (todayOnly && !sameLocalDay(appointment.date_hour, now))
            return false;
          if (statusFilter !== 'all' && appointment.status !== statusFilter)
            return false;
          const term = search
            .trim()
            .toLocaleLowerCase(locale === 'en' ? 'en-GB' : 'pt-PT');
          if (!term) return true;
          const values = [
            appointment.manual_name,
            appointment.manual_phone,
            appointment.manual_email,
            appointment.users?.name_complete,
            appointment.users?.num_phone,
            appointment.users?.email,
            appointment.appointment_service_items
              ?.map((item) => item.service_name)
              .join(' + ') || appointment.services?.name,
            appointment.professionals?.name,
            appointment.locations?.name,
            appointment.locations?.address,
          ];
          return values.some((value) => value?.toLowerCase().includes(term));
        })
        .sort(
          (a, b) =>
            new Date(a.date_hour).getTime() - new Date(b.date_hour).getTime(),
        ),
    [
      appointments,
      locale,
      locationFilterId,
      now,
      search,
      statusFilter,
      todayOnly,
    ],
  );

  const handleRescheduleAppointment = useCallback(
    async (
      appointmentId: string,
      date: string,
      time: string,
      serviceId: string,
      professionalId: string,
      locationId: string,
      reason: string,
    ) => {
      try {
        const response = await fetch(
          `/api/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
          {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              date,
              time,
              serviceId,
              professionalId,
              locationId: locationId || null,
              reason,
            }),
          },
        );
        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
          notificationSent?: boolean;
          notificationSkipped?: boolean;
          corrected?: boolean;
        };
        if (!response.ok || payload.success !== true) {
          throw new Error(
            payload.error ||
              (locale === 'en'
                ? 'Could not change this booking. Try again.'
                : 'Não foi possível alterar esta marcação. Tenta novamente.'),
          );
        }

        await fetchInitialData();
        if (payload.corrected === true) {
          toast.success(
            locale === 'en'
              ? 'Completed appointment details corrected.'
              : 'Dados do atendimento corrigidos.',
          );
          return true;
        }
        setSelectedAppointment(null);
        const newDateLabel = new Intl.DateTimeFormat(
          locale === 'en' ? 'en-GB' : 'pt-PT',
          { dateStyle: 'medium' },
        ).format(new Date(`${date}T12:00:00`));
        if (payload.notificationSent) {
          toast.success(
            t('agenda.bookingRescheduledEmailSent', {
              date: newDateLabel,
              time,
            }),
          );
        } else if (payload.notificationSkipped === true) {
          toast.success(
            t('agenda.bookingRescheduledEmailSkipped', {
              date: newDateLabel,
              time,
            }),
          );
        } else {
          toast.warning(
            t('agenda.bookingRescheduledEmailFailed', {
              date: newDateLabel,
              time,
            }),
          );
        }
        return true;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : locale === 'en'
              ? 'Could not change this booking.'
              : 'Não foi possível alterar esta marcação.',
        );
        return false;
      }
    },
    [fetchInitialData, locale, t],
  );

  const handleCreateBlock = useCallback(
    async (event?: Parameters<typeof createBlockAction>[0]) => {
      const { professional_id, start_date, start_time, end_time } =
        blockFormData;
      const startMinutes =
        Number(start_time.slice(0, 2)) * 60 + Number(start_time.slice(3, 5));
      const endMinutes =
        Number(end_time.slice(0, 2)) * 60 + Number(end_time.slice(3, 5));
      const conflicts = appointments.filter((appointment) => {
        if (!['pending', 'scheduled'].includes(appointment.status))
          return false;
        const parts = getLisbonAppointmentParts(appointment.date_hour);
        if (!parts || parts.date !== start_date) return false;
        if (
          professional_id &&
          appointment.professional_id &&
          appointment.professional_id !== professional_id
        )
          return false;
        const appointmentStart = parts.minutes;
        const appointmentEnd =
          appointmentStart +
          Math.max(1, Number(appointment.duration_minutes ?? 30));
        return appointmentStart < endMinutes && appointmentEnd > startMinutes;
      });

      if (conflicts.length > 0) {
        const conflictSummary = conflicts
          .slice(0, 8)
          .map((appointment) => {
            const parts = getLisbonAppointmentParts(appointment.date_hour);
            const time = parts
              ? `${String(Math.floor(parts.minutes / 60)).padStart(2, '0')}:${String(parts.minutes % 60).padStart(2, '0')}`
              : '';
            const client =
              appointment.manual_name?.trim() ||
              appointment.users?.name_complete?.trim() ||
              (locale === 'en' ? 'Customer' : 'Cliente');
            return `• ${time} · ${client}`;
          })
          .join('\n');
        const moreCount =
          conflicts.length > 8 ? `\n… +${conflicts.length - 8}` : '';
        const confirmed = window.confirm(
          (locale === 'en'
            ? `This block overlaps ${conflicts.length} active booking(s):\n\n`
            : `Este bloco coincide com ${conflicts.length} marcação(ões) ativa(s):\n\n`) +
            conflictSummary +
            moreCount +
            '\n\n' +
            (locale === 'en'
              ? 'Cancel only these affected occurrences and notify customers by email? Other recurring bookings will remain unchanged.'
              : 'Cancelar apenas estas ocorrências e avisar os clientes por email? As restantes marcações recorrentes ficam inalteradas.'),
        );
        if (!confirmed) return false;

        const refreshAgendaAfterCancellationFailure = async () => {
          try {
            await fetchInitialData({ silent: true });
          } catch {
            // Preserve the cancellation error even if the best-effort refresh also fails.
          }
        };

        for (const appointment of conflicts) {
          let response: Response;
          try {
            response = await fetch(
              `/api/appointments/${encodeURIComponent(appointment.id)}/cancel`,
              { method: 'DELETE', credentials: 'same-origin' },
            );
          } catch {
            toast.error(
              locale === 'en'
                ? 'The connection was interrupted while cancelling an affected booking. The block was not created. Refresh the agenda and check which bookings are already cancelled before trying again.'
                : 'A ligação foi interrompida ao cancelar uma das marcações. O bloqueio não foi criado. Atualiza a agenda e confirma quais já foram canceladas antes de voltar a tentar.',
            );
            await refreshAgendaAfterCancellationFailure();
            return false;
          }

          const payload = await response.json().catch(() => ({}));
          if (!response.ok || payload?.success !== true) {
            toast.error(
              locale === 'en'
                ? 'Some bookings could not be cancelled. No schedule block was created; check the agenda before trying again.'
                : 'Não foi possível cancelar todas as marcações. O bloqueio não foi criado; verifica a agenda antes de voltar a tentar.',
            );
            await refreshAgendaAfterCancellationFailure();
            return false;
          }
        }
      }

      const created = await createBlockAction(event);
      if (created) {
        setCalendarBlocksRefreshKey((current) => current + 1);
        if (conflicts.length > 0) {
          toast.success(
            locale === 'en'
              ? `Block created. ${conflicts.length} affected booking(s) cancelled and customers notified where an email was available.`
              : `Bloqueio criado. ${conflicts.length} marcação(ões) afetada(s) cancelada(s); os clientes foram avisados quando tinham email disponível.`,
          );
        }
      }
      return created;
    },
    [appointments, blockFormData, createBlockAction, fetchInitialData, locale],
  );

  const handleOpenCreateBlock = useCallback(() => {
    const defaultLocationId =
      locationFilterId !== 'all'
        ? locationFilterId
        : (locations.find((location) => location.is_default)?.id ??
          locations[0]?.id ??
          '');
    setEditingScheduleBlockId(null);
    setBlockFormData({
      professional_id: '',
      location_id: defaultLocationId,
      start_date: '',
      start_time: '09:00',
      end_time: '18:00',
      reason: '',
    });
    setBlockDialogOpen(true);
  }, [locationFilterId, locations, setBlockFormData]);

  const handleUpdateScheduleBlock = useCallback(
    async (blockId: string) => {
      const updated = await updateBlockAction(blockId);
      if (updated) {
        setCalendarBlocksRefreshKey((current) => current + 1);
      }
      return updated;
    },
    [updateBlockAction],
  );

  const handleDeleteScheduleBlock = useCallback(
    async (blockId: string) => {
      const removed = await deleteBlockAction(blockId);
      if (removed) {
        setCalendarBlocksRefreshKey((current) => current + 1);
      }
      return removed;
    },
    [deleteBlockAction],
  );

  const handleCancelSelectedAppointment = useCallback(
    (appointmentId: string) => handleCancelBooking(appointmentId),
    [handleCancelBooking],
  );

  const handleCancelAppointmentSeries = useCallback(
    async (appointmentId: string, scope: 'future' | 'all') => {
      try {
        const response = await fetch(
          `/api/appointments/${encodeURIComponent(appointmentId)}/cancel-series`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scope }),
          },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.success !== true) {
          throw new Error(
            payload.error || 'Não foi possível cancelar a série.',
          );
        }
        const count = Number(payload.cancelledCount || 0);
        toast.success(t('agenda.bookingSeriesCancelled', { count }));
        await fetchInitialData();
        return true;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Não foi possível cancelar a série.',
        );
        return false;
      }
    },
    [fetchInitialData, locale, t],
  );

  const actionProps = {
    finishingBookingId,
    setFinishingBookingId,
    valueProducts,
    setValueProducts,
    descriptionProducts,
    setDescriptionProducts,
    confirmBooking,
    finalizeBooking,
    addCompletedAppointmentClient,
    addingClientAppointmentId,
    handleCancelBooking,
  };

  return (
    <div className="silentra-page-shell dashboard-page dashboard-agenda-page">
      <div className="relative z-10 mx-auto w-full max-w-[100rem]">
        <header className="mb-10 flex flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="min-w-0">
            <h1 className="silentra-page-title">
              {locale === 'en' ? 'Schedule' : 'Agenda'}
            </h1>
            {!loadingInitial && hasLoadedInitialData && (
              <p className="silentra-page-description">
                {locale === 'en'
                  ? `${metrics.today} ${metrics.today === 1 ? 'booking' : 'bookings'} today, ${metrics.pending} to confirm.`
                  : `${metrics.today} ${metrics.today === 1 ? 'marcação' : 'marcações'} hoje, ${metrics.pending} por confirmar.`}
              </p>
            )}
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Button
              variant="outline"
              onClick={() =>
                window.dispatchEvent(new Event('silentra:open-create-booking'))
              }
              className="w-full sm:w-auto"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('agenda.newBooking')}
            </Button>
            <Button
              variant="outline"
              onClick={() => setCompletedAppointmentDialogOpen(true)}
              className="w-full sm:w-auto"
            >
              <Scissors className="size-4" aria-hidden="true" />
              {locale === 'en' ? 'Register completed' : 'Registar corte'}
            </Button>
            <Button
              variant="outline"
              onClick={handleOpenCreateBlock}
              className="w-full sm:w-auto"
            >
              <CalendarOff className="size-4" aria-hidden="true" />
              {t('agenda.blockTime')}
            </Button>
          </div>
        </header>

        {agendaLoadError ? (
          <section
            role="alert"
            className="mx-4 mb-6 flex flex-col gap-3 rounded-2xl border border-rose-400/20 sm:mx-6 lg:mx-8 bg-rose-400/[0.045] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-rose-100">
                {agendaLoadError}
              </p>
              {hasLoadedInitialData ? (
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {locale === 'en'
                    ? 'Previously loaded data is still visible. Retry to refresh the latest changes.'
                    : 'Os dados carregados anteriormente continuam visíveis. Tenta novamente para atualizar a agenda.'}
                </p>
              ) : (
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {locale === 'en'
                    ? 'The agenda has not been loaded yet. Retry to avoid treating this error as an empty schedule.'
                    : 'A agenda ainda não foi carregada. Tenta novamente para não confundir este erro com uma agenda vazia.'}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={loadingInitial}
              onClick={() => void fetchInitialData()}
              className="min-h-11 w-full shrink-0 border-rose-300/20 text-rose-100 hover:bg-rose-400/[0.08] sm:w-auto"
            >
              {loadingInitial
                ? locale === 'en'
                  ? 'Retrying…'
                  : 'A tentar novamente…'
                : locale === 'en'
                  ? 'Try again'
                  : 'Tentar novamente'}
            </Button>
          </section>
        ) : null}

        <CalendarRelinkNotice />

        {!isCalendarView ? <CalendarSyncCard /> : null}

        {isCalendarView && (loadingInitial || hasLoadedInitialData) ? (
          <section aria-label={locale === 'en' ? 'Calendar' : 'Calendário'}>
            <AgendaCalendarView
              appointments={locationScopedAppointments}
              locationFilterId={locationFilterId}
              locationTimeZone={
                locations.find((location) => location.id === locationFilterId)
                  ?.timezone || 'Europe/Lisbon'
              }
              locationConfig={
                locations.find(
                  (location) => location.id === locationFilterId,
                ) ?? undefined
              }
              appointmentsLoading={loadingInitial}
              blocksRefreshKey={calendarBlocksRefreshKey}
              professionals={
                locationFilterId === 'all'
                  ? professionals
                  : professionals.filter(
                      (professional) =>
                        locations
                          .find((location) => location.id === locationFilterId)
                          ?.professional_ids?.includes(professional.id) ===
                        true,
                    )
              }
              onAppointmentClick={setSelectedAppointment}
              onEditBlock={(block) => {
                setEditingScheduleBlockId(block.id);
                setBlockFormData({
                  professional_id: block.professional_id ?? '',
                  location_id: block.location_id ?? '',
                  start_date: block.date ?? '',
                  start_time: block.start_time?.slice(0, 5) ?? '00:00',
                  end_time: block.end_time?.slice(0, 5) ?? '23:59',
                  reason: block.reason ?? '',
                });
                setBlockDialogOpen(true);
              }}
              onDeleteBlock={handleDeleteScheduleBlock}
              calendarSyncSlot={<CalendarSyncCard compact />}
            />
          </section>
        ) : null}

        <div className={isCalendarView ? 'hidden' : 'px-4 sm:px-6 lg:px-8'}>
          {loadingInitial ? (
            <div className="mt-5">
              <AgendaLinesSkeleton />
            </div>
          ) : hasLoadedInitialData ? (
            <>
              <dl
                className="silentra-stats"
                aria-label={
                  locale === 'en' ? 'Booking overview' : 'Resumo das marcações'
                }
              >
                {(
                  [
                    [locale === 'en' ? 'Today' : 'Hoje', metrics.today],
                    [t('agenda.upcomingToday'), metrics.upcomingToday],
                    [
                      locale === 'en' ? 'To confirm' : 'Por confirmar',
                      metrics.pending,
                    ],
                    [
                      locale === 'en' ? 'Completed' : 'Concluídas',
                      metrics.completed,
                    ],
                    [
                      locale === 'en' ? 'Cancelled' : 'Canceladas',
                      metrics.cancelled,
                    ],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="silentra-stat">
                    <dt className="silentra-stat-label">{label}</dt>
                    <dd className="silentra-stat-value">
                      <AnimatedNumber value={value} />
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center">
                {locations.length > 1 ? (
                  <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-zinc-400 lg:w-56">
                    {locale === 'en' ? 'Location' : 'Localização'}
                    <select
                      value={locationFilterId}
                      onChange={(event) =>
                        setLocationFilter(
                          event.target.value === 'all'
                            ? ''
                            : event.target.value,
                        )
                      }
                      className="min-h-11 w-full rounded-md border border-white/10 bg-[#101010] px-3 text-xs font-medium text-zinc-100 outline-none transition focus:border-emerald-300/50"
                      aria-label={
                        locale === 'en'
                          ? 'Filter bookings by location'
                          : 'Filtrar marcações por localização'
                      }
                    >
                      <option value="all">
                        {locale === 'en'
                          ? 'All locations'
                          : 'Todas as localizações'}
                      </option>
                      {locations
                        .filter((location) => location.active !== false)
                        .map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : null}
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t('agenda.searchPlaceholder')}
                    className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] pl-9 text-sm text-zinc-100 outline-none focus:border-emerald-400/30"
                    aria-label={
                      locale === 'en'
                        ? 'Search bookings'
                        : 'Pesquisar marcações'
                    }
                  />
                </div>
                <div
                  className="silentra-mask-fade-x flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="tablist"
                  aria-label={t('agenda.filterStatus')}
                >
                  {STATUS_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === filter.id}
                      onClick={() => setStatusFilter(filter.id)}
                      className={`min-h-11 shrink-0 rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${statusFilter === filter.id ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-white/10 bg-[#202020] text-zinc-400 hover:bg-[#202020] hover:text-zinc-300'}`}
                    >
                      <span>{t(filter.label)}</span>
                      <span className="text-xs tabular-nums opacity-75">
                        {filter.id === 'all'
                          ? appointments.length
                          : metrics[filter.id]}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTodayOnly((value) => !value)}
                  aria-pressed={todayOnly}
                  className={`min-h-11 shrink-0 rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${todayOnly ? 'border-white/10 bg-[#202020] text-zinc-200' : 'border-white/10 bg-[#202020] text-zinc-400 hover:bg-[#202020]'}`}
                >
                  {locale === 'en' ? 'Today only' : 'Apenas hoje'}
                </button>
              </div>
              <div className="mt-4 space-y-4">
                <section
                  className="silentra-section-block overflow-hidden"
                  aria-labelledby="agenda-list-title"
                >
                  <div className="flex flex-col gap-3 border-b border-white/[0.075] p-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-5">
                    <div>
                      <h2
                        id="agenda-list-title"
                        className="mt-1 text-xl font-semibold tracking-[-0.03em] text-zinc-50 sm:text-2xl"
                      >
                        {t('agenda.title')}
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-zinc-400">
                        {locale === 'en'
                          ? 'Search, filter and open the booking that needs your attention.'
                          : 'Pesquisa, filtra e abre rapidamente a marcação que precisa da tua atenção.'}
                      </p>
                    </div>
                    <span className="silentra-pill w-fit border border-white/10 bg-[#202020] px-3 py-1.5 text-xs font-medium text-zinc-400">
                      {orderedAppointments.length}{' '}
                      {locale === 'en'
                        ? orderedAppointments.length === 1
                          ? 'result'
                          : 'results'
                        : orderedAppointments.length === 1
                          ? 'resultado'
                          : 'resultados'}
                    </span>
                  </div>
                  {orderedAppointments.length === 0 ? (
                    <div className="silentra-empty m-4 sm:m-6">
                      <h2 className="mt-4 text-base font-semibold text-zinc-100">
                        {search || statusFilter !== 'all' || todayOnly
                          ? t('agenda.noMatches')
                          : t('agenda.emptyTitle')}
                      </h2>
                      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-400">
                        {search || statusFilter !== 'all' || todayOnly
                          ? locale === 'en'
                            ? 'Try clearing your search or choosing another status.'
                            : 'Experimenta limpar a pesquisa ou escolher outro estado.'
                          : t('agenda.emptySubtitle')}
                      </p>
                      {search || statusFilter !== 'all' || todayOnly ? (
                        <Button
                          variant="outline"
                          className="mt-5"
                          onClick={() => {
                            setSearch('');
                            setStatusFilter('all');
                            setTodayOnly(false);
                          }}
                        >
                          {locale === 'en' ? 'Clear filters' : 'Limpar filtros'}
                        </Button>
                      ) : (
                        <Button
                          onClick={() =>
                            window.dispatchEvent(
                              new Event('silentra:open-create-booking'),
                            )
                          }
                          className="mt-5 bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          {t('agenda.createFirst')}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-3 px-3 py-3 sm:grid-cols-2 sm:px-4 xl:hidden">
                        {orderedAppointments.map((appointment) => (
                          <AppointmentMobileCard
                            key={appointment.id}
                            appointment={appointment}
                            locale={locale}
                            onDetails={() =>
                              setSelectedAppointment(appointment)
                            }
                            {...actionProps}
                          />
                        ))}
                      </div>
                      <div className="hidden xl:block">
                        <ManagementAppointmentsTable
                          appointments={orderedAppointments}
                          locale={locale}
                          onDetails={setSelectedAppointment}
                          {...actionProps}
                        />
                      </div>
                    </>
                  )}
                </section>
                {appointments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-zinc-400">
                    <Users className="size-3.5" aria-hidden="true" />
                    {clients.length} {t('agenda.clientsAvailable')} ·{' '}
                    {services.length} {t('agenda.servicesAvailable')} ·{' '}
                    {professionals.length} {t('agenda.barbersAvailable')}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div className="mx-auto mt-14 w-full max-w-[100rem] px-4 pb-10 sm:px-6 lg:px-8">
        <WalkInQueuePanel />
      </div>
      <Dialog open={bookingDialogOpen} onOpenChange={setBookingDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-[#101010] p-0 sm:h-auto sm:max-h-[min(92dvh,900px)] sm:w-[calc(100%-2rem)] sm:max-w-4xl sm:rounded-3xl sm:border sm:border-white/10"
        >
          <DialogTitle className="sr-only">
            {t('bookingForm.title')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('bookingForm.description')}
          </DialogDescription>
          <BookingForm
            clients={clients}
            services={services}
            professionals={professionals}
            locations={locations}
            loading={loadingAppointments}
            formData={formData}
            setFormData={setFormData}
            selectedProfessionalId={selectedProfessionalId}
            setSelectedProfessionalId={setSelectedProfessionalId}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            selectedTime={selectedTime}
            setSelectedTime={setSelectedTime}
            recurrence={bookingRecurrence}
            setRecurrence={handleBookingRecurrenceChange}
            recurrenceEndDate={recurrenceEndDate}
            setRecurrenceEndDate={setRecurrenceEndDate}
            onSubmit={async (event) => {
              const created = await handleCreateBooking(event, {
                frequency: bookingRecurrence,
                endDate: recurrenceEndDate,
              });
              if (!created) return;
              setBookingDialogOpen(false);
              setFormData({
                clientId: undefined,
                name_complete: '',
                num_phone: '',
                email: '',
                service_id: '',
                location_id:
                  locationFilterId !== 'all'
                    ? locationFilterId
                    : (locations.find((location) => location.is_default)?.id ??
                      locations[0]?.id ??
                      ''),
                birth_date: '',
              });
              setSelectedProfessionalId('');
              setSelectedDate(getLocalDateInputValue());
              setSelectedTime('');
              setBookingRecurrence('none');
              setRecurrenceEndDate('');
            }}
          />
        </DialogContent>
      </Dialog>
      <RegisterCompletedAppointmentDialog
        open={completedAppointmentDialogOpen}
        onOpenChange={setCompletedAppointmentDialogOpen}
        clients={clients}
        services={services}
        professionals={professionals}
        locale={locale}
        onCreated={fetchInitialData}
      />
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent className="w-[calc(100%-1rem)] max-h-[calc(100dvh-1rem)] max-w-xl overflow-y-auto border-white/10 bg-[#101010] p-2 sm:w-[calc(100%-2rem)] sm:max-h-[min(92dvh,760px)] sm:p-3">
          <DialogTitle className="sr-only">
            {editingScheduleBlockId
              ? t('agenda.editBlock')
              : t('agenda.blockTime')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {editingScheduleBlockId
              ? t('agenda.editBlockDescription')
              : t('agenda.blockTimeDescription')}
          </DialogDescription>
          <BlockScheduleForm
            professionals={professionals}
            locations={locations
              .filter(
                (location) =>
                  location.active !== false ||
                  location.id === blockFormData.location_id,
              )
              .map(({ id, name }) => ({ id, name }))}
            loading={loadingAppointments}
            editing={Boolean(editingScheduleBlockId)}
            blockFormData={blockFormData}
            setBlockFormData={setBlockFormData}
            onSubmit={async (event) => {
              event.preventDefault();
              const saved = editingScheduleBlockId
                ? await handleUpdateScheduleBlock(editingScheduleBlockId)
                : await handleCreateBlock(event);
              if (saved) {
                setBlockDialogOpen(false);
                setEditingScheduleBlockId(null);
              }
            }}
          />
        </DialogContent>
      </Dialog>
      <AppointmentDetailDialog
        appointment={selectedAppointment}
        open={Boolean(selectedAppointment)}
        confirmBooking={confirmBooking}
        onResendBookingEmail={resendBookingEmail}
        valueProducts={valueProducts}
        setValueProducts={setValueProducts}
        descriptionProducts={descriptionProducts}
        setDescriptionProducts={setDescriptionProducts}
        finalizeBooking={finalizeBooking}
        addCompletedAppointmentClient={addCompletedAppointmentClient}
        addingClientAppointmentId={addingClientAppointmentId}
        locale={locale}
        services={services}
        professionals={professionals}
        locations={locations}
        onReschedule={handleRescheduleAppointment}
        onRefreshData={fetchInitialData}
        onCancel={handleCancelSelectedAppointment}
        onCancelSeries={handleCancelAppointmentSeries}
        onOpenChange={(open) => {
          if (!open) setSelectedAppointment(null);
        }}
      />
    </div>
  );
}
