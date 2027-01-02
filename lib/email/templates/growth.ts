import { defineTemplates } from './define';

/** Enterprise sales and messages a barbershop sends to its own customers. */
export const growthTemplates = defineTemplates({
  'enterprise-quote-request': {
    name: 'Enterprise Quote Request',
    sender: 'support',
    variables: {
      ORGANIZATION_NAME: null,
      CONTACT_NAME: null,
      CONTACT_EMAIL: null,
      CONTACT_PHONE: null,
      LOCATION_COUNT: null,
      PROFESSIONAL_COUNT: null,
      REQUESTED_SERVICES: null,
      REQUIREMENTS: null,
      CRM_URL: null,
    },
    subject: (v) => `Novo pedido Enterprise: ${v.ORGANIZATION_NAME}`,
    document: (v) => ({
      preheader: `${v.LOCATION_COUNT} localizações, ${v.PROFESSIONAL_COUNT} profissionais.`,
      title: 'Chegou um pedido Enterprise.',
      intro: [`${v.CONTACT_NAME} quer uma proposta para a ${v.ORGANIZATION_NAME}.`],
      panel: {
        label: 'Organização',
        lead: v.ORGANIZATION_NAME,
        rows: [
          ['Contacto', v.CONTACT_NAME],
          ['Email', v.CONTACT_EMAIL],
          ['Telefone', v.CONTACT_PHONE],
          ['Localizações', v.LOCATION_COUNT],
          ['Profissionais', v.PROFESSIONAL_COUNT],
          ['Interesse', v.REQUESTED_SERVICES],
          ['Necessidades', v.REQUIREMENTS],
        ],
      },
      action: { label: 'Abrir no Silentra Admin', url: v.CRM_URL },
      help: [
        {
          title: 'Próximo passo',
          text: 'Fala com o contacto antes de enviares valores. Confirma o número de localizações, a equipa e o que usam hoje.',
        },
      ],
      reason: 'Recebeste este email porque administras os pedidos Enterprise da Silentra for Barbers.',
      support: 'internal',
    }),
  },

  'enterprise-quote-ready': {
    name: 'Enterprise Quote Ready',
    sender: 'billing',
    variables: {
      ORGANIZATION_NAME: null,
      QUOTE_REFERENCE: null,
      VALID_UNTIL: null,
      QUOTE_URL: null,
    },
    subject: (v) => `A proposta para a ${v.ORGANIZATION_NAME} está pronta`,
    document: (v) => ({
      preheader: `Disponível até ${v.VALID_UNTIL}.`,
      title: 'A tua proposta está pronta.',
      intro: [
        `Preparámos a proposta Enterprise para a ${v.ORGANIZATION_NAME}. Podes vê-la com calma e responder online.`,
      ],
      panel: {
        label: 'Proposta',
        lead: v.QUOTE_REFERENCE,
        rows: [
          ['Organização', v.ORGANIZATION_NAME],
          ['Link disponível até', v.VALID_UNTIL],
        ],
      },
      action: { label: 'Ver a proposta', url: v.QUOTE_URL },
      help: [
        {
          title: 'Antes de aceitares',
          text: 'Confirma o que está incluído, o número de localizações e as condições. Nada é cobrado por abrires a proposta.',
        },
        {
          title: 'Queres mudar alguma coisa?',
          text: 'Responde a este email e diz o que precisas de ajustar.',
        },
        {
          title: 'O link é pessoal',
          text: 'Quem o tiver consegue ver a proposta. Partilha-o só com quem decide contigo.',
        },
      ],
      reason: 'Recebeste este email porque pediste uma proposta Enterprise à Silentra for Barbers.',
      support: 'silentra',
    }),
  },

  'marketing-campaign': {
    name: 'Marketing Campaign',
    sender: 'transactional',
    variables: {
      CAMPAIGN_SUBJECT: 'Novidades da tua barbearia',
      SHOP_NAME: null,
      CAMPAIGN_TITLE: 'Uma mensagem para ti.',
      CAMPAIGN_INTRO: 'Recebeste esta mensagem porque autorizaste comunicações por email.',
      BODY_HTML: null,
      BOOKING_URL: null,
      UNSUBSCRIBE_URL: null,
    },
    unused: ['CAMPAIGN_LABEL'],
    subject: (v) => v.CAMPAIGN_SUBJECT,
    document: (v) => ({
      preheader: `Uma mensagem da ${v.SHOP_NAME}.`,
      title: v.CAMPAIGN_TITLE,
      intro: [],
      panel: { label: v.SHOP_NAME, html: v.BODY_HTML },
      action: { label: 'Ver horários disponíveis', url: v.BOOKING_URL },
      reason: `${v.CAMPAIGN_INTRO} Mensagem enviada pela ${v.SHOP_NAME} através da Silentra for Barbers.`,
      support: 'barbershop',
      unsubscribeUrl: v.UNSUBSCRIBE_URL,
    }),
  },

  'custom-marketing-automation': {
    name: 'Custom Marketing Automation',
    sender: 'transactional',
    variables: {
      EMAIL_SUBJECT: null,
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      EMAIL_BODY_HTML: null,
      BOOKING_URL: null,
      UNSUBSCRIBE_URL: null,
    },
    subject: (v) => v.EMAIL_SUBJECT,
    document: (v, t) => ({
      preheader: `Uma mensagem da ${v.BARBERSHOP_NAME}.`,
      title: t(`Olá, ${v.CUSTOMER_NAME}.`, `Hello ${v.CUSTOMER_NAME}.`),
      intro: [],
      panel: { label: v.BARBERSHOP_NAME, html: v.EMAIL_BODY_HTML },
      action: { label: 'Ver horários disponíveis', url: v.BOOKING_URL },
      reason: `Recebeste esta mensagem da ${v.BARBERSHOP_NAME} porque autorizaste comunicações por email.`,
      support: 'barbershop',
      unsubscribeUrl: v.UNSUBSCRIBE_URL,
    }),
  },
});
