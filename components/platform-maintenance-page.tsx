import Link from 'next/link';
import Image from 'next/image';
import type { PlatformMaintenanceNotice } from '@/lib/internal/platform-maintenance';

type Props = {
  notice: PlatformMaintenanceNotice | null;
  locale: 'pt' | 'en';
};

function formatLisbonDate(
  value: string | null | undefined,
  locale: 'pt' | 'en',
) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-PT' : 'en-GB', {
    timeZone: 'Europe/Lisbon',
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

export function PlatformMaintenancePage({ notice, locale }: Props) {
  const isPt = locale === 'pt';
  const title =
    notice?.title?.trim() ||
    (isPt ? 'Estamos a preparar algo melhor.' : 'We’re making things better.');
  const message =
    notice?.message?.trim() ||
    (isPt
      ? 'A Silentra for Barbers está temporariamente em manutenção. Estamos a trabalhar para voltar o mais rapidamente possível.'
      : 'Silentra for Barbers is temporarily undergoing maintenance. We’re working to be back as soon as possible.');
  const end = formatLisbonDate(notice?.ends_at, locale);
  const start = formatLisbonDate(notice?.starts_at, locale);

  return (
    <main className="relative flex min-h-[100svh] overflow-hidden bg-[#080b0a] px-5 py-10 text-white sm:px-8 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-48 size-[34rem] rounded-full bg-emerald-500/[0.12] blur-[120px]" />
        <div className="absolute -bottom-56 -right-32 size-[34rem] rounded-full bg-emerald-400/[0.08] blur-[130px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col">
        <header className="flex items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="Silentra for Barbers"
            className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span className="flex size-10 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.06]">
              {/* Brand app icon */}
              <Image
                src="/icon-round-1024.png"
                alt=""
                width={40}
                height={40}
                priority
                className="size-full object-cover"
              />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight">
                Silentra
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-400">
                for barbers
              </span>
            </span>
          </Link>
          <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300">
            {isPt ? 'Manutenção' : 'Maintenance'}
          </span>
        </header>

        <section className="my-auto grid items-center gap-10 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-24">
          <div>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              {isPt ? 'Estamos a trabalhar nisso' : 'Work in progress'}
            </div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-400">
              Silentra for Barbers
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl">
              {title}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
              {message}
            </p>
            {end ? (
              <div className="mt-8 inline-flex flex-col gap-1 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  {isPt ? 'Previsão de conclusão' : 'Expected completion'}
                </span>
                <span className="text-sm font-medium text-zinc-100">{end}</span>
                {notice?.auto_disable ? (
                  <span className="text-xs text-emerald-400">
                    {isPt
                      ? 'O acesso será reposto automaticamente.'
                      : 'Access will be restored automatically.'}
                  </span>
                ) : null}
              </div>
            ) : start ? (
              <div className="mt-8 text-sm text-zinc-500">
                {isPt ? 'Início da intervenção:' : 'Maintenance started:'}{' '}
                <span className="text-zinc-300">{start}</span>
              </div>
            ) : null}
          </div>

          <aside className="rounded-[2rem] border border-white/10 bg-[#101613]/85 p-6 shadow-[0_30px_100px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-8">
            <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="size-6"
                aria-hidden="true"
              >
                <path
                  d="M12 8v4m0 4h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.74 3h14.92a2 2 0 0 0 1.74-3l-7.46-13.1a2 2 0 0 0-3.48 0Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold tracking-tight">
              {isPt ? 'Enquanto esperas' : 'While you wait'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              {isPt
                ? 'Continuas a poder contactar-nos e consultar os canais oficiais.'
                : 'You can still contact us and visit our official channels.'}
            </p>
            <div className="mt-6 grid gap-2">
              <a
                href="mailto:support@silentra.me"
                className="group flex min-h-12 items-center justify-between rounded-xl border border-white/10 bg-white/[0.035] px-4 text-sm font-medium text-zinc-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/[0.06]"
              >
                <span>{isPt ? 'Contactar suporte' : 'Contact support'}</span>
                <span className="text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-300">
                  ↗
                </span>
              </a>
              <a
                href="https://www.instagram.com/silentra.barbers/"
                target="_blank"
                rel="noreferrer"
                className="group flex min-h-12 items-center justify-between rounded-xl border border-white/10 bg-white/[0.035] px-4 text-sm font-medium text-zinc-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/[0.06]"
              >
                <span>Instagram</span>
                <span className="text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-300">
                  ↗
                </span>
              </a>
              <Link
                href="/login"
                className="group flex min-h-12 items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 text-sm font-semibold text-emerald-200 transition hover:border-emerald-400/40 hover:bg-emerald-400/[0.13]"
              >
                <span>{isPt ? 'Acesso da equipa' : 'Team sign in'}</span>
                <span className="transition group-hover:translate-x-0.5">
                  →
                </span>
              </Link>
            </div>
            <p className="mt-6 border-t border-white/[0.07] pt-5 text-xs leading-5 text-zinc-500">
              {isPt
                ? 'Obrigado pela paciência. Os teus dados e marcações mantêm-se seguros.'
                : 'Thanks for your patience. Your data and appointments remain safe.'}
            </p>
          </aside>
        </section>

        <footer className="flex flex-col gap-2 border-t border-white/[0.08] pt-5 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Silentra for Barbers</span>
          <span>
            {isPt
              ? 'Tecnologia para barbearias que querem ir mais longe.'
              : 'Technology for barbershops that want to go further.'}
          </span>
        </footer>
      </div>
    </main>
  );
}
