'use client';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
type Variant =
  | 'home'
  | 'auth'
  | 'booking'
  | 'profile'
  | 'calendar'
  | 'analytics'
  | 'settings'
  | 'table'
  | 'commerce'
  | 'messages'
  | 'admin'
  | 'legal'
  | 'article'
  | 'form'
  | 'status'
  | 'cards'
  | 'detail';
function variantForPath(path: string): Variant {
  if (path === '/') return 'home';
  if (
    [
      'login',
      'registo',
      'forgot-password',
      'reset-password',
      'auth/mfa',
      'confirm-email',
      'email-confirm',
      'team-invite',
    ].some((x) => path.includes(x))
  )
    return 'auth';
  if (
    path.includes('barbershops/') ||
    path.includes('agendadovictor') ||
    path.includes('site/')
  )
    return 'profile';
  if (
    [
      'booking',
      'marcacoes-online',
      'agenda-online',
      'check-in',
      'checkout',
      'my-bookings',
      'quote/',
    ].some((x) => path.includes(x))
  )
    return 'booking';
  if (path.includes('dashboard/agenda')) return 'calendar';
  if (
    ['analytics', 'reports', 'growth', 'commercial'].some((x) =>
      path.includes(x),
    )
  )
    return 'analytics';
  if (path.includes('settings')) return 'settings';
  if (
    [
      'clientes',
      'equipa',
      'servicos',
      'reviews',
      'loyalty',
      'waitlist',
      'espera',
    ].some((x) => path.includes(x))
  )
    return 'table';
  if (
    [
      'pos',
      'marketplace',
      'plans',
      'billing',
      'enterprise-pricing',
      'vendas',
      'produtos',
      'inventario',
      'pedidos',
      'transfers',
    ].some((x) => path.includes(x))
  )
    return 'commerce';
  if (
    ['mensagens', 'comunicacao', 'notificacoes', 'notifications'].some((x) =>
      path.includes(x),
    )
  )
    return 'messages';
  if (
    ['silentra-admin', '_silentra-admin', 'silentra_admin'].some((x) =>
      path.includes(x),
    )
  )
    return 'admin';
  if (
    [
      'privacy',
      'terms',
      'legal',
      'cookies',
      'dpa',
      'acceptable-use',
      'billing-policy',
      'booking-terms',
      'subprocessors',
    ].some((x) => path.includes(x))
  )
    return 'legal';
  if (['changelog', 'documentation'].some((x) => path.includes(x)))
    return 'article';
  if (
    [
      'onboarding',
      'support',
      'suporte',
      'data-export',
      'invite',
      'website',
    ].some((x) => path.includes(x))
  )
    return 'form';
  if (path.includes('status')) return 'status';
  if (
    ['enterprise', 'software-gestao', 'instalar', 'silentra'].some((x) =>
      path.includes(x),
    )
  )
    return 'cards';
  if (
    ['qr-code', 'ferramentas', 'sentry-example'].some((x) => path.includes(x))
  )
    return 'detail';
  return 'cards';
}
function Block({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={
        'silentra-skeleton-shimmer rounded-xl bg-white/[0.055] ' + className
      }
    />
  );
}
function Header({ centered = false }: { centered?: boolean }) {
  return (
    <header
      className={
        'flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between ' +
        (centered ? 'items-center text-center' : '')
      }
    >
      <div
        className={
          'min-w-0 flex-1 space-y-3 ' +
          (centered ? 'flex flex-col items-center' : '')
        }
      >
        <Block className="h-3 w-24" />
        <Block className="h-9 w-64 max-w-[82vw] sm:w-80" />
        <Block className="h-4 w-80 max-w-[88vw]" />
      </div>
      {!centered && (
        <div className="flex gap-2">
          <Block className="h-10 w-24" />
          <Block className="h-10 w-32" />
        </div>
      )}
    </header>
  );
}
function Metrics() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
        >
          <Block className="h-3 w-20" />
          <Block className="mt-3 h-7 w-24" />
          <Block className="mt-4 h-2.5 w-28" />
        </div>
      ))}
    </div>
  );
}
function TableRows() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="flex flex-col gap-3 border-b border-white/10 p-4 sm:flex-row sm:justify-between">
        <Block className="h-10 w-full max-w-sm" />
        <div className="flex gap-2">
          <Block className="h-10 w-24" />
          <Block className="h-10 w-28" />
        </div>
      </div>
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="grid gap-3 border-b border-white/5 p-4 last:border-0 sm:grid-cols-[1.5fr_.8fr_.8fr_auto] sm:items-center"
        >
          <div className="flex items-center gap-3">
            <Block className="size-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Block className="h-4 w-40 max-w-full" />
              <Block className="h-3 w-28" />
            </div>
          </div>
          <Block className="h-4 w-20" />
          <Block className="h-7 w-20 rounded-full" />
          <Block className="h-9 w-9" />
        </div>
      ))}
    </div>
  );
}
function Calendar() {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="space-y-2">
            <Block className="h-5 w-36" />
            <Block className="h-3 w-24" />
          </div>
          <div className="flex gap-2">
            <Block className="size-9" />
            <Block className="size-9" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }, (_, i) => (
            <Block key={i} className="aspect-square rounded-lg" />
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <Block className="h-5 w-32" />
        <div className="mt-5 space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="rounded-xl border border-white/10 p-3">
              <Block className="h-3 w-24" />
              <Block className="mt-2 h-4 w-40" />
              <Block className="mt-3 h-2.5 w-28" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Settings() {
  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden rounded-2xl border border-white/10 bg-white/[0.02] p-3 lg:block">
        {Array.from({ length: 7 }, (_, i) => (
          <Block key={i} className="mb-3 h-9 w-full" />
        ))}
      </aside>
      <div className="space-y-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.02] p-5"
          >
            <Block className="h-5 w-48" />
            <Block className="mt-2 h-3 w-72 max-w-full" />
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Block className="h-11 w-full" />
              <Block className="h-11 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function Auth() {
  return (
    <main className="flex min-h-[65vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-3">
          <Block className="size-14 rounded-2xl" />
          <Block className="h-7 w-44" />
          <Block className="h-4 w-60 max-w-full" />
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-6 sm:p-8">
          <div className="space-y-4">
            <Block className="h-11 w-full" />
            <Block className="h-11 w-full" />
            <Block className="h-11 w-full" />
            <Block className="mt-3 h-12 w-full rounded-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
function Booking() {
  return (
    <div className="space-y-6">
      <Header />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/10 p-4">
            <Block className="h-5 w-44" />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Block key={i} className="h-24 rounded-2xl" />
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 p-4">
            <Block className="h-5 w-36" />
            <div className="mt-4 grid grid-cols-7 gap-2">
              {Array.from({ length: 35 }, (_, i) => (
                <Block key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 p-5">
            <Block className="h-5 w-40" />
            <div className="mt-5 grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }, (_, i) => (
                <Block key={i} className="h-10 rounded-lg" />
              ))}
            </div>
          </div>
          <Block className="h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}
function Profile() {
  return (
    <div className="space-y-6">
      <Block className="h-44 w-full rounded-3xl sm:h-64" />
      <div className="-mt-16 flex items-end gap-4 px-4">
        <Block className="size-24 shrink-0 rounded-2xl border-4 border-[#09090b]" />
        <div className="flex-1 space-y-2 pb-2">
          <Block className="h-7 w-56 max-w-full" />
          <Block className="h-4 w-40" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Block className="h-28 w-full rounded-2xl" />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Block key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
        </div>
        <Block className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}
function Commerce() {
  return (
    <div className="space-y-6">
      <Header />
      <Metrics />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
          >
            <Block className="h-36 w-full rounded-xl" />
            <Block className="mt-4 h-4 w-2/3" />
            <Block className="mt-2 h-3 w-1/3" />
            <Block className="mt-4 h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
function Messages() {
  return (
    <div className="space-y-6">
      <Header />
      <div className="grid min-h-[480px] gap-4 lg:grid-cols-[320px_1fr]">
        <div className="rounded-2xl border border-white/10 p-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex gap-3 border-b border-white/5 p-3">
              <Block className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Block className="h-4 w-28" />
                <Block className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-white/10 p-5">
          <div className="flex gap-3 border-b border-white/10 pb-4">
            <Block className="size-10 rounded-full" />
            <Block className="h-5 w-36" />
          </div>
          <div className="space-y-5 py-8">
            <Block className="h-12 w-2/3" />
            <Block className="ml-auto h-16 w-3/4" />
            <Block className="h-12 w-1/2" />
          </div>
          <Block className="mt-8 h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}
function Legal() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-8">
      <Header centered />
      <div className="mx-auto w-full max-w-3xl space-y-5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="space-y-3">
            <Block className="h-5 w-2/3" />
            <Block className="h-3 w-full" />
            <Block className="h-3 w-11/12" />
            <Block className="h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
function Article() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-8">
      <Header centered />
      <Block className="h-64 w-full rounded-3xl" />
      <div className="mx-auto max-w-3xl space-y-4">
        {Array.from({ length: 7 }, (_, i) => (
          <Block key={i} className={i % 3 === 0 ? 'h-3 w-4/5' : 'h-3 w-full'} />
        ))}
      </div>
    </div>
  );
}
function Status() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-10">
      <Header centered />
      <Block className="h-24 w-full rounded-2xl" />
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-xl border border-white/10 p-4"
        >
          <Block className="h-4 w-40" />
          <Block className="h-7 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}
function FormPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Header />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="rounded-2xl border border-white/10 p-5">
          <div className="space-y-5">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="space-y-2">
                <Block className="h-3 w-28" />
                <Block className="h-11 w-full" />
              </div>
            ))}
            <Block className="h-11 w-40 rounded-full" />
          </div>
        </div>
        <Block className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}
function Home() {
  return (
    <div className="space-y-16">
      <div className="flex h-16 items-center justify-between border-b border-white/10">
        <Block className="h-8 w-36" />
        <div className="hidden gap-4 md:flex">
          {Array.from({ length: 4 }, (_, i) => (
            <Block key={i} className="h-3 w-20" />
          ))}
        </div>
        <Block className="h-10 w-28 rounded-full" />
      </div>
      <div className="grid min-h-[520px] items-center gap-10 py-12 lg:grid-cols-[1.1fr_.9fr]">
        <div className="space-y-5">
          <Block className="h-6 w-40 rounded-full" />
          <Block className="h-14 w-full max-w-2xl" />
          <Block className="h-14 w-4/5 max-w-xl" />
          <Block className="h-4 w-full max-w-xl" />
          <Block className="h-4 w-4/5 max-w-lg" />
          <div className="flex gap-3 pt-3">
            <Block className="h-12 w-40 rounded-full" />
            <Block className="h-12 w-32 rounded-full" />
          </div>
        </div>
        <Block className="h-80 w-full rounded-3xl" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Block key={i} className="h-44 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
function Cards() {
  return (
    <div className="space-y-6">
      <Header centered />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.02] p-5"
          >
            <Block className="size-10 rounded-xl" />
            <Block className="mt-5 h-5 w-2/3" />
            <Block className="mt-3 h-3 w-full" />
            <Block className="mt-2 h-3 w-4/5" />
            <Block className="mt-5 h-9 w-28 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
function Detail() {
  return (
    <div className="space-y-6">
      <Header />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Block className="h-56 w-full rounded-2xl" />
          <Block className="h-36 w-full rounded-2xl" />
          <Block className="h-40 w-full rounded-2xl" />
        </div>
        <div className="space-y-4">
          <Block className="h-48 w-full rounded-2xl" />
          <Block className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
export function RouteSkeleton() {
  const pathname = usePathname() || '/';
  const { locale } = useLanguage();
  const v = variantForPath(pathname);
  const label = locale === 'en' ? 'Loading page' : 'A carregar página';
  return (
    <main
      role="status"
      aria-busy="true"
      aria-label={label + ': ' + pathname}
      className="min-h-[65vh] min-w-0 bg-background px-3 pb-10 pt-6 text-foreground sm:px-5 md:px-8 md:pt-8"
    >
      <span className="sr-only">{label}</span>
      <div className="mx-auto w-full max-w-7xl">
        {v === 'home' ? (
          <Home />
        ) : v === 'auth' ? (
          <Auth />
        ) : v === 'booking' ? (
          <Booking />
        ) : v === 'profile' ? (
          <Profile />
        ) : v === 'calendar' ? (
          <>
            <Header />
            <Calendar />
          </>
        ) : v === 'analytics' ? (
          <div className="space-y-6">
            <Header />
            <Metrics />
            <div className="grid gap-4 lg:grid-cols-2">
              <Block className="h-72 rounded-2xl" />
              <Block className="h-72 rounded-2xl" />
            </div>
            <Block className="h-64 rounded-2xl" />
          </div>
        ) : v === 'settings' ? (
          <>
            <Header />
            <Settings />
          </>
        ) : v === 'table' ? (
          <>
            <Header />
            <Metrics />
            <TableRows />
          </>
        ) : v === 'commerce' ? (
          <Commerce />
        ) : v === 'messages' ? (
          <Messages />
        ) : v === 'admin' ? (
          <>
            <Header />
            <Metrics />
            <TableRows />
          </>
        ) : v === 'legal' ? (
          <Legal />
        ) : v === 'article' ? (
          <Article />
        ) : v === 'status' ? (
          <Status />
        ) : v === 'form' ? (
          <FormPage />
        ) : v === 'detail' ? (
          <Detail />
        ) : (
          <Cards />
        )}
      </div>
    </main>
  );
}
export default RouteSkeleton;
