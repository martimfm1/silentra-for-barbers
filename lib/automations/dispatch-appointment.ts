import { createHash, randomBytes } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendBookingReviewRequestEmail } from '@/lib/email/review-email';
import { sendEmail } from '@/lib/email/transport';
import { dispatchMarketingEvent } from '@/lib/marketing/dispatcher';
import { isReviewRequestContent } from '@/lib/reviews/is-review-request';
import {
  getConsentedMarketingEmails,
  getMarketingUnsubscribeUrl,
} from '@/lib/marketing/consent';

type Trigger = 'booking_created' | 'booking_completed' | 'booking_cancelled';

type AppointmentEvent = {
  appointmentId: string;
  barbershopId: string;
  clientId?: string | null;
  manualEmail?: string | null;
  manualName?: string | null;
  serviceName?: string | null;
};

function token(value: string, vars: { nome: string; barbearia: string }) {
  return value
    .replaceAll('{{nome}}', vars.nome)
    .replaceAll('{{barbearia}}', vars.barbearia)
    .replaceAll(
      '{{booking_url}}',
      `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://barbers.silentra.me'}/barbershops`,
    );
}

function html(value: string) {
  return value
    .replace(
      /[&<>\"']/g,
      (char) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[char] ?? char,
    )
    .replace(/\n/g, '<br />');
}

export async function dispatchAppointmentAutomations(
  trigger: Trigger,
  event: AppointmentEvent,
): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const [{ data: rules, error: rulesError }, { data: shop }] =
      await Promise.all([
        admin
          .from('automation_rules')
          .select('id,name,actions,conditions')
          .eq('barbershop_id', event.barbershopId)
          .eq('trigger_type', trigger)
          .eq('active', true),
        admin
          .from('barbershops')
          .select('name')
          .eq('id', event.barbershopId)
          .maybeSingle(),
      ]);
    if (rulesError) throw rulesError;

    let email = event.manualEmail?.trim().toLowerCase() ?? '';
    let name = event.manualName?.trim() ?? '';
    let clientId = event.clientId ?? null;

    // The appointment's stored contact address is the delivery source of
    // truth. A linked CRM profile may have an old or unrelated email address;
    // never silently substitute users.email for the address on this booking.
    const { data: appointment, error: appointmentError } = await admin
      .from('appointments')
      .select('client_id,manual_email,manual_name')
      .eq('id', event.appointmentId)
      .eq('barbershop_id', event.barbershopId)
      .maybeSingle();
    if (appointmentError) throw appointmentError;

    clientId = clientId ?? appointment?.client_id ?? null;
    email = email || appointment?.manual_email?.trim().toLowerCase() || '';
    name = name || appointment?.manual_name?.trim() || '';

    if (clientId) {
      const { data: client, error: clientError } = await admin
        .from('users')
        .select('name_complete')
        .eq('id', clientId)
        .eq('barbershop_id', event.barbershopId)
        .maybeSingle();
      if (clientError) throw clientError;
      name = name || client?.name_complete?.trim() || 'Cliente';
    }

    let hadFailure = false;

    name = name || 'Cliente';
    // These configurable automation_rules belong to the marketing module, not
    // the transactional booking lifecycle. Fail closed unless the booking's
    // actual destination email has an active, tenant-scoped marketing consent.
    const consentedEmails = email
      ? await getConsentedMarketingEmails(admin, event.barbershopId, [email])
      : new Set<string>();

    // Automatic completion must use the same single-use review invitation flow
    // as manual completion. Review campaigns/rules are intentionally skipped below.
    if (trigger === 'booking_completed' && email) {
      const [{ data: appointment }, { data: reviewShop }] = await Promise.all([
        admin
          .from('appointments')
          .select('manual_email,manual_name,services(name)')
          .eq('id', event.appointmentId)
          .eq('barbershop_id', event.barbershopId)
          .maybeSingle(),
        admin
          .from('shops')
          .select('id,slug,name')
          .eq('barbershop_id', event.barbershopId)
          .eq('is_active', true)
          .limit(1)
          .maybeSingle(),
      ]);

      email = email || appointment?.manual_email?.trim().toLowerCase() || '';
      name = name || appointment?.manual_name?.trim() || 'Cliente';
      const serviceRelation = Array.isArray(appointment?.services)
        ? appointment.services[0]
        : appointment?.services;

      if (email && reviewShop?.id && reviewShop.slug) {
        const { data: existingToken, error: existingTokenError } = await admin
          .from('review_submission_tokens')
          .select('id')
          .eq('appointment_id', event.appointmentId)
          .limit(1)
          .maybeSingle();
        if (existingTokenError) throw existingTokenError;

        if (!existingToken) {
          const rawToken = randomBytes(32).toString('base64url');
          const tokenHash = createHash('sha256').update(rawToken).digest('hex');
          const { error: tokenError } = await admin
            .from('review_submission_tokens')
            .insert({
              appointment_id: event.appointmentId,
              shop_id: reviewShop.id,
              token_hash: tokenHash,
              expires_at: new Date(
                Date.now() + 30 * 24 * 60 * 60 * 1000,
              ).toISOString(),
            });
          if (tokenError) throw tokenError;

          const siteUrl =
            process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
            'https://barbers.silentra.me';
          const reviewUrl = new URL(
            `/barbershops/${encodeURIComponent(reviewShop.slug)}/review/claim`,
            siteUrl,
          );
          reviewUrl.searchParams.set('token', rawToken);

          const emailResult = await sendBookingReviewRequestEmail({
            to: email,
            clientName: name,
            serviceName:
              event.serviceName || serviceRelation?.name || 'o teu atendimento',
            barbershopName: reviewShop.name || shop?.name || 'a barbearia',
            reviewUrl: reviewUrl.toString(),
          });

          if (!emailResult.success) {
            // Let the outbox retry create a fresh invitation after transient failures.
            const { error: cleanupError } = await admin
              .from('review_submission_tokens')
              .delete()
              .eq('token_hash', tokenHash);
            if (cleanupError) throw cleanupError;
            throw new Error(
              emailResult.error || 'Failed to send booking review email',
            );
          }
        }
      }
    }

    for (const rule of rules ?? []) {
      const action = Array.isArray(rule.actions)
        ? (rule.actions as Array<Record<string, unknown>>).find(
            (item) => item.type === 'email',
          )
        : null;
      if (!action || typeof action.body !== 'string' || !email) continue;
      if (!consentedEmails.has(email)) continue;

      const variables = {
        nome: name || 'Cliente',
        barbearia: shop?.name?.trim() || 'A tua barbearia',
      };
      const subject =
        typeof action.subject === 'string'
          ? token(action.subject, variables)
          : `${rule.name} — ${variables.barbearia}`;
      const body = token(action.body, variables);

      // Review requests are sent by the dedicated, single-use review flow.
      // Skip legacy booking-completed rules that would send a second request.
      if (
        trigger === 'booking_completed' &&
        isReviewRequestContent(subject, body)
      ) {
        continue;
      }

      const { data: existing, error: existingError } = await admin
        .from('automation_runs')
        .select('id,status')
        .eq('rule_id', rule.id)
        .eq('entity_id', event.appointmentId)
        .limit(1)
        .maybeSingle();
      if (existingError) {
        hadFailure = true;
        continue;
      }
      if (existing?.status === 'completed' || existing?.status === 'running') {
        continue;
      }

      const startedAt = new Date().toISOString();
      const runResult = existing
        ? await admin
            .from('automation_runs')
            .update({
              status: 'running',
              started_at: startedAt,
              completed_at: null,
              error_message: null,
            })
            .eq('id', existing.id)
            .select('id')
            .single()
        : await admin
            .from('automation_runs')
            .insert({
              rule_id: rule.id,
              barbershop_id: event.barbershopId,
              entity_id: event.appointmentId,
              status: 'running',
              started_at: startedAt,
            })
            .select('id')
            .single();
      const run = runResult.data;
      if (runResult.error || !run) {
        hadFailure = true;
        continue;
      }

      const unsubscribeUrl = getMarketingUnsubscribeUrl(
        event.barbershopId,
        email,
      );
      const result = await sendEmail({
        to: email,
        toName: name,
        subject,
        htmlContent: `<div style="font-family:Arial,sans-serif;line-height:1.6">${html(body)}</div><p style="font-size:12px;color:#71717a">Se não quiseres receber estas comunicações, podes <a href="${html(unsubscribeUrl)}">cancelar a subscrição</a>.</p>`,
        templateId: 'custom-marketing-automation',
        templateVariables: {
          EMAIL_SUBJECT: subject,
          CUSTOMER_NAME: name || 'Cliente',
          BARBERSHOP_NAME: variables.barbearia,
          EMAIL_BODY_HTML: `<div>${html(body)}</div>`,
          BOOKING_URL: 'https://barbers.silentra.me/my-bookings',
          UNSUBSCRIBE_URL: unsubscribeUrl,
        },
      });
      const { error: runUpdateError } = await admin
        .from('automation_runs')
        .update({
          status: result.success ? 'completed' : 'failed',
          error_message: result.success ? null : result.error,
          completed_at: new Date().toISOString(),
        })
        .eq('id', run.id);
      if (!result.success || runUpdateError) hadFailure = true;
    }

    await dispatchMarketingEvent({
      barbershopId: event.barbershopId,
      eventName: trigger,
      clientId,
    });
    return !hadFailure;
  } catch (error) {
    console.error('[AUTOMATION_APPOINTMENT_DISPATCH]', {
      trigger,
      appointmentId: event.appointmentId,
      error,
    });
    return false;
  }
}
