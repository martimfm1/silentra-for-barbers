'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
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
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError || !userData.user) {
          router.replace(
            nextPath === '/my-bookings' ? '/my-bookings' : '/login',
          );
          return;
        }
        if (active) setEmail(userData.user.email ?? '');
        const { data: assurance, error: assuranceError } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError) throw assuranceError;
        if (
          assurance.currentLevel === 'aal2' ||
          assurance.nextLevel !== 'aal2'
        ) {
          router.replace(nextPath);
          return;
        }
        const { data, error: factorsError } =
          await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const verified = (data.totp ?? []).filter(
          (factor) => factor.status === 'verified',
        );
        if (!verified.length) {
          if (active)
            setError(
              'Não foi encontrado um autenticador ativo para esta conta. Contacta o suporte para recuperar o acesso.',
            );
          return;
        }
        if (active) setFactors(verified);
        const firstFactorId = verified[0].id;
        if (active) setFactorId(firstFactorId);
        const challenge = await supabase.auth.mfa.challenge({
          factorId: firstFactorId,
        });
        if (challenge.error) throw challenge.error;
        if (active) setChallengeId(challenge.data.id);
      } catch (cause) {
        console.error('[AUTH_MFA_CHALLENGE_INIT_ERROR]', cause);
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível iniciar a verificação.',
          );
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
      const challenge = await clientRef.current.auth.mfa.challenge({
        factorId: nextFactorId,
      });
      if (challenge.error) throw challenge.error;
      setFactorId(nextFactorId);
      setChallengeId(challenge.data.id);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível iniciar a verificação.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !clientRef.current ||
      !factorId ||
      !challengeId ||
      !/^\d{6}$/.test(code.trim())
    ) {
      setError(
        'Introduz o código de 6 dígitos da tua aplicação autenticadora.',
      );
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
      const assurance =
        await clientRef.current.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data.currentLevel !== 'aal2')
        throw new Error('A verificação adicional não foi concluída.');
      if (nextPath === '/my-bookings') {
        const sessionResponse = await fetch('/api/customer-portal/session', {
          method: 'POST',
          cache: 'no-store',
        });
        const sessionData = await sessionResponse.json().catch(() => ({}));
        if (!sessionResponse.ok)
          throw new Error(
            sessionData.error || 'Não foi possível iniciar a sessão do portal.',
          );
      }
      router.replace(nextPath);
      router.refresh();
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'Código inválido ou expirado.';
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
    <main className="silentra-page-shell relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(52,211,153,0.12),transparent_55%)]"
      />
      <section className="glassmorphism relative w-full max-w-[460px] overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-950/90 shadow-[0_30px_100px_rgba(0,0,0,0.45)]">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-400/20 via-emerald-300 to-cyan-300/20" />
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex size-14 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.09] text-emerald-200 shadow-lg shadow-emerald-950/30">
            <ShieldCheck className="size-6" />
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200">
            Silentra · Segurança
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-[1.75rem]">
            Confirma a tua identidade
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-400">
            A autenticação de dois fatores está ativa. Abre a tua aplicação
            autenticadora e introduz o código para continuares.
          </p>
          {email ? (
            <p className="mt-4 inline-flex max-w-full items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300">
              <span className="mr-2 size-1.5 rounded-full bg-emerald-300" />{' '}
              <span className="truncate">{email}</span>
            </p>
          ) : null}
          {loading ? (
            <div className="mt-8 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-zinc-400">
              <Spinner className="size-4" /> A preparar a verificação…
            </div>
          ) : (
            <>
              {factors.length > 1 ? (
                <div className="mt-7 space-y-2">
                  <label
                    className="text-xs font-medium text-zinc-300"
                    htmlFor="mfa-factor"
                  >
                    Escolhe a aplicação
                  </label>
                  <select
                    id="mfa-factor"
                    value={factorId}
                    onChange={(event) => void selectFactor(event.target.value)}
                    disabled={busy}
                    className="h-12 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-zinc-100 outline-none transition focus:border-emerald-300/50 focus:ring-2 focus:ring-emerald-300/15"
                  >
                    {factors.map((factor) => (
                      <option key={factor.id} value={factor.id}>
                        {factor.friendly_name || 'Aplicação autenticadora'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <form onSubmit={verify} className="mt-7 space-y-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:p-5">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200">
                      <KeyRound className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-zinc-100">
                        Código de verificação
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        O código muda automaticamente a cada 30 segundos.
                      </p>
                    </div>
                  </div>
                  <Input
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    placeholder="000000"
                    aria-label="Código de verificação de 6 dígitos"
                    className="h-16 rounded-xl border-white/10 bg-black/20 text-center text-2xl font-semibold tracking-[0.65em] tabular-nums placeholder:tracking-[0.65em]"
                  />
                  {error ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-3 text-xs leading-5 text-rose-200"
                    >
                      {error}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="submit"
                  disabled={busy || code.length !== 6 || !challengeId}
                  className="min-h-12 w-full rounded-xl text-sm font-semibold"
                >
                  {busy ? <Spinner className="mr-2 size-4" /> : null} Verificar
                  e continuar <ArrowRight className="ml-2 size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || !factorId}
                  onClick={() => void selectFactor(factorId)}
                  className="min-h-10 w-full rounded-xl text-xs text-zinc-400"
                >
                  <RefreshCw className="mr-2 size-4" /> O código expirou? Tentar
                  novamente
                </Button>
              </form>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void signOut()}
                disabled={busy}
                className="mt-3 min-h-10 w-full rounded-xl text-xs text-zinc-500"
              >
                <LogOut className="mr-2 size-4" /> Terminar sessão
              </Button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
