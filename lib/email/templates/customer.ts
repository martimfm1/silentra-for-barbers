import {
  defineTemplates,
  NO_ROWS,
  PORTAL_URL,
  SHOPS_URL,
  type EmailValues,
  type Translate,
} from './define';

const greeting = (v: EmailValues, t: Translate, name = v.CUSTOMER_NAME) =>
  t(`Olá, ${name}.`, `Hello ${name}.`);

const bookingReason = (v: EmailValues, t: Translate) =>
  t(
    `Recebeste este email porque foi feita uma marcação na ${v.BARBERSHOP_NAME} com este endereço.`,
    `You received this email because an appointment at ${v.BARBERSHOP_NAME} was booked with this address.`,
  );

const manageHelp = (t: Translate) => ({
  title: t('Remarcar ou cancelar', 'Reschedule or cancel'),
  text: t(
    'Entra na tua área de cliente com o email da marcação. Recebes um código, sem palavra-passe, e podes remarcar ou cancelar dentro do prazo definido pela barbearia. Fora desse prazo, fala diretamente com ela.',
    'Open your customer area with the email used for the booking. You get a code, no password needed, and can reschedule or cancel within the notice period set by the barbershop. After that, contact the barbershop directly.',
  ),
});

const prepaymentRefundHelp = (t: Translate) => ({
  title: t('Se já tinhas pago', 'If you had already paid'),
  text: t(
    'O pagamento MB WAY foi feito diretamente à barbearia. Combina com ela a devolução ou um novo horário. A Silentra não recebe nem movimenta esse dinheiro.',
    'MB WAY payments go directly to the barbershop. Arrange a refund or a new time with them. Silentra does not receive or move that money.',
  ),
});

const mbwayRows = (v: EmailValues): Array<[string, string]> => [
  ['Serviço', v.SERVICE_NAME],
  ['Data', v.BOOKING_DATE],
  ['Hora', v.BOOKING_TIME],
  ['Barbearia', v.BARBERSHOP_NAME],
  ['Morada', v.BARBERSHOP_ADDRESS],
  ['Referência', v.APPOINTMENT_ID],
];

const mbwayVariables = {
  CUSTOMER_NAME: 'cliente',
  BARBERSHOP_NAME: 'a tua barbearia',
  SERVICE_NAME: 'Serviço',
  SERVICE_PRICE: 'Consulta a tua área de cliente',
  BOOKING_DATE: 'Consulta a tua área de cliente',
  BOOKING_TIME: '—',
  BARBERSHOP_ADDRESS: '—',
  APPOINTMENT_ID: '—',
  CUSTOMER_PORTAL_URL: PORTAL_URL,
};

export const customerTemplates = defineTemplates({
  'booking-confirmation': {
    name: 'Booking Confirmation',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      SERVICE_PRICE: null,
      BOOKING_DATE: null,
      BOOKING_TIME: null,
      BARBERSHOP_ADDRESS: null,
      APPOINTMENT_ID: null,
      CUSTOMER_PORTAL_URL: null,
      GOOGLE_CALENDAR_URL: null,
      APPLE_CALENDAR_URL: null,
      GOOGLE_MAPS_URL: null,
      APPLE_MAPS_URL: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: ['RECURRING_NOTE'],
    subject: (v, t) =>
      t(
        `Marcação confirmada na ${v.BARBERSHOP_NAME}`,
        `Booking confirmed at ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `${v.SERVICE_NAME}, ${v.BOOKING_DATE} às ${v.BOOKING_TIME}.`,
        `${v.SERVICE_NAME}, ${v.BOOKING_DATE} at ${v.BOOKING_TIME}.`,
      ),
      title: t('Está marcado.', 'You are booked.'),
      intro: [
        `${greeting(v, t)} ${t(
          `A ${v.BARBERSHOP_NAME} fica à tua espera.`,
          `${v.BARBERSHOP_NAME} is expecting you.`,
        )}`,
      ],
      panel: {
        label: t('A tua hora', 'Your time'),
        lead: v.BOOKING_TIME,
        leadStyle: 'display',
        sub: v.BOOKING_DATE,
        rows: [
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Preço', 'Price'), v.SERVICE_PRICE],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Morada', 'Address'), v.BARBERSHOP_ADDRESS],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: {
        label: t('Gerir a minha marcação', 'Manage my booking'),
        url: v.CUSTOMER_PORTAL_URL,
      },
      help: [
        {
          title: t('Guardar no calendário', 'Save to your calendar'),
          text: t(
            'Junta a marcação ao teu calendário para não te esqueceres.',
            'Add the appointment to your calendar so you do not forget it.',
          ),
          links: [
            { label: 'Google Calendar', url: v.GOOGLE_CALENDAR_URL },
            { label: 'Apple Calendar', url: v.APPLE_CALENDAR_URL },
          ],
        },
        {
          title: t('Como chegar', 'Getting there'),
          text: t('Abre a morada no mapa.', 'Open the address on the map.'),
          links: [
            { label: 'Google Maps', url: v.GOOGLE_MAPS_URL },
            { label: 'Apple Maps', url: v.APPLE_MAPS_URL },
          ],
        },
        manageHelp(t),
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'booking-pending-confirmation': {
    name: 'Booking Pending Confirmation',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      SERVICE_PRICE: null,
      BOOKING_DATE: null,
      BOOKING_TIME: null,
      BARBERSHOP_ADDRESS: null,
      APPOINTMENT_ID: null,
      CUSTOMER_PORTAL_URL: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    unused: ['RECURRING_NOTE'],
    subject: (v, t) =>
      t(
        `Pedido de marcação recebido na ${v.BARBERSHOP_NAME}`,
        `Booking request received at ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        'A barbearia ainda tem de confirmar o teu pedido.',
        'The barbershop still has to confirm your request.',
      ),
      title: t('Pedido recebido. Falta a confirmação.', 'Request received. Confirmation pending.'),
      intro: [
        `${greeting(v, t)} ${t(
          `A ${v.BARBERSHOP_NAME} já tem o teu pedido e vai confirmar se te pode receber neste horário.`,
          `${v.BARBERSHOP_NAME} has your request and will confirm whether this time works.`,
        )}`,
      ],
      panel: {
        label: t('Horário pedido', 'Requested time'),
        lead: v.BOOKING_TIME,
        leadStyle: 'display',
        sub: v.BOOKING_DATE,
        rows: [
          [t('Estado', 'Status'), t('A aguardar confirmação', 'Awaiting confirmation')],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Preço', 'Price'), v.SERVICE_PRICE],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Morada', 'Address'), v.BARBERSHOP_ADDRESS],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      notice: t(
        'A marcação só fica feita quando receberes o email de confirmação. Até lá, não contes com este horário.',
        'The booking is only final once you get the confirmation email. Until then, do not count on this time.',
      ),
      action: {
        label: t('Acompanhar o pedido', 'Follow my request'),
        url: v.CUSTOMER_PORTAL_URL,
      },
      help: [
        {
          title: t('O que acontece agora', 'What happens next'),
          text: t(
            'Recebes outro email assim que a barbearia responder. Se precisares de uma resposta rápida, contacta-a diretamente.',
            'You get another email as soon as the barbershop answers. If you need a quick reply, contact them directly.',
          ),
        },
        manageHelp(t),
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'appointment-reminder': {
    name: 'Appointment Reminder',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: 'A definir',
      BOOKING_DATE: null,
      BOOKING_TIME: null,
      BARBERSHOP_ADDRESS: 'Contacta a barbearia.',
      REMINDER_MESSAGE: null,
      REMINDER_WINDOW: null,
      CUSTOMER_PORTAL_URL: PORTAL_URL,
    },
    subject: (v, t) =>
      t(
        `Faltam ${v.REMINDER_WINDOW} para a tua marcação na ${v.BARBERSHOP_NAME}`,
        `${v.REMINDER_WINDOW} until your appointment at ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `${v.SERVICE_NAME}, ${v.BOOKING_DATE} às ${v.BOOKING_TIME}.`,
        `${v.SERVICE_NAME}, ${v.BOOKING_DATE} at ${v.BOOKING_TIME}.`,
      ),
      title: t('Está quase na tua hora.', 'Your time is coming up.'),
      intro: [`${greeting(v, t)} ${v.REMINDER_MESSAGE}`],
      panel: {
        label: t('A tua hora', 'Your time'),
        lead: v.BOOKING_TIME,
        leadStyle: 'display',
        sub: v.BOOKING_DATE,
        rows: [
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Morada', 'Address'), v.BARBERSHOP_ADDRESS],
        ],
      },
      action: {
        label: t('Ver a minha marcação', 'View my booking'),
        url: v.CUSTOMER_PORTAL_URL,
      },
      help: [
        {
          title: t('Não consegues ir?', 'Cannot make it?'),
          text: t(
            'Avisa o quanto antes, para a barbearia poder dar a vaga a outra pessoa. Se o prazo para cancelar online já passou, contacta-a diretamente.',
            'Let them know as soon as possible so the barbershop can offer the slot to someone else. If the online cancellation period has passed, contact them directly.',
          ),
        },
        manageHelp(t),
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'appointment-update': {
    name: 'Appointment Update',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      PREVIOUS_DATE_TIME: null,
      NEW_DATE_TIME: null,
      STATUS_MESSAGE: null,
      APPOINTMENT_ID: null,
      CUSTOMER_PORTAL_URL: null,
      DETAIL_ROWS_HTML: NO_ROWS,
    },
    subject: (v, t) =>
      t(
        `A tua marcação na ${v.BARBERSHOP_NAME} foi atualizada`,
        `Your appointment at ${v.BARBERSHOP_NAME} was updated`,
      ),
    document: (v, t) => ({
      preheader: t(`Agora: ${v.NEW_DATE_TIME}.`, `Now: ${v.NEW_DATE_TIME}.`),
      title: t('A tua marcação foi atualizada.', 'Your appointment was updated.'),
      intro: [`${greeting(v, t)} ${v.STATUS_MESSAGE}`],
      panel: {
        label: t('Horário atual', 'Current time'),
        lead: v.NEW_DATE_TIME,
        rows: [
          [t('Horário anterior', 'Previous time'), v.PREVIOUS_DATE_TIME],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
        rowsHtml: v.DETAIL_ROWS_HTML,
      },
      action: {
        label: t('Ver a marcação', 'View the booking'),
        url: v.CUSTOMER_PORTAL_URL,
      },
      help: [
        {
          title: t('O novo horário não dá?', 'Does the new time not work?'),
          text: t(
            'Escolhe outro na tua área de cliente, dentro do prazo definido pela barbearia, ou contacta-a diretamente.',
            'Pick another one in your customer area, within the notice period set by the barbershop, or contact them directly.',
          ),
        },
        {
          title: t('Calendário', 'Calendar'),
          text: t(
            'Se guardaste a marcação no telemóvel, confirma se o calendário mostra o horário novo.',
            'If you saved the booking on your phone, check that your calendar shows the new time.',
          ),
        },
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'appointment-cancellation': {
    name: 'Appointment Cancellation',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      BOOKING_DATE_TIME: null,
      APPOINTMENT_ID: null,
      BOOKING_URL: SHOPS_URL,
    },
    subject: (v, t) =>
      t(
        `A tua marcação na ${v.BARBERSHOP_NAME} foi cancelada`,
        `Your appointment at ${v.BARBERSHOP_NAME} was cancelled`,
      ),
    document: (v, t) => ({
      preheader: t(
        `Já não há atendimento em ${v.BOOKING_DATE_TIME}.`,
        `The appointment on ${v.BOOKING_DATE_TIME} will not take place.`,
      ),
      title: t(
        'A tua marcação foi cancelada pela barbearia.',
        'Your appointment was cancelled by the barbershop.',
      ),
      intro: [
        `${greeting(v, t)} ${t(
          `A ${v.BARBERSHOP_NAME} não te vai poder receber neste horário. Lamentamos o incómodo.`,
          `${v.BARBERSHOP_NAME} will not be able to see you at this time. We are sorry for the inconvenience.`,
        )}`,
      ],
      panel: {
        label: t('Horário cancelado', 'Cancelled time'),
        lead: v.BOOKING_DATE_TIME,
        rows: [
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
          [t('Referência', 'Reference'), v.APPOINTMENT_ID],
        ],
      },
      action: {
        label: t('Marcar outro horário', 'Book another time'),
        url: v.BOOKING_URL,
      },
      help: [
        {
          title: t('Motivo do cancelamento', 'Why it was cancelled'),
          text: t(
            'Só a barbearia te pode dizer o motivo. Contacta-a diretamente e indica a referência acima.',
            'Only the barbershop can tell you why. Contact them directly and quote the reference above.',
          ),
        },
        prepaymentRefundHelp(t),
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'customer-feedback': {
    name: 'Customer Feedback',
    sender: 'transactional',
    variables: {
      CLIENT_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      REVIEW_URL: null,
    },
    subject: (v, t) =>
      t(
        `Como correu na ${v.BARBERSHOP_NAME}?`,
        `How was your visit to ${v.BARBERSHOP_NAME}?`,
      ),
    document: (v, t) => ({
      preheader: t('Deixa a tua opinião num minuto.', 'Share your opinion in a minute.'),
      title: t('Como correu a visita?', 'How was your visit?'),
      intro: [
        `${greeting(v, t, v.CLIENT_NAME)} ${t(
          'Obrigado pela visita. A tua opinião ajuda a barbearia a melhorar e ajuda quem ainda a está a conhecer.',
          'Thank you for your visit. Your opinion helps the barbershop improve and helps people who do not know it yet.',
        )}`,
      ],
      panel: {
        label: v.BARBERSHOP_NAME,
        lead: v.SERVICE_NAME,
      },
      action: { label: t('Avaliar a visita', 'Rate my visit'), url: v.REVIEW_URL },
      help: [
        {
          title: t('É opcional', 'It is optional'),
          text: t(
            'Só fica publicado o que submeteres. Se não quiseres avaliar, não tens de fazer nada.',
            'Only what you submit is published. If you prefer not to review, there is nothing to do.',
          ),
        },
        {
          title: t('Algo correu mal?', 'Something went wrong?'),
          text: t(
            'Fala primeiro com a barbearia. É quem pode resolver o problema contigo.',
            'Talk to the barbershop first. They are the ones who can put it right.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque visitaste a ${v.BARBERSHOP_NAME}.`,
        `You received this email because you visited ${v.BARBERSHOP_NAME}.`,
      ),
      support: 'barbershop',
    }),
  },

  'booking-waitlist-offer': {
    name: 'Booking Waitlist Offer',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: 'A definir',
      OFFER_DATE: null,
      OFFER_TIME: null,
      OFFER_EXPIRES_AT: null,
      BOOKING_URL: null,
      DECLINE_URL: null,
    },
    subject: (v, t) =>
      t(
        `Abriu uma vaga na ${v.BARBERSHOP_NAME}`,
        `A slot opened at ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `${v.OFFER_DATE} às ${v.OFFER_TIME}. Tens prioridade até ${v.OFFER_EXPIRES_AT}.`,
        `${v.OFFER_DATE} at ${v.OFFER_TIME}. You have priority until ${v.OFFER_EXPIRES_AT}.`,
      ),
      title: t('Abriu uma vaga para ti.', 'A slot opened for you.'),
      intro: [
        `${greeting(v, t)} ${t(
          `Há um horário livre que encaixa no pedido que deixaste na lista de espera da ${v.BARBERSHOP_NAME}.`,
          `There is a free time that fits the request you left on the waitlist at ${v.BARBERSHOP_NAME}.`,
        )}`,
      ],
      panel: {
        label: t('Vaga disponível', 'Available slot'),
        lead: v.OFFER_TIME,
        leadStyle: 'display',
        sub: v.OFFER_DATE,
        rows: [
          [t('Prioridade até', 'Priority until'), v.OFFER_EXPIRES_AT],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
        ],
      },
      notice: t(
        'O horário ainda não está reservado. Só fica teu quando concluíres a marcação.',
        'This time is not reserved yet. It is only yours once you complete the booking.',
      ),
      action: { label: t('Marcar este horário', 'Book this time'), url: v.BOOKING_URL },
      links: [
        { label: t('Não me dá jeito', 'It does not suit me'), url: v.DECLINE_URL },
      ],
      help: [
        {
          title: t('Se recusares', 'If you decline'),
          text: t(
            'A barbearia pode oferecer a vaga à pessoa seguinte sem esperar pelo fim do prazo.',
            'The barbershop can offer the slot to the next person without waiting for the deadline.',
          ),
        },
        {
          title: t('Se o prazo passar', 'If the deadline passes'),
          text: t(
            'Perdes a prioridade e a vaga pode ser oferecida a outra pessoa.',
            'You lose priority and the slot may be offered to someone else.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque estás na lista de espera da ${v.BARBERSHOP_NAME}.`,
        `You received this email because you are on the waitlist at ${v.BARBERSHOP_NAME}.`,
      ),
      support: 'barbershop',
    }),
  },

  'mbway-payment-request': {
    name: 'MB WAY Payment Request',
    sender: 'transactional',
    variables: {
      ...mbwayVariables,
      MBWAY_PHONE: 'Consulta a tua área de cliente',
      PAYMENT_DEADLINE: '—',
      PAYMENT_REPORT_URL: PORTAL_URL,
    },
    subject: (v) => `Falta pagares a marcação na ${v.BARBERSHOP_NAME}`,
    document: (v, t) => ({
      preheader: `Envia ${v.SERVICE_PRICE} por MB WAY até às ${v.PAYMENT_DEADLINE}.`,
      title: 'Falta só o pagamento.',
      intro: [
        `${greeting(v, t)} Guardámos o teu horário na ${v.BARBERSHOP_NAME}. Para o garantires, envia o valor por MB WAY e avisa a barbearia.`,
      ],
      panel: {
        label: 'Valor a enviar',
        lead: v.SERVICE_PRICE,
        leadStyle: 'display',
        sub: `Para ${v.MBWAY_PHONE}, até às ${v.PAYMENT_DEADLINE}`,
        rows: mbwayRows(v),
      },
      notice:
        'Depois de pagares, volta aqui e comunica o pagamento. Sem esse passo, o pedido expira e o horário fica livre.',
      action: { label: 'Já paguei', url: v.PAYMENT_REPORT_URL },
      links: [{ label: 'Ver as minhas marcações', url: v.CUSTOMER_PORTAL_URL }],
      help: [
        {
          title: 'Como pagar',
          text: `Abre a app MB WAY, escolhe enviar dinheiro e usa o número ${v.MBWAY_PHONE}. Confirma o valor antes de enviares. Na tua área de cliente, seleciona "Já efetuei o pagamento".`,
        },
        {
          title: 'Quando fica confirmada',
          text: 'Quando a barbearia verificar que recebeu o dinheiro. Recebes um email com a confirmação.',
        },
        {
          title: 'Para quem vai o dinheiro',
          text: 'Diretamente para a barbearia. A Silentra não recebe nem movimenta pagamentos de marcações e nunca te pede códigos ou o PIN do MB WAY.',
        },
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'mbway-payment-reported': {
    name: 'MB WAY Payment Reported',
    sender: 'transactional',
    variables: { ...mbwayVariables, PAYMENT_REPORTED_AT: '—' },
    subject: (v) => `Pagamento comunicado à ${v.BARBERSHOP_NAME}`,
    document: (v, t) => ({
      preheader: 'A barbearia vai verificar se recebeu o pagamento.',
      title: 'Pagamento comunicado. Falta a barbearia validar.',
      intro: [
        `${greeting(v, t)} Avisámos a ${v.BARBERSHOP_NAME} de que já pagaste. O teu horário continua guardado enquanto ela verifica.`,
      ],
      panel: {
        label: 'Valor comunicado',
        lead: v.SERVICE_PRICE,
        leadStyle: 'display',
        sub: 'Por validar pela barbearia',
        rows: [['Comunicado em', v.PAYMENT_REPORTED_AT], ...mbwayRows(v)],
      },
      notice:
        'A marcação ainda não está confirmada. Recebes outro email quando a barbearia concluir a verificação.',
      action: { label: 'Acompanhar a marcação', url: v.CUSTOMER_PORTAL_URL },
      help: [
        {
          title: 'Quanto tempo demora',
          text: 'A barbearia pode validar até à hora de início da marcação. Se estiver quase na hora e não tiveres resposta, contacta-a diretamente.',
        },
        {
          title: 'Guarda o comprovativo',
          text: 'Mantém o registo da transferência na app MB WAY até a marcação estar confirmada. Não voltes a pagar.',
        },
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'mbway-payment-expired': {
    name: 'MB WAY Payment Expired',
    sender: 'transactional',
    variables: { ...mbwayVariables, PAYMENT_DEADLINE: '—' },
    subject: (v) => `O prazo de pagamento na ${v.BARBERSHOP_NAME} terminou`,
    document: (v, t) => ({
      preheader: 'O pedido expirou e o horário ficou livre.',
      title: 'O prazo para pagar terminou.',
      intro: [
        `${greeting(v, t)} Não recebemos a comunicação do pagamento a tempo. O pedido na ${v.BARBERSHOP_NAME} expirou e o horário ficou livre para outra pessoa.`,
      ],
      panel: {
        label: 'Pedido expirado',
        lead: `${v.BOOKING_DATE}, ${v.BOOKING_TIME}`,
        rows: [
          ['Prazo terminou', v.PAYMENT_DEADLINE],
          ['Serviço', v.SERVICE_NAME],
          ['Valor', v.SERVICE_PRICE],
          ['Barbearia', v.BARBERSHOP_NAME],
          ['Morada', v.BARBERSHOP_ADDRESS],
          ['Referência', v.APPOINTMENT_ID],
        ],
      },
      action: { label: 'Ver as minhas marcações', url: v.CUSTOMER_PORTAL_URL },
      help: [
        {
          title: 'Chegaste a pagar?',
          text: 'Contacta a barbearia antes de fazeres outro pagamento e mostra-lhe o comprovativo do MB WAY. Um pagamento feito depois do prazo não recupera o horário sozinho.',
        },
        {
          title: 'Não pagaste?',
          text: 'Não tens de fazer nada. Se ainda quiseres ser atendido, faz uma nova marcação.',
          links: [{ label: 'Ver barbearias', url: SHOPS_URL }],
        },
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'mbway-payment-rejected': {
    name: 'MB WAY Payment Rejected',
    sender: 'transactional',
    variables: {
      ...mbwayVariables,
      REJECTION_REASON: 'Contacta a barbearia para obter mais informações.',
    },
    subject: (v) => `A ${v.BARBERSHOP_NAME} não conseguiu validar o pagamento`,
    document: (v, t) => ({
      preheader: 'Fala com a barbearia antes de fazeres outro pagamento.',
      title: 'O pagamento não foi validado.',
      intro: [
        `${greeting(v, t)} A ${v.BARBERSHOP_NAME} não encontrou o pagamento que comunicaste. A marcação não está confirmada.`,
      ],
      panel: {
        label: 'Valor por esclarecer',
        lead: v.SERVICE_PRICE,
        leadStyle: 'display',
        rows: [['Motivo', v.REJECTION_REASON], ...mbwayRows(v)],
      },
      notice: 'Não faças outro pagamento até falares com a barbearia.',
      action: { label: 'Ver o pedido', url: v.CUSTOMER_PORTAL_URL },
      help: [
        {
          title: 'O que fazer',
          text: 'Abre a app MB WAY, confirma o número e o valor que enviaste e mostra o comprovativo à barbearia, com a referência acima.',
        },
        {
          title: 'Porque não é a Silentra a resolver',
          text: 'O dinheiro vai diretamente para a barbearia. A Silentra não o recebe nem o consegue devolver.',
        },
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'special-hour-accepted': {
    name: 'Special Hour Accepted',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      BOOKING_DATE_TIME: null,
      CONFIRMATION_URL: null,
    },
    subject: (v, t) =>
      t(
        `Confirma o teu horário especial na ${v.BARBERSHOP_NAME}`,
        `Confirm your special time at ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: v.CONFIRMATION_URL
        ? t('Tens 24 horas para confirmar.', 'You have 24 hours to confirm.')
        : t('Contacta a barbearia para concluir.', 'Contact the barbershop to finish.'),
      title: t('O barbeiro aceitou o teu horário.', 'The barber accepted your time.'),
      intro: [
        `${greeting(v, t)} ${t(
          `A ${v.BARBERSHOP_NAME} consegue receber-te fora do horário habitual.`,
          `${v.BARBERSHOP_NAME} can see you outside the usual hours.`,
        )}`,
      ],
      panel: {
        label: t('Horário aceite', 'Accepted time'),
        lead: v.BOOKING_DATE_TIME,
        rows: [
          [t('Estado', 'Status'), t('Falta a tua confirmação', 'Awaiting your confirmation')],
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
        ],
      },
      notice: v.CONFIRMATION_URL
        ? t(
            'A marcação só fica feita depois de confirmares. Tens 24 horas.',
            'The booking is only final after you confirm. You have 24 hours.',
          )
        : t(
            'Contacta a barbearia para concluir a marcação.',
            'Contact the barbershop to complete your booking.',
          ),
      ...(v.CONFIRMATION_URL
        ? {
            action: {
              label: t('Confirmar marcação', 'Confirm appointment'),
              url: v.CONFIRMATION_URL,
            },
          }
        : {}),
      help: [
        {
          title: t('O link é só teu', 'The link is only yours'),
          text: t(
            'Funciona uma vez e expira em 24 horas. Não o partilhes.',
            'It works once and expires in 24 hours. Do not share it.',
          ),
        },
        {
          title: t('Se não confirmares', 'If you do not confirm'),
          text: t(
            'O horário volta a ficar livre e tens de fazer um novo pedido. Se já não precisas, não tens de fazer nada.',
            'The time becomes free again and you will need to send a new request. If you no longer need it, there is nothing to do.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque pediste um horário especial na ${v.BARBERSHOP_NAME}.`,
        `You received this email because you asked ${v.BARBERSHOP_NAME} for a special time.`,
      ),
      support: 'barbershop',
    }),
  },

  'special-hour-declined': {
    name: 'Special Hour Declined',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      BOOKING_DATE_TIME: null,
      BOOKING_URL: SHOPS_URL,
    },
    subject: (v, t) =>
      t(
        `A ${v.BARBERSHOP_NAME} não te consegue receber nesse horário`,
        `${v.BARBERSHOP_NAME} cannot see you at that time`,
      ),
    document: (v, t) => ({
      preheader: t('Escolhe outro horário disponível.', 'Pick another available time.'),
      title: t('Esse horário não dá.', 'That time does not work.'),
      intro: [
        `${greeting(v, t)} ${t(
          'O barbeiro não consegue receber-te no horário especial que pediste. Nenhuma marcação foi feita.',
          'The barber cannot see you at the special time you asked for. No appointment was made.',
        )}`,
      ],
      panel: {
        label: t('Horário pedido', 'Requested time'),
        lead: v.BOOKING_DATE_TIME,
        rows: [
          [t('Serviço', 'Service'), v.SERVICE_NAME],
          [t('Barbeiro', 'Barber'), v.PROFESSIONAL_NAME],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
        ],
      },
      action: {
        label: t('Ver horários disponíveis', 'See available times'),
        url: v.BOOKING_URL,
      },
      help: [
        {
          title: t('Outra hipótese', 'Another option'),
          text: t(
            'Podes marcar um horário livre na agenda ou enviar um novo pedido para outra hora.',
            'You can book a free time or send a new request for a different hour.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque pediste um horário especial na ${v.BARBERSHOP_NAME}.`,
        `You received this email because you asked ${v.BARBERSHOP_NAME} for a special time.`,
      ),
      support: 'barbershop',
    }),
  },

  'special-hour-unanswered': {
    name: 'Special Hour Unanswered',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      BOOKING_DATE_TIME: null,
      BOOKING_URL: SHOPS_URL,
    },
    subject: () => 'O teu pedido de horário especial ficou sem resposta',
    document: (v, t) => ({
      preheader: 'O barbeiro não respondeu dentro de 2 horas.',
      title: 'O pedido ficou sem resposta.',
      intro: [
        `${greeting(v, t)} O barbeiro não respondeu ao teu pedido de horário especial dentro de 2 horas, por isso o pedido expirou. Nenhuma marcação foi feita.`,
      ],
      panel: {
        label: 'Horário pedido',
        lead: v.BOOKING_DATE_TIME,
        rows: [['Barbearia', v.BARBERSHOP_NAME]],
      },
      action: { label: 'Ver horários disponíveis', url: v.BOOKING_URL },
      help: [
        {
          title: 'O que podes fazer',
          text: 'Marca um horário livre na agenda, envia um novo pedido ou contacta a barbearia diretamente.',
        },
      ],
      reason: `Recebeste este email porque pediste um horário especial na ${v.BARBERSHOP_NAME}.`,
      support: 'barbershop',
    }),
  },

  'special-hour-not-confirmed': {
    name: 'Special Hour Not Confirmed',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      BOOKING_DATE_TIME: null,
      BOOKING_URL: SHOPS_URL,
    },
    subject: () => 'O prazo para confirmares a marcação terminou',
    document: (v, t) => ({
      preheader: 'O horário já não está reservado para ti.',
      title: 'O prazo para confirmar terminou.',
      intro: [
        `${greeting(v, t)} A ${v.BARBERSHOP_NAME} tinha aceitado o teu horário especial, mas a marcação não foi confirmada dentro de 24 horas. O horário já não está reservado.`,
      ],
      panel: {
        label: 'Horário que ficou livre',
        lead: v.BOOKING_DATE_TIME,
        rows: [['Barbearia', v.BARBERSHOP_NAME]],
      },
      action: { label: 'Fazer novo pedido', url: v.BOOKING_URL },
      help: [
        {
          title: 'Ainda queres ir?',
          text: 'Envia um novo pedido ou marca um horário livre na agenda. O link do email anterior já não funciona.',
        },
      ],
      reason: `Recebeste este email porque pediste um horário especial na ${v.BARBERSHOP_NAME}.`,
      support: 'barbershop',
    }),
  },

  'special-hour-confirmed': {
    name: 'Special Hour Confirmed',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      SERVICE_NAME: null,
      PROFESSIONAL_NAME: null,
      BOOKING_DATE_TIME: null,
      CUSTOMER_PORTAL_URL: PORTAL_URL,
    },
    subject: (v) => `Horário especial confirmado na ${v.BARBERSHOP_NAME}`,
    document: (v, t) => ({
      preheader: `${v.SERVICE_NAME}, ${v.BOOKING_DATE_TIME}.`,
      title: 'Está marcado.',
      intro: [
        `${greeting(v, t)} Confirmaste o teu horário especial. A ${v.BARBERSHOP_NAME} fica à tua espera.`,
      ],
      panel: {
        label: 'A tua hora',
        lead: v.BOOKING_DATE_TIME,
        rows: [
          ['Serviço', v.SERVICE_NAME],
          ['Barbeiro', v.PROFESSIONAL_NAME],
          ['Barbearia', v.BARBERSHOP_NAME],
        ],
      },
      action: { label: 'Ver a minha marcação', url: v.CUSTOMER_PORTAL_URL },
      help: [
        {
          title: 'É fora do horário habitual',
          text: 'O barbeiro vai estar lá por tua causa. Se não puderes ir, avisa o quanto antes.',
        },
        manageHelp(t),
      ],
      reason: bookingReason(v, t),
      support: 'barbershop',
    }),
  },

  'loyalty-voucher': {
    name: 'loyalty-voucher',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      REWARD_NAME: null,
      REWARD_DESCRIPTION: null,
      POINTS_COST: null,
      REMAINING_POINTS: null,
      QR_CODE_URL: null,
      REDEMPTION_CODE: null,
      EXPIRES_AT: null,
    },
    subject: (v, t) =>
      t(
        `O teu voucher na ${v.BARBERSHOP_NAME}: ${v.REWARD_NAME}`,
        `Your voucher at ${v.BARBERSHOP_NAME}: ${v.REWARD_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `Válido até ${v.EXPIRES_AT}. Mostra-o na barbearia.`,
        `Valid until ${v.EXPIRES_AT}. Show it at the barbershop.`,
      ),
      title: t('O teu voucher está pronto.', 'Your voucher is ready.'),
      intro: [
        `${greeting(v, t)} ${t(
          `Trocaste os teus pontos na ${v.BARBERSHOP_NAME}. Mostra este email à equipa antes de o voucher expirar.`,
          `You redeemed your points at ${v.BARBERSHOP_NAME}. Show this email to the team before the voucher expires.`,
        )}`,
      ],
      panel: {
        label: v.REWARD_DESCRIPTION,
        lead: v.REWARD_NAME,
        image: {
          url: v.QR_CODE_URL,
          alt: t(
            `QR Code do voucher. Em alternativa, usa o código ${v.REDEMPTION_CODE}.`,
            `Voucher QR code. You can also use the code ${v.REDEMPTION_CODE}.`,
          ),
          size: 220,
        },
        rows: [
          [t('Código', 'Code'), v.REDEMPTION_CODE],
          [t('Válido até', 'Valid until'), v.EXPIRES_AT],
          [t('Pontos usados', 'Points used'), v.POINTS_COST],
          [t('Pontos que restam', 'Points left'), v.REMAINING_POINTS],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
        ],
      },
      notice: t(
        'O voucher vale durante 1 hora e só pode ser usado uma vez.',
        'The voucher is valid for 1 hour and can only be used once.',
      ),
      help: [
        {
          title: t('O QR Code não abre?', 'QR code not loading?'),
          text: t(
            'Diz o código à equipa. Faz exatamente o mesmo.',
            'Give the code to the team. It works exactly the same way.',
          ),
        },
        {
          title: t('Guarda-o para ti', 'Keep it to yourself'),
          text: t(
            'Quem tiver o QR Code ou o código pode usar a tua recompensa.',
            'Anyone with the QR code or the code can use your reward.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque trocaste pontos no programa de fidelização da ${v.BARBERSHOP_NAME}.`,
        `You received this email because you redeemed points in the loyalty programme of ${v.BARBERSHOP_NAME}.`,
      ),
      support: 'barbershop',
    }),
  },

  'marketplace-order-receipt': {
    name: 'Marketplace Order Receipt',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      ORDER_REFERENCE: null,
      ORDER_DATE: null,
      ORDER_ITEMS_HTML: null,
      ORDER_TOTAL: null,
      FULFILLMENT_METHOD: null,
      SHIPPING_ADDRESS: null,
      SHIPPING_CITY: null,
      SHIPPING_POSTAL_CODE: null,
      TRACKING_URL: null,
    },
    subject: (v, t) =>
      t(
        `Encomenda ${v.ORDER_REFERENCE} recebida pela ${v.BARBERSHOP_NAME}`,
        `Order ${v.ORDER_REFERENCE} received by ${v.BARBERSHOP_NAME}`,
      ),
    document: (v, t) => ({
      preheader: t(
        `Total de ${v.ORDER_TOTAL}. ${v.FULFILLMENT_METHOD}.`,
        `Total of ${v.ORDER_TOTAL}. ${v.FULFILLMENT_METHOD}.`,
      ),
      title: t('Encomenda recebida.', 'Order received.'),
      intro: [
        `${greeting(v, t)} ${t(
          `A ${v.BARBERSHOP_NAME} já tem a tua encomenda e vai tratar dela.`,
          `${v.BARBERSHOP_NAME} has your order and will take care of it.`,
        )}`,
      ],
      panel: {
        label: t('Total', 'Total'),
        lead: v.ORDER_TOTAL,
        leadStyle: 'display',
        html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:14px;font-size:15px;line-height:22px;">${v.ORDER_ITEMS_HTML}</table>`,
        rows: [
          [t('Encomenda', 'Order'), v.ORDER_REFERENCE],
          [t('Data', 'Date'), v.ORDER_DATE],
          [t('Entrega', 'Delivery'), v.FULFILLMENT_METHOD],
          [t('Morada', 'Address'), v.SHIPPING_ADDRESS],
          [t('Localidade', 'City'), v.SHIPPING_CITY],
          [t('Código postal', 'Postcode'), v.SHIPPING_POSTAL_CODE],
          [t('Barbearia', 'Barbershop'), v.BARBERSHOP_NAME],
        ],
      },
      action: {
        label: t('Acompanhar a encomenda', 'Track my order'),
        url: v.TRACKING_URL,
      },
      help: [
        {
          title: t('O que acontece agora', 'What happens next'),
          text: t(
            'Recebes um email sempre que o estado da encomenda mudar. Guarda este para teres a referência à mão.',
            'You get an email whenever the order status changes. Keep this one so you have the reference at hand.',
          ),
        },
        {
          title: t('Pagamento, entrega e devoluções', 'Payment, delivery and returns'),
          text: t(
            'São tratados pela barbearia. Contacta-a e indica a referência da encomenda.',
            'These are handled by the barbershop. Contact them and quote the order reference.',
          ),
        },
      ],
      reason: t(
        `Recebeste este email porque fizeste uma encomenda na ${v.BARBERSHOP_NAME}. Não substitui a fatura.`,
        `You received this email because you placed an order with ${v.BARBERSHOP_NAME}. It does not replace an invoice.`,
      ),
      support: 'barbershop',
    }),
  },

  'marketplace-order-status': {
    name: 'Marketplace Order Status',
    sender: 'transactional',
    variables: {
      CUSTOMER_NAME: null,
      BARBERSHOP_NAME: null,
      ORDER_REFERENCE: null,
      STATUS_SUBJECT: null,
      STATUS_MESSAGE: null,
      TRACKING_URL: null,
      TRACKING_NOTE: null,
    },
    subject: (v) => `${v.STATUS_SUBJECT} (${v.BARBERSHOP_NAME})`,
    document: (v, t) => ({
      preheader: v.STATUS_MESSAGE,
      title: v.STATUS_SUBJECT,
      intro: [`${greeting(v, t)} ${v.STATUS_MESSAGE}`],
      panel: {
        label: 'Encomenda',
        lead: v.ORDER_REFERENCE,
        rows: [
          ['Barbearia', v.BARBERSHOP_NAME],
          ['Acompanhamento', v.TRACKING_NOTE],
        ],
      },
      action: { label: 'Acompanhar a encomenda', url: v.TRACKING_URL },
      help: [
        {
          title: 'Precisas de ajuda?',
          text: 'Pagamento, levantamento, entrega e devoluções são tratados pela barbearia. Indica a referência da encomenda quando a contactares.',
        },
      ],
      reason: `Recebeste este email porque fizeste uma encomenda na ${v.BARBERSHOP_NAME}.`,
      support: 'barbershop',
    }),
  },
});
