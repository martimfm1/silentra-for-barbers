'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HCaptchaWidget } from '@/components/auth/hcaptcha-widget';
import { AuthField } from '@/components/auth/auth-field';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { publicLink, publicOutline } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLanguage } from '@/context/LanguageContext';

export default function ForgotPasswordPage() {
  const { t, locale } = useLanguage();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, captchaToken }),
      });

      if (!response.ok) {
        throw new Error(t('auth.resendFailed'));
      }

      setIsSent(true);
    } catch {
      setErrorMsg(t('auth.resendFailed'));
    } finally {
      setIsSubmitting(false);
      setCaptchaToken(null);
      setCaptchaResetKey((value) => value + 1);
    }
  };

  const pt = locale !== 'en';

  return (
    <AccountShell
      title={
        isSent
          ? pt
            ? 'Verifica o teu email'
            : 'Check your email'
          : pt
            ? 'Recupera a palavra-passe'
            : 'Recover your password'
      }
      intro={
        isSent ? t('auth.resetEmailSent') : t('auth.resetPasswordSubtitle')
      }
    >
      {isSent ? (
        <div className="border-t border-[var(--border-subtle)] pt-8">
          <p className="break-words text-2xl font-semibold tracking-[-0.03em]">
            {email.trim().toLowerCase()}
          </p>
          <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
            {t('auth.resendNotReceived')}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={() => setIsSent(false)}
              className={publicOutline}
            >
              {pt ? 'Tentar novamente' : 'Try again'}
            </button>
            <Link
              href="/login"
              className={'inline-flex min-h-11 items-center ' + publicLink}
            >
              {t('auth.backToLogin')}
            </Link>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-5"
          aria-busy={isSubmitting}
          onSubmit={handleSubmit}
        >
          <div>
            <AuthField
              id="reset-email"
              name="email"
              type="email"
              label={t('auth.email')}
              required
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              aria-describedby="reset-email-hint"
              onChange={(event) => setEmail(event.target.value)}
            />
            <p
              id="reset-email-hint"
              className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]"
            >
              {t('auth.useAccountEmail')}
            </p>
          </div>

          <HCaptchaWidget
            onTokenChange={setCaptchaToken}
            resetKey={captchaResetKey}
            language={locale === 'en' ? 'en' : 'pt'}
          />

          {errorMsg ? (
            <AccountNotice tone="error">{errorMsg}</AccountNotice>
          ) : null}

          <Button
            type="submit"
            disabled={isSubmitting || !email.trim() || !captchaToken}
            className={accountSubmit}
          >
            {isSubmitting ? (
              <>
                <Spinner className="size-4" aria-hidden="true" />
                {t('auth.sendingResetLink')}
              </>
            ) : (
              t('auth.sendResetLink')
            )}
          </Button>
          <Link
            href="/login"
            className={
              'inline-flex min-h-11 items-center justify-self-start ' +
              publicLink
            }
          >
            {t('auth.backToLogin')}
          </Link>
        </form>
      )}
    </AccountShell>
  );
}
