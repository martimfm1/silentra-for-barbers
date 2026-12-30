import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SiteNavbar } from '@/components/site-navbar';
import { competitors } from '@/lib/competitive-analysis';

export const metadata: Metadata = {
  title: 'Comparar software para barbearias | Silentra for Barbers',
  description: 'Comparações transparentes entre a Silentra for Barbers, Booksy, BUK, Fresha, AppBarber e Treatwell. Funcionalidades, preços e fontes verificáveis.',
  alternates: { canonical: 'https://barbers.silentra.me/alternativas' },
  openGraph: {
    title: 'Comparar plataformas para barbearias | Silentra',
    description: 'Investigação transparente sobre funcionalidades, preços e diferenças entre plataformas.',
    url: 'https://barbers.silentra.me/alternativas',
    siteName: 'Silentra for Barbers',
    locale: 'pt_PT',
    type: 'website',
  },
};

export default function AlternativesPage() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <SiteNavbar />
      <section className="mx-auto max-w-7xl px-5 pb-16 pt-20 sm:px-8 sm:pt-28">
        <div className="max-w-3xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-light)]">Investigação independente</p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Conhecer o mercado.<br />Construir melhor.</h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-[var(--text-secondary)] sm:text-lg">
            Analisamos plataformas utilizadas por barbearias e profissionais de beleza para comparar funcionalidades, preços, condições e experiência de utilização — com fontes e limitações à vista.
          </p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {competitors.map((competitor, index) => (
            <Link key={competitor.slug} href={`/alternativas/${competitor.slug}`} className="group rounded-2xl border border-white/10 bg-white/[0.025] p-6 transition-colors hover:border-white/20 hover:bg-white/[0.045]">
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs tabular-nums text-[var(--text-secondary)]">0{index + 1}</span>
                <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">Investigação documental inicial</span>
              </div>
              <h2 className="mt-9 text-2xl font-semibold tracking-tight">{competitor.name}</h2>
              <p className="mt-3 min-h-14 text-sm leading-6 text-[var(--text-secondary)]">{competitor.descriptor}</p><p className="mt-4 text-sm font-semibold">{competitor.priceHeadline}</p><p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{competitor.pricingNote}</p>
              <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-4 text-sm">
                <span className="text-[var(--text-secondary)]">Ver análise</span>
                <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-16 grid gap-8 border-t border-white/10 pt-10 md:grid-cols-[1fr_1fr]">
          <div>
            <h2 className="text-xl font-semibold">Como fazemos a comparação</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">Damos prioridade a documentação oficial, páginas de preços e testes diretos. Cada afirmação terá um estado, uma fonte e uma data de verificação. Quando não encontramos informação, dizemo-lo — não assumimos que a funcionalidade não existe.</p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Uma comparação que pode mudar</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--text-secondary)]">Os planos e produtos evoluem. Os dados serão revistos periodicamente e as diferenças entre mercados, impostos, campanhas e contratos serão identificadas em vez de escondidas.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
