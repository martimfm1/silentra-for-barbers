import { Skeleton } from '@/components/ui/skeleton';
import { SilentraLoading } from '@/components/ui/silentra-loading';

export type DashboardSkeletonVariant =
  | 'overview'
  | 'table'
  | 'calendar'
  | 'analytics'
  | 'settings'
  | 'billing'
  | 'marketing'
  | 'crm'
  | 'messages'
  | 'pos'
  | 'notifications'
  | 'tools'
  | 'support'
  | 'website'
  | 'waitlist'
  | 'detail';

const CONFIG: Record<
  DashboardSkeletonVariant,
  { columns: string; rows: number }
> = {
  overview: { columns: 'lg:grid-cols-2', rows: 4 },
  table: { columns: 'lg:grid-cols-1', rows: 8 },
  calendar: { columns: 'lg:grid-cols-[1.3fr_0.7fr]', rows: 6 },
  analytics: { columns: 'lg:grid-cols-3', rows: 6 },
  settings: { columns: 'lg:grid-cols-[220px_1fr]', rows: 5 },
  billing: { columns: 'lg:grid-cols-[1.1fr_0.9fr]', rows: 4 },
  marketing: { columns: 'lg:grid-cols-2', rows: 4 },
  crm: { columns: 'lg:grid-cols-[1.1fr_0.9fr]', rows: 5 },
  messages: { columns: 'lg:grid-cols-2', rows: 5 },
  pos: { columns: 'lg:grid-cols-[1.2fr_0.8fr]', rows: 5 },
  notifications: { columns: 'lg:grid-cols-[1fr_280px]', rows: 7 },
  tools: { columns: 'sm:grid-cols-2 xl:grid-cols-3', rows: 6 },
  support: { columns: 'lg:grid-cols-[0.8fr_1.2fr]', rows: 5 },
  website: { columns: 'lg:grid-cols-[1fr_0.8fr]', rows: 4 },
  waitlist: { columns: 'lg:grid-cols-[1fr_300px]', rows: 7 },
  detail: { columns: 'lg:grid-cols-[1fr_320px]', rows: 4 },
};

function Block({ className = '' }: { className?: string }) {
  return (
    <Skeleton
      className={`bg-white/[0.055] motion-reduce:animate-none ${className}`}
    />
  );
}
function HeaderSkeleton() {
  return (
    <header className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1 space-y-3">
        <Block className="h-3 w-24" />
        <Block className="h-9 w-64 max-w-[80vw] sm:w-80" />
        <Block className="h-4 w-80 max-w-[90vw]" />
      </div>
      <div className="flex gap-2">
        <Block className="h-10 w-24 rounded-xl" />
        <Block className="h-10 w-36 rounded-xl" />
      </div>
    </header>
  );
}
function MetricsSkeleton() {
  return (
    <section
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      aria-hidden="true"
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Block className="h-3 w-20" />
              <Block className="h-7 w-24" />
            </div>
            <Block className="size-9 rounded-xl" />
          </div>
          <Block className="mt-4 h-2.5 w-28" />
        </div>
      ))}
    </section>
  );
}
function TableContent({ rows = 8 }: { rows?: number }) {
  return (
    <section
      className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]"
      aria-hidden="true"
    >
      <div className="border-b border-white/10 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Block className="h-10 w-full max-w-sm rounded-xl" />
          <div className="flex gap-2">
            <Block className="h-10 w-24 rounded-xl" />
            <Block className="h-10 w-28 rounded-xl" />
          </div>
        </div>
      </div>
      <div className="divide-y divide-white/5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="grid gap-3 p-4 sm:grid-cols-[1.5fr_0.8fr_0.8fr_auto] sm:items-center sm:p-5"
          >
            <div className="flex items-center gap-3">
              <Block className="size-10 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Block className="h-4 w-40 max-w-full" />
                <Block className="h-3 w-28" />
              </div>
            </div>
            <Block className="h-4 w-20" />
            <Block className="h-7 w-20 rounded-full" />
            <Block className="h-9 w-9 rounded-lg" />
          </div>
        ))}
      </div>
    </section>
  );
}
function CalendarContent({ rows }: { rows: number }) {
  return (
    <section
      className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]"
      aria-hidden="true"
    >
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="space-y-2">
            <Block className="h-5 w-36" />
            <Block className="h-3 w-24" />
          </div>
          <div className="flex gap-2">
            <Block className="size-9 rounded-lg" />
            <Block className="size-9 rounded-lg" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }).map((_, i) => (
            <Block key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
        <Block className="h-5 w-32" />
        <div className="mt-5 space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="rounded-xl border border-white/10 p-3">
              <Block className="h-3 w-24" />
              <Block className="mt-2 h-4 w-40 max-w-full" />
              <Block className="mt-3 h-2.5 w-28" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
function SettingsContent({ rows }: { rows: number }) {
  return (
    <section className="grid gap-4 lg:grid-cols-[220px_1fr]" aria-hidden="true">
      <aside className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="mb-2 rounded-xl px-3 py-2.5">
            <Block className="h-4 w-28" />
          </div>
        ))}
      </aside>
      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6"
          >
            <Block className="h-5 w-48" />
            <Block className="mt-2 h-3 w-80 max-w-full" />
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Block className="h-10 w-full rounded-xl" />
              <Block className="h-10 w-full rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function CardGrid({
  variant,
  rows,
}: {
  variant: DashboardSkeletonVariant;
  rows: number;
}) {
  return (
    <section
      className={`grid gap-4 ${CONFIG[variant].columns}`}
      aria-hidden="true"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <Block className="h-5 w-40 max-w-full" />
              <Block className="h-3 w-64 max-w-full" />
            </div>
            <Block className="size-9 rounded-xl" />
          </div>
          <Block
            className={
              variant === 'tools'
                ? 'mt-5 h-16 w-16 rounded-2xl'
                : 'mt-5 h-24 w-full rounded-xl'
            }
          />
          <div className="mt-4 flex gap-2">
            <Block className="h-9 w-24 rounded-lg" />
            <Block className="h-9 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </section>
  );
}
function ContentSkeleton({ variant }: { variant: DashboardSkeletonVariant }) {
  const rows = CONFIG[variant].rows;
  if (variant === 'table') return <TableContent rows={rows} />;
  if (variant === 'calendar') return <CalendarContent rows={rows} />;
  if (variant === 'settings') return <SettingsContent rows={rows} />;
  if (variant === 'notifications')
    return (
      <section
        className="grid gap-4 lg:grid-cols-[1fr_280px]"
        aria-hidden="true"
      >
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div
              key={i}
              className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4"
            >
              <Block className="size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Block className="h-4 w-40 max-w-full" />
                <Block className="h-3 w-full max-w-xl" />
                <Block className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Block className="h-5 w-32" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Block key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </section>
    );
  if (['waitlist', 'support', 'website', 'detail'].includes(variant))
    return (
      <section
        className={`grid gap-4 ${CONFIG[variant].columns}`}
        aria-hidden="true"
      >
        <div className="space-y-4">
          <TableContent rows={rows} />
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <Block className="h-5 w-36" />
            <Block className="mt-4 h-28 w-full rounded-xl" />
            <Block className="mt-3 h-10 w-full rounded-xl" />
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <Block className="h-4 w-28" />
            <Block className="mt-3 h-16 w-full rounded-xl" />
          </div>
        </div>
      </section>
    );
  return <CardGrid variant={variant} rows={rows} />;
}
export function DashboardSkeleton({
  variant = 'overview',
}: {
  variant?: DashboardSkeletonVariant;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="A carregar conteúdo"
      className="min-h-[60vh] bg-background px-3 pb-10 pt-6 text-foreground sm:px-5 md:px-8 md:pt-8"
    >
      <span className="sr-only">A carregar conteúdo</span>
      <div className="mx-auto max-w-7xl space-y-6">
        <HeaderSkeleton />
        {variant !== 'tools' && variant !== 'detail' ? (
          <MetricsSkeleton />
        ) : null}
        <ContentSkeleton variant={variant} />
      </div>
    </div>
  );
}
export function DashboardHomeSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="A carregar a página inicial da dashboard"
      className="min-h-screen space-y-5 px-3 pb-8 pt-20 text-foreground sm:px-5 md:px-8 md:pt-24"
    >
      <span className="sr-only">A carregar a página inicial da dashboard</span>
      <HeaderSkeleton />
      <SilentraLoading variant="compact" />
      <MetricsSkeleton />
      <div className="grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Block className="h-5 w-44" />
          <Block className="mt-2 h-3 w-64 max-w-full" />
          <Block className="mt-6 h-64 w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Block className="h-5 w-40" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex gap-3 rounded-xl border border-white/10 p-3"
              >
                <Block className="size-10 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Block className="h-4 w-32" />
                  <Block className="h-3 w-24" />
                </div>
                <Block className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Block className="h-5 w-44" />
          <Block className="mt-5 h-32 w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Block className="h-5 w-40" />
          <Block className="mt-5 h-32 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function LandingPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="A carregar página principal"
      className="min-h-screen bg-[#09090b] px-4 pb-16 text-zinc-50 sm:px-8"
    >
      <span className="sr-only">A carregar página principal</span>
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between border-b border-white/10">
        <Block className="h-9 w-36" />
        <div className="hidden gap-5 md:flex">
          {Array.from({ length: 4 }).map((_, i) => (
            <Block key={i} className="h-4 w-20" />
          ))}
        </div>
        <Block className="h-10 w-28 rounded-full" />
      </div>
      <section className="mx-auto grid min-h-[620px] max-w-7xl items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <Block className="h-7 w-48 rounded-full" />
          <Block className="h-14 w-full max-w-2xl" />
          <Block className="h-14 w-4/5 max-w-xl" />
          <Block className="h-5 w-full max-w-xl" />
          <Block className="h-5 w-4/5 max-w-lg" />
          <div className="flex flex-wrap gap-3 pt-3">
            <Block className="h-12 w-44 rounded-full" />
            <Block className="h-12 w-36 rounded-full" />
          </div>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-5">
          <Block className="h-8 w-40" />
          <Block className="mt-5 h-72 w-full rounded-2xl" />
          <div className="mt-4 grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Block key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl space-y-6 py-10">
        <Block className="mx-auto h-9 w-72 max-w-full" />
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-3xl border border-white/10 bg-white/[0.02] p-6"
            >
              <Block className="h-6 w-32" />
              <Block className="mt-5 h-10 w-40" />
              <Block className="mt-5 h-32 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
