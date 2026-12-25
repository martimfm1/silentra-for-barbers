'use client';

import * as React from 'react';
import { Lock } from 'lucide-react';

import { cn } from '@/lib/utils';

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'default';
  className?: string;
} & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'checked' | 'onChange' | 'disabled' | 'className' | 'onClick'
>;

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  size = 'default',
  className,
  ...rest
}: SwitchProps) {
  const handleClick = () => {
    if (disabled) return;
    onCheckedChange(!checked);
  };

  const dimensions =
    size === 'sm' ? { width: 36, height: 20 } : { width: 44, height: 24 };
  const thumbDimensions = size === 'sm' ? 16 : 20;
  const touchTargetHeight = 44;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleClick}
      {...rest}
      style={{
        width: Math.max(dimensions.width, 44),
        height: touchTargetHeight,
        minWidth: 44,
        maxWidth: 44,
        minHeight: touchTargetHeight,
        maxHeight: touchTargetHeight,
      }}
      className={cn(
        'group relative inline-flex shrink-0 items-center justify-center rounded-full border-0 bg-transparent outline-none transition-colors duration-100 ease-out motion-reduce:transition-none',
        'focus-visible:ring-2 focus-visible:ring-primary/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      data-state={checked ? 'checked' : 'unchecked'}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-0 top-1/2 block -translate-y-1/2 rounded-full border shadow-[inset_0_1px_2px_rgb(0_0_0/0.4)] transition-colors duration-100 ease-out motion-reduce:transition-none',
          checked
            ? 'border-primary/50 bg-primary shadow-[0_0_0_3px_rgb(92_214_168/0.15),inset_0_1px_2px_rgb(0_0_0/0.2)]'
            : 'border-white/10 bg-white/[0.06] group-hover:border-white/20 group-hover:bg-white/[0.08]',
        )}
        style={{ width: dimensions.width, height: dimensions.height }}
      />
      {disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 top-1/2 z-0 inline-flex -translate-y-1/2 items-center gap-px rounded-full border border-amber-400/20 bg-amber-400/[0.1] px-1 py-px text-[5px] font-semibold uppercase tracking-[0.06em] text-amber-300"
        >
          <Lock className="size-1" aria-hidden="true" />
          Pro
        </span>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-1/2 z-10 block rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.4)] transition-transform duration-100 ease-out motion-reduce:transition-none"
        style={{
          width: thumbDimensions,
          height: thumbDimensions,
          minWidth: thumbDimensions,
          minHeight: thumbDimensions,
          transform: `translate(${checked ? dimensions.width - thumbDimensions - 4 : 2}px, -50%)`,
          backgroundColor: disabled ? '#d4d4d8' : '#ffffff',
        }}
      />
    </button>
  );
}
