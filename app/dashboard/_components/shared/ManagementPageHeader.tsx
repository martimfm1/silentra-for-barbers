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

/**
 * Page opening shared by the management pages: one large headline, one line of
 * context and the page actions. `icon`, `eyebrow` and `accentClassName` stay in
 * the props so callers keep describing the page, but they are not drawn.
 */
export function ManagementPageHeader({
  title,
  description,
  actions,
}: ManagementPageHeaderProps) {
  return (
    <header className="dashboard-page-header silentra-management-header flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <h1 className="silentra-page-title">{title}</h1>
        <p className="silentra-page-description">{description}</p>
      </div>

      {actions ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end [&>*]:min-h-11">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
