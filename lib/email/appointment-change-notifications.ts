import { createHash } from 'node:crypto';
import { sendEmail } from '@/lib/email/transport';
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

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );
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
  return time ? `${date} · ${time}` : date;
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
      ? `Customer cancelled a booking — ${input.customerName} — ${eventDate}`
      : `Cliente cancelou uma marcação — ${input.customerName} — ${eventDate}`
    : isEnglish
      ? `Booking updated — ${input.customerName} — ${eventDate}`
      : `Marcação atualizada — ${input.customerName} — ${eventDate}`;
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
  const rows: Array<[string, string]> = [
    [isEnglish ? 'Customer' : 'Cliente', input.customerName],
    ...(input.previousServiceName &&
    input.previousServiceName !== input.serviceName
      ? [
          [
            isEnglish ? 'Previous service' : 'Serviço anterior',
            input.previousServiceName,
          ] as [string, string],
        ]
      : []),
    [isEnglish ? 'Service' : 'Serviço', input.serviceName],
    ...(input.previousLocationName &&
    input.previousLocationName !== input.locationName
      ? [
          [
            isEnglish ? 'Previous location' : 'Localização anterior',
            input.previousLocationName,
          ] as [string, string],
        ]
      : []),
    ...(input.locationName
      ? [
          [isEnglish ? 'Location' : 'Localização', input.locationName] as [
            string,
            string,
          ],
        ]
      : []),
    ...(input.locationAddress
      ? [
          [isEnglish ? 'Address' : 'Morada', input.locationAddress] as [
            string,
            string,
          ],
        ]
      : []),
    ...(input.previousProfessionalName &&
    input.previousProfessionalName !== input.professionalName
      ? [
          [
            isEnglish ? 'Previous barber' : 'Barbeiro anterior',
            input.previousProfessionalName,
          ] as [string, string],
        ]
      : []),
    ...(input.professionalName
      ? [
          [isEnglish ? 'Barber' : 'Barbeiro', input.professionalName] as [
            string,
            string,
          ],
        ]
      : []),
    ...(previousDate
      ? [
          [isEnglish ? 'Previous time' : 'Horário anterior', previousDate] as [
            string,
            string,
          ],
        ]
      : []),
    [
      isEnglish
        ? cancelled
          ? 'Cancelled time'
          : 'New time'
        : cancelled
          ? 'Horário cancelado'
          : 'Novo horário',
      eventDate,
    ],
  ];

  return {
    subject: safeSubject(subject),
    templateVariables: {
      EVENT_SUBJECT: safeSubject(subject),
      CUSTOMER_NAME: input.customerName,
      BARBERSHOP_NAME: shopName,
      EVENT_TITLE: title,
      EVENT_DESCRIPTION: description,
      SERVICE_NAME: input.serviceName,
      PREVIOUS_SERVICE_NAME: input.previousServiceName ?? '',
      PROFESSIONAL_NAME: input.professionalName ?? '',
      PREVIOUS_PROFESSIONAL_NAME: input.previousProfessionalName ?? '',
      LOCATION_NAME: input.locationName ?? '',
      PREVIOUS_LOCATION_NAME: input.previousLocationName ?? '',
      LOCATION_ADDRESS: input.locationAddress ?? '',
      PREVIOUS_DATE_TIME: previousDate ?? '',
      BOOKING_DATE_TIME: eventDate,
      APPOINTMENT_ID: input.appointmentId,
      DASHBOARD_URL: 'https://barbers.silentra.me/dashboard/agenda',
    },
    htmlContent: `<!doctype html><html lang="${isEnglish ? 'en' : 'pt-PT'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b"><main style="max-width:560px;margin:0 auto;padding:28px;background:#fff;border:1px solid #e4e4e7;border-radius:16px"><p style="margin:0 0 8px;color:#71717a;font-size:13px">${escapeHtml(shopName)}</p><h1 style="margin:0 0 12px;font-size:24px">${title}</h1><p style="margin:0 0 20px;line-height:1.6">${description}</p><table role="presentation" style="width:100%;border-collapse:collapse">${rows.map(([label, value]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;color:#71717a;vertical-align:top">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;font-weight:600;overflow-wrap:anywhere">${escapeHtml(value)}</td></tr>`).join('')}</table><p style="margin:20px 0 0;color:#71717a;font-size:12px">${isEnglish ? 'Booking reference' : 'Referência da marcação'}: ${escapeHtml(input.appointmentId)}</p><p style="margin:18px 0 0;color:#71717a;font-size:12px">${isEnglish ? 'Open your dashboard to view the appointment.' : 'Abre a tua dashboard para consultares a marcação.'}</p></main></body></html>`,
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
                senderName: shopName,
                subject: email.subject,
                htmlContent: email.htmlContent,
                ...(language === 'pt' ? {
                  templateId: 'team-appointment-change',
                  templateVariables: email.templateVariables,
                } : {}),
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
  const subject = isEnglish
    ? `Your appointment was updated — ${shopName}`
    : `A tua marcação foi atualizada — ${shopName}`;
  const title = isEnglish
    ? 'Your appointment was updated'
    : 'A tua marcação foi atualizada';
  const previousServiceName = input.previousServiceName?.trim() || '';
  const previousProfessionalName = input.previousProfessionalName?.trim() || '';
  const professionalName = input.professionalName?.trim() || '';
  const serviceChanged = Boolean(
    previousServiceName && previousServiceName !== serviceName,
  );
  const professionalChanged = Boolean(
    previousProfessionalName && previousProfessionalName !== professionalName,
  );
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

  const detailRows = [
    ...(serviceChanged
      ? [
          [
            isEnglish ? 'Previous service' : 'Serviço anterior',
            previousServiceName,
          ] as [string, string],
        ]
      : []),
    [isEnglish ? 'Service' : 'Serviço', serviceName] as [string, string],
    ...(professionalChanged
      ? [
          [
            isEnglish ? 'Previous barber' : 'Barbeiro anterior',
            previousProfessionalName,
          ] as [string, string],
        ]
      : []),
    ...(professionalName
      ? [
          [isEnglish ? 'Barber' : 'Barbeiro', professionalName] as [
            string,
            string,
          ],
        ]
      : []),
    ...(input.previousLocationName &&
    input.previousLocationName !== input.locationName
      ? [
          [
            isEnglish ? 'Previous location' : 'Localização anterior',
            input.previousLocationName,
          ] as [string, string],
        ]
      : []),
    ...(input.locationName
      ? [
          [isEnglish ? 'Location' : 'Localização', input.locationName] as [
            string,
            string,
          ],
        ]
      : []),
    ...(input.locationAddress
      ? [
          [isEnglish ? 'Address' : 'Morada', input.locationAddress] as [
            string,
            string,
          ],
        ]
      : []),
  ];
  const htmlContent = `<!doctype html><html lang="${isEnglish ? 'en' : 'pt-PT'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;background:#f4f4f5;color:#18181b;font-family:Arial,sans-serif;line-height:1.6"><main style="max-width:560px;margin:auto;padding:28px;border:1px solid #e4e4e7;border-radius:16px;background:#fff"><p style="font-size:12px;font-weight:bold;letter-spacing:1px;color:#52525b">${escapeHtml(shopName)}</p><h1 style="font-size:24px;margin-bottom:12px">${title}</h1><p>${isEnglish ? 'Hello' : 'Olá'} ${escapeHtml(customerName)},</p><p>${isEnglish ? 'The details of your appointment have been updated. Check the new information below.' : 'Os detalhes da tua marcação foram atualizados. Consulta a nova informação abaixo.'}</p><p>${statusMessage}</p><table role="presentation" style="width:100%;border-collapse:collapse">${detailRows.map(([label, value]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;color:#71717a">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;font-weight:600">${escapeHtml(value)}</td></tr>`).join('')}</table><div style="margin:20px 0;padding:16px;border-radius:12px;background:#f4f4f5"><p style="margin:0 0 8px;color:#71717a;font-size:12px">${isEnglish ? 'PREVIOUS TIME' : 'HORÁRIO ANTERIOR'}</p><p style="margin:0;text-decoration:line-through">${escapeHtml(previousDate)}</p><p style="margin:18px 0 8px;color:#047857;font-size:12px;font-weight:bold">${isEnglish ? 'NEW TIME' : 'NOVO HORÁRIO'}</p><p style="margin:0;font-size:18px;font-weight:bold">${escapeHtml(newDate)}</p></div><p>${isEnglish ? 'If the new details do not work for you, contact the barbershop.' : 'Se os novos detalhes não te forem convenientes, contacta a barbearia.'}</p><p style="margin-top:28px;color:#71717a;font-size:12px">${isEnglish ? 'Automatic message sent by Silentra for Barbers.' : 'Mensagem automática enviada pela Silentra for Barbers.'}</p><p style="margin-top:12px;color:#71717a;font-size:11px">${isEnglish ? 'Booking reference' : 'Referência da marcação'}: ${escapeHtml(input.appointmentId)}</p></main></body></html>`;

  return sendEmail({
    to: input.to,
    toName: customerName,
    senderName: shopName,
    subject: safeSubject(subject),
    htmlContent,
    ...(isEnglish ? {} : {
      templateId: 'appointment-update',
      templateVariables: {
        CUSTOMER_NAME: customerName,
        BARBERSHOP_NAME: shopName,
        SERVICE_NAME: serviceName,
        PROFESSIONAL_NAME: professionalName || 'A definir',
        PREVIOUS_DATE_TIME: previousDate,
        NEW_DATE_TIME: newDate,
        STATUS_MESSAGE: statusMessage,
        APPOINTMENT_ID: input.appointmentId,
        CUSTOMER_PORTAL_URL: 'https://barbers.silentra.me/my-bookings',
      },
    }),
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
