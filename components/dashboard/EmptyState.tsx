import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'emerald' | 'blue' | 'amber' | 'violet';
};

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  const action = actionLabel ? (
    onAction ? (
      <Button type="button" onClick={onAction} className="min-h-11 px-4">
        {actionLabel}
        <ArrowRight className="ml-2 size-4" aria-hidden="true" />
      </Button>
    ) : actionHref ? (
      <Button asChild className="min-h-11 px-4">
        <Link href={actionHref}>
          {actionLabel}
          <ArrowRight className="ml-2 size-4" aria-hidden="true" />
        </Link>
      </Button>
    ) : null
  ) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="silentra-empty flex flex-col items-start justify-center py-10 text-left sm:py-12"
    >
      <h3 className="text-xl font-semibold tracking-[-0.03em] text-zinc-100">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-base leading-6 text-zinc-400">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
