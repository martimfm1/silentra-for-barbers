'use client';

import { useEffect, useRef, useState } from 'react';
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
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-xl border border-white/10 p-3 text-xs text-zinc-400">
                <MailCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
                {isEnglish
                  ? 'Sign in or create an account using the exact email address that received this invitation.'
                  : 'Inicia sessão ou cria uma conta com o mesmo endereço de email que recebeu este convite.'}
              </div>
              <Button asChild className="w-full">
                <Link href={`/login?redirect=${redirect}`}>
                  {isEnglish ? 'Sign in' : 'Iniciar sessão'}
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href={`/login?tab=register&redirect=${redirect}`}>
                  {isEnglish ? 'Create account' : 'Criar conta'}
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
