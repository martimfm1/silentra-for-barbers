import { createHash } from 'node:crypto';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { renderPanelRows } from '@/lib/email/design';
import { sendWebPushToUsers } from '@/lib/notifications/providers/push';
import { createAdminClient } from '@/lib/supabase/admin';

type AppointmentChangeBase = {
  timeZone?: string;
  previousTimeZone?: string;
  appointmentId: string;
  barbershopId: string;
  professionalId: string | null;
  previousProfessionalId?: string | null;
  customerName: string;
  serviceName: string;
  previousServiceName?: string;
  previousProfessionalName?: string;
  professionalName?: string;
  locationName?: string;
  locationAddress?: string;
  previousLocationName?: string;
  actorSource?: 'customer' | 'staff';
  channels?: { email?: boolean; push?: boolean };
  excludeEmails?: string[];
};

export type BarberAppointmentChange =
  | (AppointmentChangeBase & {
      event: 'cancelled';
      dateHour: string;
    })
  | (AppointmentChangeBase & {
      event: 'rescheduled';
      previousDateHour: string;
      newDateHour: string;
    });

export type BarberAppointmentChangeResult = {
  recipients: number;
  emailsAttempted: number;
  emailsSent: number;
  emailsFailed: number;
  emailsUnknown: number;
  pushTargets: number;
  pushSent: number;
  pushFailed: number;
};

type Language = 'pt' | 'en';

function createEmailIdempotencyKey(parts: string[]): string {
  const characters = createHash('sha256')
    .update(parts.join('\\0'))
    .digest('hex')
    .slice(0, 32)
    .split('');

  // Resend supports idempotency keys up to 256 characters. A deterministic UUID makes retries of the same
  // appointment transition safe without deduplicating later transitions.
  characters[12] = '5';
  characters[16] = ((Number.parseInt(characters[16], 16) & 0x3) | 0x8).toString(
    16,
  );

  const value = characters.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20, 32)}`;
}

function safeSubject(value: string): string {
  return value
    .replace(/[\r\n\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function formatDate(
  value: string,
  language: Language,
  timeZone = 'Europe/Lisbon',
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'full',
    timeZone,
  }).format(date);
}

function formatTime(
  value: string,
  language: Language,
  timeZone = 'Europe/Lisbon',
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(date);
}

function appointmentDateTime(
  value: string,
  language: Language,
  timeZone = 'Europe/Lisbon',
): string {
  const date = formatDate(value, language, timeZone);
  const time = formatTime(value, language, timeZone);
  return time ? `${date}, ${time}` : date;
}

async function getBarberRecipients(
  barbershopId: string,
  professionalId: string | null,
): Promise<Array<{ userId: string; email: string | null; name: string }>> {
  const admin = createAdminClient();

  if (professionalId) {
    const { data: professional, error: professionalError } = await admin
      .from('professionals')
      .select('user_id,name')
      .eq('id', professionalId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();

    if (professionalError) {
      console.error(
        '[BARBER_APPOINTMENT_CHANGE_PROFESSIONAL_LOOKUP_FAILED]',
        professionalError.code ?? 'UNKNOWN',
      );
    }

    if (professional?.user_id) {
      const { data: user, error: userError } = await admin
        .from('users')
        .select('id,email,name_complete')
        .eq('id', professional.user_id)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();

      if (userError) {
        console.error(
          '[BARBER_APPOINTMENT_CHANGE_USER_LOOKUP_FAILED]',
          userError.code ?? 'UNKNOWN',
        );
      }

      if (user?.id) {
        return [
          {
            userId: user.id,
            email:
              typeof user.email === 'string'
                ? user.email.trim().toLowerCase()
                : null,
            name:
              user.name_complete?.trim() ||
              professional.name?.trim() ||
              'Barbeiro',
          },
        ];
      }
    }
  }

  const { data: staff, error } = await admin
    .from('users')
    .select('id,email,name_complete')
    .eq('barbershop_id', barbershopId)
    .in('role', ['barber', 'owner', 'admin']);

  if (error) {
    console.error(
      '[BARBER_APPOINTMENT_CHANGE_RECIPIENT_LOOKUP_FAILED]',
      error.code ?? 'UNKNOWN',
    );
    return [];
  }

  return (staff ?? []).map((user) => ({
    userId: user.id,
    email:
      typeof user.email === 'string' ? user.email.trim().toLowerCase() : null,
    name: user.name_complete?.trim() || 'Barbeiro',
  }));
}

/** One optional row; skipped when empty or when the value did not change. */
function changedRow(
  label: string,
  value: string | null | undefined,
  current?: string,
): Array<[string, string]> {
  return value && value !== current ? [[label, value]] : [];
}

function buildBarberEmail(
  input: BarberAppointmentChange,
  shopName: string,
  language: Language,
) {
  const isEnglish = language === 'en';
  const cancelled = input.event === 'cancelled';
  const eventDate = cancelled
    ? appointmentDateTime(input.dateHour, language, input.timeZone)
    : appointmentDateTime(input.newDateHour, language, input.timeZone);
  const previousDate =
    input.event === 'rescheduled'
      ? appointmentDateTime(
          input.previousDateHour,
          language,
          input.previousTimeZone || input.timeZone,
        )
      : null;
  const subject = cancelled
    ? isEnglish
      ? `Appointment cancelled: ${input.customerName}, ${eventDate}`
      : `Marcação cancelada: ${input.customerName}, ${eventDate}`
    : isEnglish
      ? `Appointment updated: ${input.customerName}, ${eventDate}`
      : `Marcação atualizada: ${input.customerName}, ${eventDate}`;
  const title = cancelled
    ? isEnglish
      ? 'The customer cancelled an appointment'
      : 'O cliente cancelou a marcação'
    : input.actorSource === 'staff'
      ? isEnglish
        ? 'The barbershop updated an appointment'
        : 'A barbearia atualizou a marcação'
      : isEnglish
        ? 'The customer updated an appointment'
        : 'O cliente atualizou a marcação';
  const changedByStaff = input.actorSource === 'staff';
  const description = cancelled
    ? isEnglish
      ? 'The customer cancelled this appointment through the customer portal. The time slot is now available again.'
      : 'O cliente cancelou esta marcação através do portal. O horário ficou novamente disponível.'
    : changedByStaff
      ? isEnglish
        ? 'The barbershop updated this appointment. Check the new service, barber and time below.'
        : 'A barbearia atualizou esta marcação. Consulta o novo serviço, barbeiro e horário abaixo.'
      : isEnglish
        ? 'The customer updated this appointment through the customer portal. Check the new details below.'
        : 'O cliente atualizou esta marcação através do portal. Consulta os novos detalhes abaixo.';
  const changedRows: Array<[string, string]> = [
    ...changedRow(
      isEnglish ? 'Previous time' : 'Horário anterior',
      previousDate,
      eventDate,
    ),
    ...changedRow(
      isEnglish ? 'Previous service' : 'Serviço anterior',
      input.previousServiceName,
      input.serviceName,
    ),
    ...changedRow(
      isEnglish ? 'Previous barber' : 'Barbeiro anterior',
      input.previousProfessionalName,
      input.professionalName,
    ),
    ...changedRow(
      isEnglish ? 'Previous location' : 'Localização anterior',
      input.previousLocationName,
      input.locationName,
    ),
    ...changedRow(isEnglish ? 'Location' : 'Localização', input.locationName),
    ...changedRow(isEnglish ? 'Address' : 'Morada', input.locationAddress),
  ];

  return {
    content: silentraEmail(
      'team-appointment-change',
      {
        EVENT_SUBJECT: safeSubject(subject),
        EVENT_TITLE: title,
        EVENT_DESCRIPTION: description,
        CUSTOMER_NAME: input.customerName,
        BARBERSHOP_NAME: shopName,
        SERVICE_NAME: input.serviceName,
        PROFESSIONAL_NAME:
          input.professionalName || (isEnglish ? 'No preference' : 'Sem preferência'),
        BOOKING_DATE_TIME: eventDate,
        APPOINTMENT_ID: input.appointmentId,
        DASHBOARD_URL: 'https://barbers.silentra.me/dashboard/agenda',
        DETAIL_ROWS_HTML: renderPanelRows(changedRows),
      },
      { language },
    ),
    title,
    pushBody: cancelled
      ? `${input.customerName} · ${input.serviceName} · ${eventDate}`
      : [
          input.customerName,
          input.serviceName,
          input.professionalName || 'Sem preferência',
          input.previousLocationName &&
          input.previousLocationName !== input.locationName
            ? isEnglish
              ? `From ${input.previousLocationName} to ${input.locationName || 'the new location'}`
              : `De ${input.previousLocationName} para ${input.locationName || 'a nova localização'}`
            : null,
          input.locationName,
          input.locationAddress,
          eventDate,
        ]
          .filter(Boolean)
          .join(' · '),
  };
}

export async function notifyBarberOfAppointmentChange(
  input: BarberAppointmentChange,
): Promise<BarberAppointmentChangeResult> {
  try {
    const admin = createAdminClient();
    const [{ data: shop, error: shopError }, recipients, previousRecipients] =
      await Promise.all([
        admin
          .from('barbershops')
          .select('name,default_language')
          .eq('id', input.barbershopId)
          .maybeSingle(),
        getBarberRecipients(input.barbershopId, input.professionalId),
        input.previousProfessionalId &&
        input.previousProfessionalId !== input.professionalId
          ? getBarberRecipients(
              input.barbershopId,
              input.previousProfessionalId,
            )
          : Promise.resolve([]),
      ]);

    if (shopError || !shop) {
      console.error(
        '[BARBER_APPOINTMENT_CHANGE_SHOP_LOOKUP_FAILED]',
        shopError?.code ?? 'UNKNOWN',
      );
      return {
        recipients: 0,
        emailsAttempted: 0,
        emailsSent: 0,
        emailsFailed: 0,
        emailsUnknown: 0,
        pushTargets: 0,
        pushSent: 0,
        pushFailed: 0,
      };
    }

    const uniqueRecipients = [
      ...new Map(
        [...recipients, ...previousRecipients].map((recipient) => [
          recipient.userId,
          recipient,
        ]),
      ).values(),
    ];
    if (uniqueRecipients.length === 0) {
      console.warn('[BARBER_APPOINTMENT_CHANGE_NO_RECIPIENT]');
      return {
        recipients: 0,
        emailsAttempted: 0,
        emailsSent: 0,
        emailsFailed: 0,
        emailsUnknown: 0,
        pushTargets: 0,
        pushSent: 0,
        pushFailed: 0,
      };
    }

    const language: Language = String(shop.default_language ?? '')
      .toLowerCase()
      .startsWith('en')
      ? 'en'
      : 'pt';
    const shopName = String(shop.name || 'Silentra for Barbers').trim();
    const email = buildBarberEmail(input, shopName, language);
    const excludedEmails = new Set(
      (input.excludeEmails ?? [])
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    );
    const emailRecipients = [
      ...new Map(
        uniqueRecipients
          .filter((recipient) => {
            const emailAddress = recipient.email?.trim().toLowerCase();
            return Boolean(emailAddress) && !excludedEmails.has(emailAddress!);
          })
          .map((recipient) => [
            recipient.email!.trim().toLowerCase(),
            recipient,
          ]),
      ).values(),
    ];

    const emailResults =
      input.channels?.email === false
        ? []
        : await Promise.all(
            emailRecipients.map(async (recipient) => {
              const result = await sendEmail({
                to: recipient.email!,
                toName: recipient.name,
                ...email.content,
                idempotencyKey: createEmailIdempotencyKey([
                  'barber-appointment-change',
                  input.event,
                  input.appointmentId,
                  recipient.email!.trim().toLowerCase(),
                  input.event === 'rescheduled'
                    ? input.previousDateHour
                    : input.dateHour,
                  input.event === 'rescheduled'
                    ? input.newDateHour
                    : input.dateHour,
                  input.previousServiceName ?? '',
                  input.serviceName,
                  input.previousProfessionalName ?? '',
                  input.professionalName ?? '',
                  input.previousLocationName ?? '',
                  input.locationName ?? '',
                  input.locationAddress ?? '',
                ]),
              });
              const errorCode = result.success
                ? ''
                : (result.errorCode ?? 'UNKNOWN');
              if (!result.success)
                console.error(
                  '[BARBER_APPOINTMENT_CHANGE_EMAIL_FAILED]',
                  errorCode,
                );
              const unknown =
                !result.success &&
                (errorCode === 'UNKNOWN' ||
                  errorCode === 'RESEND_NETWORK_ERROR' ||
                  errorCode === 'RESEND_HTTP_408' ||
                  errorCode.startsWith('RESEND_HTTP_5'));
              return { success: result.success, unknown };
            }),
          );

    const push =
      input.channels?.push === false
        ? { sent: 0, failed: 0 }
        : await sendWebPushToUsers(
            uniqueRecipients.map((recipient) => recipient.userId),
            {
              title: email.title,
              body: email.pushBody,
              url: '/dashboard/agenda',
              tag: `appointment-change-${input.appointmentId}`,
            },
          );

    return {
      recipients: uniqueRecipients.length,
      emailsAttempted: emailResults.length,
      emailsSent: emailResults.filter((result) => result.success).length,
      emailsFailed: emailResults.filter((result) => !result.success).length,
      emailsUnknown: emailResults.filter((result) => result.unknown).length,
      pushTargets: input.channels?.push === false ? 0 : uniqueRecipients.length,
      pushSent: push.sent,
      pushFailed: push.failed,
    };
  } catch (error) {
    console.error(
      '[BARBER_APPOINTMENT_CHANGE_NOTIFICATION_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return {
      recipients: 0,
      emailsAttempted: 0,
      emailsSent: 0,
      emailsFailed: 0,
      emailsUnknown: 0,
      pushTargets: 0,
      pushSent: 0,
      pushFailed: 0,
    };
  }
}

export async function sendCustomerAppointmentRescheduledEmail(input: {
  to: string;
  customerName: string;
  barbershopId: string | null;
  barbershopName: string;
  serviceName: string;
  previousDateHour: string;
  newDateHour: string;
  appointmentId: string;
  status: 'pending' | 'scheduled';
  previousServiceName?: string;
  previousProfessionalName?: string;
  professionalName?: string;
  locationName?: string;
  locationAddress?: string;
  previousLocationName?: string;
  language?: Language;
  timeZone?: string;
  previousTimeZone?: string;
}) {
  const language = input.language ?? 'pt';
  const isEnglish = language === 'en';
  const previousDate = appointmentDateTime(
    input.previousDateHour,
    language,
    input.previousTimeZone || input.timeZone,
  );
  const newDate = appointmentDateTime(
    input.newDateHour,
    language,
    input.timeZone,
  );
  const shopName = String(
    input.barbershopName || 'Silentra for Barbers',
  ).trim();
  const customerName =
    input.customerName || (isEnglish ? 'Customer' : 'Cliente');
  const serviceName = input.serviceName || (isEnglish ? 'Service' : 'Serviço');
  const previousServiceName = input.previousServiceName?.trim() || '';
  const previousProfessionalName = input.previousProfessionalName?.trim() || '';
  const professionalName = input.professionalName?.trim() || '';
  const timeChanged =
    new Date(input.previousDateHour).getTime() !==
    new Date(input.newDateHour).getTime();
  const statusMessage =
    input.status === 'scheduled'
      ? isEnglish
        ? timeChanged
          ? 'Your appointment remains confirmed for the updated time below.'
          : 'Your appointment remains confirmed. The updated service and barber details are shown below.'
        : timeChanged
          ? 'A tua marcação continua confirmada para o novo horário abaixo.'
          : 'A tua marcação continua confirmada. O serviço e o barbeiro atualizados estão indicados abaixo.'
      : isEnglish
        ? 'Your appointment is still awaiting confirmation from the barbershop. The updated details will be used once it is confirmed.'
        : 'A tua marcação continua pendente de confirmação da barbearia. Os dados atualizados serão utilizados assim que for confirmada.';

  const detailRows: Array<[string, string]> = [
    ...changedRow(
      isEnglish ? 'Previous service' : 'Serviço anterior',
      previousServiceName,
      serviceName,
    ),
    ...changedRow(
      isEnglish ? 'Previous barber' : 'Barbeiro anterior',
      previousProfessionalName,
      professionalName,
    ),
    ...changedRow(
      isEnglish ? 'Previous location' : 'Localização anterior',
      input.previousLocationName,
      input.locationName,
    ),
    ...changedRow(isEnglish ? 'Location' : 'Localização', input.locationName),
    ...changedRow(isEnglish ? 'Address' : 'Morada', input.locationAddress),
  ];

  return sendEmail({
    to: input.to,
    toName: customerName,
    senderName: shopName,
    barbershopId: input.barbershopId,
    ...silentraEmail(
      'appointment-update',
      {
        CUSTOMER_NAME: customerName,
        BARBERSHOP_NAME: shopName,
        SERVICE_NAME: serviceName,
        PROFESSIONAL_NAME:
          professionalName || (isEnglish ? 'To be confirmed' : 'A definir'),
        PREVIOUS_DATE_TIME: timeChanged
          ? previousDate
          : isEnglish
            ? 'Same time'
            : 'Sem alteração',
        NEW_DATE_TIME: newDate,
        STATUS_MESSAGE: statusMessage,
        APPOINTMENT_ID: input.appointmentId,
        CUSTOMER_PORTAL_URL: 'https://barbers.silentra.me/my-bookings',
        DETAIL_ROWS_HTML: renderPanelRows(detailRows),
      },
      { language },
    ),
    idempotencyKey: createEmailIdempotencyKey([
      'customer-appointment-rescheduled',
      input.appointmentId,
      input.to.trim().toLowerCase(),
      input.previousDateHour,
      input.newDateHour,
      input.previousServiceName ?? '',
      input.serviceName,
      input.previousProfessionalName ?? '',
      input.professionalName ?? '',
      input.previousLocationName ?? '',
      input.locationName ?? '',
      input.locationAddress ?? '',
    ]),
  });
}
