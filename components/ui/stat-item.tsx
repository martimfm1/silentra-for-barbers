import type { ReactNode } from 'react';
import { AnimatedNumber } from '@/components/motion/animated-number';
import { cn } from '@/lib/utils';

/**
 * One figure of a `.silentra-stats` strip. Colour is only used when the figure
 * needs attention, never as decoration.
 */
export function StatItem({
  label,
  value,
  note,
  attention,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  attention?: 'warning' | 'danger';
}) {
  return (
    <div className="silentra-stat">
      <p className="silentra-stat-label">{label}</p>
      <p
        className={cn(
          'silentra-stat-value',
          attention === 'warning' && 'text-amber-300',
          attention === 'danger' && 'text-rose-300',
        )}
      >
        <AnimatedNumber value={value} />
      </p>
      {note ? <div className="silentra-stat-note">{note}</div> : null}
    </div>
  );
}
