import { randomUUID } from 'node:crypto';
import { sendEmail } from '@/lib/email/transport';
import {
  EMAIL_TEMPLATES,
  silentraEmail,
  type EmailTemplateAlias,
} from '@/lib/email/templates';
import { sampleValues } from '@/lib/email/templates/samples';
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
import { sendBookingConfirmationEmail } from '@/lib/email/booking-confirmation';
import { sendAppointmentCancellationEmail } from '@/lib/email/appointment-cancellation';
import { sendCustomerAppointmentRescheduledEmail } from '@/lib/email/appointment-change-notifications';
import { sendBookingReviewRequestEmail } from '@/lib/email/review-email';
import { sendCustomerPortalCodeEmail } from '@/lib/email/customer-booking-portal';
import {
  sendLoyaltyCodeEmail,
  sendLoyaltyRedemptionEmail,
} from '@/lib/email/loyalty';
import { sendBarbershopDeletionCodeEmail } from '@/lib/email/barbershop-deletion';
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
  { id: 'resend.auth-password-reset', category: 'Templates Resend', label: 'Recuperação de palavra-passe' },
  { id: 'resend.security-shop-deletion', category: 'Templates Resend', label: 'Confirmação de eliminação da barbearia' },
  { id: 'resend.loyalty-voucher', category: 'Templates Resend', label: 'Voucher de fidelização' },
  { id: 'resend.loyalty-access-code', category: 'Templates Resend', label: 'Código de fidelização' },
  { id: 'resend.customer-portal-code', category: 'Templates Resend', label: 'Código da área de cliente' },
  { id: 'resend.admin-order-review', category: 'Templates Resend', label: 'Pedido de subscrição (admin)' },
  { id: 'resend.new-booking-alert', category: 'Templates Resend', label: 'Nova marcação (barbeiro)' },
  { id: 'resend.customer-feedback', category: 'Templates Resend', label: 'Pedido de avaliação' },
  { id: 'resend.appointment-update', category: 'Templates Resend', label: 'Marcação atualizada' },
  { id: 'resend.appointment-cancellation', category: 'Templates Resend', label: 'Marcação cancelada' },
  { id: 'resend.booking-pending-confirmation', category: 'Templates Resend', label: 'Pedido de marcação pendente' },
  { id: 'resend.booking-confirmation', category: 'Templates Resend', label: 'Marcação confirmada' },
  { id: 'resend.subscription-renewal-notice', category: 'Templates Resend', label: 'Aviso de renovação' },
  { id: 'resend.payment-confirmation', category: 'Templates Resend', label: 'Pagamento confirmado' },
  { id: 'resend.subscription-rejected', category: 'Templates Resend', label: 'Pedido de subscrição rejeitado' },
  { id: 'resend.free-trial-activation', category: 'Templates Resend', label: 'Ativação de período gratuito' },
  { id: 'resend.subscription-active', category: 'Templates Resend', label: 'Subscrição ativa' },
  { id: 'resend.subscription-payment-ready', category: 'Templates Resend', label: 'Pagamento disponível' },
  { id: 'resend.appointment-reminder', category: 'Templates Resend', label: 'Lembrete de marcação' },
  { id: 'resend.booking-waitlist-offer', category: 'Templates Resend', label: 'Oferta de vaga em lista de espera' },
  { id: 'resend.enterprise-periodic-report', category: 'Templates Resend', label: 'Relatório Enterprise' },
  { id: 'resend.marketing-campaign', category: 'Templates Resend', label: 'Campanha de marketing' },
  { id: 'resend.support-notification', category: 'Templates Resend', label: 'Notificação de suporte' },
  { id: 'resend.team-appointment-change', category: 'Templates Resend', label: 'Alteração de marcação (equipa)' },
  { id: 'resend.enterprise-team-invitation', category: 'Templates Resend', label: 'Convite para equipa Enterprise' },
  { id: 'resend.enterprise-quote-request', category: 'Templates Resend', label: 'Pedido de orçamento Enterprise' },
  { id: 'resend.marketplace-order-receipt', category: 'Templates Resend', label: 'Comprovativo de encomenda Marketplace' },
  { id: 'resend.marketplace-order-status', category: 'Templates Resend', label: 'Estado de encomenda Marketplace' },
  { id: 'resend.custom-marketing-automation', category: 'Templates Resend', label: 'Automação de marketing personalizada' },
  { id: 'resend.mbway-payment-request', category: 'Templates Resend', label: 'Pré-pagamento MB WAY por pagar' },
  { id: 'resend.mbway-payment-reported', category: 'Templates Resend', label: 'Pagamento MB WAY comunicado (cliente)' },
  { id: 'resend.mbway-payment-to-review', category: 'Templates Resend', label: 'Pagamento MB WAY por confirmar (barbearia)' },
  { id: 'resend.mbway-payment-expired', category: 'Templates Resend', label: 'Prazo MB WAY terminado' },
  { id: 'resend.mbway-payment-rejected', category: 'Templates Resend', label: 'Pagamento MB WAY não encontrado' },
  { id: 'resend.special-hour-accepted', category: 'Templates Resend', label: 'Horário especial aceite' },
  { id: 'resend.special-hour-declined', category: 'Templates Resend', label: 'Horário especial recusado' },
  { id: 'resend.special-hour-unanswered', category: 'Templates Resend', label: 'Horário especial sem resposta' },
  { id: 'resend.special-hour-not-confirmed', category: 'Templates Resend', label: 'Horário especial não confirmado' },
  { id: 'resend.special-hour-confirmed', category: 'Templates Resend', label: 'Horário especial confirmado' },
  { id: 'resend.team-account-setup-invitation', category: 'Templates Resend', label: 'Ativação de conta da equipa' },
  { id: 'resend.enterprise-quote-ready', category: 'Templates Resend', label: 'Proposta Enterprise pronta' },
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
  return sendEmail({
    to,
    subject,
    htmlContent: template.html,
    textContent: template.text,
    senderPurpose,
    contactPixelTrackingConsent: false,
  });
}

export async function sendEmailTest(
  templateId: EmailTestTemplateId,
  to: string,
) {
  if (templateId.startsWith('resend.')) {
    const alias = templateId.slice('resend.'.length) as EmailTemplateAlias;
    return sendEmail({
      to,
      ...silentraEmail(alias, sampleValues(alias)),
      senderPurpose: EMAIL_TEMPLATES[alias].sender,
      contactPixelTrackingConsent: false,
    });
  }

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
        barbershopId: null,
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
        barbershopId: null,
        barbershopName: 'Silentra Demo Barber',
        language: 'pt',
      });
    case 'booking.rescheduled':
      return sendCustomerAppointmentRescheduledEmail({
        to,
        customerName: 'Cliente de teste',
        barbershopId: null,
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
        barbershopId: null,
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
        barbershopId: null,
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
    case 'auth.recovery_preview':
      return sendEmail({
        to,
        ...silentraEmail(
          'auth-password-reset',
          {
            RESET_URL: new URL(
              '/reset-password?token=test-token-invalid',
              baseUrl,
            ).toString(),
          },
          { useTemplate: false },
        ),
        subject: 'TESTE · Recuperação de palavra-passe',
        senderPurpose: 'security',
        contactPixelTrackingConsent: false,
      });
    case 'marketing.campaign': {
      const subject = 'TESTE · Novidades da tua barbearia';
      const { htmlContent, textContent } = renderMarketingEmail({
        subject,
        title: 'Uma mensagem para ti.',
        body: 'Temos novidades para ti. Esta é uma mensagem de teste da Silentra.',
        shopName: 'Silentra Demo Barber',
        bookingUrl: new URL('/barbershops', baseUrl).toString(),
        unsubscribeUrl: new URL(
          '/marketing/unsubscribe?token=test-token-invalid',
          baseUrl,
        ).toString(),
        kind: 'campaign',
      });
      return sendEmail({
        to,
        subject,
        htmlContent,
        textContent,
        senderPurpose: 'marketing',
        contactPixelTrackingConsent: false,
      });
    }
    case 'support.notification':
      return sendEmail({
        to,
        ...silentraEmail(
          'support-notification',
          sampleValues('support-notification'),
          { useTemplate: false },
        ),
        subject: 'TESTE · Atualização do suporte Silentra',
        senderPurpose: 'support',
        contactPixelTrackingConsent: false,
      });
    default:
      throw new Error('EMAIL_TEST_TEMPLATE_NOT_SUPPORTED');
  }
}
