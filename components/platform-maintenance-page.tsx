import Link from 'next/link';
import type { PlatformMaintenanceNotice } from '@/lib/internal/platform-maintenance';
import { BarberIcon } from '@/components/BarberIcon';

const panelLink =
  'flex min-h-14 items-center rounded-sm text-lg font-semibold tracking-[-0.02em] underline decoration-transparent underline-offset-4 outline-none transition-colors hover:decoration-[#101010] focus-visible:ring-2 focus-visible:ring-[#101010]';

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
    <main className="flex min-h-[100svh] bg-[#101010] px-4 py-6 text-[#F5F5F5] sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 self-start rounded-md text-base font-semibold tracking-[-0.02em] outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <BarberIcon className="size-6" aria-hidden="true" />
          Silentra for Barbers
        </Link>

        <section className="my-auto grid gap-12 py-16 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16">
          <div>
            <h1 className="text-balance text-[clamp(2.5rem,7vw,5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
              {title}
            </h1>
            <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
              {message}
            </p>
            {!end && start ? (
              <p className="mt-6 text-base text-[var(--text-secondary)]">
                {isPt ? 'Início da intervenção:' : 'Maintenance started:'}{' '}
                <span className="text-[var(--text-primary)]">{start}</span>
              </p>
            ) : null}
          </div>

          <aside className="rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8">
            {end ? (
              <div className="mb-6 border-b border-[#D4D4D4] pb-6">
                <h2 className="text-base text-[#5C5C5C]">
                  {isPt ? 'Previsão de conclusão' : 'Expected completion'}
                </h2>
                <p className="mt-1 text-2xl font-semibold leading-tight tracking-[-0.035em]">
                  {end}
                </p>
                {notice?.auto_disable ? (
                  <p className="mt-2 text-base text-[#5C5C5C]">
                    {isPt
                      ? 'O acesso será reposto automaticamente.'
                      : 'Access will be restored automatically.'}
                  </p>
                ) : null}
              </div>
            ) : null}
            <h2 className="text-2xl font-semibold tracking-[-0.035em]">
              {isPt ? 'Enquanto esperas' : 'While you wait'}
            </h2>
            <ul className="mt-3 -mb-3 divide-y divide-[#D4D4D4]">
              <li>
                <a href="mailto:support@silentra.me" className={panelLink}>
                  {isPt ? 'Contactar suporte' : 'Contact support'}
                </a>
              </li>
              <li>
                <a
                  href="https://www.instagram.com/silentra.barbers/"
                  target="_blank"
                  rel="noreferrer"
                  className={panelLink}
                >
                  Instagram
                </a>
              </li>
              <li>
                <Link href="/login" className={panelLink}>
                  {isPt ? 'Acesso da equipa' : 'Team sign in'}
                </Link>
              </li>
            </ul>
          </aside>
        </section>

        <p className="border-t border-[var(--border-subtle)] pt-5 text-sm text-[var(--text-secondary)]">
          {isPt
            ? 'Obrigado pela paciência. Os teus dados e marcações mantêm-se guardados.'
            : 'Thanks for your patience. Your data and appointments are kept.'}
        </p>
      </div>
    </main>
  );
}
