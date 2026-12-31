import Link from 'next/link';
import type { ReactNode } from 'react';
import { BarberIcon } from '@/components/BarberIcon';
import { SiteNavbar } from '@/components/site-navbar';

/** Shared control styles for the account pages. */
export const accountSubmit =
  '!h-14 !min-h-14 w-full rounded-[var(--silentra-radius-control)] bg-[var(--color-primary)] text-base font-semibold text-[#101010] shadow-none hover:translate-y-0 hover:bg-[var(--color-light)] hover:text-[#101010] hover:shadow-none disabled:translate-y-0 disabled:bg-[#292929] disabled:!text-[#A3A3A3] disabled:!opacity-100';

export const accountSelect =
  'h-14 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)] outline-none transition-colors placeholder:text-[#8A8A8A] hover:border-[#6F6F6F] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]';

/** The mark alone, for pages reached from an email or in the middle of a payment. */
export function BrandBar() {
  return (
    <div className="mx-auto flex w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-base font-semibold tracking-[-0.02em] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <BarberIcon className="size-6" aria-hidden="true" />
        Silentra for Barbers
      </Link>
    </div>
  );
}

/**
 * Page frame for the short account steps (recover password, confirm email,
 * invitations, payment result). What happened on the left, what to do on the
 * right.
 */
export function AccountShell({
  title,
  intro,
  navbar = true,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  navbar?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
      {navbar ? <SiteNavbar /> : <BrandBar />}
      <div
        className={
          'mx-auto grid w-full max-w-7xl gap-10 px-4 pb-20 sm:px-6 lg:min-h-[85dvh] lg:grid-cols-2 lg:items-start lg:gap-20 lg:px-8 lg:pb-32 ' +
          (navbar ? 'pt-32 sm:pt-40' : 'pt-14 lg:pt-24')
        }
      >
        <div className="min-w-0">
          <h1 className="text-balance text-[clamp(2.5rem,7vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
            {title}
          </h1>
          {intro ? (
            <div className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-[var(--text-secondary)]">
              {intro}
            </div>
          ) : null}
        </div>
        <div className="min-w-0 lg:pt-2">{children}</div>
      </div>
    </main>
  );
}

/** Inline result of an action: the message always says what to do next. */
export function AccountNotice({
  tone,
  children,
}: {
  tone: 'error' | 'success';
  children: ReactNode;
}) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        'rounded-[var(--silentra-radius-control)] border p-4 text-base leading-relaxed ' +
        (tone === 'error'
          ? 'border-red-400/40 bg-red-500/10 text-red-100'
          : 'border-[var(--color-primary)]/30 bg-[var(--color-primary)]/10 text-[var(--color-light)]')
      }
    >
      {children}
    </p>
  );
}

/** Label and value rows, for the light panel. */
export function AccountFacts({
  items,
}: {
  items: ReadonlyArray<readonly [string, ReactNode]>;
}) {
  return (
    <dl className="divide-y divide-[#D4D4D4]">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 first:pt-0"
        >
          <dt className="text-base text-[#5C5C5C]">{label}</dt>
          <dd className="min-w-0 break-words text-lg font-semibold tracking-[-0.02em]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
