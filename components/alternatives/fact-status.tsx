import { Check, CircleDashed, Minus, Plus, X } from 'lucide-react';
import { statusLabels, type FactStatus } from '@/data/alternatives';
import { cn } from '@/lib/utils';

const icons = {
  yes: Check,
  plan: Plus,
  extra: Plus,
  partial: Minus,
  no: X,
  unknown: CircleDashed,
} as const;

/** O mesmo desenho para todas as plataformas: a cor nunca favorece uma marca. */
export function FactStatusLabel({
  status,
  className,
}: {
  status: Exclude<FactStatus, 'info'>;
  className?: string;
}) {
  const Icon = icons[status];
  const muted = status === 'no' || status === 'unknown';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-sm font-medium',
        muted ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]',
        className,
      )}
    >
      <Icon
        size={15}
        strokeWidth={2.25}
        aria-hidden="true"
        className={cn(
          'shrink-0',
          status === 'yes' && 'text-[var(--color-primary)]',
        )}
      />
      {statusLabels[status]}
    </span>
  );
}
