import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, CheckCircle2, Clock3, ShieldCheck, Sparkles } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { AlternativeCardGrid } from '@/components/alternatives/alternative-card-grid';
import { FAQAccordion } from '@/components/alternatives/faq-accordion';
import { alternatives, generalAlternativeFaqs, quickDecisionRows } from '@/data/alternatives';

export function AlternativesHub() {
  return (
    <main id="top" className="relative isolate min-h-screen overflow-hidden bg-[#090b0a] text-white">
      <SiteNavbar />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[48rem] bg-[radial-gradient(ellipse_at_68%_0%,rgba(52,211,153,0.12),transparent_58%)]" />

      <section className="relative mx-auto grid max-w-[88rem] gap-12 px-5 pb-20 pt-24 sm:px-8 sm:pt-32 lg:grid-cols-[minmax(0,1.25fr)_minmax(19rem,0.75fr)] lg:items-end lg:gap-20 lg:px-12 lg:pb-24">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-200/[0.055] px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.13em] text-emerald-200/90 backdrop-blur-sm">
            <Sparkles size={13} aria-hidden="true" />
            Feito para barbearias independentes · Sem comissões por marcação
          </div>
          <h1 className="mt-8 max-w-4xl text-[clamp(3.1rem,7.3vw,7.1rem)] font-semibold leading-[0.92] tracking-[-0.075em]">
            As melhores ferramentas para barbearias <span className="text-white/35">vs. Silentra.</span>
          </h1>
          <p className="mt-8 max-w-2xl text-base leading-7 text-white/60 sm:text-lg sm:leading-8">
            Bookings, marketplace ou WhatsApp a tocar a cada cinco minutos? Compara o que cada opção resolve, quanto pode custar e o que muda quando a agenda passa a trabalhar contigo.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/registo" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 text-sm font-semibold text-[#07120d] transition-colors hover:bg-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
              Começar agora <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/software-gestao-barbearia" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.025] px-5 text-sm font-medium text-white/80 backdrop-blur-sm transition-colors hover:border-white/25 hover:bg-white/[0.055] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
              Ver funcionalidades <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <p className="mt-5 text-xs text-white/35">Free para começar · Reservas pelo navegador · Sem app obrigatória para os clientes</p>
        </div>

        <aside className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] p-6 shadow-[0_24px_90px_rgba(0,0,0,0.18)] backdrop-blur-md sm:p-7">
          <div className="absolute right-0 top-0 size-36 bg-[radial-gradient(circle,rgba(52,211,153,0.13),transparent_70%)]" />
          <div className="relative">
            <p className="text-[10px] font-semibold uppercase tracking-[0.19em] text-emerald-200/75">A pergunta certa</p>
            <p className="mt-5 text-2xl font-semibold leading-tight tracking-[-0.045em]">Estás a gerir a barbearia ou a responder à agenda?</p>
            <div className="mt-8 space-y-4">
              <div className="flex items-start gap-3 text-sm leading-6 text-white/60">
                <Clock3 size={17} className="mt-0.5 shrink-0 text-emerald-200" aria-hidden="true" />
                O cliente consulta disponibilidade sem interromper o corte.
              </div>
              <div className="flex items-start gap-3 text-sm leading-6 text-white/60">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-200" aria-hidden="true" />
                A marcação entra na agenda sem uma troca interminável de mensagens.
              </div>
              <div className="flex items-start gap-3 text-sm leading-6 text-white/60">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-200" aria-hidden="true" />
                A barbearia constrói uma relação direta com os seus clientes.
              </div>
            </div>
          </div>
        </aside>
      </section>

      <section className="border-y border-white/10 bg-white/[0.018]">
        <div className="mx-auto flex max-w-[88rem] flex-col gap-5 px-5 py-7 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Um caso real, sem logótipos inventados</p>
            <p className="mt-2 max-w-md text-sm leading-6 text-white/65">A AGENDA DO VICTOR é a barbearia real que já utiliza a Silentra para gerir as suas marcações.</p>
          </div>
          <Link
            href="/agendadovictor"
            aria-label="Ver a página de marcações da AGENDA DO VICTOR"
            className="group flex w-full max-w-xl items-center gap-4 overflow-hidden rounded-xl border border-white/10 bg-white/[0.025] p-3 transition-colors hover:border-emerald-200/30 hover:bg-white/[0.045] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300 sm:gap-5"
          >
            <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-white/5 sm:h-24 sm:w-36">
              <Image
                src="https://yzrdpwsfqsazxvwsjobf.supabase.co/storage/v1/object/public/banner/f9cf1bca-22ec-4782-87ca-c338d51fc30d/banner.webp"
                alt="Fotografia da barbearia AGENDA DO VICTOR"
                fill
                sizes="(max-width: 640px) 112px, 144px"
                unoptimized
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <span className="min-w-0 flex-1">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-emerald-200/75">Cliente Silentra</span>
              <span className="mt-1 block text-sm font-semibold tracking-[0.04em] text-white/90 sm:text-base">AGENDA DO VICTOR</span>
              <span className="mt-1 block text-xs text-white/40">São João da Madeira · Marcações online</span>
            </span>
            <ArrowUpRight size={17} aria-hidden="true" className="mr-1 shrink-0 text-white/35 transition-colors group-hover:text-emerald-200" />
          </Link>
        </div>
      </section>

      <section id="comparacoes" className="mx-auto max-w-[88rem] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mb-9 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">01 / Hub de comparações</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">Compara antes de escolher.</h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-white/45">Dez alternativas, dez contextos diferentes. Sem declarar um vencedor à força — a ferramenta certa depende da tua barbearia.</p>
        </div>
        <AlternativeCardGrid items={alternatives} />
      </section>

      <section id="decisao" className="border-y border-white/10 bg-white/[0.018]">
        <div className="mx-auto max-w-[88rem] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">02 / Decisão rápida</p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.055em] sm:text-4xl">Três maneiras de gerir marcações. Experiências muito diferentes.</h2>
              <p className="mt-5 max-w-md text-sm leading-7 text-white/50">Uma visão geral para começares. As condições específicas variam por fornecedor, país e plano — abre cada comparação para veres os detalhes e as fontes.</p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d100e]">
              <div className="overflow-x-auto overscroll-x-contain">
                <table className="w-full min-w-[42rem] border-collapse text-left">
                  <caption className="sr-only">Matriz rápida: Silentra, marketplaces e processo manual</caption>
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.035]">
                      <th scope="col" className="w-[22%] px-4 py-4 text-[10px] font-semibold uppercase tracking-[0.13em] text-white/35 sm:px-5">Critério</th>
                      <th scope="col" className="px-4 py-4 text-[10px] font-semibold uppercase tracking-[0.13em] text-emerald-200 sm:px-5">Silentra</th>
                      <th scope="col" className="px-4 py-4 text-[10px] font-semibold uppercase tracking-[0.13em] text-white/50 sm:px-5">Marketplaces</th>
                      <th scope="col" className="px-4 py-4 text-[10px] font-semibold uppercase tracking-[0.13em] text-white/50 sm:px-5">WhatsApp manual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quickDecisionRows.map((row) => (
                      <tr key={row.feature} className="border-b border-white/[0.07] align-top last:border-0">
                        <th scope="row" className="px-4 py-5 text-xs font-medium leading-5 text-white/75 sm:px-5">{row.feature}</th>
                        <td className="px-4 py-5 text-xs leading-5 text-white/70 sm:px-5">{row.silentra}</td>
                        <td className="px-4 py-5 text-xs leading-5 text-white/45 sm:px-5">{row.marketplace}</td>
                        <td className="px-4 py-5 text-xs leading-5 text-white/45 sm:px-5">{row.manual}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-white/[0.07] px-4 py-3 text-[10px] leading-5 text-white/30 sm:px-5">Comparação de posicionamento, não uma auditoria a todas as funcionalidades de cada concorrente.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="funcionalidades" className="mx-auto max-w-[88rem] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-16">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">03 / Perguntas frequentes</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">Mudar não tem de ser um drama.</h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-white/45">O objetivo é simplificar a agenda — não criar um projeto de migração de seis meses.</p>
          </div>
          <FAQAccordion items={generalAlternativeFaqs} label="Perguntas gerais sobre mudar para a Silentra" />
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8 lg:px-12 lg:pb-28">
        <div className="relative mx-auto max-w-[88rem] overflow-hidden rounded-3xl border border-emerald-200/20 bg-[linear-gradient(125deg,rgba(52,211,153,0.11),rgba(255,255,255,0.025)_46%,rgba(255,255,255,0.015))] p-7 backdrop-blur-md sm:p-12 lg:p-16">
          <div className="absolute -right-16 -top-20 size-80 rounded-full bg-emerald-300/[0.08] blur-3xl" />
          <div className="relative grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">A agenda pode trabalhar enquanto estás ocupado</p>
              <h2 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight tracking-[-0.06em] sm:text-5xl">O cliente pode marcar o corte enquanto estás a fazer outro.</h2>
              <p className="mt-5 max-w-xl text-sm leading-7 text-white/55">Sem esperar por uma resposta no WhatsApp. Sem comissão por marcação. Começa com o essencial e cresce ao teu ritmo.</p>
            </div>
            <Link href="/registo" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-6 text-sm font-semibold text-[#07120d] transition-colors hover:bg-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
              Criar barbearia grátis <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 px-5 py-7 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[88rem] flex-wrap items-center justify-between gap-3 text-[11px] text-white/30">
          <span>Silentra for Barbers · Comparações verificadas em {alternatives[0]?.lastVerified ?? 'data não indicada'}</span>
          <Link href="#top" className="inline-flex items-center gap-2 transition-colors hover:text-white/70">Voltar ao início <ArrowDown size={13} aria-hidden="true" /></Link>
        </div>
      </footer>
    </main>
  );
}
