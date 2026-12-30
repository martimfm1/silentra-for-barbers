import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Clock3, ExternalLink, ShieldCheck } from 'lucide-react';
import type { CompetitorComparison } from '@/data/alternatives';
import { alternativesBySlug } from '@/data/alternatives';
import { ComparisonTable } from '@/components/alternatives/comparison-table';
import { FAQAccordion } from '@/components/alternatives/faq-accordion';

const categoryLabels: Record<CompetitorComparison['category'], string> = {
  marketplace: 'Marketplace e gestão',
  agenda: 'Agenda e gestão',
  manual: 'Processo manual',
};

export function CompetitorComparisonTemplate({ competitor }: { competitor: CompetitorComparison }) {
  const related = competitor.relatedSlugs
    .map((slug) => alternativesBySlug[slug])
    .filter((item): item is CompetitorComparison => Boolean(item))
    .slice(0, 4);

  return (
    <main id="top" className="relative isolate min-h-screen overflow-hidden bg-[#090b0a] text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[44rem] bg-[radial-gradient(ellipse_at_72%_0%,rgba(52,211,153,0.11),transparent_58%)]" />
      <div className="mx-auto max-w-[88rem] px-5 pb-20 pt-24 sm:px-8 sm:pt-28 lg:px-12 lg:pb-28">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-xs text-white/40">
            <li><Link href="/alternatives" className="transition-colors hover:text-white/80 focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">Alternativas</Link></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-white/70">Silentra vs. {competitor.name}</li>
          </ol>
        </nav>

        <header className="mt-12 grid gap-10 border-b border-white/10 pb-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)] lg:items-end lg:gap-20 lg:pb-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.15em] text-white/55 backdrop-blur-sm">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              {categoryLabels[competitor.category]}
            </span>
            <h1 className="mt-7 max-w-5xl text-[clamp(2.8rem,6.8vw,6.25rem)] font-semibold leading-[0.94] tracking-[-0.075em]">
              {competitor.heroHeadline}
            </h1>
            <p className="mt-7 max-w-3xl text-base leading-7 text-white/60 sm:text-lg sm:leading-8">{competitor.heroSubtitle}</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/registo" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 text-sm font-semibold text-[#07120d] transition-colors hover:bg-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                Migrar para a Silentra <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a href="#comparacao" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.025] px-5 text-sm font-medium text-white/80 backdrop-blur-sm transition-colors hover:border-white/25 hover:bg-white/[0.055] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
                Ver tabela comparativa <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
          <aside className="rounded-2xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-md sm:p-7">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Preço / condição pública</p>
            <p className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.045em] text-white/90">{competitor.pricingSummary}</p>
            <p className="mt-4 text-sm leading-6 text-white/50">{competitor.marketNote}</p>
            <a href={competitor.website} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-emerald-200 transition-colors hover:text-emerald-100 focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
              Website oficial de {competitor.name} <ExternalLink size={13} aria-hidden="true" />
            </a>
            <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-5 text-[10px] text-white/35">
              <Clock3 size={13} aria-hidden="true" />
              Última verificação: {competitor.lastVerified}
            </div>
          </aside>
        </header>

        <section aria-labelledby="verdict-heading" className="py-16 sm:py-20">
          <div className="mb-8 max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">01 / TL;DR</p>
            <h2 id="verdict-heading" className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">Quando escolher cada um.</h2>
            <p className="mt-4 text-sm leading-6 text-white/45">Há negócios para os quais {competitor.name} faz mais sentido. E há barbearias que precisam de outra coisa.</p>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200/20 bg-[linear-gradient(145deg,rgba(52,211,153,0.08),rgba(255,255,255,0.018))] p-6 sm:p-8">
              <div className="flex items-center gap-2 text-emerald-200"><Check size={16} aria-hidden="true" /><p className="text-xs font-semibold uppercase tracking-[0.14em]">Escolhe a Silentra se...</p></div>
              <ul className="mt-6 space-y-4">
                {competitor.tldrVerdict.chooseSilentra.map((item) => <li key={item} className="flex gap-3 text-sm leading-6 text-white/70"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-300" />{item}</li>)}
              </ul>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-6 backdrop-blur-sm sm:p-8">
              <div className="flex items-center gap-2 text-white/70"><ShieldCheck size={16} aria-hidden="true" /><p className="text-xs font-semibold uppercase tracking-[0.14em]">Fica com {competitor.name} se...</p></div>
              <ul className="mt-6 space-y-4">
                {competitor.tldrVerdict.chooseCompetitor.map((item) => <li key={item} className="flex gap-3 text-sm leading-6 text-white/60"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-white/35" />{item}</li>)}
              </ul>
            </div>
          </div>
        </section>

        <section id="comparacao" aria-labelledby="comparison-heading" className="scroll-mt-24 border-t border-white/10 py-16 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">02 / Comparação lado a lado</p>
              <h2 id="comparison-heading" className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">O que muda na prática.</h2>
            </div>
            <p className="max-w-sm text-xs leading-5 text-white/35">Dados por país e plano. Quando não há confirmação, dizemos isso — não transformamos dúvidas em desvantagens.</p>
          </div>
          <ComparisonTable rows={competitor.comparisonRows} competitorName={competitor.name} />
        </section>

        <section aria-labelledby="friction-heading" className="border-t border-white/10 py-16 sm:py-20">
          <div className="mb-8 max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">03 / Fricção do dia a dia</p>
            <h2 id="friction-heading" className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">A diferença sente-se entre marcações.</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {competitor.painPoints.map((point, index) => (
              <article key={point.title} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.022]">
                <div className="border-b border-white/10 px-6 py-5">
                  <p className="font-mono text-[10px] tracking-widest text-white/30">{String(index + 1).padStart(2, '0')}</p>
                  <h3 className="mt-2 text-lg font-semibold tracking-tight">{point.title}</h3>
                </div>
                <div className="grid sm:grid-cols-2">
                  <div className="p-6 sm:border-r sm:border-white/10">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/35">Como é no {competitor.name}</p>
                    <p className="mt-3 text-sm leading-6 text-white/55">{point.competitor}</p>
                  </div>
                  <div className="border-t border-white/10 bg-emerald-200/[0.025] p-6 sm:border-t-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-emerald-200/70">Como é na Silentra</p>
                    <p className="mt-3 text-sm leading-6 text-white/65">{point.silentra}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="migration-heading" className="border-t border-white/10 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">04 / Guia de migração</p>
              <h2 id="migration-heading" className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">Muda sem deixar ninguém à porta.</h2>
              <p className="mt-5 text-sm leading-7 text-white/50">Faz a transição por etapas. Não canceles a plataforma antiga antes de confirmares as reservas futuras e a cópia dos dados que precisas de guardar.</p>
              <p className="mt-5 text-xs leading-6 text-white/35">A disponibilidade de exportação depende do fornecedor. Estes passos não pressupõem uma migração automática ou de um clique.</p>
            </div>
            <ol className="divide-y divide-white/10 border-y border-white/10">
              {competitor.migrationSteps.map((step) => (
                <li key={step.step} className="grid gap-4 py-6 sm:grid-cols-[3.5rem_1fr] sm:gap-5">
                  <span className="font-mono text-sm text-emerald-200/70">{step.step}</span>
                  <div>
                    <h3 className="text-base font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-white/50">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="border-t border-white/10 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-16">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">05 / FAQ</p>
              <h2 id="faq-heading" className="mt-3 text-3xl font-semibold tracking-[-0.055em] sm:text-4xl">Perguntas sobre {competitor.name}.</h2>
              <p className="mt-5 text-sm leading-7 text-white/45">Respostas diretas, com as condições do mercado identificadas.</p>
            </div>
            <FAQAccordion items={competitor.faqs} label={`Perguntas frequentes sobre Silentra e ${competitor.name}`} />
          </div>
        </section>

        <section aria-labelledby="sources-heading" className="border-t border-white/10 py-12">
          <div className="grid gap-7 md:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] md:gap-12">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">Fontes e verificação</p>
              <h2 id="sources-heading" className="mt-3 text-2xl font-semibold tracking-tight">Confirma na origem.</h2>
              <p className="mt-3 text-xs leading-6 text-white/40">Última revisão: {competitor.lastVerified}. As funcionalidades e os preços podem mudar.</p>
            </div>
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {competitor.sources.map((source, index) => (
                <li key={`${source.url}-${index}`}>
                  <a href={source.url} target="_blank" rel="noreferrer" className="group flex items-center justify-between gap-5 py-4 text-sm text-white/65 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
                    <span className="flex items-center gap-4"><span className="font-mono text-[10px] text-white/30">{String(index + 1).padStart(2, '0')}</span>{source.label}</span>
                    <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-white/35 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-200" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="related-heading" className="border-t border-white/10 py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">06 / Continuar a explorar</p>
              <h2 id="related-heading" className="mt-3 text-2xl font-semibold tracking-tight">Outras comparações.</h2>
            </div>
            <Link href="/alternatives" className="inline-flex items-center gap-2 text-xs font-medium text-white/50 transition-colors hover:text-white">Ver todas <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <Link key={item.slug} href={`/alternatives/${item.slug}`} className="group flex min-h-20 items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] px-5 py-4 transition-colors hover:border-emerald-200/25 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
                <span><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-[11px] text-white/35">{item.tagline}</span></span>
                <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-white/35 group-hover:text-emerald-200" />
              </Link>
            ))}
          </div>
        </section>

        <section className="relative mt-8 overflow-hidden rounded-3xl border border-emerald-200/20 bg-[linear-gradient(125deg,rgba(52,211,153,0.11),rgba(255,255,255,0.025)_46%,rgba(255,255,255,0.015))] p-7 backdrop-blur-md sm:p-12">
          <div className="absolute -right-14 -top-20 size-72 rounded-full bg-emerald-300/[0.08] blur-3xl" />
          <div className="relative flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/75">Próximo passo</p>
              <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.06em] sm:text-4xl">Menos mensagens para gerir. Mais tempo para trabalhar.</h2>
              <p className="mt-4 max-w-xl text-sm leading-6 text-white/50">Cria a página da tua barbearia e deixa os clientes escolherem quando marcar.</p>
            </div>
            <Link href="/registo" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-6 text-sm font-semibold text-[#07120d] transition-colors hover:bg-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
              Criar barbearia grátis <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <div className="mt-8">
          <Link href="/alternatives" className="inline-flex items-center gap-2 text-xs text-white/35 transition-colors hover:text-white/75"><ArrowLeft size={14} aria-hidden="true" /> Voltar a todas as comparações</Link>
        </div>
      </div>
    </main>
  );
}
