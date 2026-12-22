import { randomUUID } from 'node:crypto';
import { sendBrevoEmail } from '@/lib/email/brevo';
import {
  adminPaymentRequestEmail,
  customerFreeTrialActivatedEmail,
  customerPaymentLinkEmail,
  customerPaymentReceiptEmail,
  customerPaymentRejectedEmail,
  customerSubscriptionActivatedEmail,
  customerSubscriptionExpiryReminderEmail,
  getBillingEmailBaseUrl,
} from '@/services/billing/email-templates';
import { sendBookingConfirmationEmail } from '@/lib/brevo/brevo';
import { sendAppointmentCancellationEmail } from '@/lib/brevo/appointment-cancellation';
import { sendCustomerAppointmentRescheduledEmail } from '@/lib/brevo/appointment-change-notifications';
import { sendBookingReviewRequestEmail } from '@/lib/brevo/review-email';
import { sendCustomerPortalCodeEmail } from '@/lib/brevo/customer-booking-portal';
import {
  sendLoyaltyCodeEmail,
  sendLoyaltyRedemptionEmail,
} from '@/lib/brevo/loyalty';
import { sendBarbershopDeletionCodeEmail } from '@/lib/brevo/barbershop-deletion';
import { renderMarketingEmail } from '@/lib/marketing/email-template';

export const EMAIL_TEST_TEMPLATES = [
  {
    id: 'billing.admin_request',
    category: 'Faturação',
    label: 'Novo pedido de subscrição (admin)',
  },
  {
    id: 'billing.payment_link',
    category: 'Faturação',
    label: 'Link de pagamento / renovação',
  },
  {
    id: 'billing.activated',
    category: 'Faturação',
    label: 'Subscrição ativada / renovada',
  },
  {
    id: 'billing.free_trial',
    category: 'Faturação',
    label: 'Ativação de período gratuito',
  },
  {
    id: 'billing.rejected',
    category: 'Faturação',
    label: 'Pedido de pagamento rejeitado',
  },
  {
    id: 'billing.receipt',
    category: 'Faturação',
    label: 'Comprovativo de pagamento',
  },
  {
    id: 'billing.expiry',
    category: 'Faturação',
    label: 'Aviso de subscrição a terminar',
  },
  {
    id: 'booking.confirmed',
    category: 'Marcações',
    label: 'Marcação confirmada',
  },
  {
    id: 'booking.pending',
    category: 'Marcações',
    label: 'Pedido de marcação pendente',
  },
  {
    id: 'booking.cancelled',
    category: 'Marcações',
    label: 'Marcação cancelada',
  },
  {
    id: 'booking.rescheduled',
    category: 'Marcações',
    label: 'Marcação alterada / reagendada',
  },
  { id: 'booking.review', category: 'Marcações', label: 'Pedido de avaliação' },
  {
    id: 'customer.portal_code',
    category: 'Cliente',
    label: 'Código de acesso à área de cliente',
  },
  {
    id: 'loyalty.access_code',
    category: 'Fidelização',
    label: 'Código de acesso à fidelização',
  },
  {
    id: 'loyalty.voucher',
    category: 'Fidelização',
    label: 'Voucher de recompensa',
  },
  {
    id: 'security.shop_deletion',
    category: 'Segurança',
    label: 'Código de confirmação de eliminação',
  },
  {
    id: 'auth.recovery_preview',
    category: 'Segurança',
    label: 'Pré-visualização de recuperação de palavra-passe',
  },
  {
    id: 'marketing.campaign',
    category: 'Marketing',
    label: 'Email de campanha / aniversário',
  },
  {
    id: 'support.notification',
    category: 'Suporte',
    label: 'Notificação de suporte',
  },
] as const;

export type EmailTestTemplateId = (typeof EMAIL_TEST_TEMPLATES)[number]['id'];

const baseUrl = getBillingEmailBaseUrl();
const dashboardUrl = new URL('/dashboard/billing', baseUrl).toString();
const future = new Date(Date.now() + 24 * 60 * 60_000);
const futureDate = future.toISOString().slice(0, 10);
const futureIso = future.toISOString();
const appointmentId = randomUUID();
const billingContext = {
  customerName: 'Cliente de teste',
  customerEmail: 'teste@example.com',
  barbershopName: 'Silentra Demo Barber',
  plan: 'pro' as const,
  billingInterval: 'month' as const,
  price: 9.9,
  originalPrice: 9.9,
  discountAmount: 0,
  currency: 'EUR',
  requestId: randomUUID(),
  requestType: 'RENEWAL' as const,
  createdAt: new Date().toISOString(),
  paymentLink: 'https://example.com/pagamento-teste',
  startedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString(),
  issuedAt: new Date().toISOString(),
  documentNumber: 'TEST-2026-0001',
  reason: 'Mensagem de teste — não foi efetuada qualquer cobrança.',
  adminUrl: new URL('/silentra-admin?tab=payment_requests', baseUrl).toString(),
  dashboardUrl,
};

async function sendRendered(
  to: string,
  subject: string,
  template: { html: string; text: string },
  senderPurpose: 'transactional' | 'billing' = 'transactional',
) {
  return sendBrevoEmail({
    to,
    subject,
    htmlContent: template.html,
    textContent: template.text,
    senderName: senderPurpose === 'billing' ? 'Silentra Billing' : 'Silentra',
    senderPurpose,
    contactPixelTrackingConsent: false,
  });
}

export async function sendEmailTest(
  templateId: EmailTestTemplateId,
  to: string,
) {
  switch (templateId) {
    case 'billing.admin_request':
      return sendRendered(
        to,
        'TESTE · Pedido de subscrição — Silentra',
        adminPaymentRequestEmail(billingContext),
        'billing',
      );
    case 'billing.payment_link':
      return sendRendered(
        to,
        'TESTE · Link de renovação — Silentra',
        customerPaymentLinkEmail(billingContext),
        'billing',
      );
    case 'billing.activated':
      return sendRendered(
        to,
        'TESTE · Renovação confirmada — Silentra',
        customerSubscriptionActivatedEmail(billingContext),
        'billing',
      );
    case 'billing.free_trial':
      return sendRendered(
        to,
        'TESTE · Período gratuito — Silentra',
        customerFreeTrialActivatedEmail(billingContext),
        'billing',
      );
    case 'billing.rejected':
      return sendRendered(
        to,
        'TESTE · Pedido rejeitado — Silentra',
        customerPaymentRejectedEmail(billingContext),
        'billing',
      );
    case 'billing.receipt':
      return sendRendered(
        to,
        'TESTE · Comprovativo — Silentra',
        customerPaymentReceiptEmail(billingContext),
        'billing',
      );
    case 'billing.expiry':
      return sendRendered(
        to,
        'TESTE · Subscrição a terminar — Silentra',
        customerSubscriptionExpiryReminderEmail({
          customerName: 'Cliente de teste',
          plan: 'pro',
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString(),
          daysRemaining: 3,
          locale: 'pt',
          dashboardUrl,
        }),
        'billing',
      );
    case 'booking.confirmed':
    case 'booking.pending': {
      const result = await sendBookingConfirmationEmail({
        to,
        clientName: 'Cliente de teste',
        serviceName: 'Corte clássico (teste)',
        servicePrice: 15,
        date: futureDate,
        time: '15:00',
        durationMinutes: 45,
        status: templateId === 'booking.pending' ? 'pending' : 'scheduled',
        appointmentId,
        barbershopName: 'Silentra Demo Barber',
        barbershopAddress: 'Aveiro, Portugal',
        language: 'pt',
      });
      return result.success
        ? { success: true, messageId: result.messageId }
        : { success: false, error: result.error };
    }
    case 'booking.cancelled':
      return sendAppointmentCancellationEmail({
        to,
        clientName: 'Cliente de teste',
        serviceName: 'Corte clássico (teste)',
        professionalName: 'Barbeiro de teste',
        dateHour: futureIso,
        appointmentId,
        barbershopName: 'Silentra Demo Barber',
        language: 'pt',
      });
    case 'booking.rescheduled':
      return sendCustomerAppointmentRescheduledEmail({
        to,
        customerName: 'Cliente de teste',
        barbershopName: 'Silentra Demo Barber',
        serviceName: 'Corte clássico (teste)',
        previousDateHour: new Date(
          Date.now() + 2 * 24 * 60 * 60_000,
        ).toISOString(),
        newDateHour: futureIso,
        appointmentId,
        status: 'scheduled',
        professionalName: 'Barbeiro de teste',
        language: 'pt',
      });
    case 'booking.review':
      return sendBookingReviewRequestEmail({
        to,
        clientName: 'Cliente de teste',
        serviceName: 'Corte clássico (teste)',
        barbershopName: 'Silentra Demo Barber',
        reviewUrl: new URL('/review/demo', baseUrl).toString(),
        language: 'pt',
      });
    case 'customer.portal_code':
      await sendCustomerPortalCodeEmail(to, '482913');
      return { success: true };
    case 'loyalty.access_code':
      await sendLoyaltyCodeEmail(to, '731924', 'Silentra Demo Barber', 'pt');
      return { success: true };
    case 'loyalty.voucher':
      await sendLoyaltyRedemptionEmail({
        email: to,
        customerName: 'Cliente de teste',
        barbershopName: 'Silentra Demo Barber',
        rewardName: 'Desconto de 10% (teste)',
        rewardDescription: 'Recompensa fictícia para testar o email.',
        pointsCost: 100,
        remainingPoints: 250,
        code: 'TEST-VOUCHER',
        qrPayload: 'silentra-test-voucher-token',
        expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
        language: 'pt',
      });
      return { success: true };
    case 'security.shop_deletion':
      await sendBarbershopDeletionCodeEmail({
        email: to,
        code: '583104',
        barbershopName: 'Silentra Demo Barber (teste)',
        language: 'pt',
      });
      return { success: true };
    case 'auth.recovery_preview': {
      const href = new URL(
        '/reset-password?token=test-token-invalid',
        baseUrl,
      ).toString();
      return sendBrevoEmail({
        to,
        subject: 'TESTE · Recuperação de palavra-passe — Silentra',
        senderName: 'Silentra',
        senderPurpose: 'transactional',
        contactPixelTrackingConsent: false,
        htmlContent:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px;color:#18181b"><p>SILENTRA</p><h1>Redefinir a tua palavra-passe</h1><p>Este é um email de teste. O botão usa um endereço fictício e não altera qualquer conta.</p><a href="' +
          href +
          '" style="display:inline-block;padding:14px 20px;background:#18181b;color:white;text-decoration:none;border-radius:10px">Pré-visualizar recuperação</a><p>TESTE — link sem validade.</p></div>',
        textContent:
          'TESTE — Recuperação de palavra-passe. O link é fictício e não altera qualquer conta.',
      });
    }
    case 'marketing.campaign': {
      const html = renderMarketingEmail({
        body: 'Temos novidades para ti. Esta é uma mensagem de teste da Silentra.',
        shopName: 'Silentra Demo Barber',
        bookingUrl: new URL('/barbershops', baseUrl).toString(),
        unsubscribeUrl: new URL(
          '/marketing/unsubscribe?token=test-token-invalid',
          baseUrl,
        ).toString(),
        kind: 'campaign',
      });
      return sendBrevoEmail({
        to,
        subject: 'TESTE · Novidades da tua barbearia',
        htmlContent: html,
        senderName: 'Silentra Demo Barber',
        senderPurpose: 'transactional',
        contactPixelTrackingConsent: false,
      });
    }
    case 'support.notification':
      return sendBrevoEmail({
        to,
        subject: 'TESTE · Atualização do suporte Silentra',
        senderName: 'Silentra Support',
        senderPurpose: 'support',
        contactPixelTrackingConsent: false,
        htmlContent:
          '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:30px;color:#18181b"><p>SILENTRA SUPPORT</p><h1>Temos uma atualização sobre o teu pedido</h1><p>Este é um email de teste para validar o design e a entrega das notificações de suporte.</p><p>Pedido de teste #TEST-1042 · Estado: Em acompanhamento</p></div>',
        textContent:
          'TESTE — Atualização do suporte Silentra. Pedido de teste #TEST-1042.',
      });
    default:
      throw new Error('EMAIL_TEST_TEMPLATE_NOT_SUPPORTED');
  }
}
