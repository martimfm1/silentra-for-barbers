'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import QRCode from 'qrcode';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAccessibleDialog } from '@/hooks/useAccessibleDialog';
import { AccountNotice, accountSelect } from '@/components/auth/account-shell';
import {
  LightPanel,
  RuledSection,
  publicDark,
  publicLink,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';
import { OTPInput } from '@/components/ui/otp-input';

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
      <div className="flex min-h-64 items-center gap-3 border-t border-[var(--border-subtle)] text-base text-[var(--text-secondary)]">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />A carregar
        os teus pontos…
      </div>
    );
  if (error && !member && authenticated)
    return <AccountNotice tone="error">{error}</AccountNotice>;

  if (!authenticated) {
    return (
      <div className="max-w-xl border-t border-[var(--border-subtle)] pt-8">
        {step === 'email' ? (
          <form onSubmit={requestCode} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                Entrar na fidelização
              </h2>
              <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
                Usa o email que costumas dar à {shopName}. Não precisas de
                palavra-passe.
              </p>
            </div>
            <label className="block">
              <span className="text-base font-medium">Email</span>
              <input
                required
                autoComplete="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={`${accountSelect} mt-2`}
              />
            </label>
            {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}
            <button
              type="submit"
              disabled={busy}
              className={`${publicPrimary} w-full gap-2 disabled:opacity-60`}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? 'A enviar…' : 'Enviar código'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="space-y-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                Confirma o teu email
              </h2>
              <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
                Enviámos um código de 6 dígitos para {email}.
              </p>
            </div>
            <OTPInput
              value={code}
              onChange={setCode}
              autoFocus
              ariaLabel="Código de verificação de seis dígitos"
            />
            {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className={`${publicPrimary} w-full gap-2 disabled:bg-[#292929] disabled:text-[#A3A3A3]`}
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
              className={`${publicLink} min-h-11`}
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
      <div className="max-w-xl border-t border-[var(--border-subtle)] pt-8">
        <h2 className="text-2xl font-semibold tracking-[-0.04em]">
          Adere ao programa de fidelização
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--text-secondary)]">
          A tua identidade está confirmada. Ativa a adesão para consultar os
          pontos e começar a acumular recompensas na {shopName}.
        </p>
        {error ? (
          <div className="mt-6">
            <AccountNotice tone="error">{error}</AccountNotice>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => void joinProgram()}
          disabled={busy}
          className={`${publicPrimary} mt-6 gap-2 disabled:opacity-60`}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          {busy ? 'A ativar…' : 'Ativar adesão'}
        </button>
      </div>
    );
  }

  const nextReward = rewards.find((reward) => reward.points_cost > points);
  const progress = nextReward
    ? Math.min(100, Math.floor((points / nextReward.points_cost) * 100))
    : rewards.length > 0
      ? 100
      : 0;

  return (
    <div>
      <LightPanel>
        <div className="grid gap-10 lg:grid-cols-2 lg:items-end lg:gap-16">
          <div>
            <p className="text-lg text-[#5C5C5C]">Saldo atual</p>
            <p className="mt-3 text-[clamp(5rem,16vw,10rem)] font-semibold leading-[0.85] tabular-nums tracking-[-0.07em]">
              {points}
            </p>
            <p className="mt-4 text-lg font-semibold">pontos</p>
          </div>
          <section aria-labelledby="loyalty-progress-title">
            <h2
              id="loyalty-progress-title"
              className="text-2xl font-semibold leading-tight tracking-[-0.04em]"
            >
              {nextReward
                ? `Faltam ${Math.max(0, nextReward.points_cost - points)} pontos para ${nextReward.name}`
                : rewards.length > 0
                  ? 'Já desbloqueaste todas as recompensas disponíveis'
                  : 'A barbearia está a preparar as recompensas'}
            </h2>
            <div
              className="mt-5 h-2 overflow-hidden rounded-full bg-[#DCDCDC]"
              role="progressbar"
              aria-label="Progresso para a próxima recompensa"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-[#101010] transition-[width] motion-reduce:transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-3 text-base leading-relaxed text-[#5C5C5C]">
              {nextReward
                ? `A próxima recompensa custa ${nextReward.points_cost} pontos.`
                : rewards.length > 0
                  ? 'Podes escolher qualquer uma das recompensas apresentadas.'
                  : 'Assim que existirem recompensas, aparecem aqui automaticamente.'}
            </p>
          </section>
        </div>
      </LightPanel>

      {error ? (
        <div className="mt-6">
          <AccountNotice tone="error">{error}</AccountNotice>
        </div>
      ) : null}
      {activePending && !activeRedemption ? (
        <p className="mt-6 border-l-2 border-[var(--border-strong)] pl-5 text-base leading-relaxed">
          Já tens uma recompensa reservada. Abre-a em baixo, em «Os teus
          resgates», para voltares a ver o QR e o código enquanto são válidos.
        </p>
      ) : null}

      <div className="mt-12 sm:mt-16">
        <RuledSection
          title="Recompensas"
          intro="Escolhe uma recompensa que consigas desbloquear agora."
          className="border-t-0 !pt-0"
        >
          {rewards.length === 0 ? (
            <p className="text-base text-[var(--text-secondary)]">
              Ainda não existem recompensas configuradas.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {rewards.map((reward) => {
                const canRedeem =
                  points >= reward.points_cost &&
                  !activePending &&
                  !activeRedemption;
                return (
                  <li
                    key={reward.id}
                    className="grid gap-4 py-6 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8"
                  >
                    <div className="min-w-0">
                      <h3 className="text-xl font-semibold tracking-[-0.03em]">
                        {reward.name}
                      </h3>
                      <p className="mt-1 text-base leading-relaxed text-[var(--text-secondary)]">
                        {reward.points_cost} pontos.{' '}
                        {reward.description || 'Recompensa de fidelização.'}
                      </p>
                    </div>
                    <button
                      aria-label={
                        canRedeem
                          ? `Resgatar recompensa: ${reward.name}`
                          : `Recompensa indisponível: ${reward.name}`
                      }
                      type="button"
                      disabled={!canRedeem}
                      onClick={() => setSelectedReward(reward)}
                      className={`${publicPrimary} disabled:cursor-not-allowed disabled:bg-transparent disabled:px-0 disabled:font-medium disabled:text-[var(--text-secondary)]`}
                    >
                      {points >= reward.points_cost
                        ? 'Resgatar'
                        : `Faltam ${reward.points_cost - points} pontos`}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </RuledSection>

        {redemptions.length > 0 ? (
          <RuledSection title="Os teus resgates">
            <ul className="-mt-6 divide-y divide-[var(--border-subtle)]">
              {redemptions.map((item) => {
                const active =
                  item.status === 'pending' &&
                  new Date(item.expires_at).getTime() > Date.now();
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-6"
                  >
                    <div className="min-w-0">
                      <p className="text-lg font-semibold tracking-[-0.02em]">
                        {rewards.find((reward) => reward.id === item.reward_id)
                          ?.name ?? 'Recompensa'}
                      </p>
                      <p className="mt-1 text-base text-[var(--text-secondary)]">
                        {item.points_spent} pontos,{' '}
                        {new Date(item.created_at).toLocaleDateString('pt-PT')}.{' '}
                        {item.status === 'fulfilled'
                          ? 'Utilizada'
                          : active
                            ? `Por utilizar, expira em ${formatRemaining(item.expires_at)}`
                            : 'Expirada'}
                      </p>
                    </div>
                    {active ? (
                      <button
                        type="button"
                        disabled={recoveringId === item.id}
                        onClick={() => void recoverRedemption(item)}
                        aria-label="Voltar a ver o QR e o código desta recompensa"
                        className={`${publicOutline} disabled:opacity-60`}
                      >
                        {recoveringId === item.id
                          ? 'A carregar…'
                          : 'Ver voucher'}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </RuledSection>
        ) : null}

        <RuledSection
          title="Movimentos de pontos"
          intro="Vê quando ganhaste ou utilizaste pontos."
        >
          {transactions.length === 0 ? (
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              Ainda não existem movimentos. Quando concluíres uma marcação
              elegível, os pontos aparecem aqui.
            </p>
          ) : (
            <ul className="-mt-5 divide-y divide-[var(--border-subtle)]">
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
                    className="flex items-baseline justify-between gap-6 py-5"
                  >
                    <div className="min-w-0">
                      <p className="text-lg font-medium tracking-[-0.02em]">
                        {labels[transaction.type] ??
                          transaction.description ??
                          'Movimento de pontos'}
                      </p>
                      {transaction.description && labels[transaction.type] ? (
                        <p className="mt-0.5 text-base text-[var(--text-secondary)]">
                          {transaction.description}
                        </p>
                      ) : null}
                      <time
                        className="mt-0.5 block text-base text-[var(--text-secondary)]"
                        dateTime={transaction.created_at}
                      >
                        {new Date(transaction.created_at).toLocaleString(
                          'pt-PT',
                          { dateStyle: 'medium', timeStyle: 'short' },
                        )}
                      </time>
                    </div>
                    <span
                      className={`shrink-0 text-2xl font-semibold tabular-nums tracking-[-0.04em] ${positive ? 'text-[var(--color-primary)]' : 'text-[var(--text-secondary)]'}`}
                    >
                      {positive ? '+' : ''}
                      {transaction.points}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </RuledSection>
      </div>

      {activeRedemption ? (
        <div
          ref={activeRedemptionDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loyalty-active-voucher-title"
        >
          <div className="mx-auto flex min-h-full w-full max-w-md items-center justify-center py-4">
            <div className="w-full rounded-3xl bg-[#F5F5F5] p-6 text-[#101010] sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="loyalty-active-voucher-title"
                  className="text-2xl font-semibold leading-tight tracking-[-0.04em]"
                >
                  Apresenta isto na barbearia
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveRedemption(null)}
                  className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-[#5C5C5C] outline-none hover:text-[#101010] focus-visible:ring-2 focus-visible:ring-[#101010]"
                  aria-label="Fechar"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-6 flex justify-center">
                <Image
                  src={activeRedemption.qrDataUrl}
                  alt="QR Code do voucher"
                  width={280}
                  height={280}
                  unoptimized
                  className="h-auto w-full max-w-[280px] rounded-xl bg-white p-3"
                />
              </div>
              <dl className="mt-6 divide-y divide-[#D4D4D4] border-y border-[#D4D4D4]">
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <dt className="text-base text-[#5C5C5C]">Código</dt>
                  <dd className="text-2xl font-semibold">
                    {activeRedemption.code}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-4">
                  <dt className="text-base text-[#5C5C5C]">Expira em</dt>
                  <dd className="text-2xl font-semibold tabular-nums">
                    {countdown}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => void copyCode()}
                className={`${publicDark} mt-6 w-full`}
              >
                Copiar código
              </button>
              <p className="mt-4 text-sm leading-relaxed text-[#5C5C5C]">
                É válido durante 1 hora. Depois disso o QR e o código deixam de
                funcionar. Enviámos também os dois para o teu email.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {selectedReward ? (
        <div
          ref={selectedRewardDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-end bg-black/70 p-3 sm:items-center sm:justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loyalty-reward-confirmation-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#191919] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <h3
                id="loyalty-reward-confirmation-title"
                className="text-2xl font-semibold leading-tight tracking-[-0.04em]"
              >
                {selectedReward.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedReward(null)}
                className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] outline-none hover:text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                aria-label="Fechar"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-5 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] text-base">
              <div className="flex items-baseline justify-between py-4">
                <dt className="text-[var(--text-secondary)]">Custo</dt>
                <dd className="font-semibold">
                  {selectedReward.points_cost} pontos
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-4">
                <dt className="text-[var(--text-secondary)]">Saldo depois</dt>
                <dd className="font-semibold">
                  {points - selectedReward.points_cost} pontos
                </dd>
              </div>
            </dl>
            <p className="mt-5 text-base leading-relaxed text-[var(--text-secondary)]">
              Ao confirmar, os pontos são debitados imediatamente. O QR e o
              código são enviados para o teu email e ficam válidos durante 1
              hora.
            </p>
            <button
              type="button"
              onClick={() => void redeem()}
              disabled={busy}
              className={`${publicPrimary} mt-6 w-full disabled:opacity-60`}
            >
              {busy ? 'A criar recompensa…' : 'Confirmar resgate'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
