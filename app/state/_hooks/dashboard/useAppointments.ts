import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { appointmentService } from '@/app/dashboard/_services/appointments.service';
import {
  createScheduleBlock,
  deleteScheduleBlock,
  updateScheduleBlock,
} from '@/app/dashboard/_services/schedule-blocks.service';
import { toZonedDateTimeUtc } from '@/lib/bookings/time-zone';
import { getErrorMessage } from '@/app/dashboard/_lib/error-utils';
import type { BookingRecurrence, BlockFormData } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import { captureProductEvent } from '@/lib/observability/posthog';
import { captureException } from '@/lib/observability/sentry';

const MAX_RECURRING_APPOINTMENTS = 52;
const CUSTOMER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type RecurrenceGenerationError = 'invalid-range' | 'no-repeats' | 'too-many';

function isValidDateValue(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatUtcDate(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function getRecurringOccurrenceDate(
  startDate: string,
  frequency: Exclude<BookingRecurrence, 'none'>,
  occurrence: number,
) {
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7));
  const day = Number(startDate.slice(8, 10));

  if (frequency === 'monthly') {
    const targetMonth = new Date(Date.UTC(year, month - 1 + occurrence, 1));
    const lastDay = new Date(
      Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
    ).getUTCDate();
    targetMonth.setUTCDate(Math.min(day, lastDay));
    return formatUtcDate(targetMonth);
  }

  const intervalDays =
    frequency === 'weekly' ? 7 : frequency === 'biweekly' ? 14 : 21;
  return formatUtcDate(
    new Date(Date.UTC(year, month - 1, day + intervalDays * occurrence)),
  );
}

function generateRecurringBookingDates(
  startDate: string,
  endDate: string,
  frequency: BookingRecurrence,
): { dates: string[]; error: RecurrenceGenerationError | null } {
  if (frequency === 'none') return { dates: [startDate], error: null };
  if (
    !isValidDateValue(startDate) ||
    !isValidDateValue(endDate) ||
    endDate <= startDate
  ) {
    return { dates: [], error: 'invalid-range' };
  }

  const dates = [startDate];
  for (
    let occurrence = 1;
    occurrence <= MAX_RECURRING_APPOINTMENTS;
    occurrence += 1
  ) {
    const nextDate = getRecurringOccurrenceDate(
      startDate,
      frequency,
      occurrence,
    );
    if (nextDate > endDate) break;
    dates.push(nextDate);
    if (dates.length > MAX_RECURRING_APPOINTMENTS) {
      return { dates: [], error: 'too-many' };
    }
  }

  if (dates.length < 2) return { dates: [], error: 'no-repeats' };
  return { dates, error: null };
}

export function useAppointments(
  barbershopId: string | null,
  onRefreshData: () => Promise<void>,
) {
  const { locale, t } = useLanguage();
  const [loadingAppointments, setLoading] = useState(false);
  const [finishingBookingId, setFinishingBookingId] = useState<string | null>(
    null,
  );
  const [addingClientAppointmentId, setAddingClientAppointmentId] = useState<
    string | null
  >(null);
  const [valueProducts, setValueProducts] = useState('');
  const [descriptionProducts, setDescriptionProducts] = useState('');
  const [bookingFormData, setBookingFormData] = useState({
    clientId: '',
    serviceId: '',
    professionalId: '',
    locationId: '',
    timeZone: 'Europe/Lisbon',
    date: '',
    time: '',
    manualName: '',
    manualPhone: '',
    manualEmail: '',
    birthDate: '',
  });
  const [blockFormData, setBlockFormData] = useState<BlockFormData>({
    professional_id: '',
    location_id: '',
    start_date: '',
    start_time: '',
    end_time: '',
    reason: '',
  });

  const addCompletedAppointmentClient = useCallback(
    async (appointmentId: string) => {
      if (!barbershopId) return;
      setAddingClientAppointmentId(appointmentId);
      try {
        const result =
          await appointmentService.addClientFromCompletedAppointment(
            barbershopId,
            appointmentId,
          );
        if (result.error) throw result.error;
        toast.success(
          result.alreadyExists
            ? 'Este cliente já estava na tua lista.'
            : 'Cliente adicionado à lista.',
        );
        await onRefreshData();
      } catch (error) {
        console.error('[Add Client From Appointment Error]:', error);
        toast.error(getErrorMessage(error));
      } finally {
        setAddingClientAppointmentId(null);
      }
    },
    [barbershopId, onRefreshData],
  );

  const handleCreateBooking = useCallback(
    async (
      e?: React.SyntheticEvent,
      recurrenceOptions: {
        frequency?: BookingRecurrence;
        endDate?: string;
      } = {},
    ) => {
      if (e && 'preventDefault' in e) e.preventDefault();
      if (!barbershopId) return false;
      setLoading(true);
      try {
        const {
          clientId,
          serviceId,
          professionalId,
          locationId,
          timeZone,
          date,
          time,
          manualName,
          manualPhone,
          manualEmail,
          birthDate,
        } = bookingFormData;
        if (!manualName?.trim() || !manualPhone?.trim()) {
          toast.error(
            locale === 'en'
              ? 'Enter the customer name and phone number.'
              : 'Indica o nome e o telemóvel do cliente.',
          );
          return false;
        }
        if (
          manualEmail.trim() &&
          !CUSTOMER_EMAIL_PATTERN.test(manualEmail.trim())
        ) {
          toast.error(
            locale === 'en'
              ? 'Enter a valid customer email address.'
              : 'Indica um endereço de email válido para o cliente.',
          );
          return false;
        }
        if (!serviceId || !professionalId || !date || !time) {
          toast.error(
            locale === 'en'
              ? 'Choose a service, barber, date and time.'
              : 'Escolhe o serviço, o barbeiro, a data e a hora.',
          );
          return false;
        }
        const recurrence = recurrenceOptions.frequency ?? 'none';
        const generatedDates = generateRecurringBookingDates(
          date,
          recurrenceOptions.endDate ?? '',
          recurrence,
        );
        if (generatedDates.error) {
          const message =
            generatedDates.error === 'too-many'
              ? t('bookingForm.recurringLimit')
              : generatedDates.error === 'no-repeats'
                ? t('bookingForm.recurringAtLeastOne')
                : t('bookingForm.recurringEndAfterStart');
          toast.error(message);
          return false;
        }
        const recurrenceSeriesId =
          recurrence === 'none' ? null : crypto.randomUUID();
        const zonedInstants = generatedDates.dates.map((bookingDate) =>
          toZonedDateTimeUtc(bookingDate, time, timeZone),
        );
        if (zonedInstants.some((instant) => !instant)) {
          toast.error(
            locale === 'en'
              ? 'This local time does not exist because of the daylight-saving clock change.'
              : 'Esta hora local não existe devido à mudança da hora. Escolhe outra hora.',
          );
          return false;
        }
        const createPayloads = generatedDates.dates.map(
          (bookingDate, index) => ({
            barbershop_id: barbershopId,
            recurrence_series_id: recurrenceSeriesId,
            date_hour: zonedInstants[index]!.toISOString(),
            status: 'pending' as const,
            client_id: clientId || null,
            service_id: serviceId,
            professional_id: professionalId,
            location_id: locationId || null,
            local_date: bookingDate,
            local_time: time,
            time_zone: timeZone,
            manual_name: manualName || null,
            manual_phone: manualPhone || null,
            manual_email: manualEmail.trim().toLowerCase() || null,
            manual_birth_date: birthDate || null,
          }),
        );
        const result =
          createPayloads.length === 1
            ? await appointmentService.create(createPayloads[0])
            : await appointmentService.createMany(createPayloads);
        if (result.error) {
          const databaseError = result.error as Error & { code?: string };
          if (
            databaseError.code === '23P01' ||
            databaseError.code === '23505' ||
            databaseError.message.includes('BOOKING_CONFLICT')
          ) {
            toast.error(
              recurrence === 'none'
                ? locale === 'en'
                  ? 'This time slot is no longer available.'
                  : 'Este horário já não está disponível.'
                : t('bookingForm.recurringConflict'),
            );
            return false;
          }
          throw result.error;
        }
        const firstCreatedAppointment = Array.isArray(result.data)
          ? result.data[0]
          : result.data;
        let emailSent = false;
        if (firstCreatedAppointment?.id && manualEmail.trim()) {
          try {
            const emailResponse = await fetch(
              `/api/appointments/${encodeURIComponent(firstCreatedAppointment.id)}/email`,
              { method: 'POST' },
            );
            const emailResult = await emailResponse.json().catch(() => null);
            emailSent = emailResponse.ok && emailResult?.emailSent === true;
            if (!emailSent) {
              console.error('[CREATE_BOOKING_EMAIL_ERROR]', {
                appointmentId: firstCreatedAppointment.id,
                status: emailResponse.status,
              });
            }
          } catch (emailError) {
            console.error('[CREATE_BOOKING_EMAIL_ERROR]', emailError);
          }

          try {
            const pushResponse = await fetch(
              `/api/appointments/${encodeURIComponent(firstCreatedAppointment.id)}/notifications/customer`,
              { method: 'POST' },
            );
            if (!pushResponse.ok) {
              console.warn('[CREATE_BOOKING_CUSTOMER_PUSH_SKIPPED]', {
                appointmentId: firstCreatedAppointment.id,
                status: pushResponse.status,
              });
            }
          } catch (pushError) {
            console.error('[CREATE_BOOKING_CUSTOMER_PUSH_ERROR]', pushError);
          }
        }

        const appointmentDateLabel = new Intl.DateTimeFormat(
          locale === 'en' ? 'en-GB' : 'pt-PT',
          { dateStyle: 'medium' },
        ).format(new Date(`${date}T12:00:00`));
        const bookingCreatedMessage =
          recurrence === 'none'
            ? t('agenda.bookingCreatedFor', {
                name: manualName.trim(),
                date: appointmentDateLabel,
                time,
              })
            : t('agenda.recurringBookingsCreatedFor', {
                count: generatedDates.dates.length,
                name: manualName.trim(),
              });
        if (emailSent) {
          toast.success(
            t('agenda.bookingCreatedWithEmail', {
              message: bookingCreatedMessage,
            }),
          );
        } else if (manualEmail.trim()) {
          toast.warning(
            t('agenda.bookingCreatedEmailFailed', {
              message: bookingCreatedMessage,
            }),
          );
        } else {
          toast.success(bookingCreatedMessage);
        }
        captureProductEvent('agendamento_criado', {
          origem: 'dashboard',
          recorrente: recurrence !== 'none',
          quantidade: generatedDates.dates.length,
        });
        setBookingFormData({
          clientId: '',
          serviceId: '',
          professionalId: '',
          locationId: '',
          timeZone: 'Europe/Lisbon',
          date: '',
          time: '',
          manualName: '',
          manualPhone: '',
          manualEmail: '',
          birthDate: '',
        });
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Create Booking Hook Error]:', error);
        captureException(error, {
          area: 'appointments',
          action: 'create_booking',
        });
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [barbershopId, bookingFormData, locale, onRefreshData, t],
  );

  const resendBookingEmail = useCallback(
    async (appointmentId: string) => {
      try {
        const response = await fetch(
          `/api/appointments/${encodeURIComponent(appointmentId)}/email`,
          { method: 'POST', cache: 'no-store' },
        );
        const result = await response.json().catch(() => null);
        if (
          !response.ok ||
          result?.success !== true ||
          result?.emailSent !== true
        ) {
          if (result?.emailSkipped === true) {
            throw new Error(
              locale === 'en'
                ? 'No customer email is saved on this booking.'
                : 'Esta marcação não tem um email de cliente guardado.',
            );
          }
          throw new Error(
            result?.error ||
              (locale === 'en'
                ? 'The booking email could not be sent.'
                : 'Não foi possível enviar o email da marcação.'),
          );
        }
        toast.success(
          locale === 'en'
            ? 'Booking email sent successfully.'
            : 'Email da marcação enviado com sucesso.',
        );
        return true;
      } catch (error) {
        console.error('[RESEND_BOOKING_EMAIL_ERROR]', error);
        toast.error(getErrorMessage(error));
        return false;
      }
    },
    [locale],
  );

  const confirmBooking = useCallback(
    async (appointmentId: string) => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/appointments/${appointmentId}/confirm`,
          { method: 'POST' },
        );
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success)
          throw new Error(
            result?.error || 'Não foi possível confirmar a marcação.',
          );
        if (result.prepaymentConfirmed)
          toast.success(t('agenda.bookingConfirmedMbway'));
        else if (result.emailSent)
          toast.success(t('agenda.bookingConfirmedEmailSent'));
        else if (result.emailError)
          toast.warning(t('agenda.bookingConfirmedEmailFailed'));
        else toast.success(t('agenda.bookingConfirmedNoEmail'));
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Confirm Booking Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [onRefreshData, t],
  );

  const finalizeBooking = useCallback(
    async (appointmentId: string, paymentMethod: string) => {
      setLoading(true);
      try {
        const parsedValue = valueProducts === '' ? 0 : Number(valueProducts);
        if (!Number.isFinite(parsedValue) || parsedValue < 0)
          throw new Error('O valor adicional não é válido.');

        const response = await fetch(
          `/api/appointments/${appointmentId}/complete`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              paymentMethod,
              valueProducts: parsedValue,
              descriptionProducts,
            }),
          },
        );
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success)
          throw new Error(result?.error || 'Erro ao concluir o serviço.');

        toast.success(
          result.reviewEmailSent
            ? t('agenda.bookingCompletedReviewEmailSent')
            : t('agenda.bookingCompleted'),
          {
            duration: 10000,
            action: {
              label: t('agenda.addToClients'),
              onClick: () => void addCompletedAppointmentClient(appointmentId),
            },
          },
        );
        setFinishingBookingId(null);
        setValueProducts('');
        setDescriptionProducts('');
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Finalize Booking Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [
      valueProducts,
      descriptionProducts,
      addCompletedAppointmentClient,
      onRefreshData,
      t,
    ],
  );

  const handleCreateBlock = useCallback(
    async (e?: React.SyntheticEvent) => {
      if (e && 'preventDefault' in e) e.preventDefault();
      if (!barbershopId) return false;
      const {
        professional_id,
        location_id,
        start_date,
        start_time,
        end_time,
        reason,
      } = blockFormData;
      if (!professional_id || !start_date || !start_time || !end_time) {
        toast.error('Por favor, seleciona uma data válida para o bloqueio.');
        return false;
      }
      setLoading(true);
      try {
        const { error } = await createScheduleBlock({
          professional_id,
          barbershop_id: barbershopId,
          location_id: location_id || null,
          date: start_date,
          start_time,
          end_time,
          reason: reason || 'Bloqueio de Agenda',
        });
        if (error) {
          const databaseError = error as Error & { code?: string };
          if (
            databaseError.code === '23P01' ||
            databaseError.message.includes(
              'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT',
            )
          ) {
            toast.error(
              locale === 'en'
                ? 'This block overlaps an active booking.'
                : 'Não podes bloquear um horário que já tem uma marcação ativa.',
            );
            return false;
          }
          throw error;
        }
        toast.success('Bloqueio de horário criado com sucesso.');
        setBlockFormData({
          professional_id: '',
          location_id,
          start_date: '',
          start_time: '',
          end_time: '',
          reason: '',
        });
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Create Block Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [barbershopId, blockFormData, locale, onRefreshData],
  );

  const handleUpdateBlock = useCallback(
    async (id: string) => {
      const {
        professional_id,
        location_id,
        start_date,
        start_time,
        end_time,
        reason,
      } = blockFormData;

      if (
        !professional_id ||
        !isValidDateValue(start_date) ||
        !start_time ||
        !end_time
      ) {
        toast.error(t('agenda.blockFieldsRequired'));
        return false;
      }

      const [startHour, startMinute] = start_time
        .slice(0, 5)
        .split(':')
        .map(Number);
      const [endHour, endMinute] = end_time.slice(0, 5).split(':').map(Number);
      const startMinutes = startHour * 60 + startMinute;
      const endMinutes = endHour * 60 + endMinute;
      if (
        ![startHour, startMinute, endHour, endMinute].every(Number.isInteger) ||
        startHour < 0 ||
        startHour > 23 ||
        endHour < 0 ||
        endHour > 23 ||
        startMinute < 0 ||
        startMinute > 59 ||
        endMinute < 0 ||
        endMinute > 59 ||
        endMinutes <= startMinutes
      ) {
        toast.error(t('agenda.blockInvalidTimeRange'));
        return false;
      }

      setLoading(true);
      try {
        const { error } = await updateScheduleBlock(id, {
          professional_id,
          location_id: location_id || null,
          date: start_date,
          start_time: start_time.slice(0, 5),
          end_time: end_time.slice(0, 5),
          reason: reason.trim() || 'Bloqueio de Agenda',
        });
        if (error) {
          const databaseError = error as Error & { code?: string };
          if (
            databaseError.code === '23P01' ||
            databaseError.message.includes(
              'SCHEDULE_BLOCK_OVERLAPS_APPOINTMENT',
            )
          ) {
            toast.error(t('agenda.blockUpdateConflict'));
            return false;
          }
          throw error;
        }

        toast.success(t('agenda.blockUpdated'));
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Update Block Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [blockFormData, onRefreshData, t],
  );

  const handleDeleteBlock = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const { error } = await deleteScheduleBlock(id);
        if (error) throw error;
        toast.success(t('agenda.blockRemoved'));
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Delete Block Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [onRefreshData, t],
  );
  const handleCancelBooking = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const response = await fetch(
          '/api/appointments/' + encodeURIComponent(id) + '/cancel',
          { method: 'DELETE' },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.success !== true) {
          throw new Error(
            payload.error || 'Não foi possível cancelar a marcação.',
          );
        }

        if (payload.emailSent === true) {
          toast.success(t('agenda.bookingCancelledEmailSent'));
        } else if (payload.emailSkipped === true) {
          toast.success(t('agenda.bookingCancelledEmailSkipped'));
        } else {
          toast.warning(t('agenda.bookingCancelledEmailFailed'));
        }

        await onRefreshData();
        return true;
      } catch (error) {
        console.error('[Cancel Booking Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [locale, onRefreshData, t],
  );

  return {
    loadingAppointments,
    finishingBookingId,
    setFinishingBookingId,
    addingClientAppointmentId,
    valueProducts,
    setValueProducts,
    descriptionProducts,
    setDescriptionProducts,
    bookingFormData,
    setBookingFormData,
    blockFormData,
    setBlockFormData,
    handleCreateBooking,
    confirmBooking,
    resendBookingEmail,
    finalizeBooking,
    addCompletedAppointmentClient,
    handleCreateBlock,
    handleUpdateBlock,
    handleDeleteBlock,
    handleCancelBooking,
  };
}
