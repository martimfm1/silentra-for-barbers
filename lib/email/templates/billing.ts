import { defineTemplates, NO_ROWS, SITE_URL, type EmailValues, type Translate } from './define';

const BILLING_REASON =
  'Recebeste este email porque geres a subscrição de uma barbearia na Silentra for Barbers.';

const billingLink = { label: 'Política de faturação', url: `${SITE_URL}/billing-policy` };

const hello = (v: EmailValues, t: Translate) =>
  t(`Olá, ${v.CUSTOMER_NAME}.`, `Hello ${v.CUSTOMER_NAME}.`);

export const billingTemplates = defineTemplates({
  'admin-order-review': {
    name: 'Admin Order Review',
    sender: 'billing',
    variables: {
      ADMIN_URL: null,
      BARBERSHOP_NAME: null,
      BILLING_INTERVAL: null,
      CREATED_AT: null,
      CUSTOMER_EMAIL: null,
      CUSTOMER_NAME: null,
      PLAN_NAME: null,
      PRICE: null,
      REQUEST_REFERENCE: null,
      REQUEST_TYPE: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: ['DISCOUNT_AMOUNT', 'ORIGINAL_PRICE', 'PROMOTION_CODE'],
    subject: (v) => `Pedido de subscrição por tratar: ${v.BARBERSHOP_NAME}`,
    document: (v) => ({
      preheader: `${v.PLAN_NAME}, ${v.PRICE}. Referência ${v.REQUEST_REFERENCE}.`,
      title: 'Há um pedido à tua espera.',
      intro: [`${v.CUSTOMER_NAME} pediu o ${v.PLAN_NAME} para a ${v.BARBERSHOP_NAME}.`],
      panel: {
        label: 'Total a cobrar',
        lead: v.PRICE,
        leadStyle: 'display',
        sub: v.BILLING_INTERVAL,
        rows: [
          ['Tipo de pedido', v.REQUEST_TYPE],
          ['Plano', v.PLAN_NAME],
          ['Cliente', v.CUSTOMER_NAME],
          ['Email', v.CUSTOMER_EMAIL],
          ['Barbearia', v.BARBERSHOP_NAME],
          ['Criado em', v.CREATED_AT],
          ['Referência', v.REQUEST_REFERENCE],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: { label: 'Rever no Silentra Admin', url: v.ADMIN_URL },
      help: [
        {
          title: 'O que falta fazer',
          text: 'Confirma os dados, envia o link de pagamento e ativa a subscrição só depois de o dinheiro entrar.',
        },
        {
          title: 'Renovações antecipadas',
          text: 'O novo período começa quando o atual terminar. O cliente não perde dias.',
        },
      ],
      reason: 'Recebeste este email porque administras a Silentra for Barbers.',
      support: 'internal',
    }),
  },

  'subscription-payment-ready': {
    name: 'Subscription Payment Ready',
    sender: 'billing',
    variables: {
      BILLING_INTERVAL: null,
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      PAYMENT_LINK: null,
      PLAN_NAME: null,
      PRICE: null,
      REQUEST_REFERENCE: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: ['DISCOUNT_AMOUNT', 'ORIGINAL_PRICE', 'PROMOTION_CODE'],
    subject: (v) => `O pagamento do ${v.PLAN_NAME} está pronto`,
    document: (v, t) => ({
      preheader: `${v.PRICE}, referência ${v.REQUEST_REFERENCE}.`,
      title: 'Já podes pagar o teu plano.',
      intro: [`${hello(v, t)} O link para pagares o ${v.PLAN_NAME} está pronto.`],
      panel: {
        label: 'Total a pagar',
        lead: v.PRICE,
        leadStyle: 'display',
        sub: v.BILLING_INTERVAL,
        rows: [
          ['Plano', v.PLAN_NAME],
          ['Referência', v.REQUEST_REFERENCE],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: { label: 'Pagar agora', url: v.PAYMENT_LINK },
      links: [{ label: 'Ver o estado do pedido', url: v.DASHBOARD_URL }],
      help: [
        {
          title: 'Depois de pagares',
          text: 'A equipa Silentra confirma o pagamento e ativa o plano. Recebes um email com o comprovativo.',
        },
        {
          title: 'Se é uma renovação',
          text: 'O novo período começa no fim do atual. Não perdes os dias que já pagaste.',
        },
        {
          title: 'Paga só por este link',
          text: 'Confirma o valor e a referência antes de pagares. A Silentra nunca te pede a palavra-passe nem códigos por email.',
          links: [billingLink],
        },
      ],
      reason: BILLING_REASON,
      support: 'silentra',
    }),
  },

  'subscription-active': {
    name: 'Subscription Active',
    sender: 'billing',
    variables: {
      BILLING_INTERVAL: null,
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      EXPIRES_AT: null,
      PLAN_NAME: null,
      PRICE: null,
      REQUEST_REFERENCE: null,
      STARTED_AT: null,
      SUBSCRIPTION_EVENT: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    subject: (v) => `${v.SUBSCRIPTION_EVENT}: ${v.PLAN_NAME}`,
    document: (v, t) => ({
      preheader: `O teu plano está ativo até ${v.EXPIRES_AT}.`,
      title: `O ${v.PLAN_NAME} está ativo.`,
      intro: [`${hello(v, t)} O pagamento foi confirmado e já podes usar tudo o que o plano inclui.`],
      panel: {
        label: 'Ativo até',
        lead: v.EXPIRES_AT,
        rows: [
          ['Estado', v.SUBSCRIPTION_EVENT],
          ['Plano', v.PLAN_NAME],
          ['Período', v.BILLING_INTERVAL],
          ['Valor', v.PRICE],
          ['Ativado em', v.STARTED_AT],
          ['Referência', v.REQUEST_REFERENCE],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: { label: 'Ver a minha subscrição', url: v.DASHBOARD_URL },
      help: [
        {
          title: 'Por onde começar',
          text: 'Confirma os serviços, os horários e a equipa no dashboard. Depois partilha o link de marcação com os teus clientes.',
          links: [{ label: 'Abrir o dashboard', url: `${SITE_URL}/dashboard` }],
        },
        {
          title: 'Quando terminar',
          text: 'Avisamos-te por email antes da data de fim, para renovares a tempo.',
          links: [billingLink],
        },
      ],
      reason: BILLING_REASON,
      support: 'silentra',
    }),
  },

  'free-trial-activation': {
    name: 'Free Trial Activation',
    sender: 'billing',
    variables: {
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      EXPIRES_AT: null,
      REQUEST_REFERENCE: null,
      STARTED_AT: null,
    },
    subject: () => 'Os teus 14 dias de Barbers Pro começaram',
    document: (v, t) => ({
      preheader: `Tens acesso até ${v.EXPIRES_AT}. Não foi cobrado nada.`,
      title: 'Tens 14 dias de Barbers Pro.',
      intro: [`${hello(v, t)} O teu período gratuito já começou. Não cobrámos nada.`],
      panel: {
        label: 'Disponível até',
        lead: v.EXPIRES_AT,
        rows: [
          ['Plano', 'Barbers Pro'],
          ['Valor', 'Grátis'],
          ['Começou em', v.STARTED_AT],
          ['Referência', v.REQUEST_REFERENCE],
        ],
      },
      action: { label: 'Abrir o dashboard', url: v.DASHBOARD_URL },
      help: [
        {
          title: 'Aproveita bem os 14 dias',
          text: 'Adiciona os serviços e os horários, partilha o link de marcação e deixa os lembretes de 24 e 2 horas tratarem das faltas.',
        },
        {
          title: 'No fim do período',
          text: 'Não há cobrança automática. Se quiseres continuar com o Pro, escolhes o plano. Se não, a conta mantém-se no plano Free.',
          links: [{ label: 'Ver planos', url: `${SITE_URL}/plans` }],
        },
        { title: 'Uma vez por cliente', text: 'O período gratuito só pode ser usado uma vez.' },
      ],
      reason: BILLING_REASON,
      support: 'silentra',
    }),
  },

  'subscription-rejected': {
    name: 'Subscription Rejected',
    sender: 'billing',
    variables: {
      BILLING_INTERVAL: null,
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      PLAN_NAME: null,
      PRICE: null,
      REASON: null,
      REQUEST_REFERENCE: null,
    },
    subject: (v) => `O pedido ${v.REQUEST_REFERENCE} não avançou`,
    document: (v, t) => ({
      preheader: 'Vê o motivo e o que podes fazer.',
      title: 'O teu pedido não avançou.',
      intro: [`${hello(v, t)} Não ativámos o ${v.PLAN_NAME} com este pedido, que ficou encerrado.`],
      panel: {
        label: 'Motivo',
        lead: v.REASON,
        rows: [
          ['Plano', v.PLAN_NAME],
          ['Período', v.BILLING_INTERVAL],
          ['Valor', v.PRICE],
          ['Referência', v.REQUEST_REFERENCE],
        ],
      },
      action: { label: 'Ver a faturação', url: v.DASHBOARD_URL },
      help: [
        {
          title: 'O que podes fazer',
          text: 'Corrige o que está indicado no motivo e faz um novo pedido na área de faturação.',
        },
        {
          title: 'Já tinhas pago?',
          text: `Responde a este email com a referência ${v.REQUEST_REFERENCE} e o comprovativo. Não faças outro pagamento até falarmos.`,
        },
        {
          title: 'A tua conta continua igual',
          text: 'A agenda, os clientes e as marcações não foram alterados.',
        },
      ],
      reason: BILLING_REASON,
      support: 'silentra',
    }),
  },

  'payment-confirmation': {
    name: 'Payment Confirmation',
    sender: 'billing',
    variables: {
      BARBERSHOP_NAME: null,
      BILLING_INTERVAL: null,
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      DOCUMENT_NUMBER: null,
      ISSUED_AT: null,
      PLAN_NAME: null,
      PRICE: null,
      REQUEST_REFERENCE: null,
    },
    subject: (v) => `Recebemos o teu pagamento de ${v.PRICE}`,
    document: (v, t) => ({
      preheader: `Comprovativo ${v.DOCUMENT_NUMBER} em anexo.`,
      title: 'Pagamento recebido.',
      intro: [`${hello(v, t)} Obrigado. O comprovativo vai em anexo, em PDF.`],
      panel: {
        label: 'Total pago',
        lead: v.PRICE,
        leadStyle: 'display',
        rows: [
          ['Plano', v.PLAN_NAME],
          ['Período', v.BILLING_INTERVAL],
          ['Barbearia', v.BARBERSHOP_NAME],
          ['Confirmado em', v.ISSUED_AT],
          ['Comprovativo', v.DOCUMENT_NUMBER],
          ['Referência', v.REQUEST_REFERENCE],
        ],
      },
      notice: 'O PDF é um comprovativo interno do pagamento. Não substitui a fatura ou o recibo fiscal.',
      action: { label: 'Ver a faturação', url: v.DASHBOARD_URL },
      help: [
        {
          title: 'Alguma coisa não bate certo?',
          text: `Responde a este email com a referência ${v.REQUEST_REFERENCE} e diz-nos o que está errado.`,
          links: [billingLink],
        },
      ],
      reason: BILLING_REASON,
      support: 'silentra',
    }),
  },

  'subscription-renewal-notice': {
    name: 'Subscription Renewal Notice',
    sender: 'billing',
    variables: {
      CUSTOMER_NAME: null,
      DASHBOARD_URL: null,
      DAYS_LABEL: null,
      EXPIRY_DATE: null,
      EXPIRY_INTRO: null,
      EXPIRY_STATUS: null,
      EXPIRY_TITLE: null,
      PLAN_NAME: null,
    },
    unused: ['DAYS_REMAINING'],
    subject: (v) => v.EXPIRY_TITLE,
    document: (v, t) => ({
      preheader: `${v.PLAN_NAME}, ${v.EXPIRY_DATE}.`,
      title: `${v.EXPIRY_TITLE}.`,
      intro: [`${hello(v, t)} ${v.EXPIRY_INTRO}`],
      panel: {
        label: t('Tempo restante', 'Time left'),
        lead: v.DAYS_LABEL,
        leadStyle: 'display',
        rows: [
          [t('Plano', 'Plan'), v.PLAN_NAME],
          [t('Data de fim', 'End date'), v.EXPIRY_DATE],
          [t('Estado', 'Status'), v.EXPIRY_STATUS],
        ],
      },
      action: { label: t('Renovar o plano', 'Renew my plan'), url: v.DASHBOARD_URL },
      help: [
        {
          title: t('Se renovares antes do fim', 'If you renew before it ends'),
          text: t(
            'O novo período começa quando o atual terminar. Não perdes dias.',
            'The new period starts when the current one ends. You do not lose any days.',
          ),
        },
        {
          title: t('Se não renovares', 'If you do not renew'),
          text: t(
            'Deixas de ter as funcionalidades pagas. A agenda, os clientes e o histórico continuam na tua conta.',
            'You lose the paid features. Your agenda, customers and history stay in your account.',
          ),
        },
        {
          title: t('Sem cobrança automática', 'No automatic charge'),
          text: t(
            'A renovação só avança quando a pedires na área de faturação.',
            'Renewal only goes ahead when you request it in the billing area.',
          ),
        },
      ],
      reason: t(
        BILLING_REASON,
        'You received this email because you manage a barbershop subscription on Silentra for Barbers.',
      ),
      support: 'silentra',
    }),
  },
});
