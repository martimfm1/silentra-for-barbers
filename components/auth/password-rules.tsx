'use client';

import { Check } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { PASSWORD_RULES } from '@/lib/security/password-policy';
import { cn } from '@/lib/utils';

const labels = {
  pt: {
    length: '12 caracteres',
    upper: 'Uma maiúscula',
    lower: 'Uma minúscula',
    digit: 'Um número',
    symbol: 'Um símbolo',
  },
  en: {
    length: '12 characters',
    upper: 'An uppercase letter',
    lower: 'A lowercase letter',
    digit: 'A number',
    symbol: 'A symbol',
  },
};

export function PasswordRules({ id, value }: { id: string; value: string }) {
  const { locale } = useLanguage();
  const pt = locale === 'pt';

  return (
    <ul id={id} className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.id}
            className={cn(
              'inline-flex items-center gap-1.5 transition-colors',
              met
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-4 items-center justify-center rounded-full border transition-colors',
                met
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[#101010]'
                  : 'border-[#6F6F6F] text-transparent',
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
            {labels[pt ? 'pt' : 'en'][rule.id]}
            {met ? (
              <span className="sr-only">{pt ? ' (cumprido)' : ' (met)'}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
