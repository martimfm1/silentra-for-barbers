import { PLAN_NAMES } from '@/lib/billing/plan-features';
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

function escapeHtml(value: string) {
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

function htmlFragmentToPlainText(value: string) {
  const withoutTags: string[] = [];
  let insideTag = false;

  for (const character of value) {
    if (character === '<') {
      insideTag = true;
      continue;
    }
    if (character === '>' && insideTag) {
      insideTag = false;
      withoutTags.push('\n');
      continue;
    }
    if (!insideTag) withoutTags.push(character);
  }

  const entities: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&#x27;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
  };
  const source = withoutTags.join('');
  const decoded: string[] = [];

  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '&') {
      const semicolon = source.indexOf(';', index + 1);
      if (semicolon !== -1 && semicolon - index <= 6) {
        const entity = source.slice(index, semicolon + 1);
        const replacement = entities[entity];
        if (replacement !== undefined) {
          decoded.push(replacement);
          index = semicolon;
          continue;
        }
      }
    }
    decoded.push(source[index]);
  }

  let result = '';
  let pendingSpace = false;
  for (const character of decoded.join('')) {
    if (character === ' ' || character === '\t' || character === '\r') {
      pendingSpace = true;
      continue;
    }
    if (character === '\n') {
      while (result.endsWith(' ')) result = result.slice(0, -1);
      if (result && !result.endsWith('\n')) result += '\n';
      pendingSpace = false;
      continue;
    }
    if (pendingSpace && result && !result.endsWith('\n')) result += ' ';
    result += character;
    pendingSpace = false;
  }

  return result.trim();
}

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

function shell(input: {
  preheader: string;
  title: string;
  eyebrow: string;
  intro: string;
  content: string;
  cta?: { label: string; href: string };
  footer?: string;
  lang?: 'pt' | 'en';
  resendTemplate?: { id: string; variables: Record<string, string | number> };
}) {
  const ctaHref = input.cta ? safeUrl(input.cta.href) : null;

  // Billing templates provide message content only. The shared Resend renderer
  // owns the single brand header, card, footer and responsive email layout.
  return {
    html: `<!doctype html>
<html lang="${input.lang === 'en' ? 'en' : 'pt-PT'}">
  <body>
    <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;color:transparent">${escapeHtml(input.preheader)}</span>
    <h1 style="margin:0 0 13px;font-size:29px;line-height:1.13;letter-spacing:-.045em;color:#09090b">${escapeHtml(input.title)}</h1>
    <p style="margin:0;color:#52525b;font-size:15px;line-height:1.75">${input.intro}</p>
    <div style="margin-top:26px;padding:20px;background:#fafafa;border:1px solid #eeeeef;border-radius:15px">${input.content}</div>
    ${
      ctaHref
        ? `<div style="margin-top:26px">
          <a href="${escapeHtml(ctaHref)}" style="display:block;padding:15px 20px;background:#18181b;color:#ffffff;text-decoration:none;border-radius:12px;font-size:14px;font-weight:750;text-align:center;letter-spacing:-.01em">${escapeHtml(input.cta!.label)} &nbsp;→</a>
        </div>`
        : ''
    }
    <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid #eeeeef;color:#71717a;font-size:12px;line-height:1.75">
      ${input.footer ?? 'Este email foi enviado pela Silentra. Se não reconheces esta ação, contacta o suporte.'}
    </p>
  </body>
</html>`,
    text: `${input.title}

${htmlFragmentToPlainText(input.intro)}

${htmlFragmentToPlainText(input.content)}

${input.cta ? `${input.cta.label}: ${input.cta.href}` : ''}

${input.footer ?? 'Silentra · Gestão e agendamento para barbearias'}`,
    templateId: input.resendTemplate?.id,
    templateVariables: input.resendTemplate?.variables,
  };
}

function details(rows: Array<[string, string]>) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:11px 0;border-bottom:1px solid #f4f4f5;color:#71717a;font-size:12px">${escapeHtml(label)}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #f4f4f5;color:#18181b;font-size:13px;font-weight:700">${escapeHtml(value)}</td></tr>`,
    )
    .join('')}</table>`;
}

export function adminPaymentRequestEmail(context: BillingEmailContext) {
  const adminUrl =
    safeUrl(context.adminUrl) ??
    new URL('/silentra-admin', getBaseUrl()).toString();
  const name = context.customerName || context.customerEmail || 'Cliente';
  const isRenewal = context.requestType === 'RENEWAL';
  const promotionDetails: Array<[string, string]> =
    (context.discountAmount ?? 0) > 0
      ? [
          [
            'Preço original',
            money(context.originalPrice ?? context.price, context.currency),
          ],
          ['Código promocional', context.promotionCode || '—'],
          [
            'Desconto',
            `−${money(context.discountAmount ?? 0, context.currency)}`,
          ],
        ]
      : [];
  const campaignDetails: Array<[string, string]> =
    context.campaignId === 'new-year-2027-pro' && context.campaignCycle
      ? [
          [
            'Campanha Ano Novo 2027',
            `Ciclo ${context.campaignCycle} de 3 · depois 9,90 €/mês`,
          ],
        ]
      : [];
  const content = details([
    ['Cliente', name],
    ['Email', context.customerEmail || '—'],
    ['Barbearia', context.barbershopName || '—'],
    [
      'Tipo de pedido',
      isRenewal
        ? 'Renovação antecipada'
        : context.requestType === 'CHANGE'
          ? 'Alteração de plano'
          : 'Nova subscrição',
    ],
    ['Plano', planLabel(context.plan)],
    ['Período', intervalLabel(context.billingInterval)],
    ...promotionDetails,
    ...campaignDetails,
    ['Total a cobrar', money(context.price, context.currency)],
    ['Referência', reference(context.requestId)],
    ['Criado em', dateTime(context.createdAt)],
  ]);

  return shell({
    preheader: `${isRenewal ? 'Renovação antecipada' : 'Novo pedido'} · ${planLabel(context.plan)} · ${name}.`,
    eyebrow: isRenewal ? 'Billing · Renovação' : 'Billing · Novo pedido',
    title: isRenewal
      ? 'Pedido de renovação antecipada'
      : 'Novo pedido de subscrição',
    intro: isRenewal
      ? `Foi solicitada uma renovação antecipada de ${escapeHtml(planLabel(context.plan))}. O novo período só começa quando terminar o período atual.`
      : `Existe um pedido de ${escapeHtml(planLabel(context.plan))} que precisa da tua atenção.`,
    content,
    cta: { label: 'Abrir no Control Center', href: adminUrl },
    resendTemplate: {
      id: 'admin-order-review',
      variables: {
        ADMIN_URL: adminUrl,
        BARBERSHOP_NAME: context.barbershopName || '—',
        BILLING_INTERVAL: intervalLabel(context.billingInterval),
        CREATED_AT: dateTime(context.createdAt),
        CUSTOMER_EMAIL: context.customerEmail || '—',
        CUSTOMER_NAME: name,
        DISCOUNT_AMOUNT: money(context.discountAmount ?? 0, context.currency),
        ORIGINAL_PRICE: money(context.originalPrice ?? context.price, context.currency),
        PLAN_NAME: planLabel(context.plan),
        PRICE: money(context.price, context.currency),
        PROMOTION_CODE: context.promotionCode || '—',
        REQUEST_REFERENCE: reference(context.requestId),
        REQUEST_TYPE: isRenewal ? 'RENOVAÇÃO' : context.requestType === 'CHANGE' ? 'ALTERAÇÃO' : 'NOVA SUBSCRIÇÃO',
      },
    },
    footer:
      'Este aviso é interno e foi enviado para o administrador da plataforma.',
  });
}

export function customerPaymentLinkEmail(context: BillingEmailContext) {
  const name = context.customerName || 'Cliente';
  const isRenewal = context.requestType === 'RENEWAL';
  const link = safeUrl(context.paymentLink);
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const requestRef = reference(context.requestId);
  const promotionDetails: Array<[string, string]> =
    (context.discountAmount ?? 0) > 0
      ? [
          [
            'Preço original',
            money(context.originalPrice ?? context.price, context.currency),
          ],
          ['Código promocional', context.promotionCode || '—'],
          [
            'Desconto',
            `−${money(context.discountAmount ?? 0, context.currency)}`,
          ],
        ]
      : [];
  const campaignDetails: Array<[string, string]> =
    context.campaignId === 'new-year-2027-pro' && context.campaignCycle
      ? [
          [
            'Campanha Ano Novo 2027',
            `Ciclo ${context.campaignCycle} de 3 · depois 9,90 €/mês`,
          ],
        ]
      : [];

  const content =
    details([
      ...(isRenewal
        ? [['Tipo de pedido', 'Renovação antecipada'] as [string, string]]
        : []),
      ['Plano', planLabel(context.plan)],
      ['Período', intervalLabel(context.billingInterval)],
      ...promotionDetails,
      ...campaignDetails,
      ['Total a pagar', money(context.price, context.currency)],
      ['Referência', requestRef],
    ]) +
    `<p style="margin:18px 0 0;color:#71717a;font-size:12px;line-height:1.7">${isRenewal ? 'Esta renovação é antecipada: o tempo que já tens pago não se perde; o novo período começa no fim do atual.' : 'Usa apenas o botão acima para concluir o pagamento.'} A Silentra nunca te pede a palavra-passe ou códigos de autenticação através deste email.</p><p style="margin:12px 0 0;color:#71717a;font-size:12px;line-height:1.7"><a href="${escapeHtml(dashboardUrl)}" style="color:#52525b;text-decoration:underline">Consultar faturação e estado do pedido</a></p>`;

  return shell({
    preheader: `${isRenewal ? 'Renovação' : 'Pagamento'} de ${money(context.price, context.currency)} · ${planLabel(context.plan)}.`,
    eyebrow: isRenewal ? 'Billing · Renovação' : 'Billing · Pagamento',
    title: isRenewal
      ? 'A tua renovação está pronta'
      : 'O teu pagamento está pronto',
    intro: isRenewal
      ? `Olá, ${escapeHtml(name)}. O pagamento para renovar antecipadamente a tua ${escapeHtml(planLabel(context.plan))} já está disponível.`
      : `Olá, ${escapeHtml(name)}. O link de pagamento da tua ${escapeHtml(planLabel(context.plan))} já está disponível.`,
    content,
    cta: link
      ? {
          label: isRenewal ? 'Pagar renovação' : 'Efetuar pagamento',
          href: link,
        }
      : { label: 'Consultar faturação', href: dashboardUrl },
    resendTemplate: {
      id: 'subscription-payment-ready',
      variables: {
        BILLING_INTERVAL: intervalLabel(context.billingInterval),
        CUSTOMER_NAME: name,
        DASHBOARD_URL: dashboardUrl,
        DISCOUNT_AMOUNT: money(context.discountAmount ?? 0, context.currency),
        ORIGINAL_PRICE: money(context.originalPrice ?? context.price, context.currency),
        PAYMENT_LINK: link || dashboardUrl,
        PLAN_NAME: planLabel(context.plan),
        PRICE: money(context.price, context.currency),
        PROMOTION_CODE: context.promotionCode || '—',
        REQUEST_REFERENCE: requestRef,
      },
    },
    footer: isRenewal
      ? 'Depois da confirmação, o novo período será acrescentado ao fim do período atual. Não perdes os dias que ainda tens disponíveis.'
      : 'Depois da confirmação do pagamento, a tua subscrição será ativada pela equipa Silentra.',
  });
}

export function customerSubscriptionActivatedEmail(
  context: BillingEmailContext,
) {
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const isRenewal = context.requestType === 'RENEWAL';
  const content = details([
    ...(isRenewal
      ? [['Tipo', 'Renovação antecipada'] as [string, string]]
      : []),
    ...(context.campaignId === 'new-year-2027-pro' && context.campaignCycle
      ? [[
          'Campanha Ano Novo 2027',
          `Ciclo ${context.campaignCycle} de 3 · depois 9,90 €/mês`,
        ] as [string, string]]
      : []),
    ['Plano', planLabel(context.plan)],
    ['Período', intervalLabel(context.billingInterval)],
    ['Valor', money(context.price, context.currency)],
    ['Ativado em', dateTime(context.startedAt)],
    ['Próxima renovação', dateTime(context.expiresAt)],
    ['Referência', reference(context.requestId)],
  ]);

  return shell({
    preheader: `${isRenewal ? 'A renovação' : 'A subscrição'} ${planLabel(context.plan)} está ativa.`,
    eyebrow: isRenewal ? 'Billing · Renovação ativa' : 'Billing · Ativa',
    title: isRenewal ? 'Renovação confirmada' : 'Subscrição ativada',
    intro: isRenewal
      ? 'O pagamento foi confirmado e o novo período foi acrescentado ao fim do período que já tinhas pago.'
      : 'O pagamento foi confirmado e a tua subscrição está agora ativa.',
    content,
    cta: { label: 'Abrir faturação', href: dashboardUrl },
    resendTemplate: {
      id: 'subscription-active',
      variables: {
        BILLING_INTERVAL: intervalLabel(context.billingInterval),
        CUSTOMER_NAME: context.customerName || 'Cliente',
        DASHBOARD_URL: dashboardUrl,
        EXPIRES_AT: dateTime(context.expiresAt),
        PLAN_NAME: planLabel(context.plan),
        PRICE: money(context.price, context.currency),
        REQUEST_REFERENCE: reference(context.requestId),
        STARTED_AT: dateTime(context.startedAt),
        SUBSCRIPTION_EVENT: isRenewal ? 'Renovação confirmada' : 'Subscrição ativada',
      },
    },
    footer: isRenewal
      ? 'O tempo restante do período anterior foi preservado. Consulta a nova data de renovação na área de faturação.'
      : 'Podes consultar o estado da tua subscrição e a próxima renovação na área de faturação.',
  });
}

export function customerFreeTrialActivatedEmail(context: BillingEmailContext) {
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const name = context.customerName || 'Cliente';
  const content = details([
    ['Plano', 'Barbers Pro'],
    ['Benefício', '14 dias grátis'],
    ['Ativado em', dateTime(context.startedAt)],
    ['Acesso disponível até', dateTime(context.expiresAt)],
    ['Referência', reference(context.requestId)],
  ]);

  return shell({
    preheader: 'Os teus 14 dias gratuitos do Barbers Pro já estão ativos.',
    eyebrow: 'Billing · Oferta de novos clientes',
    title: 'Os teus 14 dias de Pro começaram',
    intro: `Olá, ${escapeHtml(name)}. O código TRIALPRO foi validado e o teu acesso ao Barbers Pro está ativo durante 14 dias. Não foi cobrado qualquer valor.`,
    content,
    cta: { label: 'Abrir o BarbersPro', href: dashboardUrl },
    resendTemplate: {
      id: 'free-trial-activation',
      variables: {
        CUSTOMER_NAME: name,
        DASHBOARD_URL: dashboardUrl,
        EXPIRES_AT: dateTime(context.expiresAt),
        REQUEST_REFERENCE: reference(context.requestId),
        STARTED_AT: dateTime(context.startedAt),
      },
    },
    footer:
      'Este benefício é válido uma única vez por cliente. Para continuar com funcionalidades Pro depois do período gratuito, visita a página de planos.',
  });
}

export function customerPaymentRejectedEmail(context: BillingEmailContext) {
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const reason = context.reason?.trim();

  const reasonBlock = reason
    ? `<div style="margin-top:18px;padding:14px 16px;background:#fafafa;border:1px solid #e4e4e7;border-radius:12px"><div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#71717a">Nota da equipa</div><div style="margin-top:6px;color:#3f3f46;font-size:13px;line-height:1.7">${escapeHtml(reason)}</div></div>`
    : '';

  const content =
    details([
      ['Pedido', reference(context.requestId)],
      ['Plano', planLabel(context.plan)],
      ['Período', intervalLabel(context.billingInterval)],
      ['Valor', money(context.price, context.currency)],
    ]) +
    reasonBlock +
    `<p style="margin:18px 0 0;color:#71717a;font-size:12px;line-height:1.7">O pedido foi encerrado e não será ativado através deste processo.</p>`;

  return shell({
    preheader: `O pedido ${reference(context.requestId)} precisa de revisão.`,
    eyebrow: 'Billing · Pedido encerrado',
    title: 'Pedido de subscrição rejeitado',
    intro: `Olá, ${escapeHtml(context.customerName || 'Cliente')}. O teu pedido de subscrição não foi aprovado.`,
    content,
    cta: { label: 'Ver faturação', href: dashboardUrl },
    resendTemplate: {
      id: 'subscription-rejected',
      variables: {
        BILLING_INTERVAL: intervalLabel(context.billingInterval),
        CUSTOMER_NAME: context.customerName || 'Cliente',
        DASHBOARD_URL: dashboardUrl,
        PLAN_NAME: planLabel(context.plan),
        PRICE: money(context.price, context.currency),
        REASON: reason || 'O pedido não cumpriu os critérios de validação.',
        REQUEST_REFERENCE: reference(context.requestId),
      },
    },
    footer:
      'Se acreditas que isto aconteceu por engano, responde ao suporte da Silentra com a referência do pedido.',
  });
}

export function customerPaymentReceiptEmail(context: BillingEmailContext) {
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const content =
    details([
      ['Documento', context.documentNumber || '—'],
      ['Estado', 'Pagamento confirmado'],
      ['Cliente', context.customerName || '—'],
      ['Barbearia', context.barbershopName || '—'],
      ['Plano', planLabel(context.plan)],
      ['Período', intervalLabel(context.billingInterval)],
      ['Método', 'Pagamento manual validado pela Silentra'],
      ['Total confirmado', money(context.price, context.currency)],
      ['Data de confirmação', dateTime(context.issuedAt)],
      ['Referência do pedido', reference(context.requestId)],
    ]) +
    '<p style="margin:18px 0 0;color:#71717a;font-size:12px;line-height:1.7">O PDF em anexo é um comprovativo interno do pagamento registado. Não substitui a fatura ou o recibo fiscal que deva ser emitido pelo prestador de serviços.</p>';
  return shell({
    preheader: `Pagamento confirmado · ${context.documentNumber || reference(context.requestId)} · ${money(context.price, context.currency)}.`,
    eyebrow: 'Billing · Comprovativo',
    title: 'O teu pagamento foi confirmado',
    intro:
      'O pagamento da tua subscrição foi confirmado. Enviamos em anexo o teu comprovativo de pagamento em PDF.',
    content,
    cta: { label: 'Abrir faturação', href: dashboardUrl },
    resendTemplate: {
      id: 'payment-confirmation',
      variables: {
        BARBERSHOP_NAME: context.barbershopName || '—',
        BILLING_INTERVAL: intervalLabel(context.billingInterval),
        CUSTOMER_NAME: context.customerName || 'Cliente',
        DASHBOARD_URL: dashboardUrl,
        DOCUMENT_NUMBER: context.documentNumber || reference(context.requestId),
        ISSUED_AT: dateTime(context.issuedAt),
        PLAN_NAME: planLabel(context.plan),
        PRICE: money(context.price, context.currency),
        REQUEST_REFERENCE: reference(context.requestId),
      },
    },
    footer: 'Silentra · Gestão e agendamento para barbearias',
  });
}

export function customerSubscriptionExpiryReminderEmail(
  context: SubscriptionExpiryReminderContext,
) {
  const isEnglish = context.locale === 'en';
  const dashboardUrl =
    safeUrl(context.dashboardUrl) ??
    new URL('/dashboard/billing', getBaseUrl()).toString();
  const name =
    context.customerName?.trim() || (isEnglish ? 'there' : 'Cliente');
  const days = context.daysRemaining;
  const hasEnded = days === 0;
  const title = isEnglish
    ? hasEnded
      ? 'Your subscription has ended'
      : days === 1
        ? 'Your subscription ends tomorrow'
        : 'Your subscription ends in 3 days'
    : hasEnded
      ? 'A tua subscrição terminou'
      : days === 1
        ? 'A tua subscrição termina amanhã'
        : 'A tua subscrição termina daqui a 3 dias';
  const expiryDate = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'long',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(context.expiresAt));
  const urgency = hasEnded || days === 1 ? '#b45309' : '#52525b';
  const timeLeft = hasEnded
    ? isEnglish
      ? 'SUBSCRIPTION ENDED'
      : 'SUBSCRIÇÃO TERMINADA'
    : isEnglish
      ? 'TIME LEFT'
      : 'TEMPO RESTANTE';
  const counter = hasEnded
    ? isEnglish
      ? 'Your paid access has ended'
      : 'O teu acesso pago terminou'
    : `${days} <span style="font-size:14px;font-weight:650;letter-spacing:0;color:#71717a">${isEnglish ? (days === 1 ? 'day' : 'days') : days === 1 ? 'dia' : 'dias'}</span>`;
  const content =
    `<div style="margin-bottom:17px;padding:17px 18px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px">
      <div style="color:${urgency};font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase">${timeLeft}</div>
      <div style="margin-top:5px;color:#18181b;font-size:${hasEnded ? '18px' : '30px'};line-height:1.2;font-weight:800;letter-spacing:-.03em">${counter}</div>
      <div style="margin-top:8px;color:#71717a;font-size:12px;line-height:1.5">${isEnglish ? (hasEnded ? 'Your paid access ended on' : 'Your current access is scheduled to end on') : hasEnded ? 'O teu acesso pago terminou a' : 'O teu acesso atual está previsto terminar a'} <strong style="color:#3f3f46">${escapeHtml(expiryDate)}</strong>.</div>
    </div>` +
    details([
      [isEnglish ? 'Plan' : 'Plano', planLabel(context.plan)],
      [isEnglish ? 'End date' : 'Data de fim', expiryDate],
    ]) +
    `<p style="margin:17px 0 0;color:#52525b;font-size:12px;line-height:1.7">${
      isEnglish
        ? hasEnded
          ? 'Your workspace and booking data remain associated with your account. You can renew from the billing area to restore paid features.'
          : 'Your workspace and booking data remain associated with your account. Manage your subscription before the end date to avoid an interruption.'
        : hasEnded
          ? 'O teu espaço e os dados das marcações continuam associados à tua conta. Podes renovar a subscrição na área de faturação para recuperar as funcionalidades pagas.'
          : 'O teu espaço e os dados das marcações continuam associados à tua conta. Gere a subscrição antes desta data para evitares uma interrupção no serviço.'
    }</p>`;

  return shell({
    lang: isEnglish ? 'en' : 'pt',
    preheader: title,
    eyebrow: isEnglish
      ? 'Billing · Subscription expiry'
      : 'Faturação · Fim da subscrição',
    title,
    intro: isEnglish
      ? hasEnded
        ? `Hello ${escapeHtml(name)}. Your ${escapeHtml(planLabel(context.plan))} subscription ended on ${escapeHtml(expiryDate)}. You can renew it from the billing area.`
        : `Hello ${escapeHtml(name)}. Your ${escapeHtml(planLabel(context.plan))} subscription ends ${days === 1 ? 'tomorrow' : 'in 3 days'}. To keep using your plan, review the renewal options in your billing area.`
      : hasEnded
        ? `Olá ${escapeHtml(name)}. A tua subscrição ${escapeHtml(planLabel(context.plan))} terminou a ${escapeHtml(expiryDate)}. Podes renová-la na área de faturação.`
        : `Olá ${escapeHtml(name)}. A tua subscrição ${escapeHtml(planLabel(context.plan))} termina ${days === 1 ? 'amanhã' : 'daqui a 3 dias'}. Para continuares a utilizar o plano, consulta as opções de renovação na área de faturação.`,
    content,
    cta: {
      label: isEnglish
        ? 'Renew / manage subscription'
        : 'Renovar / gerir subscrição',
      href: dashboardUrl,
    },
    ...(isEnglish ? {} : {
      resendTemplate: {
        id: 'subscription-renewal-notice',
        variables: {
          CUSTOMER_NAME: name,
          DASHBOARD_URL: dashboardUrl,
          DAYS_LABEL: days === 0 ? 'Terminada' : `${days} ${days === 1 ? 'dia' : 'dias'}`,
          DAYS_REMAINING: String(days),
          EXPIRY_DATE: expiryDate,
          EXPIRY_INTRO: hasEnded ? 'A tua subscrição terminou.' : `A tua subscrição termina ${days === 1 ? 'amanhã' : 'daqui a 3 dias'}.`,
          EXPIRY_STATUS: hasEnded ? 'Acesso terminado' : 'Renovação necessária',
          EXPIRY_TITLE: title,
          PLAN_NAME: planLabel(context.plan),
        },
      },
    }),
    footer: isEnglish
      ? 'You are receiving this operational message because your subscription is scheduled to end or has ended.'
      : 'Recebes esta comunicação operacional porque a tua subscrição está prevista para terminar ou já terminou.',
  });
}

export function getBillingEmailBaseUrl() {
  return getBaseUrl();
}
