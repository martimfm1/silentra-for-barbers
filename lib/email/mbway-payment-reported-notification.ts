import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { recordAppointmentNotificationDelivery } from '@/lib/appointments/activity';

type Recipient = { id: string; email: string; name: string };

type ReportedMbwayPaymentNotification = {
  appointmentId: string;
  barbershopId: string;
  professionalId: string | null;
  customerName: string;
  serviceName: string;
  dateHour: string;
  amount: number;
  address: string | null;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) =>
    ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[character] ?? character,
  );
}

export async function notifyBarbersOfReportedMbwayPayment(
  input: ReportedMbwayPaymentNotification,
): Promise<void> {
  const admin = createAdminClient();

  try {
    const { data: shop, error: shopError } = await admin
      .from('barbershops')
      .select('name,default_language')
      .eq('id', input.barbershopId)
      .maybeSingle();

    if (shopError || !shop) {
      console.error('[MBWAY_REPORTED_BARBER_SHOP_LOOKUP_FAILED]', shopError?.code ?? 'UNKNOWN');
      await recordAppointmentNotificationDelivery(admin, {
        barbershopId: input.barbershopId,
        appointmentId: input.appointmentId,
        channel: 'email',
        type: 'mbway_payment_reported_barber',
        provider: 'resend',
        status: 'failed',
        attemptedCount: 0,
        sentCount: 0,
        failedCount: 0,
        errorCode: 'SHOP_LOOKUP_FAILED',
      });
      return;
    }

    const language: 'pt' | 'en' = String(shop.default_language ?? '')
      .toLowerCase()
      .startsWith('en')
      ? 'en'
      : 'pt';

    let recipients: Recipient[] = [];

    if (input.professionalId) {
      const { data: professional, error: professionalError } = await admin
        .from('professionals')
        .select('user_id,name')
        .eq('id', input.professionalId)
        .eq('barbershop_id', input.barbershopId)
        .eq('active', true)
        .maybeSingle();

      if (professionalError) {
        console.error('[MBWAY_REPORTED_BARBER_PROFESSIONAL_LOOKUP_FAILED]', professionalError.code ?? 'UNKNOWN');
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
          console.error('[MBWAY_REPORTED_BARBER_USER_LOOKUP_FAILED]', userError.code ?? 'UNKNOWN');
        }

        if (user?.id && typeof user.email === 'string' && user.email.trim()) {
          recipients = [{
            id: user.id,
            email: user.email.trim().toLowerCase(),
            name: user.name_complete?.trim() || professional.name?.trim() || (language === 'en' ? 'Barber' : 'Barbeiro'),
          }];
        }
      }
    }

    if (recipients.length === 0) {
      const { data: team, error: teamError } = await admin
        .from('users')
        .select('id,email,name_complete')
        .eq('barbershop_id', input.barbershopId)
        .in('role', ['barber', 'owner', 'admin']);

      if (teamError) {
        console.error('[MBWAY_REPORTED_BARBER_TEAM_LOOKUP_FAILED]', teamError.code ?? 'UNKNOWN');
      } else {
        recipients = (team ?? []).flatMap((user) => {
          const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
          if (!email) return [];
          return [{
            id: user.id,
            email,
            name: user.name_complete?.trim() || (language === 'en' ? 'Barber' : 'Barbeiro'),
          }];
        });
      }
    }

    const uniqueRecipients = [
      ...new Map(recipients.map((recipient) => [recipient.email, recipient])).values(),
    ];
    if (uniqueRecipients.length === 0) {
      await recordAppointmentNotificationDelivery(admin, {
        barbershopId: input.barbershopId,
        appointmentId: input.appointmentId,
        channel: 'email',
        type: 'mbway_payment_reported_barber',
        provider: 'resend',
        status: 'no_recipient',
        attemptedCount: 0,
        sentCount: 0,
        failedCount: 0,
      });
      return;
    }

    const isEnglish = language === 'en';
    const date = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
      dateStyle: 'long',
      timeZone: 'Europe/Lisbon',
    }).format(new Date(input.dateHour));
    const time = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Europe/Lisbon',
    }).format(new Date(input.dateHour));
    const amount = new Intl.NumberFormat(isEnglish ? 'en-GB' : 'pt-PT', {
      style: 'currency',
      currency: 'EUR',
    }).format(input.amount);
    const dashboardUrl =
      'https://barbers.silentra.me/dashboard/agenda?appointmentId=' +
      encodeURIComponent(input.appointmentId);
    const rows: Array<[string, string]> = [
      [isEnglish ? 'Customer' : 'Cliente', input.customerName],
      [isEnglish ? 'Services' : 'Serviços', input.serviceName],
      [isEnglish ? 'Amount' : 'Valor', amount],
      [isEnglish ? 'Date' : 'Data', date],
      [isEnglish ? 'Time' : 'Hora', time],
      [isEnglish ? 'Address' : 'Morada', input.address || '—'],
    ];
    const subject = isEnglish
      ? `MB WAY payment reported — ${input.customerName} — ${date}`
      : `Pagamento MB WAY comunicado — ${input.customerName} — ${date}`;
    const htmlContent = `<!doctype html><html lang="${isEnglish ? 'en' : 'pt-PT'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b"><main style="max-width:560px;margin:0 auto;padding:28px;background:#fff;border:1px solid #e4e4e7;border-radius:16px"><p style="margin:0 0 8px;color:#71717a;font-size:13px">${escapeHtml(shop.name || 'Silentra for Barbers')}</p><h1 style="margin:0 0 12px;font-size:24px">${isEnglish ? 'The customer has reported the payment' : 'O cliente já comunicou o pagamento'}</h1><p style="margin:0 0 20px;line-height:1.6">${isEnglish ? 'The customer says the MB WAY transfer has been completed. Review the payment manually in the dashboard before confirming the appointment.' : 'O cliente indicou que já efetuou a transferência MB WAY. Verifica o pagamento manualmente no dashboard antes de confirmares a marcação.'}</p><table role="presentation" style="width:100%;border-collapse:collapse">${rows.map(([label, value]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;color:#71717a;vertical-align:top">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;font-weight:600;overflow-wrap:anywhere">${escapeHtml(value)}</td></tr>`).join('')}</table><p style="margin:24px 0 0"><a href="${dashboardUrl}" style="display:inline-block;padding:13px 18px;border-radius:10px;background:#10b981;color:#09090b;text-decoration:none;font-weight:700">${isEnglish ? 'Review payment' : 'Validar pagamento'}</a></p><p style="margin:18px 0 0;color:#71717a;font-size:12px">${isEnglish ? 'The payment is not confirmed automatically. You must review it in the dashboard.' : 'O pagamento não é confirmado automaticamente. Tens de o validar no dashboard.'}</p></main></body></html>`;

    const results = await Promise.all(
      uniqueRecipients.map((recipient) =>
        sendEmail({
          to: recipient.email,
          toName: recipient.name,
          senderName: shop.name || 'Silentra for Barbers',
          subject,
          htmlContent,
          idempotencyKey: `mbway-reported-barber-${input.appointmentId}-${recipient.id}`,
        }),
      ),
    );
    const sentCount = results.filter((result) => result.success).length;
    const failedCount = results.length - sentCount;

    await recordAppointmentNotificationDelivery(admin, {
      barbershopId: input.barbershopId,
      appointmentId: input.appointmentId,
      channel: 'email',
      type: 'mbway_payment_reported_barber',
      provider: 'resend',
      status: sentCount === results.length ? 'accepted' : sentCount > 0 ? 'partial' : 'failed',
      attemptedCount: results.length,
      sentCount,
      failedCount,
      errorCode: failedCount > 0 ? 'EMAIL_SEND_FAILED' : null,
    });
  } catch (error) {
    console.error('[MBWAY_REPORTED_BARBER_EMAIL_ERROR]', error instanceof Error ? error.name : 'UNKNOWN');
    try {
      await recordAppointmentNotificationDelivery(admin, {
        barbershopId: input.barbershopId,
        appointmentId: input.appointmentId,
        channel: 'email',
        type: 'mbway_payment_reported_barber',
        provider: 'resend',
        status: 'unknown',
        attemptedCount: 0,
        sentCount: 0,
        failedCount: 0,
        errorCode: 'EMAIL_DELIVERY_UNKNOWN',
      });
    } catch {
      // The customer's successful payment report must not be rolled back by email telemetry.
    }
  }
}
