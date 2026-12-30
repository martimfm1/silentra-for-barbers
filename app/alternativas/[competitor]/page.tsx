import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, CircleHelp, Minus } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { comparisonCategories, competitors, silentraFeatureEvidence, statusLabels, type ResearchStatus } from '@/lib/competitive-analysis';

type Props = { params: Promise<{ competitor: string }> };

export function generateStaticParams() {
  return competitors.map(({ slug }) => ({ competitor: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competitor: slug } = await params;
  const competitor = competitors.find((item) => item.slug === slug);
  if (!competitor) return {};
  return {
    title: `Silentra vs ${competitor.name} | Comparação transparente`,
    description: `Compara a Silentra for Barbers com ${competitor.name}: funcionalidades, preços, condições e fontes verificáveis.`,
    alternates: { canonical: `https://barbers.silentra.me/alternativas/${competitor.slug}` },
    openGraph: {
      title: `Silentra vs ${competitor.name}`,
      description: competitor.descriptor,
      url: `https://barbers.silentra.me/alternativas/${competitor.slug}`,
      siteName: 'Silentra for Barbers',
      locale: 'pt_PT',
      type: 'article',
    },
  };
}

function Status({ status }: { status: ResearchStatus }) {
  const icon = status === 'confirmed' ? <Check size={14} /> : status === 'not-available' ? <Minus size={14} /> : <CircleHelp size={14} />;
  return <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]" title={statusLabels[status]}>{icon}{statusLabels[status]}</span>;
}

export default async function CompetitorPage({ params }: Props) {
  const { competitor: slug } = await params;
  const competitor = competitors.find((item) => item.slug === slug);
  if (!competitor) notFound();

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SiteNavbar />
      <article className="mx-auto max-w-7xl px-5 pb-20 pt-14 sm:px-8 sm:pt-20">
        <Link href="/alternativas" className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-white"><ArrowLeft size={16} /> Todas as comparações</Link>
        <header className="mt-12 max-w-4xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-light)]">Comparação independente</p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-6xl">Silentra vs {competitor.name}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-[var(--text-secondary)]">{competitor.descriptor}</p>
          <p className="mt-5 text-sm leading-6 text-[var(--text-secondary)]">{competitor.summary}</p>
          <a href={competitor.website} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-light)] hover:underline">Website oficial de {competitor.name} <ArrowUpRight size={15} /></a>
        </header>

        <section className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Estado da investigação</p>
            <p className="mt-3 text-lg font-medium">{competitor.researchStatus === "confirmed" ? "Fontes oficiais consultadas" : "Em curso"}</p>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Não publicamos conclusões sem evidência suficiente.</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Preços e condições</p>
            <p className="mt-3 text-lg font-semibold">{competitor.priceHeadline}</p><p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{competitor.pricingNote}</p><ul className="mt-3 space-y-1.5">{competitor.priceDetails.map((detail) => <li key={detail} className="text-sm leading-6 text-[var(--text-secondary)]">• {detail}</li>)}</ul>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Critério editorial</p>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">Última verificação: {competitor.lastVerified}. «Por investigar» não significa «não disponível». Só usamos «não disponível» quando existe confirmação explícita.</p>
          </div>
        </section>

        <section className="mt-16">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-light)]">Matriz de funcionalidades</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">O que cada plataforma oferece</h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">Estado dos dados: auditoria do produto + fontes públicas</p>
          </div>
          <div className="overflow-x-auto overscroll-x-contain rounded-2xl border border-white/10">
            <div className="min-w-[620px]">
            <div className="grid grid-cols-[minmax(0,1fr)_170px_170px] gap-3 bg-white/[0.045] px-6 py-4 text-xs font-semibold">
              <span>Funcionalidade</span><span>Silentra</span><span>{competitor.name}</span>
            </div>
            {comparisonCategories.map((category) => (
              <div key={category.title}>
                <div className="border-t border-white/10 bg-white/[0.025] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] sm:px-6">{category.title}</div>
                {category.features.map((feature) => (
                  <div key={feature.label} className="grid grid-cols-[minmax(0,1fr)_170px_170px] gap-3 border-t border-white/[0.07] px-6 py-4 text-sm">
                    <span className="leading-5">{feature.label}</span>
                    <div className="min-w-0">
                      <Status status={silentraFeatureEvidence[feature.id]?.status ?? "to-research"} />
                      <p className="mt-1 text-[11px] leading-4 text-[var(--text-secondary)]">{silentraFeatureEvidence[feature.id]?.note}</p>
                    </div>
                    <Status status={competitor.features[feature.id] ?? "to-research"} />
                  </div>
                ))}
              </div>
            ))}
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-[var(--text-secondary)]">Em ecrãs pequenos, desliza horizontalmente na matriz para consultar as três colunas sem comprimir o texto.</p>
          <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">A coluna Silentra reflete a auditoria do código e das regras de planos. «Parcial / condicionado» identifica limitações concretas, como canais ainda desativados ou funcionalidades exclusivas de determinados planos. A coluna do concorrente usa fontes oficiais ligadas abaixo; «Por investigar» não significa «não disponível».</p>
        </section>

        <section className="mt-16 grid gap-8 border-t border-white/10 pt-10 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold">Fontes consultadas</h2>
            <ul className="mt-4 space-y-3">
              {competitor.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-white">{source.label}<ArrowUpRight size={14} /></a></li>)}
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Próxima revisão</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">Esta página será atualizada à medida que forem confirmados preços, limites, integrações, funcionalidades e condições aplicáveis ao mercado português. A data de verificação será apresentada em cada informação publicada.</p>
            <Link href="/plans" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-light)] hover:underline">Consultar os planos Silentra <ArrowUpRight size={15} /></Link>
          </div>
        </section>
      </article>
    </main>
  );
}
