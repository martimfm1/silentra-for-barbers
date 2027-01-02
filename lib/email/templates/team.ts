import { defineTemplates, NO_ROWS, SITE_URL, type EmailValues, type Translate } from './define';

const AGENDA_URL = `${SITE_URL}/dashboard/agenda`;

const teamReason = (v: EmailValues, t: Translate) =>
  t(
    `Recebeste este email porque fazes parte da equipa da ${v.BARBERSHOP_NAME}. Estes avisos por email estão incluídos em todos os planos.`,
    `You received this email because you are part of the team at ${v.BARBERSHOP_NAME}. These email alerts are included in every plan.`,
  );

/** Emails for the barber and the barbershop team. */
export const teamTemplates = defineTemplates({
  'new-booking-alert': {
    name: 'New Booking Alert',
    sender: 'transactional',
    variables: {
      BARBERSHOP_NAME: null,
      BOOKING_STATUS: null,
      CUSTOMER_NAME: null,
      CUSTOMER_PHONE: null,
      CUSTOMER_EMAIL: null,
      SERVICE_NAME: null,
      BOOKING_DATE: null,
      BOOKING_TIME: null,
      DURATION_MINUTES: null,
      LOCATION_ADDRESS: null,
      APPOINTMENT_ID: null,
      DASHBOARD_URL: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: ['LOCATION_NAME', 'PREPAYMENT_AMOUNT', 'PREPAYMENT_EXPIRES_AT', 'SERIES_COUNT'],
    subject: (v, t) =>
      t(
        `Nova marcação: ${v.CUSTOMER_NAME}, ${v.BOOKING_DATE} às ${v.BOOKING_TIME}`,
        `New booking: ${v.CUSTOMER_NAME}, ${v.BOOKING_DATE} at ${v.BOOKING_TIME}`,
      ),
    document: (v, t) => ({
      preheader: `${v.SERVICE_NAME}, ${v.DURATION_MINUTES} min. ${v.BOOKING_STATUS}.`,
      title: t('Tens uma nova marcação.', 'You have a new booking.'),
      intro: [
        t(
          `${v.CUSTOMER_NAME} marcou na ${v.BARBERSHOP_NAME}.`,
          `${v.CUSTOMER_NAME} booked at ${v.BARBERSHOP_NAME}.`,
        ),
      ],
      panel: {
        label: v.BOOKING_STATUS,
        lead: v.BOOKING_TIME,
        leadStyle: 'display',
        sub: v.BOOKING_DATE,
        rows: [
          [t('Cliente', 'Customer'), v.CUSTOMER_NAME],
          [t('Telefone', 'Phone'), v.CUSTOMER_PHONE],
          ['Email', v.CUSTOMER_EMAIL],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Duração', 'Duration'), `${v.DURATION_MINUTES} min`],
          [t('Morada', 'Address'), v.LOCATION_ADDRESS],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: { label: t('Abrir a agenda', 'Open the agenda'), url: v.DASHBOARD_URL },
      help: [
        {
          title: t('Se está por confirmar', 'If it needs confirmation'),
          text: t(
            'Aceita ou recusa na agenda. O cliente só recebe a confirmação depois de a aceitares.',
            'Accept or decline it in the agenda. The customer is only confirmed after you accept.',
          ),
        },
        {
          title: t('Se tem pré-pagamento MB WAY', 'If it has an MB WAY prepayment'),
          text: t(
            'Confirma na tua app MB WAY que recebeste o valor antes de validares a marcação. A Silentra não vê nem movimenta esse dinheiro.',
            'Check in your MB WAY app that the money arrived before you approve the booking. Silentra does not see or move that money.',
          ),
        },
        {
          title: t('Precisas de mudar a hora?', 'Need to change the time?'),
          text: t(
            'Altera ou cancela sempre na agenda, para o cliente ser avisado por email.',
            'Always change or cancel it in the agenda, so the customer is told by email.',
          ),
        },
      ],
      reason: teamReason(v, t),
      support: 'silentra',
    }),
  },

  'mbway-payment-to-review': {
    name: 'MB WAY Payment To Review',
    sender: 'transactional',
    variables: {
      BARBERSHOP_NAME: null,
      CUSTOMER_NAME: null,
      SERVICE_NAME: null,
      AMOUNT: null,
      BOOKING_DATE: null,
      BOOKING_TIME: null,
      LOCATION_ADDRESS: null,
      APPOINTMENT_ID: null,
      DASHBOARD_URL: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    subject: (v, t) =>
      t(
        `Valida o pagamento MB WAY de ${v.CUSTOMER_NAME}`,
        `Check the MB WAY payment from ${v.CUSTOMER_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `${v.AMOUNT} por validar. Marcação de ${v.BOOKING_DATE} às ${v.BOOKING_TIME}.`,
        `${v.AMOUNT} to check. Appointment on ${v.BOOKING_DATE} at ${v.BOOKING_TIME}.`,
      ),
      title: t('O cliente diz que já pagou.', 'The customer says they have paid.'),
      intro: [
        t(
          `${v.CUSTOMER_NAME} comunicou um pagamento MB WAY à ${v.BARBERSHOP_NAME}. Confirma que o recebeste antes de aceitares a marcação.`,
          `${v.CUSTOMER_NAME} reported an MB WAY payment to ${v.BARBERSHOP_NAME}. Check that you received it before you accept the appointment.`,
        ),
      ],
      panel: {
        label: t('Valor a confirmar', 'Amount to check'),
        lead: v.AMOUNT,
        leadStyle: 'display',
        rows: [
          [t('Cliente', 'Customer'), v.CUSTOMER_NAME],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Data', 'Date'), v.BOOKING_DATE],
          [t('Hora', 'Time'), v.BOOKING_TIME],
          [t('Morada', 'Address'), v.LOCATION_ADDRESS],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      notice: t(
        'O pagamento não é confirmado automaticamente. O cliente fica à espera da tua validação.',
        'The payment is not confirmed automatically. The customer is waiting for you to check it.',
      ),
      action: { label: t('Validar pagamento', 'Review payment'), url: v.DASHBOARD_URL },
      help: [
        {
          title: t('Como validar', 'How to check'),
          text: t(
            'Abre a app MB WAY ou a conta do banco, procura o valor e o nome do cliente e só depois confirma na agenda.',
            'Open your MB WAY app or bank account, find the amount and the customer name, and only then confirm it in the agenda.',
          ),
        },
        {
          title: t('Se não recebeste', 'If you did not get it'),
          text: t(
            'Recusa o pagamento na agenda. O cliente recebe um email a pedir que fale contigo.',
            'Reject the payment in the agenda. The customer gets an email asking them to talk to you.',
          ),
        },
      ],
      reason: teamReason(v, t),
      support: 'silentra',
    }),
  },

  'team-appointment-change': {
    name: 'Team Appointment Change',
    sender: 'transactional',
    variables: {
      EVENT_SUBJECT: null,
      EVENT_TITLE: null,
      EVENT_DESCRIPTION: null,
      BARBERSHOP_NAME: null,
      CUSTOMER_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      BOOKING_DATE_TIME: null,
      APPOINTMENT_ID: null,
      DASHBOARD_URL: AGENDA_URL,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: [
      'PREVIOUS_SERVICE_NAME',
      'PREVIOUS_PROFESSIONAL_NAME',
      'LOCATION_NAME',
      'PREVIOUS_LOCATION_NAME',
      'LOCATION_ADDRESS',
      'PREVIOUS_DATE_TIME',
    ],
    subject: (v) => v.EVENT_SUBJECT,
    document: (v, t) => ({
      preheader: v.EVENT_DESCRIPTION,
      title: v.EVENT_TITLE,
      intro: [v.EVENT_DESCRIPTION],
      panel: {
        label: t('Marcação', 'Appointment'),
        lead: v.BOOKING_DATE_TIME,
        rows: [
          [t('Cliente', 'Customer'), v.CUSTOMER_NAME],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: { label: t('Abrir a agenda', 'Open the agenda'), url: v.DASHBOARD_URL },
      help: [
        {
          title: t('A agenda já está certa', 'The agenda is up to date'),
          text: t(
            'Não tens de alterar nada à mão. Confirma apenas se o novo plano do dia te serve.',
            'You do not need to change anything by hand. Just check that the day still works for you.',
          ),
        },
      ],
      reason: teamReason(v, t),
      support: 'silentra',
    }),
  },

  'enterprise-team-invitation': {
    name: 'Enterprise Team Invitation',
    sender: 'transactional',
    variables: {
      INVITEE_NAME: null,
      ORGANIZATION_NAME: null,
      INVITER_NAME: null,
      ROLE_NAME: null,
      SCOPE_DESCRIPTION: null,
      EXPIRY_HOURS: null,
      INVITE_URL: null,
    },
    subject: (v) => `${v.ORGANIZATION_NAME} convidou-te para a equipa`,
    document: (v) => ({
      preheader: `O convite expira em ${v.EXPIRY_HOURS} horas.`,
      title: 'Tens um convite para a equipa.',
      intro: [
        `${v.INVITER_NAME} convidou-te para trabalhar com a ${v.ORGANIZATION_NAME} na Silentra for Barbers.`,
      ],
      panel: {
        label: 'Equipa',
        lead: v.ORGANIZATION_NAME,
        rows: [
          ['Convite para', v.INVITEE_NAME],
          ['Função', v.ROLE_NAME],
          ['Acesso', v.SCOPE_DESCRIPTION],
          ['Validade', `${v.EXPIRY_HOURS} horas`],
        ],
      },
      action: { label: 'Aceitar convite', url: v.INVITE_URL },
      help: [
        {
          title: 'Com que email entrar',
          text: 'Usa o endereço que recebeu este convite. Com outro email, o convite não abre.',
        },
        {
          title: 'O convite expirou?',
          text: 'Pede um novo a quem te convidou.',
        },
        {
          title: 'Não conheces esta barbearia?',
          text: 'Ignora este email. Sem a tua aceitação não entras em nenhuma equipa.',
        },
      ],
      reason: `Recebeste este email porque a ${v.ORGANIZATION_NAME} te convidou para a equipa.`,
      support: 'silentra',
    }),
  },

  'team-account-setup-invitation': {
    name: 'Team Account Setup Invitation',
    sender: 'transactional',
    variables: {
      EXPIRY_HOURS: '24',
      INVITEE_NAME: 'Olá',
      ORGANIZATION_NAME: null,
      ROLE_NAME: null,
      SET_PASSWORD_URL: null,
    },
    subject: (v) => `Cria a tua palavra-passe para entrares na ${v.ORGANIZATION_NAME}`,
    document: (v) => ({
      preheader: `O link funciona uma vez e expira em ${v.EXPIRY_HOURS} horas.`,
      title: 'A tua conta está quase pronta.',
      intro: [
        `A ${v.ORGANIZATION_NAME} criou-te um acesso à Silentra for Barbers. Falta só escolheres a palavra-passe.`,
      ],
      panel: {
        label: 'Equipa',
        lead: v.ORGANIZATION_NAME,
        rows: [
          ['Convite para', v.INVITEE_NAME],
          ['Função', v.ROLE_NAME],
          ['Validade do link', `${v.EXPIRY_HOURS} horas`],
        ],
      },
      action: { label: 'Criar palavra-passe', url: v.SET_PASSWORD_URL },
      help: [
        {
          title: 'Depois de a criares',
          text: 'Entra com este email e a palavra-passe nova. Vês a agenda e as áreas que a tua função permite.',
          links: [{ label: 'Iniciar sessão', url: `${SITE_URL}/login` }],
        },
        {
          title: 'O link expirou?',
          text: 'Pede um novo convite a quem gere a equipa. O link só funciona uma vez.',
        },
        {
          title: 'Mantém a conta segura',
          text: 'Não partilhes o link nem a palavra-passe, nem com a tua equipa. A Silentra nunca tos pede.',
        },
      ],
      reason: `Recebeste este email porque a ${v.ORGANIZATION_NAME} te adicionou à equipa. Se não a conheces, ignora-o.`,
      support: 'silentra',
    }),
  },

  'enterprise-periodic-report': {
    name: 'Enterprise Periodic Report',
    sender: 'transactional',
    variables: {
      BARBERSHOP_NAME: null,
      REPORT_FREQUENCY: null,
      PERIOD_LABEL: null,
      OVERVIEW_ROWS_HTML: null,
      REPORT_SECTIONS_HTML: '',
      DASHBOARD_URL: null,
      REPORT_NOTE: 'Métricas observadas a partir de dados registados. Não inclui previsões.',
    },
    subject: (v, t) =>
      t(
        `Relatório ${v.REPORT_FREQUENCY} da ${v.BARBERSHOP_NAME}`,
        `${v.BARBERSHOP_NAME}: ${v.REPORT_FREQUENCY} report`,
      ),
    document: (v, t) => ({
      preheader: v.PERIOD_LABEL,
      title: t('Como correu o negócio.', 'How business went.'),
      intro: [
        t(
          `O relatório ${v.REPORT_FREQUENCY} da ${v.BARBERSHOP_NAME}, com os números registados na Silentra.`,
          `The ${v.REPORT_FREQUENCY} report for ${v.BARBERSHOP_NAME}, with the figures recorded in Silentra.`,
        ),
      ],
      panel: {
        label: t('Período', 'Period'),
        lead: v.PERIOD_LABEL,
        rowsHtml: v.OVERVIEW_ROWS_HTML,
        htmlAfter: v.REPORT_SECTIONS_HTML,
      },
      notice: v.REPORT_NOTE,
      action: { label: t('Abrir o relatório', 'Open the report'), url: v.DASHBOARD_URL },
      help: [
        {
          title: t('De onde vêm os números', 'Where the figures come from'),
          text: t(
            'Das marcações e vendas registadas na plataforma. O que ficou fora da agenda não entra na conta.',
            'From the bookings and sales recorded on the platform. Anything kept outside the agenda is not counted.',
          ),
        },
        {
          title: t('Frequência e destinatários', 'Frequency and recipients'),
          text: t(
            'Podes mudar a frequência ou parar estes relatórios no dashboard.',
            'You can change the frequency or stop these reports in the dashboard.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque os relatórios periódicos da ${v.BARBERSHOP_NAME} estão ativos.`,
        `You received this email because periodic reports are active for ${v.BARBERSHOP_NAME}.`,
      ),
      support: 'silentra',
    }),
  },
});
