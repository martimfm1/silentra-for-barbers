import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import {
  DashboardHomeSkeleton,
  DashboardSkeleton,
  LandingPageSkeleton,
  type DashboardSkeletonVariant,
} from '@/app/dashboard/_components/dashboard-skeleton';

const variants = [
  ['overview', 'Visão geral'],
  ['table', 'Tabelas e listas'],
  ['calendar', 'Agenda e calendário'],
  ['analytics', 'Relatórios e analytics'],
  ['settings', 'Definições'],
  ['billing', 'Faturação'],
  ['marketing', 'Marketing'],
  ['crm', 'CRM'],
  ['messages', 'Mensagens'],
  ['pos', 'Ponto de venda'],
  ['notifications', 'Notificações'],
  ['tools', 'Ferramentas'],
  ['support', 'Suporte'],
  ['website', 'Website'],
  ['waitlist', 'Lista de espera'],
  ['detail', 'Detalhe de registo'],
] as const satisfies readonly [DashboardSkeletonVariant, string][];

function PreviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b0e]">
      <div className="border-b border-white/10 px-4 py-3 sm:px-6">
        <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export default function DashboardSkeletonPreviewPage() {
  return (
    <main className="min-h-screen space-y-8 bg-[#09090b] px-3 pb-16 pt-5 text-zinc-50 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Link href="/dashboard" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-zinc-400 transition-colors hover:border-white/20 hover:text-white">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Voltar à dashboard
        </Link>
        <header className="mt-6 border-b border-white/10 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Silentra UI preview</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Sistema de skeleton loaders</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            Pré-visualização dos estados de carregamento da página principal e de todas as famílias de páginas da dashboard.
            Os placeholders mantêm a hierarquia, os grupos e a estrutura responsiva do conteúdo final.
          </p>
        </header>
      </div>

      <div className="mx-auto max-w-7xl space-y-4">
        <PreviewSection title="Website público — página principal">
          <div className="max-h-[760px] overflow-y-auto">
            <LandingPageSkeleton />
          </div>
        </PreviewSection>

        <PreviewSection title="Dashboard — página inicial">
          <DashboardHomeSkeleton />
        </PreviewSection>

        <div className="grid gap-4 xl:grid-cols-2">
          {variants.map(([variant, title]) => (
            <PreviewSection key={variant} title={title}>
              <DashboardSkeleton variant={variant} />
            </PreviewSection>
          ))}
        </div>
      </div>
    </main>
  );
}
