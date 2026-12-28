'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import { useLanguage } from '@/context/LanguageContext';

const TOKEN_KEY = 'silentra:enterprise-team-invite-token';

export default function PublicTeamInviteAcceptancePage() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const router = useRouter();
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
      setStatus(
        isEnglish
          ? 'This invitation link is invalid or has expired.'
          : 'Este convite não é válido ou já expirou.',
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
      setSetupError(isEnglish ? 'Use at least 12 characters.' : 'A palavra-passe deve ter pelo menos 12 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setSetupError(isEnglish ? 'The passwords do not match.' : 'As palavras-passe não coincidem.');
      return;
    }
    setSetupBusy(true);
    try {
      const response = await fetch('/api/enterprise/team/invites/setup-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        email?: string;
        error?: string;
      };
      if (!response.ok) {
        setInviteEmail(result.email ?? '');
        setAccountExists(response.status === 409);
        throw new Error(result.error ?? (isEnglish ? 'Could not create your account.' : 'Não foi possível criar a tua conta.'));
      }
      const email = result.email ?? '';
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      window.localStorage.removeItem(TOKEN_KEY);
      if (signInError) {
        setInviteEmail(email);
        throw new Error(isEnglish ? 'Your account and team access are ready. Sign in with the password you just created.' : 'A conta e o acesso à equipa estão prontos. Inicia sessão com a palavra-passe que acabaste de criar.');
      }
      router.replace('/dashboard');
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : (isEnglish ? 'An unexpected error occurred.' : 'Ocorreu um erro inesperado.'));
    } finally {
      setSetupBusy(false);
    }
  }

  const redirect = encodeURIComponent('/team-invite/accept');
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4 py-10">
      <Card className="w-full border-white/10 bg-zinc-950/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-white">
            <ShieldCheck className="size-5 text-emerald-300" />
            {isEnglish
              ? 'Silentra team invitation'
              : 'Convite para a equipa Silentra'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-zinc-400">{status}</p>
          {busy && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin" />
              {isEnglish ? 'Processing…' : 'A processar…'}
            </div>
          )}
          {token && !authenticated && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl border border-white/10 p-3 text-xs leading-5 text-zinc-400">
                <MailCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
                {isEnglish
                  ? 'Create a password to activate your account and join the team. Use at least 12 characters.'
                  : 'Cria uma palavra-passe para ativares a tua conta e entrares na equipa. Utiliza pelo menos 12 caracteres.'}
              </div>
              <form className="space-y-3" onSubmit={handleSetupPassword}>
                <div className="space-y-1.5">
                  <label htmlFor="invite-password" className="text-xs font-medium text-zinc-300">{isEnglish ? 'Password' : 'Palavra-passe'}</label>
                  <input id="invite-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} className="h-11 w-full rounded-xl border border-white/10 bg-[#151515] px-3 text-sm text-white outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="invite-password-confirm" className="text-xs font-medium text-zinc-300">{isEnglish ? 'Confirm password' : 'Confirmar palavra-passe'}</label>
                  <input id="invite-password-confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="h-11 w-full rounded-xl border border-white/10 bg-[#151515] px-3 text-sm text-white outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20" />
                </div>
                {setupError && <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/5 p-3 text-xs leading-5 text-red-300">{setupError}</p>}
                <Button type="submit" className="w-full" disabled={setupBusy || password.length < 12 || password !== confirmPassword}>
                  {setupBusy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  {isEnglish ? 'Create password and join team' : 'Criar palavra-passe e entrar na equipa'}
                </Button>
              </form>
              {accountExists && (
                <Button asChild variant="outline" className="w-full">
                  <Link href={`/login?redirect=${redirect}`}>{isEnglish ? 'Sign in to existing account' : 'Iniciar sessão na conta existente'}</Link>
                </Button>
              )}
              {inviteEmail && !accountExists && (
                <p className="text-xs text-zinc-500">{isEnglish ? 'Account email:' : 'Email da conta:'} {inviteEmail}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
