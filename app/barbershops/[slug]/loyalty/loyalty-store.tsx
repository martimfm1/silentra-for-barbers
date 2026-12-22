'use client';

import Image from 'next/image';
<<<<<<< HEAD
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
=======
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
>>>>>>> 23b837156f895534ca2ff6844c142ce3ae38f7ce
import QRCode from 'qrcode';
import {
  Copy,
  Gift,
  History,
  Loader2,
  Mail,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAccessibleDialog } from '@/hooks/useAccessibleDialog';

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  reward_type: string;
  reward_value: number | null;
};
type Member = { email: string; name: string | null; points_balance: number };
type LoyaltyTransaction = {
  id: string;
  points: number;
  type: string;
  description: string | null;
  created_at: string;
};
type Redemption = {
  id: string;
  reward_id: string;
  points_spent: number;
  status: string;
  expires_at: string;
  created_at: string;
  validated_at: string | null;
};
type Props = { slug: string; shopName: string };
type ActiveRedemption = {
  id: string;
  code: string;
  token: string;
  qrPayload: string;
  pointsCost: number;
  pointsBalance: number;
  expiresAt: string;
  qrDataUrl: string;
};

function formatRemaining(expiresAt: string): string {
  const seconds = Math.max(
    0,
    Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000),
  );
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function LoyaltyStore({ slug, shopName }: Props) {
  const router = useRouter();

  function redirectToMfa() {
    const nextPath = window.location.pathname + window.location.search;
    router.push('/auth/mfa?next=' + encodeURIComponent(nextPath));
  }

  const [authenticated, setAuthenticated] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedReward, setSelectedReward] = useState<Reward | null>(null);
  const [activeRedemption, setActiveRedemption] =
    useState<ActiveRedemption | null>(null);
  const [countdown, setCountdown] = useState('');

  const activeRedemptionDialogRef = useRef<HTMLDivElement | null>(null);
  const selectedRewardDialogRef = useRef<HTMLDivElement | null>(null);

  useAccessibleDialog({
    open: Boolean(activeRedemption),
    dialogRef: activeRedemptionDialogRef,
    onClose: () => setActiveRedemption(null),
  });
  useAccessibleDialog({
    open: Boolean(selectedReward),
    dialogRef: selectedRewardDialogRef,
    onClose: () => setSelectedReward(null),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/loyalty/me?slug=${encodeURIComponent(slug)}`,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === 'MFA_REQUIRED') {
        redirectToMfa();
        return;
      }
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível carregar a fidelização.',
        );
      setAuthenticated(Boolean(data.authenticated));
      setMember(data.member ?? null);
      setRewards(Array.isArray(data.rewards) ? data.rewards : []);
      setRedemptions(Array.isArray(data.redemptions) ? data.redemptions : []);
      setTransactions(
        Array.isArray(data.transactions) ? data.transactions : [],
      );
      if (data.email) setEmail(data.email);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar a fidelização.',
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!activeRedemption) return;
    const update = () => {
      const remaining = Math.max(
        0,
        new Date(activeRedemption.expiresAt).getTime() - Date.now(),
      );
      if (remaining <= 0) {
        setActiveRedemption(null);
        setCountdown('');
        void load();
        return;
      }
      setCountdown(formatRemaining(activeRedemption.expiresAt));
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [activeRedemption, load]);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Introduz um email válido.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/customer-portal/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível enviar o código.');

      setEmail(normalizedEmail);
      setStep('code');
      toast.success(
        'Se o pedido for elegível, vais receber um código por email. Verifica também a pasta de spam.',
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o código.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/customer-portal/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, clientPlatform: 'web' }),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Código inválido.');
      setCode('');

      if (data.mfaRequired) {
        redirectToMfa();
        return;
      }

      const joinResponse = await fetch('/api/loyalty/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const joinData = await joinResponse.json().catch(() => ({}));
      if (joinResponse.status === 403 && joinData.code === 'MFA_REQUIRED') {
        redirectToMfa();
        return;
      }
      if (!joinResponse.ok)
        throw new Error(
          joinData.error || 'Não foi possível ativar a adesão à fidelização.',
        );

      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Código inválido.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function joinProgram() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/loyalty/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === 'MFA_REQUIRED') {
        redirectToMfa();
        return;
      }
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível ativar a adesão à fidelização.',
        );
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ativar a adesão à fidelização.',
      );
    } finally {
      setBusy(false);
    }
  }

  const points = member?.points_balance ?? 0;
  const activePending = useMemo(
    () =>
      redemptions.find(
        (item) =>
          item.status === 'pending' &&
          new Date(item.expires_at).getTime() > Date.now(),
      ),
    [redemptions],
  );

  async function recoverRedemption(redemption: Redemption) {
    const remaining = new Date(redemption.expires_at).getTime() - Date.now();
    if (redemption.status !== 'pending' || remaining <= 0) {
      toast.error('Este voucher já expirou ou foi utilizado.');
      await load();
      return;
    }

    setRecoveringId(redemption.id);
    setError(null);
    try {
      const response = await fetch(
        `/api/loyalty/redemption/recover?slug=${encodeURIComponent(slug)}&redemptionId=${encodeURIComponent(redemption.id)}`,
        { cache: 'no-store', credentials: 'same-origin' },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === 'MFA_REQUIRED') {
        redirectToMfa();
        return;
      }
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível recuperar o voucher.');
      const recovered = data.redemption;
      const qrDataUrl = await QRCode.toDataURL(recovered.qrPayload, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      setActiveRedemption({ ...recovered, qrDataUrl });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível recuperar o voucher.';
      setError(message);
      toast.error(message);
    } finally {
      setRecoveringId(null);
    }
  }

  async function redeem() {
    if (!selectedReward || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/loyalty/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, rewardId: selectedReward.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === 'MFA_REQUIRED') {
        redirectToMfa();
        return;
      }
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível resgatar a recompensa.',
        );
      const redemption = data.redemption;
      const qrDataUrl = await QRCode.toDataURL(redemption.qrPayload, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      setActiveRedemption({ ...redemption, qrDataUrl });
      setSelectedReward(null);
      await load();
      if (data.emailSent)
        toast.success(
          'Resgate criado. Enviámos o QR e o código para o teu email.',
        );
      else
        toast.warning(
          'Resgate criado, mas não foi possível enviar o email. Usa o QR/código apresentado nesta página.',
        );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível resgatar a recompensa.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!activeRedemption) return;
    await navigator.clipboard.writeText(activeRedemption.code);
    toast.success('Código copiado.');
  }

  if (loading)
    return (
      <div className="grid min-h-64 place-items-center rounded-3xl border border-white/10 bg-white/[0.025]">
        <Loader2 className="size-5 animate-spin text-emerald-300" />
      </div>
    );
  if (error && !member && authenticated)
    return (
      <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.04] p-5 text-sm text-red-200">
        {error}
      </div>
    );

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-zinc-900/70 p-6 shadow-2xl sm:p-8">
        <div className="flex size-11 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
          <Star className="size-5" />
        </div>
        {step === 'email' ? (
          <form onSubmit={requestCode} className="mt-6 space-y-4">
            <div>
              <h2 className="text-xl font-semibold">Entrar na fidelização</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-500">
                Usa o email que costumas dar à {shopName}. Não precisas de
                password.
              </p>
            </div>
            <label className="block">
              <span className="sr-only">Email</span>
              <div className="flex items-center rounded-xl border border-white/10 bg-black/20 px-3">
                <Mail className="size-4 text-zinc-500" />
                <input
                  required
                  autoComplete="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nome@email.com"
                  className="h-12 min-w-0 flex-1 bg-transparent px-3 text-sm text-white outline-none placeholder:text-zinc-600"
                />
              </div>
            </label>
            {error ? (
              <p role="alert" className="text-xs text-red-300">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-semibold text-zinc-950 disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? 'A enviar…' : 'Enviar código'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="mt-6 space-y-4">
            <div>
              <h2 className="text-xl font-semibold">Confirma o teu email</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-500">
                Enviámos um código de 6 dígitos para {email}.
              </p>
            </div>
            <input
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-white/10 bg-black/20 text-center text-2xl tracking-[0.35em] text-white outline-none"
            />
            {error ? (
              <p role="alert" className="text-xs text-red-300">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-semibold text-zinc-950 disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? 'A confirmar…' : 'Entrar na fidelização'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setCode('');
                setError(null);
              }}
              className="w-full text-xs text-zinc-500"
            >
              Usar outro email
            </button>
          </form>
        )}
      </div>
    );
  }

  if (authenticated && !member) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-zinc-900/70 p-6 shadow-2xl sm:p-8">
        <div className="flex size-11 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
          <Star className="size-5" />
        </div>
        <h2 className="mt-5 text-xl font-semibold">
          Adere ao programa de fidelização
        </h2>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          A tua identidade está confirmada. Ativa a adesão para consultar os
          pontos e começar a acumular recompensas na {shopName}.
        </p>
        {error ? (
          <p role="alert" className="mt-4 text-xs text-red-300">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void joinProgram()}
          disabled={busy}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          {busy ? 'A ativar…' : 'Ativar adesão'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/[0.10] to-white/[0.02] p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
          {shopName}
        </p>
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-zinc-400">Saldo atual</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight text-white">
              {points}{' '}
              <span className="text-base font-medium text-emerald-300">
                pontos
              </span>
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-zinc-400">
            <Sparkles className="size-3.5 text-emerald-300" /> Programa ativo
          </div>
        </div>
      </section>

      {(() => {
        const nextReward = rewards.find(
          (reward) => reward.points_cost > points,
        );
        const readyRewards = rewards.filter(
          (reward) => reward.points_cost <= points,
        ).length;
        const progress = nextReward
          ? Math.min(100, Math.floor((points / nextReward.points_cost) * 100))
          : rewards.length > 0
            ? 100
            : 0;
        return (
          <section
            className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5"
            aria-labelledby="loyalty-progress-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                  O teu progresso
                </p>
                <h2
                  id="loyalty-progress-title"
                  className="mt-1 text-base font-semibold text-white"
                >
                  {nextReward
                    ? `Faltam ${Math.max(0, nextReward.points_cost - points)} pontos para ${nextReward.name}`
                    : rewards.length > 0
                      ? 'Já desbloqueaste todas as recompensas disponíveis'
                      : 'A barbearia está a preparar as recompensas'}
                </h2>
              </div>
              <span className="shrink-0 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-semibold text-zinc-300">
                {readyRewards} / {rewards.length}
              </span>
            </div>
            <div
              className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-label="Progresso para a próxima recompensa"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-[width] motion-reduce:transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-5 text-zinc-500">
              {nextReward
                ? `A próxima recompensa é ${nextReward.name}, por ${nextReward.points_cost} pontos.`
                : rewards.length > 0
                  ? 'Podes escolher qualquer uma das recompensas apresentadas.'
                  : 'Assim que existirem recompensas, aparecem aqui automaticamente.'}
            </p>
          </section>
        );
      })()}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-400/20 bg-red-400/[0.04] p-4 text-sm text-red-200"
        >
          {error}
        </div>
      ) : null}
      {activePending && !activeRedemption ? (
        <section className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.05] p-4 text-sm text-amber-100">
          Já tens uma recompensa reservada. Clica no resgate abaixo para voltar
          a ver o QR e o código enquanto continuam válidos.
        </section>
      ) : null}

      <section>
        <div className="mb-3">
          <h2 className="text-xl font-semibold">Recompensas</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Escolhe uma recompensa que consigas desbloquear agora.
          </p>
        </div>
        {rewards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-500">
            Ainda não existem recompensas configuradas.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {rewards.map((reward) => {
              const canRedeem =
                points >= reward.points_cost &&
                !activePending &&
                !activeRedemption;
              return (
                <article
                  key={reward.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 shadow-lg"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-400/10 text-emerald-200">
                      <Gift className="size-5" />
                    </div>
                    <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                      {reward.points_cost} pts
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold text-white">
                    {reward.name}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-zinc-500">
                    {reward.description || 'Recompensa de fidelização.'}
                  </p>
                  <button
                    aria-label={
                      canRedeem
                        ? 'Resgatar recompensa'
                        : 'Recompensa indisponível'
                    }
                    type="button"
                    disabled={!canRedeem}
                    onClick={() => setSelectedReward(reward)}
                    className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-600"
                  >
                    {points >= reward.points_cost
                      ? 'Resgatar recompensa'
                      : `Faltam ${reward.points_cost - points} pontos`}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {redemptions.length > 0 ? (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Os teus resgates</h2>
          <div className="space-y-2">
            {redemptions.map((item) => {
              const active =
                item.status === 'pending' &&
                new Date(item.expires_at).getTime() > Date.now();
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!active || recoveringId === item.id}
                  onClick={() => void recoverRedemption(item)}
                  aria-label={
                    active
                      ? 'Voltar a ver o QR e o código desta recompensa'
                      : 'Resgate já utilizado ou expirado'
                  }
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-left transition hover:bg-white/[0.04] disabled:cursor-default disabled:opacity-70"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-200">
                      {rewards.find((reward) => reward.id === item.reward_id)
                        ?.name ?? 'Recompensa'}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {item.points_spent} pontos ·{' '}
                      {item.status === 'fulfilled'
                        ? 'Utilizada'
                        : item.status === 'pending'
                          ? `Por utilizar · ${formatRemaining(item.expires_at)}`
                          : 'Expirada'}
                    </p>
                    {active ? (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                        <RotateCcw className="size-3.5" /> Clique para voltar a
                        ver o voucher
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-xs text-zinc-600">
                    {recoveringId === item.id
                      ? 'A carregar…'
                      : new Date(item.created_at).toLocaleDateString('pt-PT')}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section
        className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5"
        aria-labelledby="loyalty-activity-title"
      >
        <div className="flex items-center gap-2">
          <History className="size-4 text-emerald-300" aria-hidden="true" />
          <div>
            <h2
              id="loyalty-activity-title"
              className="font-semibold text-white"
            >
              Movimentos de pontos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Vê quando ganhaste ou utilizaste pontos.
            </p>
          </div>
        </div>
        {transactions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-zinc-500">
            Ainda não existem movimentos. Quando concluíres uma marcação
            elegível, os pontos aparecem aqui.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-white/[.06]">
            {transactions.map((transaction) => {
              const positive = transaction.points > 0;
              const labels: Record<string, string> = {
                booking: 'Marcação concluída',
                welcome: 'Pontos de boas-vindas',
                referral: 'Bónus de recomendação',
                adjustment: 'Ajuste de pontos',
                redemption: 'Recompensa resgatada',
                refund: 'Devolução de pontos',
                product: 'Compra de produto',
              };
              return (
                <li
                  key={transaction.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-200">
                      {labels[transaction.type] ??
                        transaction.description ??
                        'Movimento de pontos'}
                    </p>
                    {transaction.description && labels[transaction.type] ? (
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {transaction.description}
                      </p>
                    ) : null}
                    <time
                      className="mt-1 block text-[11px] text-zinc-600"
                      dateTime={transaction.created_at}
                    >
                      {new Date(transaction.created_at).toLocaleString(
                        'pt-PT',
                        { dateStyle: 'medium', timeStyle: 'short' },
                      )}
                    </time>
                  </div>
                  <span
                    className={
                      positive
                        ? 'shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-300'
                        : 'shrink-0 rounded-full bg-rose-400/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-rose-200'
                    }
                  >
                    {positive ? '+' : ''}
                    {transaction.points} pts
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {activeRedemption ? (
        <div
          ref={activeRedemptionDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loyalty-active-voucher-title"
        >
          <div className="mx-auto flex min-h-full w-full max-w-md items-center justify-center py-4">
            <div className="w-full rounded-3xl border border-emerald-400/20 bg-zinc-950 p-5 shadow-2xl sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
                    Voucher ativo
                  </p>
                  <h3
                    id="loyalty-active-voucher-title"
                    className="mt-2 text-xl font-semibold"
                  >
                    Apresenta isto na barbearia
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRedemption(null)}
                  className="flex size-10 items-center justify-center rounded-full bg-white/5 text-zinc-400"
                  aria-label="Fechar"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-5 rounded-2xl border border-amber-400/15 bg-amber-400/[0.05] p-4 text-center">
                <p className="text-xs text-amber-200">Válido durante 1 hora</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {countdown}
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Depois deste tempo o QR e o código deixam de funcionar.
                </p>
              </div>
              <div className="mt-5 flex justify-center rounded-2xl bg-white p-4">
                <Image
                  src={activeRedemption.qrDataUrl}
                  alt="QR Code do voucher"
                  width={280}
                  height={280}
                  unoptimized
                  className="h-auto w-full max-w-[280px]"
                />
              </div>
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-center">
                <p className="text-xs uppercase tracking-[0.18em] text-zinc-500">
                  Código manual
                </p>
                <p className="mt-2 text-2xl font-black tracking-[0.25em] text-white">
                  {activeRedemption.code}
                </p>
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs text-zinc-300"
                >
                  <Copy className="size-3.5" />
                  Copiar código
                </button>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
                <Mail className="size-3.5 shrink-0" />
                Enviámos também o QR e o código para o teu email.
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {selectedReward ? (
        <div
          ref={selectedRewardDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-end bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loyalty-reward-confirmation-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-900 p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
                  Confirmar resgate
                </p>
                <h3
                  id="loyalty-reward-confirmation-title"
                  className="mt-2 text-xl font-semibold"
                >
                  {selectedReward.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReward(null)}
                className="flex size-10 items-center justify-center rounded-full bg-white/5 text-zinc-400"
                aria-label="Fechar"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-500">Custo</span>
                <strong>{selectedReward.points_cost} pontos</strong>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-zinc-500">Saldo depois</span>
                <strong>{points - selectedReward.points_cost} pontos</strong>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-zinc-400">
              Ao confirmar, os pontos são debitados imediatamente. O QR e o
              código são enviados para o teu email e ficam válidos durante{' '}
              <strong className="text-zinc-200">1 hora</strong>.
            </p>
            <button
              type="button"
              onClick={() => void redeem()}
              disabled={busy}
              className="mt-5 h-12 w-full rounded-xl bg-emerald-400 text-sm font-semibold text-zinc-950 disabled:opacity-50"
            >
              {busy ? 'A criar recompensa…' : 'Confirmar resgate'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
