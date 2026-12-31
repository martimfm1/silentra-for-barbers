'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { publicLink } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { OTPInput } from '@/components/ui/otp-input';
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
    <AccountShell
      navbar={false}
      title="Confirma que és tu"
      intro={
        <>
          <p>
            A verificação em dois passos está ativa. Abre a tua aplicação
            autenticadora e escreve o código de 6 dígitos.
          </p>
          {email ? (
            <p className="mt-4 break-words text-base text-[var(--text-primary)]">
              {email}
            </p>
          ) : null}
        </>
      }
    >
      {loading ? (
        <p
          role="status"
          className="flex items-center gap-3 border-t border-[var(--border-subtle)] pt-8 text-base text-[var(--text-secondary)]"
        >
          <Spinner className="size-4" /> A preparar a verificação
        </p>
      ) : (
        <>
          <form onSubmit={verify} className="grid gap-6" aria-busy={busy}>
            {factors.length > 1 ? (
              <div>
                <label
                  className="flex min-h-11 items-center text-base font-medium"
                  htmlFor="mfa-factor"
                >
                  Aplicação
                </label>
                <select
                  id="mfa-factor"
                  value={factorId}
                  onChange={(event) => void selectFactor(event.target.value)}
                  disabled={busy}
                  className="h-14 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-base text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  {factors.map((factor) => (
                    <option key={factor.id} value={factor.id}>
                      {factor.friendly_name || 'Aplicação autenticadora'}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <p className="flex min-h-11 items-center text-base font-medium">
                Código de verificação
              </p>
              <OTPInput
                value={code}
                onChange={setCode}
                autoFocus
                disabled={busy}
                invalid={Boolean(error)}
                describedBy="mfa-hint"
                ariaLabel="Código de verificação de 6 dígitos"
              />
              <p
                id="mfa-hint"
                className="mt-3 text-sm text-[var(--text-secondary)]"
              >
                O código muda a cada 30 segundos.
              </p>
            </div>
            {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}
            <Button
              type="submit"
              disabled={busy || code.length !== 6 || !challengeId}
              className={accountSubmit}
            >
              {busy ? (
                <Spinner className="size-4" aria-hidden="true" />
              ) : null}
              Verificar e continuar
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap gap-x-6">
            <button
              type="button"
              disabled={busy || !factorId}
              onClick={() => void selectFactor(factorId)}
              className={'min-h-11 disabled:opacity-50 ' + publicLink}
            >
              O código expirou? Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              disabled={busy}
              className={'min-h-11 disabled:opacity-50 ' + publicLink}
            >
              Terminar sessão
            </button>
          </div>
        </>
      )}
    </AccountShell>
  );
}
