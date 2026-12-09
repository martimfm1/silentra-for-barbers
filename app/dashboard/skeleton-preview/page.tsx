import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { DashboardHomeSkeleton } from '@/app/dashboard/_components/dashboard-skeleton';

export default function DashboardSkeletonPreviewPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        <Link href="/dashboard" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-muted-foreground transition hover:border-white/20 hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Voltar à dashboard
        </Link>
        <div className="mt-6 border-b border-white/10 pb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Silentra UI preview</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Pré-visualização dos skeletons</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Estado de carregamento da página inicial da dashboard, com placeholders alinhados com o layout real.</p>
        </div>
      </div>
      <DashboardHomeSkeleton />
    </main>
  );
}
