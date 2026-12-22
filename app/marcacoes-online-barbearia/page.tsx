import type { Metadata } from 'next';
import { SeoTopicPage } from '@/components/marketing/seo-topic-page';

const SITE_URL = 'https://barbers.silentra.me';
const path = '/marcacoes-online-barbearia';
const description =
  'Sistema de marcações online para barbearias: página de reservas, calendário, serviços, equipa e gestão de clientes. Sem conta para o cliente e sem comissão por marcação.';

export const metadata: Metadata = {
  title: 'Marcações Online para Barbearias',
  description,
  keywords: [
    'marcações online para barbearias',
    'sistema de marcações barbearia',
    'reservas online barbearia',
    'programa de marcações para barbeiros',
    'marcação de clientes barbearia',
  ],
  alternates: { canonical: SITE_URL + path },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    title: 'Sistema de Marcações Online para Barbearias | Silentra',
    description,
    url: SITE_URL + path,
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Sistema de marcações online para barbearias — Silentra',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Marcações Online para Barbearias | Silentra',
    description,
    images: ['/og-image.png'],
  },
};

export default function OnlineBarbershopBookingsPage() {
  return (
    <SeoTopicPage
      path={path}
      pageName="Marcações online para barbearias | Silentra for Barbers"
      description={description}
      pt={{
        eyebrow: 'Sistema de marcações online para barbearias',
        title: 'Transforma pedidos de marcação numa rotina simples.',
        intro:
          'Dá aos clientes uma forma direta de pedir marcações online e mantém a operação da barbearia organizada. Com a Silentra, serviços, disponibilidade, equipa e clientes ficam ligados num único painel — e quem marca não precisa de criar conta.',
        primaryCta: 'Começar gratuitamente',
        secondaryCta: 'Comparar planos',
        sections: [
          {
            title: 'Uma página para receber reservas',
            body: 'Os clientes podem abrir a página pública da barbearia, consultar os serviços e avançar com o pedido de marcação no browser.',
            bullets: [
              'Sem instalar uma aplicação',
              'Sem criar conta de cliente',
              'Link e QR code para partilhar',
            ],
          },
          {
            title: 'Informação certa antes da marcação',
            body: 'Apresenta os serviços e organiza os horários para que o processo de reserva seja claro para os clientes e para a equipa.',
            bullets: [
              'Serviços, preços e duração configuráveis',
              'Disponibilidade e horários da equipa',
              'Calendário central para acompanhar pedidos',
            ],
          },
          {
            title: 'Gestão que continua depois da reserva',
            body: 'Acompanha clientes e marcações a partir do painel e utiliza as ferramentas disponíveis para apoiar o relacionamento com os clientes.',
            bullets: [
              'Gestão de clientes e histórico',
              'Confirmações e lembretes por email',
              'Estatísticas, relatórios e fidelização conforme o plano',
            ],
          },
        ],
        faqTitle: 'Dúvidas sobre sistemas de marcações para barbearias',
        faqs: [
          {
            question: 'O que é um sistema de marcações online para barbearias?',
            answer:
              'É uma ferramenta que permite apresentar serviços e horários numa página pública, para que os clientes possam pedir uma marcação online e a equipa a possa gerir num painel.',
          },
          {
            question: 'A Silentra cobra comissão pelas marcações?',
            answer:
              'Não. A Silentra não cobra comissões por marcação em nenhum plano.',
          },
          {
            question: 'É possível marcar sem criar conta?',
            answer:
              'Sim. Os clientes podem utilizar a página pública de marcações no browser sem criar uma conta Silentra.',
          },
          {
            question: 'Posso acompanhar clientes e resultados?',
            answer:
              'Sim. A plataforma inclui gestão de clientes e, conforme o plano, estatísticas, relatórios e ferramentas de fidelização.',
          },
          {
            question: 'Quanto custa utilizar a Silentra?',
            answer:
              'Existe um plano Free e opções pagas com ferramentas adicionais para fidelização, análise e gestão de equipas.',
          },
        ],
        closingTitle:
          'Menos mensagens para gerir. Mais tempo para a barbearia.',
        closingBody:
          'Experimenta a Silentra com o plano gratuito e simplifica a forma como a tua barbearia recebe marcações.',
      }}
      en={{
        eyebrow: 'Online booking system for barbershops',
        title: 'Make appointment requests part of a simpler routine.',
        intro:
          'Give customers a direct way to request appointments online and keep your barbershop operations organised. With Silentra, services, availability, staff and customers are connected in one dashboard — and customers do not need an account.',
        primaryCta: 'Start for free',
        secondaryCta: 'Compare plans',
        sections: [
          {
            title: 'One page to receive bookings',
            body: 'Customers can open your public barbershop page, browse services and continue with an appointment request in their browser.',
            bullets: [
              'No app installation',
              'No customer account required',
              'Shareable link and QR code',
            ],
          },
          {
            title: 'Clear information before booking',
            body: 'Present your services and organise schedules so the booking process is clear for customers and staff.',
            bullets: [
              'Configurable services, prices and durations',
              'Staff availability and opening hours',
              'Central calendar to follow requests',
            ],
          },
          {
            title: 'Management beyond the booking',
            body: 'Manage customers and appointments from your dashboard and use available tools to support customer relationships.',
            bullets: [
              'Customer management and history',
              'Email confirmations and reminders',
              'Analytics, reports and loyalty depending on plan',
            ],
          },
        ],
        faqTitle: 'Questions about barbershop booking systems',
        faqs: [
          {
            question: 'What is an online booking system for barbershops?',
            answer:
              'It is a tool that presents services and availability on a public page, allowing customers to request appointments online while staff manage them in a dashboard.',
          },
          {
            question: 'Does Silentra charge a commission on bookings?',
            answer:
              'No. Silentra does not charge booking commissions on any plan.',
          },
          {
            question: 'Can customers book without creating an account?',
            answer:
              'Yes. Customers can use the public booking page in their browser without creating a Silentra account.',
          },
          {
            question: 'Can I track customers and business results?',
            answer:
              'Yes. The platform includes customer management and, depending on the plan, analytics, reports and loyalty tools.',
          },
          {
            question: 'How much does Silentra cost?',
            answer:
              'A Free plan and paid options add tools for customer loyalty, analytics and team management.',
          },
        ],
        closingTitle:
          'Less time managing messages. More time for your barbershop.',
        closingBody:
          'Try Silentra on the free plan and simplify how your barbershop receives appointment requests.',
      }}
    />
  );
}
