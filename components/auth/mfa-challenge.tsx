'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, LogOut, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

type Factor = { id: string; friendly_name?: string | null };

export function MfaChallenge({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const clientRef = useRef<ReturnType<typeof createClient> | null>(null);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [factorId, setFactorId] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const supabase = createClient();
        clientRef.current = supabase;
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          router.replace(nextPath === '/my-bookings' ? '/my-bookings' : '/login');
          return;
        }
        if (active) setEmail(userData.user.email ?? '');

        const { data: assurance, error: assuranceError } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError) throw assuranceError;
        if (assurance.currentLevel === 'aal2' || assurance.nextLevel !== 'aal2') {
          router.replace(nextPath);
          return;
        }

        const { data, error: factorsError } = await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const verified = (data.totp ?? []).filter((factor) => factor.status === 'verified');
        if (!verified.length) {
          if (active) setError('Não foi encontrado um autenticador ativo para esta conta. Contacta o suporte para recuperar o acesso.');
          return;
        }
        if (active) setFactors(verified);
        const firstFactorId = verified[0].id;
        if (active) setFactorId(firstFactorId);
        const challenge = await supabase.auth.mfa.challenge({ factorId: firstFactorId });
        if (challenge.error) throw challenge.error;
        if (active) setChallengeId(challenge.data.id);
      } catch (cause) {
        console.error('[AUTH_MFA_CHALLENGE_INIT_ERROR]', cause);
        if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível iniciar a verificação.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [nextPath, router]);

  async function selectFactor(nextFactorId: string) {
    if (!clientRef.current) return;
    setBusy(true);
    setError('');
    setCode('');
    try {
      const challenge = await clientRef.current.auth.mfa.challenge({ factorId: nextFactorId });
      if (challenge.error) throw challenge.error;
      setFactorId(nextFactorId);
      setChallengeId(challenge.data.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível iniciar a verificação.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clientRef.current || !factorId || !challengeId || !/^\d{6}$/.test(code.trim())) {
      setError('Introduz o código de 6 dígitos da tua aplicação autenticadora.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await clientRef.current.auth.mfa.verify({
        factorId,
        challengeId,
        code: code.trim(),
      });
      if (result.error) throw result.error;
      const assurance = await clientRef.current.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data.currentLevel !== 'aal2') {
        throw new Error('A verificação adicional não foi concluída.');
      }
      if (nextPath === '/my-bookings') {
        const sessionResponse = await fetch('/api/customer-portal/session', {
          method: 'POST',
          cache: 'no-store',
        });
        const sessionData = await sessionResponse.json().catch(() => ({}));
        if (!sessionResponse.ok) {
          throw new Error(sessionData.error || 'Não foi possível iniciar a sessão do portal.');
        }
      }
      router.replace(nextPath);
      router.refresh();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Código inválido ou expirado.';
      setError(message);
      toast.error(message);
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await clientRef.current?.auth.signOut({ scope: 'local' });
      router.replace('/login');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="silentra-page-shell flex min-h-screen items-center justify-center px-4 py-12 text-foreground">
      <section className="glassmorphism w-full max-w-md rounded-[1.75rem] border border-white/10 bg-zinc-950/85 p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200">
          <ShieldCheck className="size-5" />
        </div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">Silentra · Segurança</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white">Confirma a tua identidade</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          A tua conta tem autenticação multifator ativa. Introduz o código atual da aplicação autenticadora para continuar.
        </p>
        {email ? <p className="mt-3 break-all text-xs text-zinc-500">{email}</p> : null}

        {loading ? (
          <div className="mt-7 flex items-center gap-3 text-sm text-zinc-400">
            <Spinner className="size-4" /> A preparar a verificação…
          </div>
        ) : (
          <>
            {factors.length > 1 ? (
              <div className="mt-6 space-y-2">
                <label className="text-xs text-zinc-400" htmlFor="mfa-factor">Método de verificação</label>
                <select
                  id="mfa-factor"
                  value={factorId}
                  onChange={(event) => void selectFactor(event.target.value)}
                  disabled={busy}
                  className="h-11 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100"
                >
                  {factors.map((factor) => (
                    <option key={factor.id} value={factor.id}>
                      {factor.friendly_name || 'Aplicação autenticadora'}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <form onSubmit={verify} className="mt-6 space-y-4">
              <label className="block space-y-2">
                <span className="text-xs text-zinc-400">Código de verificação</span>
                <Input
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  className="h-12 rounded-xl border-white/10 bg-white/[0.04] text-center text-lg tracking-[0.5em]"
                />
              </label>
              {error ? <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-xs leading-5 text-rose-200">{error}</p> : null}
              <Button type="submit" disabled={busy || code.length !== 6 || !challengeId} className="min-h-11 w-full rounded-xl">
                {busy ? <Spinner className="mr-2 size-4" /> : null}
                Verificar e continuar
              </Button>
              <Button type="button" variant="ghost" disabled={busy || !factorId} onClick={() => void selectFactor(factorId)} className="min-h-10 w-full rounded-xl text-zinc-400">
                <RefreshCw className="mr-2 size-4" /> Gerar novo desafio
              </Button>
            </form>
            <Button type="button" variant="ghost" onClick={() => void signOut()} disabled={busy} className="mt-2 min-h-10 w-full rounded-xl text-zinc-500">
              <LogOut className="mr-2 size-4" /> Terminar sessão
            </Button>
          </>
        )}
      </section>
    </main>
  );
}
