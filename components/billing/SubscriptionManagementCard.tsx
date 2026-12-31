'use client';

import Link from 'next/link';

import { useState } from 'react';
import {
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSubscription } from '@/hooks/useSubscription';
import { PLAN_NAMES } from '@/lib/billing/plan-features';

export function SubscriptionManagementCard() {
  const {
    subscription,
    cancellation,
    plan,
    planSource,
    isAdministrativePlan,
    isTrial,
    loading,
  } = useSubscription();
  const [openingPortal, setOpeningPortal] = useState(false);
  const hasStripeSubscription = Boolean(subscription?.stripe_subscription_id);
  const isCanceled = subscription?.status === 'canceled';
  const displayedPlan = cancellation?.previousPlan ?? plan;
  const shouldUpgrade = cancellation?.previousPlan === 'pro';

  const openPortal = async () => {
    try {
      setOpeningPortal(true);
      const response = await fetch('/api/stripe/customer-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.url !== 'string')
        throw new Error(
          body.error || 'Não foi possível abrir a gestão de faturação.',
        );
      window.location.assign(body.url);
    } catch (error) {
      setOpeningPortal(false);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível abrir a gestão de faturação.',
      );
    }
  };

  const formatDate = (value?: string | null) =>
    value
      ? new Date(value).toLocaleDateString('pt-PT', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      : '—';

  const formatCancellationDate = (value?: string | null) =>
    value
      ? new Date(value).toLocaleDateString('pt-PT', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      : '—';

  const source = isAdministrativePlan
    ? 'Administração Silentra'
    : planSource === 'stripe'
      ? 'Stripe'
      : planSource === 'subscription_override'
        ? 'Override da subscrição'
        : 'Plano gratuito';

  return (
    <section className="silentra-panel relative">
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
              <ShieldCheck className="size-3.5" /> Plano{' '}
              {PLAN_NAMES[displayedPlan]}
            </span>
            {isCanceled && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-200">
                Subscrição cancelada
              </span>
            )}
            {isAdministrativePlan && !isCanceled && (
              <span className="inline-flex items-center gap-1 text-xs text-zinc-200">
                <Sparkles className="size-3.5" /> Gerido pela Silentra
              </span>
            )}
            {isTrial && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-200">
                <Zap className="size-3.5" /> Trial ativo
              </span>
            )}
          </div>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white">
            {isCanceled ? 'Subscrição cancelada' : 'Gestão da subscrição'}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            {isCanceled
              ? `Esta subscrição foi cancelada em ${formatCancellationDate(cancellation?.canceledAt)}${cancellation?.canceledByEmail ? ` por ${cancellation.canceledByEmail}` : ''}.`
              : isAdministrativePlan
                ? 'Este plano é atribuído pela administração da Silentra e aplica-se a todos os membros da barbearia.'
                : hasStripeSubscription
                  ? 'Cartões, faturas, alterações de plano e cancelamento são geridos no Customer Portal seguro da Stripe.'
                  : 'Estás no plano gratuito. Escolhe um plano quando precisares de funcionalidades adicionais.'}
          </p>
        </div>

        {isCanceled ? (
          <Link
            href="/plans"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-[#101010] transition hover:bg-primary/85"
          >
            {shouldUpgrade
              ? 'Melhorar para Enterprise'
              : `Voltar a subscrever ${PLAN_NAMES[displayedPlan]}`}
          </Link>
        ) : hasStripeSubscription && !isAdministrativePlan ? (
          <button
            type="button"
            onClick={() => void openPortal()}
            disabled={loading || openingPortal}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-wait disabled:opacity-60"
          >
            {openingPortal ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ExternalLink className="size-4" />
            )}
            {openingPortal ? 'A abrir…' : 'Gerir faturação'}
          </button>
        ) : (
          <Link
            href="/plans"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-[#101010] transition hover:bg-primary/85"
          >
            Ver planos
          </Link>
        )}
      </div>

      <div className="relative mt-7 grid gap-3 sm:grid-cols-3">
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">Origem</p>
          <p className="mt-2 text-sm font-medium text-zinc-100">{source}</p>
        </div>
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">Estado</p>
          <p className="mt-2 text-sm font-medium text-zinc-100">
            {isAdministrativePlan && !isCanceled
              ? 'Atribuído'
              : isCanceled
                ? 'Cancelada'
                : subscription?.cancel_at_period_end
                  ? 'Cancelamento agendado'
                  : subscription?.status === 'trialing'
                    ? 'Em trial'
                    : hasStripeSubscription
                      ? 'Ativo'
                      : 'Gratuito'}
          </p>
        </div>
        <div className="silentra-panel">
          <p className="text-xs text-zinc-500">
            {isCanceled ? 'Cancelada em' : 'Próxima renovação'}
          </p>
          <p className="mt-2 text-sm font-medium text-zinc-100">
            {isCanceled
              ? formatCancellationDate(cancellation?.canceledAt)
              : isAdministrativePlan
                ? 'Gerido pela Silentra'
                : formatDate(subscription?.current_period_end)}
          </p>
        </div>
      </div>
    </section>
  );
}
