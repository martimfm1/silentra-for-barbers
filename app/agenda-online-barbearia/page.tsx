import { pageMetadata } from '@/lib/seo/metadata';
import { SeoTopicPage } from '@/components/marketing/seo-topic-page';

const SITE_URL = 'https://barbers.silentra.me';
const path = '/agenda-online-barbearia';
const description =
  'Agenda online para barbearias: recebe marcações pelo browser, organiza horários, serviços e equipa num só painel. Os clientes reservam sem criar conta. Começa grátis com a Silentra.';

export const metadata = pageMetadata('/agenda-online-barbearia');

export default function OnlineBarbershopAgendaPage() {
  return (
    <SeoTopicPage
      path={path}
      pageName="Agenda online para barbearias | Silentra for Barbers"
      description={description}
      pt={{
        eyebrow: 'Agenda online para barbearias',
        title: 'A agenda da barbearia, organizada num só lugar.',
        intro:
          'Os clientes marcam pelo teu link e a marcação entra na agenda do barbeiro certo, à hora certa. Vês o mês e cada dia de toda a equipa, no computador ou no telemóvel.',
        primaryCta: 'Criar agenda grátis',
        secondaryCta: 'Ver planos e preços',
        sections: [
          {
            title: 'As marcações entram sozinhas',
            body: 'O cliente escolhe o serviço, o barbeiro e a hora na tua página. A marcação aparece na agenda com tudo preenchido, mesmo que estejas a meio de um corte.',
            visual: 'incoming',
            points: [
              [
                'Só aparecem horas livres',
                'A agenda junta o teu horário, as pausas, as folgas e a duração de cada serviço. O cliente nunca vê uma hora que não podes cumprir.',
              ],
              [
                'As regras são tuas',
                'Defines a antecedência mínima para marcar e confirmas cada marcação. No Pro, podem ficar confirmadas sozinhas.',
              ],
              [
                'O balcão e o telefone contam',
                'As marcações que fazes à mão entram na mesma agenda e ocupam a hora na página.',
              ],
            ],
          },
          {
            title: 'Um cancelamento não estraga o dia',
            body: 'Dentro do prazo que definiste, o cliente cancela sozinho e a hora volta a ficar livre para outra pessoa.',
            visual: 'cancelled',
            points: [
              [
                'Prazo para cancelar',
                'Passado o prazo, o cliente tem de falar contigo.',
              ],
              [
                'Remarcar sozinho',
                'Dentro do mesmo prazo, o cliente pode mudar a hora sem te ligar.',
              ],
              [
                'Lista de espera no Pro',
                'Quando abre uma vaga, é oferecida a quem está à espera.',
              ],
            ],
          },
          {
            title: 'O cliente recebe um lembrete',
            body: 'No plano Pro, o lembrete segue por email 24 horas e 2 horas antes da marcação.',
            visual: 'reminder',
            points: [
              ['O que leva', 'Serviço, barbeiro, hora e morada da barbearia.'],
              [
                'Quem recebe',
                'Os clientes que deixaram o email quando marcaram.',
              ],
              [
                'Só por email',
                'A Silentra não envia SMS nem mensagens de WhatsApp.',
              ],
            ],
          },
        ],
        faqTitle: 'Perguntas frequentes sobre agendas online para barbearias',
        faqs: [
          {
            question: 'Como funciona uma agenda online para barbearias?',
            answer:
              'A barbearia configura serviços e horários e partilha uma página pública. O cliente abre o link, escolhe o serviço e consulta os horários disponíveis para pedir a marcação.',
          },
          {
            question: 'O cliente precisa de criar conta para marcar?',
            answer:
              'Não. Com a Silentra, o cliente pode fazer uma marcação através do browser sem instalar uma aplicação nem criar uma conta.',
          },
          {
            question: 'Posso gerir vários barbeiros na mesma agenda?',
            answer:
              'Sim. Cada barbeiro tem o seu horário, pausas e folgas, e vês toda a equipa na mesma agenda. O Free inclui 1 barbeiro, o Pro até 5, o Equipa até 10 e o Enterprise não tem limite.',
          },
          {
            question: 'A Silentra envia lembretes automáticos?',
            answer:
              'Sim, por email, 24 horas e 2 horas antes da marcação. Os lembretes fazem parte do plano Pro. Os avisos de novas marcações e as confirmações seguem por email em todos os planos, incluindo o Free.',
          },
          {
            question: 'Existe uma agenda online gratuita para barbearias?',
            answer:
              'Sim. O plano Free inclui marcações ilimitadas e não exige cartão para começar.',
          },
        ],
        closingTitle: 'Deixa a tua agenda trabalhar contigo.',
        closingBody:
          'Começa com o plano gratuito e dá aos teus clientes uma forma simples de pedir marcações online.',
      }}
      en={{
        eyebrow: 'Online booking calendar for barbershops',
        title: 'Your barbershop schedule, organised in one place.',
        intro:
          'Customers book through your link and the booking lands in the right barber’s calendar, at the right time. See the month and each day for the whole team, on your computer or your phone.',
        primaryCta: 'Create a free schedule',
        secondaryCta: 'View plans and pricing',
        sections: [
          {
            title: 'Bookings come in on their own',
            body: 'The customer picks the service, the barber and the time on your page. The booking shows up in your calendar with everything filled in, even if you are halfway through a cut.',
            visual: 'incoming',
            points: [
              [
                'Only free times show up',
                'The calendar combines your hours, breaks, days off and the duration of each service. Customers never see a time you cannot keep.',
              ],
              [
                'You set the rules',
                'Choose the minimum notice to book and confirm each booking. On Pro, they can be confirmed automatically.',
              ],
              [
                'The counter and the phone count too',
                'Bookings you add by hand go in the same calendar and take the time off your page.',
              ],
            ],
          },
          {
            title: 'A cancellation does not ruin the day',
            body: 'Within the deadline you set, customers cancel on their own and the time opens up for someone else.',
            visual: 'cancelled',
            points: [
              [
                'A deadline to cancel',
                'After it, the customer has to talk to you.',
              ],
              [
                'Rescheduling on their own',
                'Within the same deadline, customers can change the time without calling you.',
              ],
              [
                'Waitlist on Pro',
                'When a slot opens, it is offered to whoever is waiting.',
              ],
            ],
          },
          {
            title: 'Customers get a reminder',
            body: 'On the Pro plan, the reminder goes out by email 24 hours and 2 hours before the booking.',
            visual: 'reminder',
            points: [
              [
                'What it carries',
                'Service, barber, time and the address of the barbershop.',
              ],
              ['Who gets it', 'Customers who left an email when they booked.'],
              [
                'Email only',
                'Silentra does not send SMS or WhatsApp messages.',
              ],
            ],
          },
        ],
        faqTitle:
          'Frequently asked questions about barbershop booking calendars',
        faqs: [
          {
            question: 'How does an online barbershop calendar work?',
            answer:
              'The barbershop configures services and opening hours, then shares a public page. Customers open the link, choose a service and view available times to request an appointment.',
          },
          {
            question: 'Do customers need an account to book?',
            answer:
              'No. With Silentra, customers can book in their browser without installing an app or creating an account.',
          },
          {
            question: 'Can I manage multiple barbers in one calendar?',
            answer:
              'Yes. Each barber has their own hours, breaks and days off, and you see the whole team in one calendar. Free includes 1 barber, Pro up to 5, Team up to 10 and Enterprise has no limit.',
          },
          {
            question: 'Does Silentra send automatic reminders?',
            answer:
              'Yes, by email, 24 hours and 2 hours before the booking. Reminders are part of the Pro plan. New booking alerts and confirmations go out by email on every plan, including Free.',
          },
          {
            question: 'Is there a free online calendar for barbershops?',
            answer:
              'Yes. The Free plan includes unlimited bookings and requires no card to get started.',
          },
        ],
        closingTitle: 'Let your schedule work with you.',
        closingBody:
          'Start on the free plan and give customers a simple way to request appointments online.',
      }}
    />
  );
}
