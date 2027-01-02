import { PLAN_NAMES } from '@/lib/billing/plan-features';
import { renderPanelRows } from '@/lib/email/design';
import { silentraEmail, type EmailTemplateAlias } from '@/lib/email/templates';
import type { BillingPlan } from '@/lib/stripe/constants';

export type BillingEmailContext = {
  customerName?: string | null;
  customerEmail?: string | null;
  barbershopName?: string | null;
  plan: Exclude<BillingPlan, 'free'>;
  billingInterval: 'month' | 'year';
  price: number;
  originalPrice?: number | null;
  discountAmount?: number | null;
  promotionCode?: string | null;
  campaignId?: string | null;
  campaignCycle?: number | null;
  currency?: string;
  requestId?: string | null;
  requestType?: 'NEW' | 'RENEWAL' | 'CHANGE' | null;
  createdAt?: string | null;
  paymentLink?: string | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  issuedAt?: string | null;
  documentNumber?: string | null;
  reason?: string | null;
  adminUrl?: string | null;
  dashboardUrl?: string | null;
};

export type SubscriptionExpiryReminderContext = {
  customerName?: string | null;
  plan: Exclude<BillingPlan, 'free'>;
  expiresAt: string;
  daysRemaining: 0 | 1 | 3;
  locale?: 'pt' | 'en';
  dashboardUrl?: string | null;
};

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function planLabel(plan: Exclude<BillingPlan, 'free'>) {
  return PLAN_NAMES[plan];
}

function intervalLabel(interval: 'month' | 'year') {
  return interval === 'year' ? 'Anual' : 'Mensal';
}

function money(value: number, currency = 'EUR') {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}

function dateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(date);
}

function reference(requestId: string | null | undefined) {
  return requestId
    ? requestId.replace(/-/g, '').slice(0, 8).toUpperCase()
    : '—';
}

function getBaseUrl() {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'https://barbers.silentra.me';

  try {
    const parsed = new URL(
      configured.startsWith('http://') || configured.startsWith('https://')
        ? configured
        : `https://${configured}`,
    );
    parsed.pathname = '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return 'https://barbers.silentra.me';
  }
}

/** The email in the shape the billing services send and log. */
function billingEmail(
  alias: EmailTemplateAlias,
  values: Record<string, string>,
  lang: 'pt' | 'en' = 'pt',
) {
  const email = silentraEmail(alias, values, { language: lang });
  return {
    subject: email.subject,
    html: email.htmlContent,
    text: email.textContent,
    templateId: email.templateId,
    templateVariables: email.templateVariables,
  };
}

function billingUrl(context: { dashboardUrl?: string | null }) {
  return (
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString()
  );
}

/** Renewal, discount and campaign rows, only when they apply. */
function detailRows(
  context: BillingEmailContext,
  options: { renewal?: boolean } = {},
) {
  const rows: Array<[string, string]> = [];
  if (options.renewal && context.requestType === 'RENEWAL')
    rows.push(['Tipo de pedido', 'Renovação antecipada']);
  if ((context.discountAmount ?? 0) > 0) {
    rows.push([
      'Preço original',
      money(context.originalPrice ?? context.price, context.currency),
    ]);
    if (context.promotionCode)
      rows.push(['Código promocional', context.promotionCode]);
    rows.push([
      'Desconto',
      `−${money(context.discountAmount ?? 0, context.currency)}`,
    ]);
  }
  if (context.campaignId === 'new-year-2027-pro' && context.campaignCycle)
    rows.push([
      'Campanha Ano Novo 2027',
      `Ciclo ${context.campaignCycle} de 3, depois 9,90 €/mês`,
    ]);
  return renderPanelRows(rows);
}

function commonValues(context: BillingEmailContext) {
  return {
    BILLING_INTERVAL: intervalLabel(context.billingInterval),
    CUSTOMER_NAME: context.customerName || 'Cliente',
    DASHBOARD_URL: billingUrl(context),
    PLAN_NAME: planLabel(context.plan),
    PRICE: money(context.price, context.currency),
    REQUEST_REFERENCE: reference(context.requestId),
  };
}

export function adminPaymentRequestEmail(context: BillingEmailContext) {
  return billingEmail('admin-order-review', {
    ...commonValues(context),
    CUSTOMER_NAME: context.customerName || context.customerEmail || 'Cliente',
    ADMIN_URL:
      safeUrl(context.adminUrl) ??
      new URL('/silentra-admin', getBaseUrl()).toString(),
    BARBERSHOP_NAME: context.barbershopName || '—',
    CREATED_AT: dateTime(context.createdAt),
    CUSTOMER_EMAIL: context.customerEmail || '—',
    REQUEST_TYPE:
      context.requestType === 'RENEWAL'
        ? 'Renovação antecipada'
        : context.requestType === 'CHANGE'
          ? 'Alteração de plano'
          : 'Nova subscrição',
    DETAIL_ROWS_HTML: detailRows(context),
  });
}

export function customerPaymentLinkEmail(context: BillingEmailContext) {
  return billingEmail('subscription-payment-ready', {
    ...commonValues(context),
    PAYMENT_LINK: safeUrl(context.paymentLink) || billingUrl(context),
    DETAIL_ROWS_HTML: detailRows(context, { renewal: true }),
  });
}

export function customerSubscriptionActivatedEmail(
  context: BillingEmailContext,
) {
  return billingEmail('subscription-active', {
    ...commonValues(context),
    STARTED_AT: dateTime(context.startedAt),
    EXPIRES_AT: dateTime(context.expiresAt),
    SUBSCRIPTION_EVENT:
      context.requestType === 'RENEWAL'
        ? 'Renovação confirmada'
        : 'Subscrição ativada',
    DETAIL_ROWS_HTML: detailRows(context),
  });
}

export function customerFreeTrialActivatedEmail(context: BillingEmailContext) {
  const values = commonValues(context);
  return billingEmail('free-trial-activation', {
    CUSTOMER_NAME: values.CUSTOMER_NAME,
    DASHBOARD_URL: values.DASHBOARD_URL,
    REQUEST_REFERENCE: values.REQUEST_REFERENCE,
    STARTED_AT: dateTime(context.startedAt),
    EXPIRES_AT: dateTime(context.expiresAt),
  });
}

export function customerPaymentRejectedEmail(context: BillingEmailContext) {
  return billingEmail('subscription-rejected', {
    ...commonValues(context),
    REASON:
      context.reason?.trim() ||
      'O pedido não cumpriu os critérios de validação.',
  });
}

export function customerPaymentReceiptEmail(context: BillingEmailContext) {
  return billingEmail('payment-confirmation', {
    ...commonValues(context),
    BARBERSHOP_NAME: context.barbershopName || '—',
    DOCUMENT_NUMBER: context.documentNumber || reference(context.requestId),
    ISSUED_AT: dateTime(context.issuedAt),
  });
}

export function customerSubscriptionExpiryReminderEmail(
  context: SubscriptionExpiryReminderContext,
) {
  const isEnglish = context.locale === 'en';
  const days = context.daysRemaining;
  const hasEnded = days === 0;
  const plan = planLabel(context.plan);
  const expiryDate = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'long',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(context.expiresAt));

  const copy = isEnglish
    ? {
        name: context.customerName?.trim() || 'there',
        title: hasEnded
          ? 'Your subscription has ended'
          : days === 1
            ? 'Your subscription ends tomorrow'
            : 'Your subscription ends in 3 days',
        intro: hasEnded
          ? `Your ${plan} access ended on ${expiryDate}. You can renew it in the billing area.`
          : `Renew ${plan} before ${expiryDate} to keep using every feature.`,
        left: hasEnded ? 'Ended' : days === 1 ? '1 day' : '3 days',
        status: hasEnded ? 'Paid access ended' : 'Renewal needed',
      }
    : {
        name: context.customerName?.trim() || 'Cliente',
        title: hasEnded
          ? 'A tua subscrição terminou'
          : days === 1
            ? 'A tua subscrição termina amanhã'
            : 'A tua subscrição termina daqui a 3 dias',
        intro: hasEnded
          ? `O teu acesso ao ${plan} terminou a ${expiryDate}. Podes renovar na área de faturação.`
          : `Renova o ${plan} até ${expiryDate} para continuares com todas as funcionalidades.`,
        left: hasEnded ? 'Terminada' : days === 1 ? '1 dia' : '3 dias',
        status: hasEnded ? 'Acesso pago terminado' : 'Renovação necessária',
      };

  return billingEmail(
    'subscription-renewal-notice',
    {
      CUSTOMER_NAME: copy.name,
      DASHBOARD_URL: billingUrl(context),
      DAYS_LABEL: copy.left,
      EXPIRY_DATE: expiryDate,
      EXPIRY_INTRO: copy.intro,
      EXPIRY_STATUS: copy.status,
      EXPIRY_TITLE: copy.title,
      PLAN_NAME: plan,
    },
    isEnglish ? 'en' : 'pt',
  );
}

export function getBillingEmailBaseUrl() {
  return getBaseUrl();
}
