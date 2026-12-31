'use client';

import Link from 'next/link';
import { AccountShell } from '@/components/auth/account-shell';
import { publicOutline, publicPrimary } from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';

export default function EmailConfirmationErrorPage() {
  const { t } = useLanguage();

  return (
    <AccountShell
      title={t('auth.emailConfirmationErrorTitle')}
      intro={t('auth.emailConfirmationErrorBody')}
    >
      <div className="border-t border-[var(--border-subtle)] pt-8">
        <p className="max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
          {t('auth.latestConfirmationEmail')}
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/login" className={publicPrimary}>
            {t('auth.backToLogin')}
          </Link>
          <Link href="/registo" className={publicOutline}>
            {t('auth.registerTab')}
          </Link>
        </div>
      </div>
    </AccountShell>
  );
}
