import { renderPanelRows, renderPanelSection } from '@/lib/email/design';
import type { EmailTemplateAlias } from './index';

const SITE = 'https://barbers.silentra.me';

/** Fictional data for previews and contract tests. Never real customers. */
const common: Record<string, string> = {
  CUSTOMER_NAME: 'Tiago',
  CLIENT_NAME: 'Tiago',
  RECIPIENT_NAME: 'Rui',
  BARBERSHOP_NAME: 'Barbearia Exemplo',
  SHOP_NAME: 'Barbearia Exemplo',
  ORGANIZATION_NAME: 'Barbearia Exemplo',
  SERVICE_NAME: 'Corte e barba',
  SERVICE_PRICE: '18,00 €',
  AMOUNT: '18,00 €',
  PROFESSIONAL_NAME: 'Rui',
  BOOKING_DATE: '15 de janeiro de 2027',
  BOOKING_TIME: '19:00',
  BOOKING_DATE_TIME: '15 de janeiro de 2027 às 19:00',
  NEW_DATE_TIME: '15 de janeiro de 2027 às 19:00',
  PREVIOUS_DATE_TIME: '14 de janeiro de 2027 às 11:30',
  BARBERSHOP_ADDRESS: 'Rua de Exemplo 1, Lisboa',
  LOCATION_ADDRESS: 'Rua de Exemplo 1, Lisboa',
  APPOINTMENT_ID: '3f2a8c10-0000-4000-8000-000000000000',
  CUSTOMER_PORTAL_URL: `${SITE}/my-bookings`,
  DASHBOARD_URL: `${SITE}/dashboard`,
  BOOKING_URL: `${SITE}/barbershops`,
  ACCESS_CODE: '482913',
  PLAN_NAME: 'Barbers Pro',
  PRICE: '9,90 €',
  BILLING_INTERVAL: 'Mensal',
  REQUEST_REFERENCE: '4B7E21A9',
  STARTED_AT: '2/01/2027, 10:00',
  EXPIRES_AT: '2/02/2027, 10:00',
  ISSUED_AT: '2/01/2027, 10:00',
  CREATED_AT: '2/01/2027, 09:40',
};

const specific: Partial<Record<EmailTemplateAlias, Record<string, string>>> = {
  'booking-confirmation': {
    GOOGLE_CALENDAR_URL: 'https://calendar.google.com/',
    APPLE_CALENDAR_URL: SITE,
    GOOGLE_MAPS_URL: 'https://www.google.com/maps/',
    APPLE_MAPS_URL: 'https://maps.apple.com/',
    DETAIL_ROWS_HTML: renderPanelRows([
      ['Repetição', 'Esta série inclui 4 marcações. Vê todas as datas na tua área de cliente.'],
    ]),
  },
  'appointment-reminder': {
    REMINDER_MESSAGE: 'Faltam 24 horas para a tua marcação.',
    REMINDER_WINDOW: '24 horas',
  },
  'appointment-update': { STATUS_MESSAGE: 'A barbearia alterou o horário da tua marcação.' },
  'customer-feedback': { REVIEW_URL: SITE },
  'booking-waitlist-offer': {
    OFFER_DATE: '15 de janeiro de 2027',
    OFFER_TIME: '19:00',
    OFFER_EXPIRES_AT: '14 de janeiro às 18:30',
    DECLINE_URL: SITE,
  },
  'mbway-payment-request': {
    MBWAY_PHONE: '910 000 000',
    PAYMENT_DEADLINE: '18:45',
    PAYMENT_REPORT_URL: `${SITE}/my-bookings`,
  },
  'mbway-payment-reported': { PAYMENT_REPORTED_AT: '14/01/2027, 18:39' },
  'mbway-payment-expired': { PAYMENT_DEADLINE: '14/01/2027, 18:45' },
  'mbway-payment-rejected': { REJECTION_REASON: 'Não encontrámos nenhuma transferência com este valor.' },
  'special-hour-accepted': { CONFIRMATION_URL: SITE },
  'loyalty-voucher': {
    REWARD_NAME: 'Barba grátis',
    REWARD_DESCRIPTION: 'Recompensa de fidelização',
    POINTS_COST: '100',
    REMAINING_POINTS: '35',
    QR_CODE_URL: `${SITE}/qr-exemplo.png`,
    REDEMPTION_CODE: 'K7M2Q9',
    EXPIRES_AT: '15/01/2027, 20:00',
  },
  'marketplace-order-receipt': {
    ORDER_REFERENCE: '8C41D2',
    ORDER_DATE: '15 de janeiro de 2027',
    ORDER_ITEMS_HTML: renderPanelRows([
      ['2 × Pomada mate', '24,00 €'],
      ['1 × Óleo de barba', '14,50 €'],
    ]),
    ORDER_TOTAL: '38,50 €',
    FULFILLMENT_METHOD: 'Levantamento na barbearia',
    SHIPPING_ADDRESS: '—',
    SHIPPING_CITY: '—',
    SHIPPING_POSTAL_CODE: '—',
    TRACKING_URL: `${SITE}/marketplace`,
  },
  'marketplace-order-status': {
    ORDER_REFERENCE: '8C41D2',
    STATUS_SUBJECT: 'A tua encomenda está pronta',
    STATUS_MESSAGE: 'Já podes levantar a encomenda na barbearia.',
    TRACKING_URL: `${SITE}/marketplace`,
    TRACKING_NOTE: 'Leva a referência contigo.',
  },
  'new-booking-alert': {
    BOOKING_STATUS: 'A aguardar confirmação',
    CUSTOMER_PHONE: '910 000 000',
    CUSTOMER_EMAIL: 'cliente@example.com',
    DURATION_MINUTES: '45',
    DETAIL_ROWS_HTML: renderPanelRows([
      ['Pré-pagamento MB WAY', '18,00 €'],
      ['Validar até', '18:45'],
    ]),
  },
  'team-appointment-change': {
    EVENT_SUBJECT: 'Marcação remarcada: Tiago, 15 de janeiro às 19:00',
    EVENT_TITLE: 'Uma marcação mudou de hora.',
    EVENT_DESCRIPTION: 'Tiago remarcou a visita à Barbearia Exemplo.',
    DETAIL_ROWS_HTML: renderPanelRows([['Horário anterior', '14 de janeiro de 2027 às 11:30']]),
  },
  'enterprise-team-invitation': {
    INVITEE_NAME: 'Miguel',
    INVITER_NAME: 'Rui',
    ROLE_NAME: 'Barbeiro',
    SCOPE_DESCRIPTION: 'Todas as localizações',
    EXPIRY_HOURS: '72',
    INVITE_URL: SITE,
  },
  'team-account-setup-invitation': {
    INVITEE_NAME: 'miguel@example.com',
    ROLE_NAME: 'Barbeiro',
    SET_PASSWORD_URL: SITE,
  },
  'enterprise-periodic-report': {
    REPORT_FREQUENCY: 'semanal',
    PERIOD_LABEL: '4 a 10 de janeiro de 2027',
    OVERVIEW_ROWS_HTML: renderPanelRows([
      ['Receita', '1 240,00 €'],
      ['Marcações', '84'],
      ['Ocupação', '71,5%'],
      ['Faltas', '3'],
    ]),
    REPORT_SECTIONS_HTML:
      renderPanelSection('Por localização', [
        ['Cedofeita', '1 840,00 €, 96 marcações, ocupação 81,3%'],
        ['Matosinhos', '1 120,00 €, 58 marcações, ocupação 64,0%'],
      ]) +
      renderPanelSection('Serviços mais procurados', [
        ['Corte e barba', '71 marcações, 1 420,00 €'],
        ['Corte', '52 marcações, 780,00 €'],
      ]),
  },
  'auth-password-reset': { RESET_URL: SITE },
  'support-notification': {
    NOTIFICATION_TITLE: 'Tens uma nova mensagem da equipa Silentra',
    NOTIFICATION_DESCRIPTION: 'Respondemos à tua conversa de suporte.',
    MESSAGE_EXCERPT:
      'Olá, Rui.\nJá conseguimos ver o que se passava com o horário de sábado. Confirma se agora aparece bem na agenda.',
    CONVERSATION_URL: `${SITE}/dashboard/suporte`,
  },
  'admin-order-review': {
    ADMIN_URL: SITE,
    CUSTOMER_EMAIL: 'cliente@example.com',
    REQUEST_TYPE: 'Nova subscrição',
  },
  'subscription-payment-ready': {
    PAYMENT_LINK: SITE,
    DETAIL_ROWS_HTML: renderPanelRows([['Campanha Ano Novo 2027', 'Ciclo 1 de 3, depois 9,90 €/mês']]),
  },
  'subscription-active': { SUBSCRIPTION_EVENT: 'Subscrição ativada' },
  'free-trial-activation': { EXPIRES_AT: '16/01/2027, 10:00' },
  'subscription-rejected': { REASON: 'O comprovativo não corresponde ao valor do pedido.' },
  'payment-confirmation': { DOCUMENT_NUMBER: 'SB-2027-0001' },
  'subscription-renewal-notice': {
    DAYS_LABEL: '3 dias',
    EXPIRY_DATE: '5 de janeiro de 2027',
    EXPIRY_INTRO: 'Renova agora para continuares a usar tudo o que o plano inclui.',
    EXPIRY_STATUS: 'Por renovar',
    EXPIRY_TITLE: 'A tua subscrição termina daqui a 3 dias',
  },
  'enterprise-quote-request': {
    CONTACT_NAME: 'Rui Exemplo',
    CONTACT_EMAIL: 'rui@example.com',
    CONTACT_PHONE: '910 000 000',
    LOCATION_COUNT: '3',
    PROFESSIONAL_COUNT: '14',
    REQUESTED_SERVICES: 'Agenda multi-localização, comissões',
    REQUIREMENTS: 'Migrar a agenda atual antes da primavera.',
    CRM_URL: SITE,
  },
  'enterprise-quote-ready': {
    QUOTE_REFERENCE: 'ENT-2027-004',
    VALID_UNTIL: '29 de janeiro de 2027',
    QUOTE_URL: SITE,
  },
  'marketing-campaign': {
    CAMPAIGN_SUBJECT: 'Horários novos ao sábado',
    CAMPAIGN_TITLE: 'Agora também ao sábado.',
    BODY_HTML:
      '<p style="margin:0 0 16px;">Olá, Tiago.</p><p style="margin:0;">A partir de 16 de janeiro estamos abertos ao sábado de manhã. Escolhe a tua hora antes que encha.</p>',
    UNSUBSCRIBE_URL: SITE,
  },
  'custom-marketing-automation': {
    EMAIL_SUBJECT: 'Já passou um mês',
    EMAIL_BODY_HTML:
      '<p style="margin:0;">Já passou um mês desde o teu último corte. Queres marcar o próximo?</p>',
    UNSUBSCRIBE_URL: SITE,
  },
};

export function sampleValues(alias: EmailTemplateAlias): Record<string, string> {
  return { ...common, ...specific[alias] };
}
