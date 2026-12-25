import * as React from 'react';

import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-28 w-full min-w-0 resize-y rounded-[var(--silentra-radius-control)] border border-border bg-input px-3.5 py-3 text-base transition-[color,background-color,border-color] outline-none placeholder:text-muted-foreground/75 hover:border-[var(--border-strong)] focus-visible:border-primary focus-visible:bg-[#242424] focus-visible:ring-4 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-[#202020]',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
