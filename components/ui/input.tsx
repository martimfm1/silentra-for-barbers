import * as React from 'react';

import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'min-h-11 h-11 w-full min-w-0 rounded-[var(--silentra-radius-control)] border border-border bg-input px-3.5 text-base shadow-sm transition-[color,box-shadow,background-color,border-color] outline-none placeholder:text-muted-foreground/75 hover:border-[var(--border-strong)] focus-visible:border-primary focus-visible:bg-white/[0.045] focus-visible:ring-4 focus-visible:ring-primary/15 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-white/[0.025]',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
