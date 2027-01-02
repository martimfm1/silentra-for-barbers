import { renderEmailHtml, type EmailDocument } from '@/lib/email/design';
import { SITE_URL } from './define';

/**
 * Emails sent by Supabase Auth, not by the site. The {{ .X }} values are
 * filled in by Supabase. `npx tsx scripts/emails/export.mts --supabase` writes
 * them to supabase/templates; production only changes when they are pasted in
 * Supabase, under Authentication > Emails.
 */
const ignoreAndKeep = (text: string) => ({ title: 'Não foste tu?', text });
const document = (value: Omit<EmailDocument, 'language' | 'support'>): EmailDocument => ({
  language: 'pt',
  support: 'silentra',
  ...value,
});
const newLink = {
  title: 'O link já não abre?',
  text: 'Cada link funciona uma única vez e tem validade limitada. Pede outro e usa sempre o do email mais recente.',
};

export const SUPABASE_AUTH_EMAILS: Record<
  string,
  { dashboardName: string; subject: string; document: EmailDocument }
> = {
  confirmation: {
    dashboardName: 'Confirm sign up',
    subject: 'Confirma o teu email',
    document: document({
      preheader: 'Falta um passo para a tua conta Silentra for Barbers ficar pronta.',
      title: 'Confirma o teu email.',
      intro: ['Falta um passo para a tua conta Silentra for Barbers ficar pronta. Confirma que este endereço é teu.'],
      panel: { label: 'Email da conta', lead: '{{ .Email }}', leadStyle: 'title' },
      notice: 'O link funciona uma única vez e tem validade limitada.',
      action: { label: 'Confirmar email', url: '{{ .ConfirmationURL }}' },
      help: [
        {
          title: 'E depois?',
          text: 'Entras com este email e a palavra-passe que escolheste no registo.',
          links: [{ label: 'Iniciar sessão', url: `${SITE_URL}/login` }],
        },
        newLink,
        ignoreAndKeep('Ignora este email. Sem a confirmação, a conta não fica ativa.'),
      ],
      reason: 'Recebeste este email porque foi criada uma conta com este endereço.',
    }),
  },
  invite: {
    dashboardName: 'Invite user',
    subject: 'Tens um convite para a Silentra for Barbers',
    document: document({
      preheader: 'Aceita o convite e cria o teu acesso.',
      title: 'Tens um convite.',
      intro: ['Foste convidado a criar uma conta na Silentra for Barbers, a plataforma de marcações e gestão para barbearias.'],
      panel: { label: 'O convite é para', lead: '{{ .Email }}', leadStyle: 'title' },
      notice: 'O link funciona uma única vez e tem validade limitada.',
      action: { label: 'Aceitar convite', url: '{{ .ConfirmationURL }}' },
      help: [
        { title: 'O link já não abre?', text: 'Pede a quem te convidou que envie um convite novo.' },
        ignoreAndKeep('Se não esperavas este convite, ignora o email. Nada acontece sem o aceitares.'),
      ],
      reason: 'Recebeste este email porque alguém convidou este endereço para a Silentra for Barbers.',
    }),
  },
  magic_link: {
    dashboardName: 'Magic link or OTP',
    subject: 'O teu acesso à Silentra for Barbers',
    document: document({
      preheader: 'Entra com o botão ou com o código. Ambos têm validade limitada.',
      title: 'Entra na tua conta.',
      intro: ['Pediste para entrar na Silentra for Barbers sem palavra-passe. Usa o botão ou escreve o código no ecrã de acesso, se ele to pedir.'],
      panel: { label: 'Código de acesso', lead: '{{ .Token }}', leadStyle: 'code' },
      notice: 'O botão e o código são o mesmo acesso: depois de usares um, o outro deixa de funcionar.',
      action: { label: 'Entrar na conta', url: '{{ .ConfirmationURL }}' },
      help: [
        newLink,
        { title: 'Não partilhes o código', text: 'A equipa da Silentra nunca te pede este código, nem por telefone nem por mensagem.' },
        ignoreAndKeep('Ignora este email. Ninguém entra na conta sem o link ou o código.'),
      ],
      reason: 'Recebeste este email porque foi pedido acesso a uma conta com este endereço.',
    }),
  },
  email_change: {
    dashboardName: 'Change email address',
    subject: 'Confirma a mudança de email',
    document: document({
      preheader: 'Confirma o novo endereço da tua conta Silentra for Barbers.',
      title: 'Confirma a mudança de email.',
      intro: ['Foi pedida a mudança do email da tua conta Silentra for Barbers. Confirma para a mudança avançar.'],
      panel: {
        rows: [
          ['Email atual', '{{ .Email }}'],
          ['Email novo', '{{ .NewEmail }}'],
        ],
      },
      notice: 'Enquanto a mudança não estiver confirmada, continuas a entrar com o email atual.',
      action: { label: 'Confirmar mudança', url: '{{ .ConfirmationURL }}' },
      help: [
        {
          title: 'Recebeste dois emails?',
          text: 'Por segurança, podemos pedir a confirmação no endereço atual e no novo. Nesse caso, confirma nos dois.',
        },
        newLink,
        ignoreAndKeep('Não carregues no botão. Muda a palavra-passe e responde a este email para verificarmos a conta contigo.'),
      ],
      reason: 'Recebeste este email porque foi pedida uma mudança numa conta ligada a este endereço.',
    }),
  },
  recovery: {
    dashboardName: 'Reset password',
    subject: 'Escolhe uma nova palavra-passe',
    document: document({
      preheader: 'O link funciona uma vez e tem validade limitada.',
      title: 'Escolhe uma nova palavra-passe.',
      intro: ['Pediste para mudar a palavra-passe da tua conta Silentra for Barbers. Usa o botão para criares uma nova.'],
      notice: 'O link funciona uma única vez e tem validade limitada.',
      action: { label: 'Criar nova palavra-passe', url: '{{ .ConfirmationURL }}' },
      help: [
        { ...newLink, links: [{ label: 'Pedir novo link', url: `${SITE_URL}/forgot-password` }] },
        {
          title: 'Escolhe uma boa palavra-passe',
          text: 'Usa pelo menos 12 caracteres, com maiúsculas, minúsculas, números e símbolos.',
        },
        ignoreAndKeep('Ignora este email. A palavra-passe atual continua a funcionar.'),
      ],
      reason: 'Recebeste este email porque foi pedida a recuperação de uma conta com este endereço.',
    }),
  },
  reauthentication: {
    dashboardName: 'Reauthentication',
    subject: 'O teu código de confirmação',
    document: document({
      preheader: 'Usa este código para confirmares que és tu.',
      title: 'Confirma que és tu.',
      intro: ['Vais alterar dados sensíveis da tua conta Silentra for Barbers. Escreve este código no ecrã onde estavas.'],
      panel: { label: 'Código de confirmação', lead: '{{ .Token }}', leadStyle: 'code' },
      notice: 'O código funciona uma única vez e tem validade limitada.',
      help: [
        { title: 'O código não funciona?', text: 'Pede outro no mesmo ecrã. Só o do email mais recente é válido.' },
        { title: 'Não partilhes o código', text: 'A equipa da Silentra nunca te pede este código, nem por telefone nem por mensagem.' },
        {
          title: 'Não foste tu?',
          text: 'Alguém pode ter entrado na tua conta. Muda já a palavra-passe e responde a este email.',
          links: [{ label: 'Mudar palavra-passe', url: `${SITE_URL}/forgot-password` }],
        },
      ],
      reason: 'Recebeste este email porque foi pedida uma alteração de segurança na tua conta.',
    }),
  },
  password_changed_notification: {
    dashboardName: 'Password changed',
    subject: 'A tua palavra-passe foi alterada',
    document: document({
      preheader: 'Se foste tu, não tens de fazer mais nada.',
      title: 'A tua palavra-passe foi alterada.',
      intro: ['A palavra-passe da tua conta Silentra for Barbers acabou de mudar. Se foste tu, não tens de fazer mais nada.'],
      panel: { label: 'Conta', lead: '{{ .Email }}', leadStyle: 'title' },
      notice: 'Não foste tu? Recupera já o acesso com o botão abaixo.',
      action: { label: 'Recuperar acesso', url: `${SITE_URL}/forgot-password` },
      help: [
        {
          title: 'Protege a conta',
          text: 'Usa uma palavra-passe só para a Silentra e ativa a autenticação de dois fatores nas definições da conta.',
        },
        { title: 'Precisas de nós?', text: 'Se já não consegues entrar, responde a este email e verificamos a conta contigo.' },
      ],
      reason: 'Recebeste este email porque a palavra-passe de uma conta com este endereço mudou.',
    }),
  },
};

export const renderSupabaseAuthEmail = (name: string) =>
  renderEmailHtml(SUPABASE_AUTH_EMAILS[name].document);
