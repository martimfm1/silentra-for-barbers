import {
  createCalendarToken,
  getPublicAppUrl,
} from '@/lib/email/calendar-link';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { renderPanelRows } from '@/lib/email/design';

export interface BookingEmailPayload {
  to: string;
  clientName: string;
  serviceName: string;
  servicePrice?: number;
  date: string;
  time: string;
  durationMinutes?: number;
  status?: 'pending' | 'scheduled';
  recurringCount?: number;
  appointmentId: string;
  barbershopId: string | null;
  barbershopName: string;
  barbershopAddress: string;
  language?: 'pt' | 'en';
}

export type SendEmailResponse =
  | { success: true; messageId?: string; deduplicated?: boolean }
  | { success: false; error: string; errorCode: string };

function buildCalendarLinks(
  payload: BookingEmailPayload,
  title: string,
  description: string,
  location: string,
) {
  const calendarToken = createCalendarToken(payload.appointmentId);
  const appUrl = getPublicAppUrl();
  const appleCalUrl = `${appUrl}/api/calendar/appointments/${encodeURIComponent(payload.appointmentId)}?token=${encodeURIComponent(calendarToken)}`;
  // The booking date and time are already local, so they are only formatted.
  // Parsing them as UTC keeps the arithmetic free of the server time zone.
  const start = new Date(`${payload.date}T${payload.time.slice(0, 5)}:00Z`);
  const end = new Date(
    start.getTime() + Math.max(1, payload.durationMinutes ?? 45) * 60_000,
  );
  const compact = (value: Date) =>
    value.toISOString().slice(0, 19).replace(/[-:]/g, '');

  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${encodeURIComponent(`${compact(start)}/${compact(end)}`)}&ctz=${encodeURIComponent('Europe/Lisbon')}&details=${encodeURIComponent(description)}&location=${encodeURIComponent(location)}`;
  return { google, apple: appleCalUrl };
}

export async function sendBookingConfirmationEmail(
  payload: BookingEmailPayload,
): Promise<SendEmailResponse> {
  const isEnglish = payload.language === 'en';
  const isPending = payload.status === 'pending';
  const t = (pt: string, en: string) => (isEnglish ? en : pt);
  const recurringCount = Math.max(1, Math.floor(payload.recurringCount ?? 1));
  const recurringRows: Array<[string, string]> =
    recurringCount > 1
      ? [
          [
            t('Repetição', 'Series'),
            t(
              `${recurringCount} marcações. Vê todas as datas na tua área de cliente.`,
              `${recurringCount} appointments. See all the dates in your customer area.`,
            ),
          ],
        ]
      : [];
  const formattedPrice =
    typeof payload.servicePrice === 'number' &&
    Number.isFinite(payload.servicePrice) &&
    payload.servicePrice >= 0
      ? new Intl.NumberFormat(isEnglish ? 'en-IE' : 'pt-PT', {
          style: 'currency',
          currency: 'EUR',
        }).format(payload.servicePrice)
      : t('A confirmar com a barbearia', 'Ask the barbershop');
  const formattedDate = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(`${payload.date}T12:00:00Z`));
  const location = [payload.barbershopName, payload.barbershopAddress]
    .filter(Boolean)
    .join(', ');
  const values = {
    CUSTOMER_NAME: payload.clientName,
    BARBERSHOP_NAME: payload.barbershopName,
    SERVICE_NAME: payload.serviceName,
    SERVICE_PRICE: formattedPrice,
    BOOKING_DATE: formattedDate,
    BOOKING_TIME: payload.time,
    BARBERSHOP_ADDRESS:
      payload.barbershopAddress || t('Contacta a barbearia.', 'Contact the barbershop.'),
    APPOINTMENT_ID: payload.appointmentId,
    CUSTOMER_PORTAL_URL: `${getPublicAppUrl()}/my-bookings?email=${encodeURIComponent(payload.to.trim().toLowerCase())}`,
    DETAIL_ROWS_HTML: renderPanelRows(recurringRows),
  };
  const options = { language: payload.language };
  let email;
  if (isPending) {
    email = silentraEmail('booking-pending-confirmation', values, options);
  } else {
    const calendar = buildCalendarLinks(
      payload,
      `${payload.serviceName}, ${payload.barbershopName}`,
      t(
        `Marcação de ${payload.serviceName} para ${payload.clientName}.`,
        `${payload.serviceName} appointment for ${payload.clientName}.`,
      ),
      location,
    );
    email = silentraEmail(
      'booking-confirmation',
      {
        ...values,
        GOOGLE_CALENDAR_URL: calendar.google,
        APPLE_CALENDAR_URL: calendar.apple,
        GOOGLE_MAPS_URL: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`,
        APPLE_MAPS_URL: `https://maps.apple.com/?address=${encodeURIComponent(payload.barbershopAddress || payload.barbershopName)}`,
      },
      options,
    );
  }

  const result = await sendEmail({
    to: payload.to,
    toName: payload.clientName,
    ...email,
    senderPurpose: 'transactional',
    senderName: payload.barbershopName,
    barbershopId: payload.barbershopId,
  });
  return result.success
    ? result
    : { success: false, error: result.error, errorCode: result.errorCode };
}
