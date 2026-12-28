import { randomUUID } from 'node:crypto';
import { sendEmail } from '@/lib/email/transport';
import { sendResendTemplateEmail } from '@/lib/email/resend';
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
] as const;

export type EmailTestTemplateId = (typeof EMAIL_TEST_TEMPLATES)[number]['id'];

const baseUrl = getBillingEmailBaseUrl();
const dashboardUrl = new URL('/dashboard/billing', baseUrl).toString();
const future = new Date(Date.now() + 24 * 60 * 60_000);
const futureDate = future.toISOString().slice(0, 10);
const futureIso = future.toISOString();
const appointmentId = randomUUID();
const RESEND_TEMPLATE_TEST_DATA: Record<string, { id: string; variables: Record<string, string | number> }> = {
  'resend.auth-password-reset': {
    id: '15939f75-2941-490b-9862-536a68b2a21e',
    variables: { RESET_URL: new URL('/reset-password?token=invalid-preview-token', baseUrl).toString() },
  },
  'resend.security-shop-deletion': {
    id: '17bc20d3-ffde-48ad-a66e-e584eafd28da',
    variables: { BARBERSHOP_NAME: 'Silentra Demo Barber (teste)', ACCESS_CODE: '583104' },
  },
  'resend.loyalty-voucher': {
    id: 'b508d233-21ba-4c20-bf0c-7e16dbbae59f',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      REWARD_NAME: 'Desconto de 10% (teste)',
      REWARD_DESCRIPTION: 'Recompensa fictícia para testar o email.',
      POINTS_COST: '100',
      REMAINING_POINTS: '250',
      QR_CODE_URL: new URL('/api/loyalty/redemption/qr?token=silentratestvoucher', baseUrl).toString(),
      REDEMPTION_CODE: 'TEST-VOUCHER',
      EXPIRES_AT: futureIso,
    },
  },
  'resend.loyalty-access-code': {
    id: 'ef25f201-6fc3-4f25-bd7d-99be90a7219c',
    variables: { BARBERSHOP_NAME: 'Silentra Demo Barber', ACCESS_CODE: '731924' },
  },
  'resend.customer-portal-code': {
    id: '6e609344-8f4d-403f-ab66-9a73c49a794d',
    variables: { ACCESS_CODE: '482913' },
  },
  'resend.admin-order-review': {
    id: '1962aa21-6b62-42cd-b52e-54470552c4cc',
    variables: {
      ADMIN_URL: new URL('/silentra-admin?tab=payment_requests', baseUrl).toString(),
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      BILLING_INTERVAL: 'Mensal',
      CREATED_AT: futureIso,
      CUSTOMER_EMAIL: 'teste@example.com',
      CUSTOMER_NAME: 'Cliente de teste',
      DISCOUNT_AMOUNT: '0,00 €',
      ORIGINAL_PRICE: '9,90 €',
      PLAN_NAME: 'Pro',
      PRICE: '9,90 €',
      PROMOTION_CODE: '—',
      REQUEST_REFERENCE: 'TEST-2026-0001',
      REQUEST_TYPE: 'RENOVAÇÃO',
    },
  },
  'resend.new-booking-alert': {
    id: 'dc140a23-672c-4937-bc45-3e1800e5f905',
    variables: {
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      BOOKING_STATUS: 'Confirmada',
      CUSTOMER_NAME: 'Cliente de teste',
      CUSTOMER_PHONE: '+351 900 000 000',
      CUSTOMER_EMAIL: 'teste@example.com',
      SERVICE_NAME: 'Corte clássico (teste)',
      BOOKING_DATE: futureDate,
      BOOKING_TIME: '15:00',
      DURATION_MINUTES: '45',
      LOCATION_NAME: 'Loja principal',
      LOCATION_ADDRESS: 'Aveiro, Portugal',
      PREPAYMENT_AMOUNT: '0,00 €',
      PREPAYMENT_EXPIRES_AT: '—',
      SERIES_COUNT: '1',
      APPOINTMENT_ID: appointmentId,
      DASHBOARD_URL: new URL('/dashboard/agenda', baseUrl).toString(),
    },
  },
  'resend.customer-feedback': {
    id: 'a3126978-7166-4b28-b697-720669ba977f',
    variables: {
      CLIENT_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      REVIEW_URL: new URL('/barbershops/demo/review', baseUrl).toString(),
    },
  },
  'resend.appointment-update': {
    id: '587e0ed0-3c22-4045-9eb5-dbca466c8846',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      PROFESSIONAL_NAME: 'Barbeiro de teste',
      PREVIOUS_DATE_TIME: new Date(Date.now() + 2 * 86400000).toISOString(),
      NEW_DATE_TIME: futureIso,
      STATUS_MESSAGE: 'A tua marcação foi reagendada para a nova data indicada.',
      APPOINTMENT_ID: appointmentId,
      CUSTOMER_PORTAL_URL: new URL('/my-bookings', baseUrl).toString(),
    },
  },
  'resend.appointment-cancellation': {
    id: 'ba8b785d-509a-46bf-a58f-ecc78caa21a3',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      PROFESSIONAL_NAME: 'Barbeiro de teste',
      BOOKING_DATE_TIME: futureIso,
      APPOINTMENT_ID: appointmentId,
    },
  },
  'resend.booking-pending-confirmation': {
    id: '506e7a45-2020-467d-b5a0-87fafc31de83',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      SERVICE_PRICE: '15,00 €',
      BOOKING_DATE: futureDate,
      BOOKING_TIME: '15:00',
      BARBERSHOP_ADDRESS: 'Aveiro, Portugal',
      APPOINTMENT_ID: appointmentId,
      RECURRING_NOTE: 'Marcação de teste, sem recorrência.',
      CUSTOMER_PORTAL_URL: new URL('/my-bookings', baseUrl).toString(),
    },
  },
  'resend.booking-confirmation': {
    id: '6ac87d25-2cb4-42f4-a342-66f520ffe513',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      SERVICE_PRICE: '15,00 €',
      BOOKING_DATE: futureDate,
      BOOKING_TIME: '15:00',
      BARBERSHOP_ADDRESS: 'Aveiro, Portugal',
      APPOINTMENT_ID: appointmentId,
      RECURRING_NOTE: 'Marcação de teste, sem recorrência.',
      CUSTOMER_PORTAL_URL: new URL('/my-bookings', baseUrl).toString(),
      GOOGLE_CALENDAR_URL: 'https://calendar.google.com/calendar/render?action=TEMPLATE',
      APPLE_CALENDAR_URL: new URL('/calendar/test.ics', baseUrl).toString(),
      GOOGLE_MAPS_URL: 'https://maps.google.com/?q=Aveiro',
      APPLE_MAPS_URL: 'https://maps.apple.com/?q=Aveiro',
    },
  },
  'resend.subscription-renewal-notice': {
    id: 'a2d899e6-caf0-4af8-a4e7-26f64eefaa20',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      DAYS_LABEL: '3 dias',
      DAYS_REMAINING: '3',
      EXPIRY_DATE: futureDate,
      EXPIRY_INTRO: 'A tua subscrição aproxima-se do fim.',
      EXPIRY_STATUS: 'Ação necessária',
      EXPIRY_TITLE: 'A tua subscrição termina em breve',
      PLAN_NAME: 'Pro',
    },
  },
  'resend.payment-confirmation': {
    id: '50acc6aa-924d-47ed-b0df-2f3792f9e535',
    variables: {
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      BILLING_INTERVAL: 'Mensal',
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      DOCUMENT_NUMBER: 'TEST-2026-0001',
      ISSUED_AT: futureIso,
      PLAN_NAME: 'Pro',
      PRICE: '9,90 €',
      REQUEST_REFERENCE: 'TEST-2026-0001',
    },
  },
  'resend.subscription-rejected': {
    id: '7c45a801-7023-4154-bf4c-e586c6d47b12',
    variables: {
      BILLING_INTERVAL: 'Mensal',
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      PLAN_NAME: 'Pro',
      PRICE: '9,90 €',
      REASON: 'Este é um motivo fictício para testar o email.',
      REQUEST_REFERENCE: 'TEST-2026-0001',
    },
  },
  'resend.free-trial-activation': {
    id: '96dbf489-39a0-44fe-a438-62eed2ec4008',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      EXPIRES_AT: new Date(Date.now() + 14 * 86400000).toISOString(),
      REQUEST_REFERENCE: 'TEST-TRIAL-2026',
      STARTED_AT: new Date().toISOString(),
    },
  },
  'resend.subscription-active': {
    id: '35076b6f-b59b-45a0-bb04-83fc6f0b1796',
    variables: {
      BILLING_INTERVAL: 'Mensal',
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      EXPIRES_AT: new Date(Date.now() + 30 * 86400000).toISOString(),
      PLAN_NAME: 'Pro',
      PRICE: '9,90 €',
      REQUEST_REFERENCE: 'TEST-2026-0001',
      STARTED_AT: new Date().toISOString(),
      SUBSCRIPTION_EVENT: 'Ativação de teste',
    },
  },
  'resend.subscription-payment-ready': {
    id: 'e1403057-e971-4755-92de-6d3772d853c2',
    variables: {
      BILLING_INTERVAL: 'Mensal',
      CUSTOMER_NAME: 'Cliente de teste',
      DASHBOARD_URL: dashboardUrl,
      DISCOUNT_AMOUNT: '0,00 €',
      ORIGINAL_PRICE: '9,90 €',
      PAYMENT_LINK: 'https://example.com/pagamento-teste',
      PLAN_NAME: 'Pro',
      PRICE: '9,90 €',
      PROMOTION_CODE: '—',
      REQUEST_REFERENCE: 'TEST-2026-0001',
    },
  },
  'resend.appointment-reminder': {
    id: '1c6d50f4-8068-4eaf-922f-180896505bbc',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      PROFESSIONAL_NAME: 'Barbeiro de teste',
      BOOKING_DATE: futureDate,
      BOOKING_TIME: '15:00',
      BARBERSHOP_ADDRESS: 'Aveiro, Portugal',
      REMINDER_MESSAGE: 'A tua marcação está quase a chegar.',
      REMINDER_WINDOW: '24 horas',
    },
  },
  'resend.booking-waitlist-offer': {
    id: 'c059ab89-6cbc-4467-8e29-12e00516055b',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      SERVICE_NAME: 'Corte clássico (teste)',
      PROFESSIONAL_NAME: 'Barbeiro de teste',
      OFFER_DATE: futureDate,
      OFFER_TIME: '15:00',
      OFFER_EXPIRES_AT: new Date(Date.now() + 2 * 3600000).toISOString(),
      BOOKING_URL: new URL('/barbershops/demo', baseUrl).toString(),
      DECLINE_URL: new URL('/waitlist/decline?token=invalid-preview-token', baseUrl).toString(),
    },
  },
  'resend.enterprise-periodic-report': {
    id: '173c8e00-8b7a-457f-b1aa-8cb177cf6f8e',
    variables: {
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      REPORT_FREQUENCY: 'Semanal',
      PERIOD_LABEL: '21–28 dezembro 2026',
      OVERVIEW_ROWS_HTML: '<tr><td>Marcações</td><td>24</td></tr><tr><td>Receita</td><td>240,00 €</td></tr>',
      REPORT_SECTIONS_HTML: '<h2>Atividade</h2><p>Dados fictícios para pré-visualização.</p>',
      DASHBOARD_URL: new URL('/dashboard/enterprise', baseUrl).toString(),
      REPORT_NOTE: 'Relatório de teste com dados fictícios.',
    },
  },
  'resend.marketing-campaign': {
    id: '54923811-6e68-4934-b6be-0d1e6fdea132',
    variables: {
      CAMPAIGN_SUBJECT: 'TESTE · Novidades da tua barbearia',
      SHOP_NAME: 'Silentra Demo Barber',
      CAMPAIGN_LABEL: 'NOVIDADES DA BARBEARIA',
      CAMPAIGN_TITLE: 'Uma mensagem para ti.',
      CAMPAIGN_INTRO: 'Esta é uma pré-visualização de teste, sem campanha real.',
      BODY_HTML: '<p>Temos novidades para ti. Esta é uma mensagem de teste da Silentra.</p>',
      BOOKING_URL: new URL('/barbershops', baseUrl).toString(),
      UNSUBSCRIBE_URL: new URL('/marketing/unsubscribe?token=invalid-preview-token', baseUrl).toString(),
    },
  },
  'resend.support-notification': {
    id: 'e1f46f58-f14c-48be-a79a-a253323d8988',
    variables: {
      RECIPIENT_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      NOTIFICATION_TITLE: 'Atualização do pedido de suporte',
      NOTIFICATION_DESCRIPTION: 'A equipa Silentra respondeu à tua mensagem.',
      MESSAGE_EXCERPT: 'Obrigado pelo contacto. Estamos a acompanhar o teu pedido.',
      CONVERSATION_URL: new URL('/dashboard/suporte', baseUrl).toString(),
      ACTION_LABEL: 'Abrir conversa',
      TICKET_REFERENCE: 'TEST-1042',
    },
  },
  'resend.team-appointment-change': {
    id: 'c81b1271-0e5d-47cb-8795-6378acda411b',
    variables: {
      EVENT_SUBJECT: 'Marcação alterada',
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      EVENT_TITLE: 'Alteração de marcação',
      EVENT_DESCRIPTION: 'Os detalhes da marcação foram atualizados.',
      SERVICE_NAME: 'Corte clássico (teste)',
      PREVIOUS_SERVICE_NAME: 'Corte simples (teste)',
      PROFESSIONAL_NAME: 'Barbeiro de teste',
      PREVIOUS_PROFESSIONAL_NAME: 'Outro barbeiro (teste)',
      LOCATION_NAME: 'Loja principal',
      PREVIOUS_LOCATION_NAME: 'Loja secundária',
      LOCATION_ADDRESS: 'Aveiro, Portugal',
      PREVIOUS_DATE_TIME: new Date(Date.now() + 2 * 86400000).toISOString(),
      BOOKING_DATE_TIME: futureIso,
      APPOINTMENT_ID: appointmentId,
      DASHBOARD_URL: new URL('/dashboard/agenda', baseUrl).toString(),
    },
  },
  'resend.enterprise-team-invitation': {
    id: '082fd813-e3d8-4182-863f-d0fb0c340e7f',
    variables: {
      INVITEE_NAME: 'Membro de teste',
      ORGANIZATION_NAME: 'Silentra Demo Barber',
      INVITER_NAME: 'Administrador de teste',
      ROLE_NAME: 'Barbeiro',
      SCOPE_DESCRIPTION: 'Acesso à loja principal',
      EXPIRY_HOURS: '168',
      INVITE_URL: new URL('/team-invite/accept#invalid-preview-token', baseUrl).toString(),
    },
  },
  'resend.enterprise-quote-request': {
    id: '33998e94-3112-452d-8985-29bdf4be71f4',
    variables: {
      ORGANIZATION_NAME: 'Silentra Demo Barber',
      CONTACT_NAME: 'Contacto de teste',
      CONTACT_EMAIL: 'teste@example.com',
      CONTACT_PHONE: '+351 900 000 000',
      LOCATION_COUNT: '2',
      PROFESSIONAL_COUNT: '12',
      REQUESTED_SERVICES: 'Gestão multi-localização, marcações e relatórios',
      REQUIREMENTS: 'Pedido fictício para pré-visualização do template.',
      CRM_URL: new URL('/silentra-admin/enterprise', baseUrl).toString(),
    },
  },
  'resend.marketplace-order-receipt': {
    id: '258b0725-5908-4c06-80d2-cd8a5f4f3e63',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      ORDER_REFERENCE: 'TEST-ORDER-1042',
      ORDER_DATE: futureDate,
      ORDER_ITEMS_HTML: '<tr><td>Produto de teste</td><td>1</td><td>19,90 €</td></tr>',
      ORDER_TOTAL: '19,90 €',
      FULFILLMENT_METHOD: 'Levantamento na loja',
      SHIPPING_ADDRESS: 'Rua de Teste, 10',
      SHIPPING_CITY: 'Aveiro',
      SHIPPING_POSTAL_CODE: '3800-000',
      TRACKING_URL: new URL('/marketplace/track?token=invalid-preview-token', baseUrl).toString(),
    },
  },
  'resend.marketplace-order-status': {
    id: '3bac062b-8b3c-4dd8-b0a3-c1f0b9d1103c',
    variables: {
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      ORDER_REFERENCE: 'TEST-ORDER-1042',
      STATUS_SUBJECT: 'A tua encomenda foi preparada',
      STATUS_MESSAGE: 'A encomenda de teste está pronta para levantamento.',
      TRACKING_URL: new URL('/marketplace/track?token=invalid-preview-token', baseUrl).toString(),
      TRACKING_NOTE: 'Link fictício, sem acesso a uma encomenda real.',
    },
  },
  'resend.custom-marketing-automation': {
    id: 'f9b6bc53-69dd-4def-b718-3a3a34ecd339',
    variables: {
      EMAIL_SUBJECT: 'TESTE · Mensagem automática da tua barbearia',
      CUSTOMER_NAME: 'Cliente de teste',
      BARBERSHOP_NAME: 'Silentra Demo Barber',
      EMAIL_BODY_HTML: '<p>Esta é uma mensagem de teste de uma automação personalizada.</p>',
      BOOKING_URL: new URL('/barbershops', baseUrl).toString(),
      UNSUBSCRIBE_URL: new URL('/marketing/unsubscribe?token=invalid-preview-token', baseUrl).toString(),
    },
  },
};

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
    senderName: senderPurpose === 'billing' ? 'Silentra Billing' : 'Silentra',
    senderPurpose,
    contactPixelTrackingConsent: false,
  });
}

export async function sendEmailTest(
  templateId: EmailTestTemplateId,
  to: string,
) {
  const resendTemplate = RESEND_TEMPLATE_TEST_DATA[templateId];
  if (resendTemplate) {
    return sendResendTemplateEmail({
      to,
      templateId: resendTemplate.id,
      variables: resendTemplate.variables,
      tags: [
        { name: 'category', value: 'template-preview' },
        { name: 'template', value: templateId.replace('resend.', '') },
      ],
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
      return sendEmail({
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
      return sendEmail({
        to,
        subject: 'TESTE · Novidades da tua barbearia',
        htmlContent: html,
        senderName: 'Silentra Demo Barber',
        senderPurpose: 'transactional',
        contactPixelTrackingConsent: false,
      });
    }
    case 'support.notification':
      return sendEmail({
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
