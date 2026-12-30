import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, CircleHelp, Minus, ShieldCheck } from 'lucide-react';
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
  const icon = status === 'confirmed' ? <Check size={13} /> : status === 'not-available' ? <Minus size={13} /> : <CircleHelp size={13} />;
  const tone = status === 'confirmed' ? 'text-emerald-300' : status === 'not-available' ? 'text-white/40' : 'text-amber-200/80';
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone}`} title={statusLabels[status]}>
      {icon}{statusLabels[status]}
    </span>
  );
}

export default async function CompetitorPage({ params }: Props) {
  const { competitor: slug } = await params;
  const competitor = competitors.find((item) => item.slug === slug);
  if (!competitor) notFound();
  const others = competitors.filter((item) => item.slug !== slug);

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SiteNavbar />
      <article className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] bg-[radial-gradient(ellipse_at_72%_0%,rgba(52,211,153,0.09),transparent_58%)]" />
        <div className="mx-auto max-w-[88rem] px-5 pb-20 pt-24 sm:px-8 sm:pt-28 lg:px-12">
          <Link href="/alternativas" className="inline-flex items-center gap-2 text-xs font-medium text-white/45 transition-colors hover:text-white/80">
            <ArrowLeft size={14} /> Observatório · Todas as comparações
          </Link>

          <header className="mt-12 grid gap-10 border-b border-white/10 pb-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(17rem,0.65fr)] lg:items-end lg:gap-20 lg:pb-16">
            <div>
              <p className="mb-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-300/80">
                <span className="h-px w-7 bg-emerald-300/70" /> Comparação independente
              </p>
              <h1 className="text-[clamp(3rem,7vw,6.6rem)] font-semibold leading-[0.92] tracking-[-0.075em]">
                Silentra <span className="text-white/30">vs</span><br />{competitor.name}
              </h1>
              <p className="mt-7 max-w-2xl text-lg leading-8 text-white/60">{competitor.descriptor}</p>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-white/45">{competitor.summary}</p>
            </div>
            <aside className="border-l border-white/15 pl-6">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">Website oficial</p>
              <a href={competitor.website} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-base font-medium text-white/85 transition-colors hover:text-emerald-300">
                Visitar {competitor.name} <ArrowUpRight size={16} />
              </a>
              <div className="mt-8 border-t border-white/10 pt-5">
                <p className="text-[10px] uppercase tracking-[0.18em] text-white/35">Última verificação</p>
                <p className="mt-2 text-sm text-white/75">{competitor.lastVerified}</p>
                <p className="mt-3 text-xs leading-5 text-white/40">Os dados podem mudar consoante o país, plano, impostos e condições comerciais.</p>
              </div>
            </aside>
          </header>

          <section aria-label="Resumo de preços" className="grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-2">
            <div className="bg-[#101211] p-6 sm:p-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/75">Silentra for Barbers</p>
              <p className="mt-5 text-3xl font-semibold tracking-[-0.05em]">Free <span className="text-white/30">/</span> Pro</p>
              <p className="mt-3 max-w-md text-sm leading-6 text-white/50">Planos próprios para barbearias, com funcionalidades e limites definidos por escalão.</p>
              <Link href="/plans" className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 transition-colors hover:text-emerald-200">Ver planos Silentra <ArrowUpRight size={14} /></Link>
            </div>
            <div className="bg-[#101211] p-6 sm:p-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">{competitor.name} · preço publicado</p>
              <p className="mt-5 text-3xl font-semibold tracking-[-0.05em]">{competitor.priceHeadline}</p>
              <p className="mt-3 max-w-md text-sm leading-6 text-white/50">{competitor.pricingNote}</p>
            </div>
          </section>

          <section className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
            <div>
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/75">01 / Funcionalidades</p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">O que está incluído?</h2>
                </div>
                <p className="text-xs text-white/35">Silentra vs {competitor.name}</p>
              </div>
              <div className="overflow-hidden rounded-xl border border-white/10">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-white/[0.045] text-[10px] uppercase tracking-[0.15em] text-white/45">
                        <th scope="col" className="w-[46%] px-5 py-4 font-semibold">Funcionalidade</th>
                        <th scope="col" className="px-4 py-4 font-semibold">Silentra</th>
                        <th scope="col" className="px-4 py-4 font-semibold">{competitor.name}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonCategories.map((category) => (
                        <FragmentCategory key={category.title} title={category.title}>
                          {category.features.map((feature) => (
                            <tr key={feature.id} className="border-t border-white/[0.07] align-top transition-colors hover:bg-white/[0.018]">
                              <th scope="row" className="px-5 py-4 text-left font-medium text-white/80">{feature.label}</th>
                              <td className="px-4 py-4">
                                <Status status={silentraFeatureEvidence[feature.id]?.status ?? 'to-research'} />
                                {silentraFeatureEvidence[feature.id]?.note ? <p className="mt-1.5 max-w-[13rem] text-[11px] leading-5 text-white/40">{silentraFeatureEvidence[feature.id]?.note}</p> : null}
                              </td>
                              <td className="px-4 py-4"><Status status={competitor.features[feature.id] ?? 'to-research'} /></td>
                            </tr>
                          ))}
                        </FragmentCategory>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="mt-4 text-xs leading-6 text-white/40">«Por investigar» significa que não encontrámos confirmação suficiente — não significa que a funcionalidade não exista. «Parcial / condicionado» identifica limitações concretas ou disponibilidade dependente do plano.</p>
            </div>

            <aside className="space-y-8">
              <div className="border-t border-white/15 pt-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/75">02 / Preços e condições</p>
                <h2 className="mt-3 text-xl font-semibold tracking-tight">O custo não é só a mensalidade.</h2>
                <ul className="mt-5 space-y-3">
                  {competitor.priceDetails.map((detail) => (
                    <li key={detail} className="flex gap-3 text-sm leading-6 text-white/55">
                      <span className="mt-[0.65rem] size-1 shrink-0 rounded-full bg-white/35" />
                      {detail}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-white/15 pt-5">
                <div className="flex items-center gap-2 text-white/70"><ShieldCheck size={16} className="text-emerald-300" /><p className="text-xs font-semibold">Critério editorial</p></div>
                <p className="mt-3 text-sm leading-6 text-white/45">Usamos fontes oficiais sempre que possível. Quando uma condição não está documentada, não a tratamos como facto. Preços de outros mercados não são apresentados como preços portugueses.</p>
              </div>
            </aside>
          </section>

          <section className="mt-16 border-t border-white/10 pt-10">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/75">03 / Fontes</p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight">Consulta a informação original.</h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-white/45">As fontes permitem confirmar preços, funcionalidades e condições diretamente com cada fornecedor.</p>
              </div>
              <div className="divide-y divide-white/10 border-y border-white/10">
                {competitor.sources.map((source, i) => (
                  <a key={`${source.url}-${i}`} href={source.url} target="_blank" rel="noreferrer" className="group flex items-center justify-between gap-5 py-4 text-sm text-white/65 transition-colors hover:text-white">
                    <span className="flex min-w-0 items-center gap-4"><span className="font-mono text-[10px] text-white/30">{String(i + 1).padStart(2, '0')}</span><span>{source.label}</span></span>
                    <ArrowUpRight size={16} className="shrink-0 text-white/35 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-300" />
                  </a>
                ))}
              </div>
            </div>
          </section>

          <section className="mt-16 border-t border-white/10 pt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">Continuar a explorar</p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight">Outras plataformas</h2>
              </div>
              <Link href="/alternativas" className="inline-flex items-center gap-2 text-xs font-medium text-white/50 transition-colors hover:text-white">Todas as comparações <ArrowUpRight size={14} /></Link>
            </div>
            <div className="mt-6 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
              {others.slice(0, 4).map((item) => (
                <Link key={item.slug} href={`/alternativas/${item.slug}`} className="group flex items-center justify-between gap-3 bg-[#101211] p-5 transition-colors hover:bg-[#151b18]">
                  <span><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-[11px] text-white/40">{item.priceHeadline}</span></span>
                  <ArrowUpRight size={15} className="shrink-0 text-white/35 transition-colors group-hover:text-emerald-300" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </article>
    </main>
  );
}

function FragmentCategory({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <tr className="bg-white/[0.025]">
        <th colSpan={3} className="px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">{title}</th>
      </tr>
      {children}
    </>
  );
}
