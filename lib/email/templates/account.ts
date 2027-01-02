import { defineTemplates, SITE_URL } from './define';

/** Codes, links and support: everything about access to the account. */
export const accountTemplates = defineTemplates({
  'customer-portal-code': {
    name: 'customer-portal-code',
    sender: 'security',
    variables: { ACCESS_CODE: null },
    subject: () => 'O teu código para veres as tuas marcações',
    document: (v) => ({
      preheader: 'Usa-o uma vez, na página onde o pediste.',
      title: 'O teu código de acesso.',
      intro: [
        'Escreve este código na página onde o pediste para veres, remarcares ou cancelares as tuas marcações.',
      ],
      panel: { label: 'Código', lead: v.ACCESS_CODE, leadStyle: 'code', sub: 'Funciona uma única vez.' },
      help: [
        {
          title: 'O código não funciona?',
          text: 'Pede um novo na mesma página e usa sempre o do email mais recente.',
          links: [{ label: 'As minhas marcações', url: `${SITE_URL}/my-bookings` }],
        },
        {
          title: 'Não o partilhes',
          text: 'Quem tiver o código consegue ver as tuas marcações. A Silentra e a barbearia nunca to pedem.',
        },
        {
          title: 'Não pediste o código?',
          text: 'Ignora este email. Sem o código, ninguém entra.',
        },
      ],
      reason: 'Recebeste este email porque alguém pediu acesso às marcações feitas com este endereço.',
      support: 'silentra',
    }),
  },

  'loyalty-access-code': {
    name: 'loyalty-access-code',
    sender: 'security',
    variables: { BARBERSHOP_NAME: null, ACCESS_CODE: null },
    subject: (v, t) =>
      t(
        `O teu código de fidelização da ${v.BARBERSHOP_NAME}`,
        `Your loyalty code for ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t('Válido durante 10 minutos.', 'Valid for 10 minutes.'),
      title: t('Entra na tua fidelização.', 'Open your loyalty account.'),
      intro: [
        t(
          `Escreve este código para veres os teus pontos e as recompensas da ${v.BARBERSHOP_NAME}.`,
          `Enter this code to see your points and the rewards at ${v.BARBERSHOP_NAME}.`,
        ),
      ],
      panel: {
        label: t('Código', 'Code'),
        lead: v.ACCESS_CODE,
        leadStyle: 'code',
        sub: t('Expira em 10 minutos.', 'Expires in 10 minutes.'),
      },
      help: [
        {
          title: t('O código não funciona?', 'Code not working?'),
          text: t(
            'Só pode ser usado uma vez. Se expirou, pede um novo na página da fidelização.',
            'It can only be used once. If it expired, request a new one on the loyalty page.',
          ),
        },
        {
          title: t('Não o partilhes', 'Do not share it'),
          text: t(
            'Quem tiver o código pode gastar os teus pontos. A barbearia nunca to pede.',
            'Anyone with the code can spend your points. The barbershop never asks for it.',
          ),
        },
        {
          title: t('Não pediste o código?', 'You did not ask for it?'),
          text: t('Ignora este email.', 'Ignore this email.'),
        },
      ],
      reason: t(
        `Recebeste este email porque foi pedido acesso à fidelização da ${v.BARBERSHOP_NAME} com este endereço.`,
        `You received this email because access to the loyalty programme of ${v.BARBERSHOP_NAME} was requested with this address.`,
      ),
      support: 'barbershop',
    }),
  },

  'security-shop-deletion': {
    name: 'security-shop-deletion',
    sender: 'security',
    variables: { BARBERSHOP_NAME: null, ACCESS_CODE: null },
    subject: (v, t) =>
      t(
        `Código para apagares a ${v.BARBERSHOP_NAME}`,
        `Code to delete ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        'Esta ação é definitiva. O código expira em 10 minutos.',
        'This cannot be undone. The code expires in 10 minutes.',
      ),
      title: t('Vais apagar a barbearia.', 'You are about to delete the barbershop.'),
      intro: [
        t(
          `Este código apaga definitivamente a ${v.BARBERSHOP_NAME} e os dados do negócio: marcações, clientes, equipa e serviços.`,
          `This code permanently deletes ${v.BARBERSHOP_NAME} and its business data: bookings, customers, team and services.`,
        ),
      ],
      panel: {
        label: t('Código de confirmação', 'Confirmation code'),
        lead: v.ACCESS_CODE,
        leadStyle: 'code',
        sub: t('Expira em 10 minutos.', 'Expires in 10 minutes.'),
      },
      notice: t(
        'Não é possível recuperar os dados depois. Se precisas deles, exporta-os antes de usares o código.',
        'The data cannot be recovered afterwards. If you need it, export it before using the code.',
      ),
      help: [
        {
          title: t('Não foste tu?', 'Was it not you?'),
          text: t(
            'Não partilhes o código. Muda já a palavra-passe e avisa-nos, porque alguém entrou na tua conta.',
            'Do not share the code. Change your password now and tell us, because someone accessed your account.',
          ),
          links: [
            {
              label: t('Mudar a palavra-passe', 'Change my password'),
              url: `${SITE_URL}/forgot-password`,
            },
          ],
        },
        {
          title: t('Mudaste de ideias?', 'Changed your mind?'),
          text: t(
            'Não uses o código. Sem ele, nada é apagado.',
            'Do not use the code. Nothing is deleted without it.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque foi pedida a eliminação da ${v.BARBERSHOP_NAME}.`,
        `You received this email because the deletion of ${v.BARBERSHOP_NAME} was requested.`,
      ),
      support: 'silentra',
    }),
  },

  'auth-password-reset': {
    name: 'auth-password-reset',
    sender: 'security',
    variables: { RESET_URL: null },
    subject: () => 'Escolhe uma nova palavra-passe',
    document: (v) => ({
      preheader: 'O link funciona uma vez e tem validade limitada.',
      title: 'Escolhe uma nova palavra-passe.',
      intro: [
        'Pediste para mudar a palavra-passe da tua conta Silentra for Barbers. Usa o botão para criares uma nova.',
      ],
      notice: 'O link funciona uma única vez e tem validade limitada.',
      action: { label: 'Criar nova palavra-passe', url: v.RESET_URL },
      help: [
        {
          title: 'O link já não abre?',
          text: 'Pede outro. Só o do email mais recente funciona.',
          links: [{ label: 'Pedir novo link', url: `${SITE_URL}/forgot-password` }],
        },
        {
          title: 'Escolhe uma boa palavra-passe',
          text: 'Usa pelo menos 12 caracteres e não repitas a de outro serviço.',
        },
        {
          title: 'Não foste tu?',
          text: 'Ignora este email. A palavra-passe atual continua a funcionar.',
        },
      ],
      reason: 'Recebeste este email porque foi pedida a recuperação de uma conta com este endereço.',
      support: 'silentra',
    }),
  },

  'support-notification': {
    name: 'Support Notification',
    sender: 'support',
    variables: {
      RECIPIENT_NAME: 'Utilizador',
      BARBERSHOP_NAME: 'a tua barbearia',
      NOTIFICATION_TITLE: null,
      NOTIFICATION_DESCRIPTION: null,
      MESSAGE_EXCERPT: null,
      CONVERSATION_URL: null,
      ACTION_LABEL: 'Abrir conversa',
    },
    unused: ['TICKET_REFERENCE'],
    subject: (v) => `${v.NOTIFICATION_TITLE} (${v.BARBERSHOP_NAME})`,
    document: (v, t) => ({
      preheader: v.MESSAGE_EXCERPT,
      title: v.NOTIFICATION_TITLE,
      intro: [`${t(`Olá, ${v.RECIPIENT_NAME}.`, `Hello ${v.RECIPIENT_NAME}.`)} ${v.NOTIFICATION_DESCRIPTION}`],
      panel: { label: t('Mensagem', 'Message'), quote: v.MESSAGE_EXCERPT },
      action: { label: v.ACTION_LABEL, url: v.CONVERSATION_URL },
      help: [
        {
          title: t('Como responder', 'How to reply'),
          text: t(
            'Responde na conversa, dentro da plataforma. Assim fica tudo no mesmo sítio e a resposta chega mais depressa a quem te está a ajudar.',
            'Reply in the conversation, inside the platform. It keeps everything in one place and reaches the person helping you faster.',
          ),
        },
        {
          title: t('O que não deves enviar', 'What not to send'),
          text: t(
            'Nunca envies palavras-passe, códigos de acesso ou dados de cartões. A equipa Silentra não os pede.',
            'Never send passwords, access codes or card details. The Silentra team does not ask for them.',
          ),
        },
      ],
      reason: t(
        'Recebeste este email porque há uma mensagem nova numa conversa de suporte em que participas.',
        'You received this email because there is a new message in a support conversation you are part of.',
      ),
      support: 'silentra',
    }),
  },
});
