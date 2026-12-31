'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';

const statusConfig = {
  pending: {
    label: 'pending',
    className: 'text-amber-200',
    dot: 'bg-amber-300',
  },
  scheduled: {
    label: 'scheduled',
    className: 'text-zinc-200',
    dot: 'bg-zinc-300',
  },
  completed: {
    label: 'completed',
    className: 'text-emerald-200',
    dot: 'bg-emerald-300',
  },
  cancelled: {
    label: 'cancelled',
    className: 'text-rose-200',
    dot: 'bg-rose-300',
  },
} as const;

export function StatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  const config = statusConfig[status as keyof typeof statusConfig];

  return (
    <Badge
      variant="ghost"
      className={cn(
        'inline-flex items-center gap-2 border-0 bg-transparent px-0 py-0 text-sm font-medium',
        config?.className ?? 'text-zinc-300',
      )}
      aria-label={`${t('statusBadge.label')}: ${config ? t(`statusBadge.${config.label}`) : status}`}
    >
      <span
        className={cn('size-1.5 rounded-full', config?.dot ?? 'bg-zinc-500')}
        aria-hidden="true"
      />
      {config ? t(`statusBadge.${config.label}`) : status}
    </Badge>
  );
}
