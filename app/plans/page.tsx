import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { CheckCircle2, CircleHelp, ShieldCheck } from 'lucide-react';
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
    'Novos utilizadores elegíveis podem usufruir do primeiro mês de Pro grátis numa subscrição mensal, de acordo com as condições da oferta.',
  ],
  [
    'Como são tratados os pagamentos?',
    'O método disponível é indicado antes de confirmares. No modo manual, recebes as instruções ou o link de pagamento depois de o pedido ser analisado; quando a Stripe está ativa, o pagamento é concluído no checkout seguro.',
  ],
  [
    'Como funciona a subscrição anual no modo manual?',
    'O valor anual é pago antecipadamente. Após a confirmação do pagamento, o plano fica ativo durante 12 meses. Não há cobranças nem renovação automáticas; a renovação é tratada através de um novo pedido manual.',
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
    'Eligible new users can enjoy their first month of Pro free on a monthly subscription, subject to the offer terms.',
  ],
  [
    'How are payments handled?',
    'The available payment method is shown before you confirm. With manual billing, Silentra reviews your request and sends payment instructions or a link; when Stripe is enabled, payment is completed in secure checkout.',
  ],
  [
    'How does annual billing work in manual mode?',
    'The annual amount is paid upfront. After payment confirmation, the plan stays active for 12 months. There are no automatic charges or renewals; renewal is handled through a new manual request.',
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
    <div className="min-h-screen overflow-x-clip bg-zinc-950 text-zinc-50 antialiased">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqStructuredData).replace(/</g, '\\u003c'),
        }}
      />
      <SiteNavbar />
      <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8 lg:pt-32">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.12),transparent_34%),rgba(24,24,27,0.72)] p-5 shadow-[0_30px_90px_rgba(0,0,0,0.24)] sm:p-8 lg:p-10">
          <div className="glassmorphism absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-400/30 to-transparent" />
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200">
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
            <div className="mt-6 grid gap-2 text-xs text-zinc-500 sm:flex sm:flex-wrap sm:gap-x-5">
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
        </section>

        <section
          className="mt-4 grid gap-3 sm:grid-cols-3"
          aria-label={
            english
              ? 'Silentra pricing highlights'
              : 'Destaques dos planos Silentra'
          }
        >
          <article className="glassmorphism rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.035] p-4 sm:p-5">
            <ShieldCheck
              className="size-5 text-emerald-300"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              {english ? '0% booking commission' : '0% de comissão'}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {english
                ? 'Keep what you earn. Silentra does not charge a fee per booking.'
                : 'Ficas com o valor do teu trabalho. A Silentra não cobra uma taxa por marcação.'}
            </p>
          </article>
          <article className="glassmorphism rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <CheckCircle2
              className="size-5 text-emerald-300"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              {english ? 'Frictionless booking' : 'Reservas sem complicações'}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {english
                ? 'Customers book from your public link or QR code, without creating an account.'
                : 'Os clientes marcam através do teu link público ou QR code, sem criar conta.'}
            </p>
          </article>
          <article className="glassmorphism rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <CheckCircle2
              className="size-5 text-emerald-300"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-zinc-100">
              {english
                ? 'A clear plan for every stage'
                : 'Um plano para cada fase'}
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {english
                ? 'Start with Free, move to Pro for up to 5 barbers, or choose Enterprise for larger teams.'
                : 'Começa com o Free, passa ao Pro para até 5 barbeiros ou escolhe Enterprise para equipas maiores.'}
            </p>
          </article>
        </section>

        <section className="mt-8 sm:mt-12">
          <PricingSection destination="checkout" showDecisionHeader={false} />
        </section>

        <section id="comparacao" className="mt-10 scroll-mt-24 sm:mt-14">
          <PlanComparison />
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.035] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                {english
                  ? 'Enterprise for growing operations'
                  : 'Enterprise para operações em crescimento'}
              </h3>
              <p className="mt-1 text-xs leading-5 text-zinc-500">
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
          <div className="mt-7 grid gap-3 md:grid-cols-2">
            {localizedFaqs.map(([question, answer]) => (
              <article
                key={question}
                className="glassmorphism rounded-2xl border border-white/10 bg-zinc-900/45 p-5 transition hover:border-white/20 hover:bg-white/[0.035]"
              >
                <CircleHelp
                  className="size-5 text-emerald-300"
                  aria-hidden="true"
                />
                <h2 className="mt-4 font-semibold text-zinc-100">{question}</h2>
                <p className="mt-2 text-sm leading-6 text-zinc-400">{answer}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
