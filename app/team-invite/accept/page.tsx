'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { AuthField } from '@/components/auth/auth-field';
import { PasswordRules } from '@/components/auth/password-rules';
import { publicOutline } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { createClient } from '@/lib/supabase/client';
import { useLanguage } from '@/context/LanguageContext';

const TOKEN_KEY = 'silentra:enterprise-team-invite-token';

export default function PublicTeamInviteAcceptancePage() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const router = useRouter();
  const [invalid, setInvalid] = useState(false);
  const [token, setToken] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupError, setSetupError] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [accountExists, setAccountExists] = useState(false);
  const processing = useRef(false);
  const [status, setStatus] = useState(
    isEnglish ? 'Checking your invitation…' : 'A validar o convite…',
  );

  useEffect(() => {
    const fragment = window.location.hash.slice(1);
    if (/^[a-f0-9]{64}$/i.test(fragment)) {
      window.localStorage.setItem(TOKEN_KEY, fragment);
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.search,
      );
    }
    const stored = window.localStorage.getItem(TOKEN_KEY) ?? '';
    setToken(stored);
    if (!/^[a-f0-9]{64}$/i.test(stored)) {
      setInvalid(true);
      setStatus(
        isEnglish
          ? 'This invitation link is invalid or has expired. Ask whoever runs the barbershop to send you a new one.'
          : 'Este convite não é válido ou já expirou. Pede a quem gere a barbearia que te envie um novo.',
      );
    }

    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setAuthenticated(Boolean(data.session));
    });
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setAuthenticated(Boolean(session));
      },
    );
    return () => authListener.subscription.unsubscribe();
  }, [isEnglish]);

  useEffect(() => {
    if (!token || !authenticated || processing.current) return;
    let cancelled = false;
    processing.current = true;
    setBusy(true);
    void fetch('/api/enterprise/team/invites/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.error ?? 'Não foi possível aceitar o convite.',
          );
        if (cancelled) return;
        window.localStorage.removeItem(TOKEN_KEY);
        setStatus(
          isEnglish
            ? 'Invitation accepted. Redirecting to your team…'
            : 'Convite aceite. A abrir a tua equipa…',
        );
        router.replace('/dashboard');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus(
          error instanceof Error
            ? error.message
            : isEnglish
              ? 'Could not accept invitation.'
              : 'Não foi possível aceitar o convite.',
        );
        processing.current = false;
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, authenticated, isEnglish, router]);

  async function handleSetupPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSetupError('');
    if (password.length < 12) {
      setSetupError(
        isEnglish
          ? 'Use at least 12 characters.'
          : 'A palavra-passe deve ter pelo menos 12 caracteres.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setSetupError(
        isEnglish
          ? 'The passwords do not match.'
          : 'As palavras-passe não coincidem.',
      );
      return;
    }
    setSetupBusy(true);
    try {
      const response = await fetch(
        '/api/enterprise/team/invites/setup-password',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, password }),
        },
      );
      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        email?: string;
        error?: string;
      };
      if (!response.ok) {
        setInviteEmail(result.email ?? '');
        setAccountExists(response.status === 409);
        throw new Error(
          result.error ??
            (isEnglish
              ? 'Could not create your account.'
              : 'Não foi possível criar a tua conta.'),
        );
      }
      const email = result.email ?? '';
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      window.localStorage.removeItem(TOKEN_KEY);
      if (signInError) {
        setInviteEmail(email);
        throw new Error(
          isEnglish
            ? 'Your account and team access are ready. Sign in with the password you just created.'
            : 'A conta e o acesso à equipa estão prontos. Inicia sessão com a palavra-passe que acabaste de criar.',
        );
      }
      router.replace('/dashboard');
    } catch (error) {
      setSetupError(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'An unexpected error occurred.'
            : 'Ocorreu um erro inesperado.',
      );
    } finally {
      setSetupBusy(false);
    }
  }

  const redirect = encodeURIComponent('/team-invite/accept');
  return (
    <AccountShell
      title={isEnglish ? 'Join the team' : 'Entra na equipa'}
      intro={
        <p role="status" className="flex items-start gap-3">
          {busy ? (
            <Spinner className="mt-1.5 size-4 shrink-0" aria-hidden="true" />
          ) : null}
          {status}
        </p>
      }
    >
      {invalid ? (
        <Link href="/login" className={'w-full sm:w-fit ' + publicOutline}>
          {isEnglish ? 'Sign in to your account' : 'Entrar na minha conta'}
        </Link>
      ) : null}
      {token && !authenticated ? (
        <>
          <form className="grid gap-5" onSubmit={handleSetupPassword}>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              {isEnglish
                ? 'Create a password to activate your account and join the team.'
                : 'Cria uma palavra-passe para ativares a tua conta e entrares na equipa.'}
            </p>
            <div>
              <AuthField
                id="invite-password"
                type="password"
                label={isEnglish ? 'Password' : 'Palavra-passe'}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby="invite-password-rules"
              />
              <PasswordRules id="invite-password-rules" value={password} />
            </div>
            <AuthField
              id="invite-password-confirm"
              type="password"
              label={isEnglish ? 'Confirm password' : 'Confirmar palavra-passe'}
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {isEnglish
                ? 'By creating your account, you accept the'
                : 'Ao criares a conta, aceitas os'}{' '}
              <Link
                href="/terms"
                target="_blank"
                className="text-[var(--text-primary)] underline underline-offset-4"
              >
                {isEnglish ? 'Terms and Conditions' : 'Termos e Condições'}
              </Link>{' '}
              {isEnglish
                ? 'and confirm that you have read the'
                : 'e confirmas que leste a'}{' '}
              <Link
                href="/privacy"
                target="_blank"
                className="text-[var(--text-primary)] underline underline-offset-4"
              >
                {isEnglish ? 'Privacy Policy' : 'Política de Privacidade'}
              </Link>
              .
            </p>
            {setupError ? (
              <AccountNotice tone="error">{setupError}</AccountNotice>
            ) : null}
            <Button
              type="submit"
              className={accountSubmit}
              disabled={
                setupBusy ||
                password.length < 12 ||
                password !== confirmPassword
              }
            >
              {setupBusy ? (
                <Spinner className="size-4" aria-hidden="true" />
              ) : null}
              {isEnglish
                ? 'Create password and join team'
                : 'Criar palavra-passe e entrar na equipa'}
            </Button>
          </form>
          {accountExists ? (
            <Link
              href={`/login?redirect=${redirect}`}
              className={'mt-4 w-full ' + publicOutline}
            >
              {isEnglish
                ? 'Sign in to existing account'
                : 'Iniciar sessão na conta existente'}
            </Link>
          ) : null}
          {inviteEmail && !accountExists ? (
            <p className="mt-4 break-words text-base text-[var(--text-secondary)]">
              {isEnglish ? 'Account email:' : 'Email da conta:'} {inviteEmail}
            </p>
          ) : null}
        </>
      ) : null}
    </AccountShell>
  );
}
