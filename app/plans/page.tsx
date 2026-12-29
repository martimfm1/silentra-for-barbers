import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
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
    'Na campanha Ano Novo 2027, novos clientes elegíveis têm de introduzir o código NEW2027 ao aderir ao Pro mensal entre 1 e 15 de janeiro. Pagam 4,50 €/mês nos primeiros três pagamentos e depois 9,90 €/mês. O pagamento e a confirmação de cada renovação são manuais.',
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
    'Under the New Year 2027 campaign, new eligible customers must enter code NEW2027 when joining monthly Pro from 1 to 15 January. They pay €4.50/month for the first three payments, then €9.90/month. Payment and each renewal are confirmed manually.',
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
      <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8 lg:pt-32">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#191919] p-5 sm:p-8 lg:p-10">

          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#202020] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-300">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {english
                ? 'Plans for independent barbershops'
                : 'Planos para barbearias independentes'}
            </span>
            <h1 className="mt-5 text-[2.45rem] font-semibold leading-[1] tracking-[-0.055em] sm:text-5xl">
              {english
                ? 'Less time answering messages. More time running your barbershop.'
                : 'Menos mensagens. Mais tempo para a tua barbearia.'}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-base">
              {english
                ? 'Give customers a link to book without an account. Keep your schedule, customer history and loyalty tools organized in one place.'
                : 'Dá aos clientes um link ou QR code para marcarem sem criar conta. Mantém a agenda, o histórico de clientes e a fidelização organizados num só lugar.'}
            </p>
            <div className="mt-6 grid gap-2 text-xs text-zinc-400 sm:flex sm:flex-wrap sm:gap-x-5">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-300" />
                {english
                  ? 'Free plan available with no card'
                  : 'Free disponível sem cartão'}
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-300" />
                {english
                  ? 'No commission on bookings'
                  : 'Sem comissão por marcação'}
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-300" />
                {english
                  ? 'Customers book without an account'
                  : 'Clientes reservam sem conta'}
              </span>
            </div>
          </div>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="#precos"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#191919]"
            >
              {english ? 'Compare plans' : 'Comparar planos'}
            </Link>
            <Link
              href="#comparacao"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 px-5 text-sm font-medium text-zinc-200 transition-colors hover:bg-[#202020] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {english ? 'View all features' : 'Ver todas as funcionalidades'}
            </Link>
          </div>
        </section>

        <section className="mt-8 sm:mt-12">
          <PricingSection destination="checkout" showDecisionHeader={false} />
        </section>

        <section id="comparacao" className="mt-10 scroll-mt-24 sm:mt-14">
          <PlanComparison />
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#202020] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                {english
                  ? 'Enterprise for growing operations'
                  : 'Enterprise para operações em crescimento'}
              </h3>
              <p className="mt-1 text-xs leading-5 text-zinc-400">
                {english
                  ? 'Custom pricing from the published catalogue, with a detailed proposal for your organization.'
                  : 'Preços personalizados a partir do catálogo publicado, com proposta detalhada para a tua organização.'}
              </p>
            </div>
            <Link
              href="/enterprise"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-zinc-950"
            >
              {english ? 'Explore Enterprise' : 'Explorar Enterprise'}
            </Link>
          </div>
        </section>

        <section className="mt-10 sm:mt-14">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
              {english ? 'Frequently asked questions' : 'Perguntas frequentes'}
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.045em] text-white sm:text-4xl">
              {english
                ? 'Get your main questions answered before choosing.'
                : 'Antes de escolher, tira as dúvidas principais.'}
            </h2>
          </div>
          <div className="mt-7 divide-y divide-white/10 border-y border-white/10">
            {localizedFaqs.map(([question, answer]) => (
              <details key={question} className="group py-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left text-sm font-medium text-zinc-100 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300 [&::-webkit-details-marker]:hidden">
                  <span>{question}</span>
                  <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-white/10 text-zinc-400 transition-transform group-open:rotate-45 group-open:text-emerald-300">+</span>
                </summary>
                <p className="max-w-3xl pb-4 pr-10 text-sm leading-6 text-zinc-400">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
