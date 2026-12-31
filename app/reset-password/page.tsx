'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthField } from '@/components/auth/auth-field';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { PasswordRules } from '@/components/auth/password-rules';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLanguage } from '@/context/LanguageContext';

export default function ResetPasswordPage() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      router.push('/login?tab=login&reset=success');
    } catch (err: any) {
      setErrorMsg(err.message || t('auth.invalidResetLink'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AccountShell
      title={t('auth.resetPasswordNewTitle')}
      intro={t('auth.resetPasswordNewSubtitle')}
    >
      <form
        onSubmit={handleSubmit}
        className="grid gap-6"
        aria-busy={isSubmitting}
      >
        <div>
          <AuthField
            id="new-password"
            name="password"
            type="password"
            label={t('auth.newPassword')}
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-describedby="new-password-rules"
          />
          <PasswordRules id="new-password-rules" value={password} />
        </div>

        {errorMsg ? (
          <AccountNotice tone="error">{errorMsg}</AccountNotice>
        ) : null}

        <Button
          type="submit"
          disabled={isSubmitting || password.length < 12}
          className={accountSubmit}
        >
          {isSubmitting ? (
            <>
              <Spinner className="size-4" aria-hidden="true" />
              {locale === 'en' ? 'Saving' : 'A guardar'}
            </>
          ) : (
            t('auth.savePassword')
          )}
        </Button>
      </form>
    </AccountShell>
  );
}
