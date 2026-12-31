'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

type OTPInputProps = {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  id?: string;
  name?: string;
  describedBy?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  length?: number;
};

export function OTPInput({
  value,
  onChange,
  ariaLabel,
  id,
  name,
  describedBy,
  autoFocus = false,
  disabled = false,
  invalid = false,
  className,
  length = 6,
}: OTPInputProps) {
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <div
      data-slot="otp-input"
      className={cn('relative flex w-full items-center gap-2 sm:gap-2.5', className)}
    >
      <div aria-hidden="true" className="pointer-events-none flex w-full gap-2 sm:gap-2.5">
        {Array.from({ length }, (_, index) => {
          const digit = value[index] ?? '';
          const active = focused && index === activeIndex;
          return (
            <span
              key={index}
              className={cn(
                'flex h-14 min-w-0 flex-1 items-center justify-center rounded-[var(--silentra-radius-control)] border bg-[var(--bg-surface)] text-xl font-semibold tabular-nums text-zinc-100 transition-[border-color,background-color,box-shadow] duration-150 sm:h-16 sm:text-2xl',
                invalid
                  ? 'border-rose-400/60 bg-rose-400/[0.04]'
                  : active
                    ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]'
                    : 'border-[var(--border-strong)]',
                disabled && 'opacity-50',
              )}
            >
              {digit}
            </span>
          );
        })}
      </div>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCapitalize="off"
        spellCheck={false}
        autoFocus={autoFocus}
        required
        disabled={disabled}
        maxLength={24}
        pattern={`[0-9]{${length}}`}
        value={value}
        onChange={(event) =>
          onChange(event.target.value.replace(/\D/g, '').slice(0, length))
        }
        onFocus={(event) => {
          setFocused(true);
          event.currentTarget.setSelectionRange(value.length, value.length);
        }}
        onBlur={() => setFocused(false)}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="absolute inset-0 z-[1] h-full w-full cursor-text rounded-xl opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
}
