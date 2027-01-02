import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';

export type AppointmentCancellationEmailPayload = {
  to: string;
  clientName: string;
  serviceName: string;
  professionalName?: string | null;
  dateHour: string;
  appointmentId: string;
  barbershopId: string | null;
  barbershopName: string;
  language?: 'pt' | 'en';
};

export async function sendAppointmentCancellationEmail(
  payload: AppointmentCancellationEmailPayload,
) {
  const isEnglish = payload.language === 'en';
  const date = new Date(payload.dateHour);
  const formattedDate = Number.isNaN(date.getTime())
    ? payload.dateHour
    : new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'Europe/Lisbon',
      }).format(date);

  return sendEmail({
    to: payload.to,
    toName: payload.clientName,
    senderName: payload.barbershopName,
    barbershopId: payload.barbershopId,
    ...silentraEmail(
      'appointment-cancellation',
      {
        CUSTOMER_NAME: payload.clientName || (isEnglish ? 'there' : 'cliente'),
        BARBERSHOP_NAME:
          payload.barbershopName || (isEnglish ? 'Your barbershop' : 'A tua barbearia'),
        SERVICE_NAME: payload.serviceName || (isEnglish ? 'Service' : 'Serviço'),
        PROFESSIONAL_NAME:
          payload.professionalName || (isEnglish ? 'To be confirmed' : 'A definir'),
        BOOKING_DATE_TIME: formattedDate,
        APPOINTMENT_ID: payload.appointmentId,
      },
      { language: payload.language },
    ),
  });
}
