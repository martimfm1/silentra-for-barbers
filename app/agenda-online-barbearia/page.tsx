import type { Metadata } from 'next';
import { SeoTopicPage } from '@/components/marketing/seo-topic-page';

const SITE_URL = 'https://barbers.silentra.me';
const path = '/agenda-online-barbearia';
const description = 'Agenda online para barbearias: recebe marcações pelo browser, organiza horários, serviços e equipa num só painel. Os clientes reservam sem criar conta. Começa grátis com a Silentra.';

export const metadata: Metadata = {
  title: 'Agenda Online para Barbearias | Marcações 24/7 — Silentra',
  description,
  keywords: ['agenda online para barbearia', 'agenda digital para barbeiro', 'agenda de marcações barbearia', 'agenda online barbeiros', 'marcação online barbearia'],
  alternates: { canonical: SITE_URL + path },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', title: 'Agenda Online para Barbearias | Silentra for Barbers', description, url: SITE_URL + path, siteName: 'Silentra for Barbers', locale: 'pt_PT', images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Agenda online para barbearias — Silentra for Barbers' }] },
  twitter: { card: 'summary_large_image', title: 'Agenda Online para Barbearias | Silentra', description, images: ['/og-image.png'] },
};

export default function OnlineBarbershopAgendaPage() {
  return <SeoTopicPage path={path} pageName="Agenda online para barbearias | Silentra for Barbers" description={description}
    pt={{
      eyebrow: 'Agenda online para barbearias',
      title: 'A agenda da barbearia, organizada num só lugar.',
      intro: 'Recebe pedidos de marcação online e gere os horários da equipa sem depender de chamadas, mensagens ou folhas dispersas. A Silentra dá à tua barbearia uma página de reservas que os clientes podem abrir em qualquer browser, sem instalar uma aplicação nem criar conta.',
      primaryCta: 'Criar agenda grátis', secondaryCta: 'Ver planos e preços',
      sections: [
        { title: 'Marcações online a qualquer hora', body: 'Partilha um link ou QR code para os clientes consultarem os serviços e pedirem uma marcação quando lhes for conveniente.', bullets: ['Página pública de marcações', 'O cliente não precisa de criar conta', 'Link fácil de partilhar nas redes sociais ou no site'] },
        { title: 'Horários e equipa organizados', body: 'Mantém a disponibilidade, os serviços e a duração de cada atendimento alinhados com o funcionamento real da barbearia.', bullets: ['Calendário central de marcações', 'Horários, pausas e duração dos serviços', 'Gestão de membros e permissões da equipa'] },
        { title: 'Menos tarefas manuais', body: 'Acompanha as marcações no painel e utiliza as ferramentas de comunicação disponíveis para manter os clientes informados.', bullets: ['Confirmações e lembretes por email', 'Gestão de clientes e histórico no painel', 'Sem comissão cobrada por marcação'] },
      ],
      stepsTitle: 'Põe a tua agenda online a funcionar.',
      steps: [
        { title: 'Cria a barbearia', body: 'Regista o espaço e configura serviços, horários e membros da equipa.' },
        { title: 'Partilha o link', body: 'Adiciona a página de marcações à bio, ao site, ao Google Business Profile ou a um QR code.' },
        { title: 'Gere tudo no painel', body: 'Consulta e organiza as marcações num calendário central.' },
      ],
      faqTitle: 'Perguntas frequentes sobre agendas online para barbearias',
      faqs: [
        { question: 'Como funciona uma agenda online para barbearias?', answer: 'A barbearia configura serviços e horários e partilha uma página pública. O cliente abre o link, escolhe o serviço e consulta os horários disponíveis para pedir a marcação.' },
        { question: 'O cliente precisa de criar conta para marcar?', answer: 'Não. Com a Silentra, o cliente pode fazer uma marcação através do browser sem instalar uma aplicação nem criar uma conta.' },
        { question: 'Posso gerir vários barbeiros na mesma agenda?', answer: 'Sim. A plataforma permite organizar a equipa e gerir a operação da barbearia de acordo com o plano e as permissões atribuídas.' },
        { question: 'A Silentra envia lembretes automáticos?', answer: 'A Silentra disponibiliza confirmações e lembretes por email. Os canais e funcionalidades disponíveis dependem da configuração e do plano.' },
        { question: 'Existe uma agenda online gratuita para barbearias?', answer: 'Sim. A Silentra disponibiliza um plano Free. Consulta a página de planos para confirmar as funcionalidades e condições atuais.' },
      ],
      closingTitle: 'Deixa a tua agenda trabalhar contigo.',
      closingBody: 'Começa com o plano gratuito e dá aos teus clientes uma forma simples de pedir marcações online.',
    }}
    en={{
      eyebrow: 'Online booking calendar for barbershops',
      title: 'Your barbershop schedule, organised in one place.',
      intro: 'Accept online booking requests and manage your team schedule without relying on calls, scattered messages or spreadsheets. Silentra gives your barbershop a booking page customers can open in any browser, without installing an app or creating an account.',
      primaryCta: 'Create a free schedule', secondaryCta: 'View plans and pricing',
      sections: [
        { title: 'Online bookings around the clock', body: 'Share a link or QR code so customers can view services and request an appointment when it suits them.', bullets: ['Public booking page', 'Customers do not need an account', 'Easy to share on social media or your website'] },
        { title: 'Organised staff schedules', body: 'Keep availability, services and appointment durations aligned with how your barbershop operates.', bullets: ['Central booking calendar', 'Opening hours, breaks and service duration', 'Team members and permissions'] },
        { title: 'Less manual admin', body: 'Manage bookings from your dashboard and use available communication tools to keep customers informed.', bullets: ['Email confirmations and reminders', 'Customer management and history', 'No commission charged per booking'] },
      ],
      stepsTitle: 'Get your online booking calendar running.',
      steps: [
        { title: 'Create your barbershop', body: 'Register your space and configure services, opening hours and team members.' },
        { title: 'Share your link', body: 'Add your booking page to your bio, website, Google Business Profile or a QR code.' },
        { title: 'Manage from one dashboard', body: 'Review and organise bookings in one central calendar.' },
      ],
      faqTitle: 'Frequently asked questions about barbershop booking calendars',
      faqs: [
        { question: 'How does an online barbershop calendar work?', answer: 'The barbershop configures services and opening hours, then shares a public page. Customers open the link, choose a service and view available times to request an appointment.' },
        { question: 'Do customers need an account to book?', answer: 'No. With Silentra, customers can book in their browser without installing an app or creating an account.' },
        { question: 'Can I manage multiple barbers in one calendar?', answer: 'Yes. The platform helps organise your team and manage operations according to your plan and assigned permissions.' },
        { question: 'Does Silentra send automatic reminders?', answer: 'Silentra provides email confirmations and reminders. Available channels and features depend on configuration and plan.' },
        { question: 'Is there a free online calendar for barbershops?', answer: 'Yes. Silentra offers a Free plan. Visit the plans page to confirm current features and terms.' },
      ],
      closingTitle: 'Let your schedule work with you.',
      closingBody: 'Start on the free plan and give customers a simple way to request appointments online.',
    }}
  />;
}
