import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

type SettingsPageHeaderProps = {
  title: string;
  description: string;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
  className?: string;
};

export function SettingsPageHeader({
  title,
  description,
  backHref = '/dashboard/settings',
  backLabel = 'Voltar às definições',
  action,
  className,
}: SettingsPageHeaderProps) {
  return (
    <header className={cn('min-w-0 space-y-3', className)}>
      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-xs font-medium text-zinc-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {backLabel}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
            {description}
          </p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}

type SettingsSectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
  contentClassName?: string;
};

export function SettingsSection({
  title,
  description,
  children,
  action,
  className,
  contentClassName,
}: SettingsSectionProps) {
  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-xl border border-white/[.09] bg-white/[.025]',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[.07] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn('p-4 sm:p-5', contentClassName)}>{children}</div>
    </section>
  );
}

export function SettingsEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[.015] px-5 py-7 text-center">
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-5 text-zinc-400">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SettingsToggleRow({
  title,
  description,
  control,
}: {
  title: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="flex min-h-16 min-w-0 items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[.02] p-3 sm:p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-zinc-100">{title}</p>
        <p className="mt-1 text-xs leading-5 text-zinc-400">{description}</p>
      </div>
      <div className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
        {control}
      </div>
    </div>
  );
}
