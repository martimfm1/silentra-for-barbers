'use client';

import Link from 'next/link';
import { AccountShell } from '@/components/auth/account-shell';
import { NextStepsPanel } from '@/components/auth/next-steps-panel';
import { publicPrimary } from '@/components/marketing/public-ui';
import { useLanguage } from '@/context/LanguageContext';

export default function EmailConfirmedPage() {
  const { t } = useLanguage();

  return (
    <AccountShell
      title={t('auth.emailConfirmedTitle')}
      intro={
        <>
          <p>{t('auth.emailConfirmedBody')}</p>
          <Link href="/login" className={'mt-8 ' + publicPrimary}>
            {t('auth.signIn')}
          </Link>
        </>
      }
    >
      <NextStepsPanel confirmed />
    </AccountShell>
  );
}
