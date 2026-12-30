import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, BookOpen, ShieldCheck } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { competitors } from '@/lib/competitive-analysis';

export const metadata: Metadata = {
  title: 'Alternativas e comparações | Silentra for Barbers',
  description: 'Compara plataformas para barbearias com informação transparente sobre funcionalidades, preços e condições.',
  alternates: { canonical: 'https://barbers.silentra.me/alternativas' },
  openGraph: {
    title: 'Alternativas para barbearias | Silentra',
    description: 'Uma análise clara e documentada das plataformas de gestão e marcações.',
    url: 'https://barbers.silentra.me/alternativas',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

const index = ['01', '02', '03', '04', '05'];

export default function AlternativesPage() {
  return (
    <main id="top" className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SiteNavbar />
      <div className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[42rem] bg-[radial-gradient(ellipse_at_68%_0%,rgba(52,211,153,0.10),transparent_55%)]" />
        <section className="mx-auto max-w-[88rem] px-5 pb-16 pt-24 sm:px-8 sm:pb-24 sm:pt-32 lg:px-12">
          <div className="grid gap-12 border-b border-white/10 pb-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)] lg:items-end lg:gap-20 lg:pb-20">
            <div>
              <div className="mb-7 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-300/80">
                <span className="h-px w-8 bg-emerald-300/70" />
                Observatório de software
              </div>
              <h1 className="max-w-4xl text-[clamp(3.2rem,7.6vw,7.2rem)] font-semibold leading-[0.91] tracking-[-0.075em]">
                Escolher melhor começa por <span className="text-white/40">comparar melhor.</span>
              </h1>
              <p className="mt-8 max-w-2xl text-base leading-7 text-white/60 sm:text-lg sm:leading-8">
                Uma análise independente das ferramentas usadas por barbearias. Funcionalidades, preços e condições explicados sem esconder limitações — nem nossas, nem dos outros.
              </p>
            </div>
            <aside className="border-l border-emerald-300/40 pl-6 lg:mb-2">
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/40">O nosso princípio</p>
              <p className="mt-4 text-xl font-medium leading-8 tracking-tight text-white/85">
                Não estamos aqui para declarar vencedores. Estamos aqui para perceber o mercado e construir um produto melhor.
              </p>
              <div className="mt-7 flex items-center gap-2 text-xs text-white/40">
                <ShieldCheck size={15} className="text-emerald-300" />
                Fontes públicas e estados de verificação visíveis
              </div>
            </aside>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-5 py-9">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300/75">Análises individuais</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Explora as plataformas</h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-white/45">Cada análise reúne contexto, preços publicados, funcionalidades e fontes consultadas.</p>
          </div>

          <div className="grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 xl:grid-cols-3">
            {competitors.map((competitor, i) => (
              <Link
                key={competitor.slug}
                href={`/alternativas/${competitor.slug}`}
                className="group relative flex min-h-[18rem] flex-col bg-[#101211] p-6 transition-colors duration-200 hover:bg-[#151b18] sm:p-8"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs tracking-widest text-white/30">{index[i]}</span>
                  <span className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.13em] text-white/35">
                    Análise
                    <ArrowUpRight size={13} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </div>
                <div className="mt-auto pt-12">
                  <h3 className="text-3xl font-semibold tracking-[-0.045em]">{competitor.name}</h3>
                  <p className="mt-3 min-h-[3.25rem] max-w-sm text-sm leading-6 text-white/50">{competitor.descriptor}</p>
                  <div className="mt-7 flex items-end justify-between gap-4 border-t border-white/10 pt-5">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.16em] text-white/35">Preço publicado</p>
                      <p className="mt-1 truncate text-sm font-medium text-white/85">{competitor.priceHeadline}</p>
                    </div>
                    <span className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 text-white/65 transition-all group-hover:border-emerald-300/50 group-hover:bg-emerald-300 group-hover:text-[#07120d]">
                      <ArrowRight size={17} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-16 grid gap-10 border-t border-white/10 pt-10 md:grid-cols-3 md:gap-8">
            <div className="md:col-span-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300/75">Metodologia</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">Transparência acima do marketing.</h2>
            </div>
            <div className="md:col-span-2 grid gap-8 sm:grid-cols-2">
              <div>
                <BookOpen size={19} className="text-white/45" />
                <h3 className="mt-4 text-sm font-semibold">Fontes identificadas</h3>
                <p className="mt-2 text-sm leading-6 text-white/50">Damos prioridade a documentação oficial, páginas de preços e informação verificável. Cada análise apresenta as fontes consultadas e a data de revisão.</p>
              </div>
              <div>
                <BarChart3 size={19} className="text-white/45" />
                <h3 className="mt-4 text-sm font-semibold">Sem falsas equivalências</h3>
                <p className="mt-2 text-sm leading-6 text-white/50">Não convertemos preços de outros mercados como se fossem ofertas portuguesas. Quando não há confirmação, assinalamos essa incerteza em vez de preencher lacunas.</p>
              </div>
            </div>
          </div>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-7 text-xs text-white/35">
            <span>Silentra for Barbers · Observatório de software</span>
            <a href="#top" className="inline-flex items-center gap-2 transition-colors hover:text-white/70">Voltar ao início <ArrowDownRight size={14} /></a>
          </div>
        </section>
      </div>
    </main>
  );
}
