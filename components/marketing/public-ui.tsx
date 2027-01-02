import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Building blocks shared by the public pages. Server-safe: no hooks. */

const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]';

const control =
  'inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] px-5 text-center text-base font-semibold transition-colors ' +
  focus;

export const publicPrimary =
  control + ' bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]';

export const publicOutline =
  control +
  ' border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[#202020]';

/** The dark button, for use on the light panel. */
export const publicDark =
  'inline-flex min-h-12 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#101010] px-5 text-center text-base font-semibold text-[#F5F5F5] outline-none transition-colors hover:bg-[#2A2A2A] focus-visible:ring-2 focus-visible:ring-[#101010] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F5F5]';

export const publicLink =
  'rounded-sm font-medium text-[var(--text-primary)] underline decoration-[#6F6F6F] underline-offset-4 transition-colors hover:decoration-[var(--color-primary)] ' +
  focus;

export const publicH2 =
  'text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.05em] lg:text-[2.75rem]';

export const publicMain =
  'mx-auto w-full max-w-7xl! px-4 pb-20 pt-32 text-[var(--text-primary)] sm:px-6 sm:pt-40 lg:px-8 lg:pb-32';

export function PublicHero({
  title,
  intro,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="max-w-5xl">
      <h1 className="text-balance text-[clamp(2.5rem,8vw,5rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
        {title}
      </h1>
      {intro ? (
        <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-[var(--text-secondary)] sm:text-xl">
          {intro}
        </p>
      ) : null}
      {children}
    </header>
  );
}

/** One per page: the light surface that carries what matters most. */
export function LightPanel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8 lg:p-10',
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Heading on the left, content on the right, under a hairline. */
export function RuledSection({
  id,
  title,
  intro,
  className,
  children,
}: {
  id?: string;
  title: ReactNode;
  intro?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        'grid scroll-mt-28 gap-8 border-t border-[var(--border-subtle)] py-12 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-20',
        className,
      )}
    >
      <div>
        <h2 className={publicH2}>{title}</h2>
        {intro ? (
          <p className="mt-4 max-w-sm text-base leading-relaxed text-[var(--text-secondary)]">
            {intro}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** What something does, one line per point, with the detail under it. */
export function DetailList({
  items,
}: {
  items: ReadonlyArray<readonly [title: string, body: string]>;
}) {
  return (
    <ul className="-my-5 divide-y divide-[var(--border-subtle)]">
      {items.map(([title, body]) => (
        <li key={title} className="py-5">
          <p className="text-xl font-semibold leading-snug tracking-[-0.03em]">
            {title}
          </p>
          <p className="mt-2 max-w-[60ch] text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
            {body}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function QuestionList({
  items,
}: {
  items: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <div className="-my-2 divide-y divide-[var(--border-subtle)]">
      {items.map(([question, answer]) => (
        <details key={question} className="group">
          <summary
            className={cn(
              'flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 rounded-sm py-4 text-lg font-semibold leading-snug tracking-[-0.02em] [&::-webkit-details-marker]:hidden',
              focus,
            )}
          >
            {question}
            <span
              aria-hidden="true"
              className="shrink-0 text-2xl font-normal leading-none text-[var(--text-secondary)] transition-transform group-open:rotate-45 motion-reduce:transition-none"
            >
              +
            </span>
          </summary>
          <p className="max-w-2xl pb-6 text-base leading-relaxed text-[var(--text-secondary)]">
            {answer}
          </p>
        </details>
      ))}
    </div>
  );
}
