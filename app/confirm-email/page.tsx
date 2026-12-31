'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { getClientAuthCallbackUrl } from '@/lib/auth/email-confirmation';
import { AccountNotice, AccountShell } from '@/components/auth/account-shell';
import {
  LightPanel,
  publicLink,
  publicOutline,
} from '@/components/marketing/public-ui';
import { Spinner } from '@/components/ui/spinner';
import { useLanguage } from '@/context/LanguageContext';

export default function ConfirmEmailPage() {
  const { t, locale } = useLanguage();
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const inviteRedirect = searchParams.get('redirect');

  const [isResending, setIsResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<
    'idle' | 'success' | 'error'
  >('idle');
  const [statusMessage, setStatusMessage] = useState('');

  const handleResendEmail = async () => {
    if (!email) {
      setResendStatus('error');
      setStatusMessage(t('auth.emailMissing'));
      return;
    }

    setIsResending(true);
    setResendStatus('idle');
    setStatusMessage('');

    try {
      const supabase = createClient();
      const emailRedirectTo = getClientAuthCallbackUrl(inviteRedirect);
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo,
        },
      });

      if (error) {
        console.error('[CONFIRM_EMAIL_RESEND_ERROR]', error);
        setResendStatus('error');
        setStatusMessage(t('auth.resendFailed'));
        return;
      }

      setResendStatus('success');
      setStatusMessage(t('auth.resendSuccess'));
    } catch (error) {
      console.error('[CONFIRM_EMAIL_RESEND_ERROR]', error);
      setResendStatus('error');
      setStatusMessage(t('auth.resendFailed'));
    } finally {
      setIsResending(false);
    }
  };

  const pt = locale !== 'en';

  return (
    <AccountShell
      title={t('auth.confirmEmailTitle')}
      intro={
        pt
          ? 'Falta só confirmares o teu email para ativares a conta.'
          : 'Confirm your email to activate the account.'
      }
    >
      <LightPanel>
        <p className="text-base leading-relaxed text-[#5C5C5C]">
          {email
            ? t('auth.confirmEmailSubtitle')
            : t('auth.emailMissing')}
        </p>
        {email ? (
          <p className="mt-4 break-words text-2xl font-semibold leading-tight tracking-[-0.03em]">
            {email}
          </p>
        ) : null}
        <p className="mt-6 border-t border-[#D4D4D4] pt-6 text-base leading-relaxed text-[#5C5C5C]">
          {pt
            ? 'Abre o email e carrega no link de confirmação. Se não o encontrares, vê também a pasta de spam.'
            : 'Open the email and follow the confirmation link. If you cannot find it, check your spam folder too.'}
        </p>
      </LightPanel>

      {resendStatus !== 'idle' ? (
        <div className="mt-6">
          <AccountNotice tone={resendStatus}>{statusMessage}</AccountNotice>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          type="button"
          onClick={handleResendEmail}
          disabled={isResending || !email}
          className={
            publicOutline +
            ' gap-2 disabled:cursor-not-allowed disabled:opacity-50'
          }
        >
          {isResending ? (
            <>
              <Spinner className="size-4" aria-hidden="true" />
              {pt ? 'A reenviar' : 'Resending'}
            </>
          ) : (
            t('auth.resendEmail')
          )}
        </button>
        <Link
          href="/login"
          className={'inline-flex min-h-11 items-center ' + publicLink}
        >
          {t('auth.backToLogin')}
        </Link>
      </div>
    </AccountShell>
  );
}
