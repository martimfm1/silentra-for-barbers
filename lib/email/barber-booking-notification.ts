import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { renderPanelRows } from '@/lib/email/design';
import { sendWebPushToUsers } from '@/lib/notifications/providers/push';
import { recordAppointmentNotificationDelivery } from '@/lib/appointments/activity';

type BookingNotification = {
  appointmentId: string;
  barbershopId: string;
  professionalId: string | null;
  locationId?: string | null;
  locationName?: string | null;
  locationAddress?: string | null;
  timeZone?: string;
  seriesCount?: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceName: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: 'confirmed' | 'pending';
  prepaymentReview?: { amount: number; expiresAt: string; method: 'mbway' };
};
type BookingNotificationOptions = { sendEmail?: boolean };
type BookingRecipient = { userId: string; email: string | null; name: string };

function formatBookingDate(
  value: string,
  language: 'pt' | 'en',
  timeZone = 'Europe/Lisbon',
): string {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    dateStyle: 'long',
    timeZone,
  }).format(new Date(`${value}T12:00:00`));
}

export async function notifyBarbersOfNewBooking(
  input: BookingNotification,
  options: BookingNotificationOptions = {},
): Promise<void> {
  const admin = createAdminClient();
  const { data: shop, error: shopError } = await admin
    .from('barbershops')
    .select('name,address,default_language')
    .eq('id', input.barbershopId)
    .maybeSingle();
  if (shopError || !shop) {
    console.error(
      '[BARBER_BOOKING_NOTIFICATION_SHOP_LOOKUP_FAILED]',
      shopError?.code ?? 'UNKNOWN',
    );
    return;
  }

  const language: 'pt' | 'en' = String(shop.default_language ?? '')
    .toLowerCase()
    .startsWith('en')
    ? 'en'
    : 'pt';
  let recipients: BookingRecipient[] = [];
  let assignedProfessionalUserId: string | null = null;

  if (input.professionalId) {
    const { data: professional, error } = await admin
      .from('professionals')
      .select('user_id,name')
      .eq('id', input.professionalId)
      .eq('barbershop_id', input.barbershopId)
      .eq('active', true)
      .maybeSingle();
    if (error) {
      console.error(
        '[BARBER_BOOKING_NOTIFICATION_PROFESSIONAL_LOOKUP_FAILED]',
        error.code ?? 'UNKNOWN',
      );
    }
    if (professional?.user_id) {
      const { data: user, error: userError } = await admin
        .from('users')
        .select('id,email,name_complete,role')
        .eq('id', professional.user_id)
        .eq('barbershop_id', input.barbershopId)
        .eq('role', 'barber')
        .maybeSingle();
      if (userError) {
        console.error(
          '[BARBER_BOOKING_NOTIFICATION_USER_LOOKUP_FAILED]',
          userError.code ?? 'UNKNOWN',
        );
      }
      if (user?.id) {
        assignedProfessionalUserId = user.id;
        recipients = [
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

  if (recipients.length === 0) {
    const { data: barbers, error } = await admin
      .from('users')
      .select('id,email,name_complete')
      .eq('barbershop_id', input.barbershopId)
      .in('role', ['barber', 'owner', 'admin']);
    if (error) {
      console.error(
        '[BARBER_BOOKING_NOTIFICATION_RECIPIENT_LOOKUP_FAILED]',
        error.code ?? 'UNKNOWN',
      );
      return;
    }
    recipients = (barbers ?? []).map((barber) => ({
      userId: barber.id,
      email:
        typeof barber.email === 'string'
          ? barber.email.trim().toLowerCase()
          : null,
      name: barber.name_complete?.trim() || 'Barbeiro',
    }));
  }

  let uniqueRecipients = [
    ...new Map(
      recipients.map((recipient) => [recipient.userId, recipient]),
    ).values(),
  ];
  if (input.locationId) {
    const { data: locationMembers, error: locationMembersError } = await admin
      .from('location_members')
      .select('user_id')
      .eq('location_id', input.locationId);
    if (locationMembersError) {
      console.error(
        '[BARBER_BOOKING_NOTIFICATION_LOCATION_SCOPE_FAILED]',
        locationMembersError.code ?? 'UNKNOWN',
      );
      uniqueRecipients = [];
    } else {
      const localMemberIds = new Set(
        (locationMembers ?? []).map((member) => member.user_id),
      );
      uniqueRecipients = uniqueRecipients.filter(
        (recipient) =>
          localMemberIds.has(recipient.userId) ||
          recipient.userId === assignedProfessionalUserId,
      );
    }
  }
  if (!uniqueRecipients.length) {
    console.warn('[BARBER_BOOKING_NOTIFICATION_NO_RECIPIENT]');
    return;
  }

  const isEnglish = language === 'en';
  const timeZone = input.timeZone || 'Europe/Lisbon';
  const date = formatBookingDate(input.date, language, timeZone);
  const statusLabel = input.prepaymentReview
    ? isEnglish
      ? 'MB WAY payment awaiting review'
      : 'Pré-pagamento MB WAY por validar'
    : input.status === 'confirmed'
      ? isEnglish
        ? 'Confirmed'
        : 'Confirmada'
      : isEnglish
        ? 'Awaiting approval'
        : 'A aguardar confirmação';
  const t = (pt: string, en: string) => (isEnglish ? en : pt);
  const optionalRows: Array<[string, string]> = [
    ...(input.prepaymentReview
      ? ([
          [
            t('Pré-pagamento', 'Prepayment'),
            `${new Intl.NumberFormat(isEnglish ? 'en-IE' : 'pt-PT', {
              style: 'currency',
              currency: 'EUR',
            }).format(input.prepaymentReview.amount)} (MB WAY)`,
          ],
          [
            t('Validar até', 'Review before'),
            new Date(input.prepaymentReview.expiresAt).toLocaleString(
              isEnglish ? 'en-GB' : 'pt-PT',
              { timeZone, dateStyle: 'short', timeStyle: 'short' },
            ),
          ],
        ] as Array<[string, string]>)
      : []),
    ...(input.seriesCount && input.seriesCount > 1
      ? ([
          [t('Repetição', 'Series'), t(`${input.seriesCount} marcações`, `${input.seriesCount} appointments`)],
        ] as Array<[string, string]>)
      : []),
    ...(input.locationName
      ? ([[t('Localização', 'Location'), input.locationName]] as Array<[string, string]>)
      : []),
  ];
  const email = silentraEmail(
    'new-booking-alert',
    {
      BARBERSHOP_NAME: shop.name || t('a tua barbearia', 'your barbershop'),
      BOOKING_STATUS: statusLabel,
      CUSTOMER_NAME: input.customerName,
      CUSTOMER_PHONE: input.customerPhone || '—',
      CUSTOMER_EMAIL: input.customerEmail || '—',
      SERVICE_NAME: input.serviceName,
      BOOKING_DATE: date,
      BOOKING_TIME: input.time,
      DURATION_MINUTES: input.durationMinutes,
      LOCATION_ADDRESS: input.locationAddress || shop.address || '—',
      APPOINTMENT_ID: input.appointmentId,
      DASHBOARD_URL: 'https://barbers.silentra.me/dashboard/agenda',
      DETAIL_ROWS_HTML: renderPanelRows(optionalRows),
    },
    { language },
  );

  if (options.sendEmail !== false) {
    const emailRecipients = [
      ...new Map(
        uniqueRecipients
          .filter(
            (recipient): recipient is BookingRecipient & { email: string } =>
              Boolean(recipient.email),
          )
          .map((recipient) => [recipient.email, recipient]),
      ).values(),
    ];
    const results = await Promise.all(
      emailRecipients.map(async (recipient) => {
        const result = await sendEmail({
          to: recipient.email,
          toName: recipient.name,
          senderName: shop.name || 'Silentra for Barbers',
          ...email,
        });
        if (!result.success)
          console.error('[BARBER_BOOKING_NOTIFICATION_SEND_FAILED]', {
            reason: result.error,
          });
        return result.success;
      }),
    );
    const emailSent = results.filter(Boolean).length;
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'email',
      type:
        input.status === 'confirmed'
          ? 'booking_confirmation'
          : 'booking_request',
      provider: 'resend',
      status:
        emailRecipients.length === 0
          ? 'no_recipient'
          : emailSent === emailRecipients.length
            ? 'accepted'
            : emailSent > 0
              ? 'partial'
              : 'failed',
      attemptedCount: emailRecipients.length,
      sentCount: emailSent,
      failedCount: emailRecipients.length - emailSent,
    });
  }

  try {
    const pushResult = await sendWebPushToUsers(
      uniqueRecipients.map((recipient) => recipient.userId),
      {
        title: input.prepaymentReview
          ? isEnglish
            ? 'MB WAY payment to review'
            : 'Pré-pagamento MB WAY por validar'
          : isEnglish
            ? 'New booking'
            : 'Nova marcação',
        body: [
          input.serviceName,
          input.locationName,
          input.locationAddress,
          input.seriesCount && input.seriesCount > 1
            ? isEnglish
              ? `Series of ${input.seriesCount} bookings`
              : `Série de ${input.seriesCount} marcações`
            : null,
          `${date} · ${input.time}`,
        ]
          .filter(Boolean)
          .join(' · '),
        url: '/dashboard/agenda',
        tag: `booking-${input.appointmentId}`,
      },
    );
    const pushAttempted = pushResult.sent + pushResult.failed;
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'push',
      type:
        input.status === 'confirmed'
          ? 'booking_confirmation'
          : 'booking_request',
      provider: 'web_push',
      status:
        pushAttempted === 0
          ? 'no_subscriptions'
          : pushResult.failed === 0
            ? 'accepted'
            : pushResult.sent > 0
              ? 'partial'
              : 'failed',
      attemptedCount: pushAttempted,
      sentCount: pushResult.sent,
      failedCount: pushResult.failed,
      subscriptionCount: pushAttempted,
    });
  } catch (pushError) {
    await recordAppointmentNotificationDelivery(admin, {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'push',
      type:
        input.status === 'confirmed'
          ? 'booking_confirmation'
          : 'booking_request',
      provider: 'web_push',
      status: 'failed',
      attemptedCount: uniqueRecipients.length,
      sentCount: 0,
      failedCount: uniqueRecipients.length,
      errorCode: 'PUSH_DELIVERY_FAILED',
    });
    console.error(
      '[BARBER_BOOKING_PUSH_NOTIFICATION_ERROR]',
      pushError instanceof Error ? pushError.name : 'UNKNOWN',
    );
  }
}
