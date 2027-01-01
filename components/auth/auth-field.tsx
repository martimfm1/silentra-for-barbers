'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

type AuthFieldProps = ComponentProps<'input'> & {
  id: string;
  label: string;
  /** Sits opposite the label, such as the password recovery link. */
  aside?: ReactNode;
};

const field =
  '!h-14 !min-h-14 rounded-[var(--silentra-radius-control)] border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 !text-base text-[var(--text-primary)] placeholder:text-[#8A8A8A] hover:border-[#6F6F6F] dark:bg-[var(--bg-surface)]';

export function AuthField({
  id,
  label,
  aside,
  type,
  className,
  ...props
}: AuthFieldProps) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';

  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-4">
        <label
          htmlFor={id}
          className="text-base font-medium text-[var(--text-primary)]"
        >
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && visible ? 'text' : type}
          className={cn(field, isPassword && 'pr-14', className)}
          {...props}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={
              visible ? t('auth.hidePassword') : t('auth.showPassword')
            }
            aria-pressed={visible}
            className="absolute right-1.5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-secondary)] outline-none transition-colors hover:text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          >
            {visible ? (
              <EyeOff className="size-5" aria-hidden="true" />
            ) : (
              <Eye className="size-5" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}
