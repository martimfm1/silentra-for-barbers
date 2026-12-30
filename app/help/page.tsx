import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  LifeBuoy,
  Scissors,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';

export const metadata: Metadata = {
  title: 'Centro de Ajuda | Silentra for Barbers',
  description:
    'Guias práticos para configurar a barbearia, gerir profissionais, reservas, clientes e faturação na Silentra for Barbers.',
  alternates: { canonical: 'https://barbers.silentra.me/help' },
  openGraph: {
    title: 'Centro de Ajuda | Silentra for Barbers',
    description:
      'Ajuda para a configuração, agenda, clientes, reservas, pagamentos e segurança da plataforma.',
    url: 'https://barbers.silentra.me/help',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

const copy = {
  pt: {
    eyebrow: 'Ajuda e orientação',
    title: 'Tudo a funcionar. Sem complicações.',
    intro:
      'Encontra respostas práticas para configurar a tua barbearia, organizar a equipa, gerir marcações e perceber como funcionam os planos e pagamentos.',
    sections: [
      {
        icon: Scissors,
        title: 'Começar e configurar a barbearia',
        intro: 'Prepara a informação que os clientes vão ver antes de fazer uma marcação.',
        steps: [
          'Cria a conta profissional e confirma os dados de acesso.',
          'Preenche o nome comercial, contactos, morada e horários da barbearia.',
          'Adiciona os serviços, duração e preços que pretendes disponibilizar.',
          'Configura os profissionais, a respetiva disponibilidade e os serviços que podem executar.',
          'Revê a página pública e testa o fluxo de marcação antes de partilhares a ligação.',
        ],
      },
      {
        icon: UsersRound,
        title: 'Equipa e permissões',
        intro: 'Mantém o acesso alinhado com as funções de cada pessoa.',
        steps: [
          'Adiciona ou gere profissionais de acordo com as permissões do teu plano.',
          'Atribui apenas os acessos necessários às tarefas de cada membro.',
          'Confirma horários e indisponibilidades individuais para evitar conflitos de agenda.',
          'Remove ou ajusta o acesso quando alguém deixar de fazer parte da equipa.',
        ],
      },
      {
        icon: CalendarDays,
        title: 'Como funciona uma marcação',
        intro: 'O cliente inicia o processo com o número de telemóvel e segue os passos apresentados na página da barbearia.',
        steps: [
          'O número de telemóvel pode localizar um cliente já existente e preencher os dados guardados para essa barbearia.',
          'O cliente escolhe o serviço, quantidades quando aplicável, profissional e horário disponível.',
          'A marcação pode ficar confirmada automaticamente ou pendente de confirmação, conforme a configuração da barbearia.',
          'A barbearia deve acompanhar a agenda e contactar o cliente se for necessário corrigir, reagendar ou cancelar a marcação.',
          'Um pedido de lista de espera não é uma marcação, não reserva um horário e apenas permite contacto sobre uma vaga compatível.',
        ],
      },
      {
        icon: CheckCircle2,
        title: 'Clientes e operação diária',
        intro: 'Utiliza os registos para manter a operação organizada e coerente.',
        steps: [
          'Consulta os detalhes da marcação e o histórico disponível na área de gestão.',
          'Quando a funcionalidade e as permissões o permitem, associa uma marcação concluída ao registo de cliente da barbearia.',
          'Mantém os dados dos clientes atualizados e evita guardar informação que não seja necessária.',
          'Confirma sempre os estados importantes da marcação; não assumas que um pedido foi confirmado apenas por ter sido enviado.',
        ],
      },
      {
        icon: CreditCard,
        title: 'Planos, faturação e pagamentos',
        intro: 'O que deves saber antes de pedir uma alteração de plano ou efetuar um pagamento.',
        steps: [
          'Free: acesso às funcionalidades gratuitas e marcações sem necessidade de cartão.',
          'Pro: funcionalidades adicionais para uma barbearia e até cinco profissionais, de acordo com os limites apresentados na plataforma.',
          'Enterprise: destinado a operações com várias localizações e tratado através de uma proposta comercial.',
          'O modo de pagamento manual é o modo predefinido para novos pedidos. O acesso pago só é ativado depois de o pagamento ser recebido e confirmado.',
          'Uma subscrição Stripe já existente pode continuar a ser gerida por esse método. Consulta sempre o total, periodicidade e condições mostradas no processo de faturação.',
        ],
      },
      {
        icon: ShieldCheck,
        title: 'Privacidade e segurança',
        intro: 'Protege a conta e trata os dados dos clientes com cuidado.',
        steps: [
          'Utiliza uma palavra-passe exclusiva e não partilhes códigos de autenticação ou sessões.',
          'Concede acessos apenas a quem precisa deles para trabalhar.',
          'A barbearia é normalmente responsável pelos dados dos seus clientes e deve informá-los sobre o tratamento e os seus fundamentos.',
          'As preferências de analytics e marketing são opcionais e podem ser alteradas na Política de Cookies.',
          'Não coloques palavras-passe, dados de cartões ou informação sensível em notas de clientes ou emails de suporte.',
        ],
      },
    ],
    bookingTitle: 'Pré-pagamentos MB WAY',
    booking:
      'Quando uma barbearia ativa um pré-pagamento por MB WAY, o cliente paga diretamente para o número ou conta indicada pela barbearia. A Silentra não recebe nem movimenta esse valor. A barbearia confirma o recebimento, gere eventuais devoluções e comunica as condições antes da marcação.',
    supportTitle: 'Ainda precisas de ajuda?',
    support:
      'Envia-nos um email com a página ou funcionalidade em causa, o que estavas a tentar fazer e a mensagem de erro, se existir. Nunca incluas palavras-passe, códigos de acesso ou dados completos de cartões.',
    contact: 'Contactar suporte',
    linksTitle: 'Documentação relacionada',
    links: [
      ['Planos', '/plans'],
      ['Política de Reservas', '/booking-terms'],
      ['Política de Faturação', '/billing-policy'],
      ['Política de Privacidade', '/privacy'],
      ['Política de Cookies', '/cookies'],
      ['Termos e Condições', '/terms'],
      ['Segurança', '/security'],
      ['Novidades da plataforma', '/changelog'],
    ],
  },
  en: {
    eyebrow: 'Help and guidance',
    title: 'Everything working. No guesswork.',
    intro:
      'Find practical answers for setting up your barbershop, organizing your team, managing bookings, and understanding plans and payments.',
    sections: [
      {
        icon: Scissors,
        title: 'Getting started and setting up',
        intro: 'Prepare the information customers see before making a booking.',
        steps: [
          'Create your professional account and confirm your sign-in details.',
          'Add the barbershop display name, contact details, address, and opening hours.',
          'Add the services, durations, and prices you want to offer.',
          'Configure professionals, their availability, and the services they can provide.',
          'Review the public page and test the booking flow before sharing the link.',
        ],
      },
      {
        icon: UsersRound,
        title: 'Team and permissions',
        intro: 'Keep access aligned with each person’s role.',
        steps: [
          'Add or manage professionals according to your plan permissions.',
          'Grant only the access each team member needs for their work.',
          'Check individual schedules and unavailable periods to avoid booking conflicts.',
          'Remove or adjust access when someone leaves the team.',
        ],
      },
      {
        icon: CalendarDays,
        title: 'How a booking works',
        intro: 'The customer starts with a mobile number and follows the steps shown on the barbershop booking page.',
        steps: [
          'The mobile number may find an existing customer record and pre-fill details saved for that barbershop.',
          'The customer selects a service, quantities where applicable, a professional, and an available time.',
          'The booking may be confirmed automatically or remain pending, depending on the barbershop settings.',
          'The barbershop should monitor the schedule and contact the customer when a correction, reschedule, or cancellation is needed.',
          'A waitlist request is not a booking, does not reserve a time, and only allows contact about a matching opening.',
        ],
      },
      {
        icon: CheckCircle2,
        title: 'Customers and daily operations',
        intro: 'Use records to keep day-to-day operations organized and consistent.',
        steps: [
          'Review booking details and the history available in the management area.',
          'Where the feature and permissions allow it, link a completed booking to the barbershop customer record.',
          'Keep customer records accurate and avoid storing information that is not needed.',
          'Always verify important booking statuses; submitting a request does not automatically mean it was confirmed.',
        ],
      },
      {
        icon: CreditCard,
        title: 'Plans, billing, and payments',
        intro: 'What to know before requesting a plan change or making a payment.',
        steps: [
          'Free: access to free features and bookings without a payment card.',
          'Pro: additional features for one barbershop and up to five professionals, subject to the limits displayed on the platform.',
          'Enterprise: designed for multi-location operations and handled through a commercial proposal.',
          'Manual payment is the default mode for new requests. Paid access is activated only after payment is received and confirmed.',
          'An existing Stripe subscription may continue to be managed through Stripe. Always review the total, interval, and conditions shown in the billing flow.',
        ],
      },
      {
        icon: ShieldCheck,
        title: 'Privacy and security',
        intro: 'Protect your account and handle customer data carefully.',
        steps: [
          'Use a unique password and do not share authentication codes or sessions.',
          'Grant access only to people who need it for their work.',
          'The barbershop is generally controller of its customers’ data and must inform them about processing and its lawful basis.',
          'Analytics and marketing preferences are optional and can be changed in the Cookie Policy.',
          'Do not put passwords, card details, or sensitive information in customer notes or support emails.',
        ],
      },
    ],
    bookingTitle: 'MB WAY prepayments',
    booking:
      'When a barbershop enables MB WAY prepayment, the customer pays directly to the number or account provided by the barbershop. Silentra does not receive or move that amount. The barbershop confirms receipt, manages any refunds, and communicates the conditions before the booking.',
    supportTitle: 'Still need help?',
    support:
      'Email us with the page or feature involved, what you were trying to do, and any error message. Never include passwords, access codes, or full card details.',
    contact: 'Contact support',
    linksTitle: 'Related documentation',
    links: [
      ['Plans', '/plans'],
      ['Booking Policy', '/booking-terms'],
      ['Billing Policy', '/billing-policy'],
      ['Privacy Policy', '/privacy'],
      ['Cookie Policy', '/cookies'],
      ['Terms and Conditions', '/terms'],
      ['Security', '/security'],
      ['Product updates', '/changelog'],
    ],
  },
} as const;

export default async function HelpPage() {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'pt';
  const t = copy[locale];

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <SiteNavbar />
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-300">{t.eyebrow}</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.055em] sm:text-6xl">{t.title}</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">{t.intro}</p>
        </div>

        <div className="mt-14 grid gap-4 lg:grid-cols-2">
          {t.sections.map(({ icon: Icon, title, intro, steps }, index) => (
            <article key={title} className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-6 sm:p-7">
              <div className="flex items-start gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-300">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">{String(index + 1).padStart(2, '0')}</p>
                  <h2 className="mt-1 text-lg font-semibold tracking-tight">{title}</h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-400">{intro}</p>
                </div>
              </div>
              <ol className="mt-6 grid gap-3">
                {steps.map((step, stepIndex) => (
                  <li key={step} className="flex gap-3 text-sm leading-6 text-zinc-300">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-white/10 text-[10px] tabular-nums text-zinc-500">{stepIndex + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>

        <section className="mt-4 rounded-2xl border border-white/[0.09] bg-[#111112] p-7 sm:p-9">
          <h2 className="text-lg font-semibold">{t.bookingTitle}</h2>
          <p className="mt-3 max-w-4xl text-sm leading-6 text-zinc-400">{t.booking}</p>
        </section>

        <section className="mt-4 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.035] p-7 sm:p-9">
          <div className="flex items-start gap-4">
            <LifeBuoy className="mt-1 size-6 shrink-0 text-emerald-300" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold">{t.supportTitle}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">{t.support}</p>
              <a href="mailto:support@silentra.me" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 transition hover:text-emerald-200">
                {t.contact}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <div className="mt-10 border-t border-white/[0.08] pt-6">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">{t.linksTitle}</h2>
          <nav className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-zinc-400" aria-label={t.linksTitle}>
            {t.links.map(([label, href]) => (
              <Link key={href} href={href} className="transition hover:text-white">{label}</Link>
            ))}
          </nav>
        </div>
      </section>
    </main>
  );
}
