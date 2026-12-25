import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type ManagementPageHeaderProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  eyebrow: string;
  accentClassName: string;
  actions?: ReactNode;
};

export function ManagementPageHeader({
  icon: Icon,
  title,
  description,
  eyebrow,
  accentClassName,
  actions,
}: ManagementPageHeaderProps) {
  return (
    <header className="dashboard-page-header silentra-management-header flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <div
            className={`silentra-page-icon flex size-10 shrink-0 items-center justify-center rounded-xl border sm:size-11 sm:rounded-2xl ${accentClassName}`}
            aria-hidden="true"
          >
            <Icon className="size-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 sm:text-[11px]">
              {eyebrow}
            </p>
            <h1 className="mt-1 text-[1.55rem] font-semibold leading-[1.12] tracking-[-0.035em] text-zinc-50 [overflow-wrap:anywhere] sm:text-3xl">
              {title}
            </h1>
          </div>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400 sm:mt-2.5 sm:text-[15px]">
          {description}
        </p>
      </div>

      {actions ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end [&>*]:min-h-11">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
