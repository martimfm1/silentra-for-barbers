import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { SiteNavbar } from '@/components/site-navbar';
import {
  PublicHero,
  QuestionList,
  RuledSection,
  publicH2,
  publicLink,
  publicMain,
  publicOutline,
} from '@/components/marketing/public-ui';
import { PricingSection } from '@/components/hero/pricing-section';
import { PlanComparison } from '@/components/billing/plan-comparison';

export const metadata: Metadata = {
  title: 'Planos para Barbearias | Preços Transparentes | Silentra for Barbers',
  description:
    'Compara os planos da Silentra for Barbers: começa grátis, recebe marcações sem comissão e escolhe as ferramentas certas para a tua equipa.',
  alternates: {
    canonical: 'https://barbers.silentra.me/plans',
  },
  openGraph: {
    title: 'Planos para Barbearias | Silentra for Barbers',
    description:
      'Planos transparentes para barbearias: reservas sem conta, sem comissão por marcação e ferramentas para fazer os clientes voltar.',
    url: 'https://barbers.silentra.me/plans',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

const faqs = [
  [
    'A Silentra cobra comissão por marcação?',
    'Não. A Silentra não cobra comissão por cada marcação, em nenhum plano.',
  ],
  [
    'Os clientes precisam de criar conta para marcar?',
    'Não. Podem abrir a página pública da barbearia através do link ou QR code, escolher o serviço e o horário e reservar sem criar conta.',
  ],
  [
    'Que tipo de lembretes está disponível?',
    'As confirmações e os lembretes automáticos são enviados por email. Não disponibilizamos lembretes por WhatsApp ou SMS.',
  ],
  [
    'Quantos barbeiros estão incluídos em cada plano?',
    'O Free inclui 1 barbeiro, o Pro inclui até 5 barbeiros e o Enterprise permite barbeiros ilimitados.',
  ],
  [
    'O que está incluído no Pro?',
    'O Pro acrescenta CRM e gestão avançada de clientes, estatísticas e relatórios, fidelização com pontos e recompensas, aniversários e follow-ups automáticos e lembretes por email.',
  ],
  [
    'Posso mudar de plano quando quiser?',
    'Sim. Podes mudar de plano sempre que as necessidades da tua barbearia evoluírem, respeitando o período de faturação em curso.',
  ],
  [
    'Como funciona a oferta do Pro?',
    'Na campanha Ano Novo 2027, novos clientes elegíveis têm de introduzir o código NEW2027 ao aderir ao Pro mensal entre 1 e 15 de janeiro. Pagam 4,95 €/mês nos primeiros três pagamentos e depois 9,90 €/mês. O pagamento e a confirmação de cada renovação são manuais.',
  ],
  [
    'Como são tratados os pagamentos?',
    'O método disponível é indicado antes de confirmares. No modo manual, recebes as instruções ou o link de pagamento depois de o pedido ser analisado; quando a Stripe está ativa, o pagamento é concluído no checkout seguro.',
  ],
  [
    'Quanto poupo ao escolher a subscrição anual?',
    'No plano Pro, a subscrição anual custa 99 € em vez de 118,80 €: poupas 19,80 €, o equivalente a 2 meses grátis. O valor é pago antecipadamente e garante 12 meses de acesso. No modo manual, a renovação é tratada através de um novo pedido; na Stripe, a renovação é automática segundo as condições da subscrição.',
  ],
  [
    'O Enterprise inclui uma landing page e domínio?',
    'Sim. A subscrição Enterprise inclui a landing page e um endereço público no domínio barbers.silentra.me. Se também quiseres um site próprio personalizado, a ativação custa 50 € uma única vez, sem mensalidade adicional. A Silentra confirma o nome e publica depois da aprovação e confirmação do pagamento.',
  ],
  [
    'O que acontece se cancelar?',
    'Manténs o acesso ao plano atual até ao final do período de faturação em curso, de acordo com as condições da subscrição.',
  ],
] as const;

const englishFaqs = [
  [
    'Does Silentra charge a booking commission?',
    'No. Silentra does not charge a commission on bookings, on any plan.',
  ],
  [
    'Do customers need an account to book?',
    'No. They can open the barbershop public page through its link or QR code, choose a service and time, and book without creating an account.',
  ],
  [
    'Which reminder channels are available?',
    'Automatic confirmations and reminders are sent by email. WhatsApp and SMS reminders are not currently available.',
  ],
  [
    'How many barbers are included in each plan?',
    'Free includes 1 barber, Pro includes up to 5 barbers, and Enterprise allows unlimited barbers.',
  ],
  [
    'What is included in Pro?',
    'Pro adds advanced CRM and customer management, analytics and reports, points and rewards loyalty, automated birthdays and follow-ups, and email reminders.',
  ],
  [
    'Can I change plans whenever I want?',
    'Yes. You can change plans as your barbershop grows, subject to the active billing period.',
  ],
  [
    'How does the Pro offer work?',
    'Under the New Year 2027 campaign, new eligible customers must enter code NEW2027 when joining monthly Pro from 1 to 15 January. They pay €4.95/month for the first three payments, then €9.90/month. Payment and each renewal are confirmed manually.',
  ],
  [
    'How are payments handled?',
    'The available payment method is shown before you confirm. With manual billing, Silentra reviews your request and sends payment instructions or a link; when Stripe is enabled, payment is completed in secure checkout.',
  ],
  [
    'How much do I save with annual billing?',
    'The Pro annual plan costs €99 instead of €118.80: you save €19.80, the equivalent of 2 months free. The amount is paid upfront and provides 12 months of access. Manual subscriptions are renewed through a new request; Stripe subscriptions renew automatically under the subscription terms.',
  ],
  [
    'Does Enterprise include a landing page and domain?',
    'Yes. Enterprise includes the landing page and a public address on barbers.silentra.me. A custom website can also be activated for a one-time €50 fee, with no additional monthly charge. Silentra confirms the address and publishes the site after approval and payment confirmation.',
  ],
  [
    'What happens if I cancel?',
    'You keep access to your current plan until the end of the active billing period, subject to your subscription terms.',
  ],
] as const;

export default async function PlansPage() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const cookieStore = await cookies();
  const english = cookieStore.get('locale')?.value === 'en';
  const localizedFaqs = english ? englishFaqs : faqs;
  const faqStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: localizedFaqs.map(([question, answer]) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#101010] text-[#F5F5F5] antialiased">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqStructuredData).replace(/</g, '\\u003c'),
        }}
      />
      <SiteNavbar />
      <main className={publicMain}>
        <PublicHero
          title={
            english
              ? 'Less time answering messages. More time running your barbershop.'
              : 'Menos mensagens. Mais tempo para a tua barbearia.'
          }
          intro={
            english
              ? 'Start on the free plan with no card and no booking commission. Upgrade when your team needs more.'
              : 'Começa no plano gratuito, sem cartão e sem comissão por marcação. Muda de plano quando a equipa precisar de mais.'
          }
        />

        <div className="mt-12 lg:mt-16">
          <PricingSection destination="checkout" showDecisionHeader={false} />
        </div>

        <section id="comparacao" className="mt-20 scroll-mt-24 lg:mt-32">
          <PlanComparison />
        </section>

        <section className="mt-20 grid gap-6 border-t border-[var(--border-subtle)] pt-12 lg:mt-32 lg:grid-cols-[2fr_1fr] lg:items-end lg:gap-16 lg:pt-20">
          <div>
            <h2 className={publicH2}>
              {english
                ? 'More than one barbershop?'
                : 'Tens mais do que uma barbearia?'}
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">
              {english
                ? 'Enterprise brings every location together. The price depends on your operation and comes in a detailed proposal.'
                : 'O Enterprise junta todas as localizações. O preço depende da tua operação e segue numa proposta detalhada.'}
            </p>
          </div>
          <Link
            href="/enterprise"
            className={publicOutline + ' lg:justify-self-end'}
          >
            {english ? 'Explore Enterprise' : 'Explorar Enterprise'}
          </Link>
        </section>

        <RuledSection
          className="mt-20 lg:mt-32"
          title={english ? 'Before you choose' : 'Antes de escolheres'}
          intro={
            <>
              {english ? 'Another question? ' : 'Tens outra dúvida? '}
              <a href="mailto:support@silentra.me" className={publicLink}>
                support@silentra.me
              </a>
            </>
          }
        >
          <QuestionList items={localizedFaqs} />
        </RuledSection>
      </main>
    </div>
  );
}
