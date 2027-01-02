'use client';

import { isPaidPlan, type PaidPlan } from '@/lib/billing/plan-tiers';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Loader2 } from 'lucide-react';
import { useSubscription } from '@/hooks/useSubscription';
import { useCheckout } from '@/hooks/useCheckout';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type PlanTier = 'free' | 'pro' | 'team' | 'enterprise';
export type PricingDestination = 'plans' | 'checkout';

export interface PricingCardProps {
  tier: PlanTier;
  title: string;
  price: string;
  description: string;
  features: readonly string[];
  featuresHeading?: string;
  popular?: boolean;
  trialDays?: number;
  destination?: PricingDestination;
  billingInterval?: 'month' | 'year';
  originalPrice?: string;
  priceNote?: string;
}

const PLAN_RANK: Record<PlanTier, number> = {
  free: 0,
  pro: 1,
  team: 2,
  enterprise: 3,
};
const PLAN_NAMES: Record<PlanTier, string> = {
  free: 'Barbers Free',
  pro: 'Barbers Pro',
  team: 'Barbers Equipa',
  enterprise: 'Barbers Enterprise',
};

export function PricingCard({
  tier,
  title,
  price,
  description,
  features,
  featuresHeading,
  popular = false,
  trialDays,
  destination = 'checkout',
  billingInterval = 'month',
  originalPrice,
  priceNote,
}: PricingCardProps) {
  const router = useRouter();
  const { locale } = useLanguage();
  const english = locale === 'en';
  const isMounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const {
    isAuthenticated,
    isBillingOwner,
    plan: currentPlan,
    subscription,
    billingInterval: currentBillingInterval,
    loading,
  } = useSubscription();
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [isChangingPlan, setIsChangingPlan] = useState(false);
  const { checkout: beginCheckout, loading: checkoutLoading } = useCheckout();
  const isManualIntervalChange = Boolean(
    isAuthenticated &&
    currentPlan === tier &&
    tier !== 'free' &&
    subscription?.payment_method === 'MANUAL' &&
    currentBillingInterval !== billingInterval,
  );
  const isCurrentPlan = useMemo(() => {
    if (!isAuthenticated || currentPlan !== tier) return false;
    if (tier === 'free' || subscription?.payment_method !== 'MANUAL') {
      return true;
    }
    return currentBillingInterval === billingInterval;
  }, [
    billingInterval,
    currentBillingInterval,
    currentPlan,
    isAuthenticated,
    subscription?.payment_method,
    tier,
  ]);
  const hasCurrentPaidPlan =
    isAuthenticated && currentPlan !== 'free' && Boolean(currentPlan);
  const isUpgrade =
    isAuthenticated &&
    Boolean(currentPlan) &&
    PLAN_RANK[tier] > PLAN_RANK[currentPlan as PlanTier];
  const isDowngrade =
    isAuthenticated &&
    Boolean(currentPlan) &&
    PLAN_RANK[tier] < PLAN_RANK[currentPlan as PlanTier];
  const isDowngradeToFree =
    isDowngrade && tier === 'free' && hasCurrentPaidPlan;
  const requiresPlanChangeConfirmation = isUpgrade || isDowngrade;

  const handleAction = async () => {
    try {
      if (!isMounted || loading || isChangingPlan) return;
      if (isCurrentPlan) return;
      if (tier === 'enterprise') {
        router.push('/enterprise');
        return;
      }
      if (!isAuthenticated) {
        router.push('/registo');
        return;
      }
      if (isCurrentPlan) return;
      if (!isBillingOwner) {
        toast.error(
          english
            ? 'Only the barbershop owner can change the subscription.'
            : 'Apenas o proprietário da barbearia pode alterar a subscrição.',
        );
        return;
      }
      if (destination === 'plans') {
        router.push('/plans');
        return;
      }
      if (tier === 'free' && !hasCurrentPaidPlan) {
        router.push('/dashboard/billing');
        return;
      }
      if (requiresPlanChangeConfirmation) {
        setConfirmationOpen(true);
        return;
      }
      if (tier === 'free') return;

      await beginCheckout({
        plan: tier,
        interval: billingInterval,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : english
            ? 'Could not complete the plan change.'
            : 'Não foi possível concluir a alteração do plano.',
      );
    }
  };

  const confirmPlanChange = async () => {
    if (isDowngradeToFree) {
      toast.error(
        english
          ? 'Switching to Free does not use checkout because there is no paid subscription to change.'
          : 'A mudança para o plano Free não utiliza o checkout porque não existe uma subscrição paga para iniciar.',
      );
      return;
    }
    setIsChangingPlan(true);
    setConfirmationOpen(false);
    try {
      await beginCheckout({
        plan: tier as PaidPlan,
        interval: billingInterval,
      });
    } catch (error) {
      setIsChangingPlan(false);
      toast.error(
        error instanceof Error
          ? error.message
          : english
            ? 'Could not start the subscription change.'
            : 'Não foi possível iniciar a alteração da subscrição.',
      );
    }
  };

  const buttonConfig = useMemo(() => {
    if (!isMounted)
      return {
        label: english ? 'Loading…' : 'A carregar…',
        disabled: true,
        variant: popular ? ('primary' as const) : ('outline' as const),
      };
    if (isCurrentPlan)
      return {
        label: english ? 'Current plan' : 'Plano atual',
        disabled: true,
        variant: 'secondary' as const,
      };
    if (tier === 'enterprise')
      return {
        label: english ? 'Request a quote' : 'Pedir proposta',
        disabled: false,
        variant: 'outline' as const,
      };
    if (!isAuthenticated) {
      const label =
        tier === 'free'
          ? english
            ? 'Start for free'
            : 'Começar gratuitamente'
          : english
            ? 'Create an account to get started'
            : 'Criar conta para começar';
      return {
        label,
        disabled: false,
        variant: popular ? ('primary' as const) : ('outline' as const),
      };
    }
    if (isCurrentPlan)
      return {
        label: english ? 'Current plan' : 'Plano atual',
        disabled: true,
        variant: 'secondary' as const,
      };
    if (!isBillingOwner)
      return {
        label: english ? 'Owner only' : 'Apenas o proprietário',
        disabled: true,
        variant: 'outline' as const,
      };
    if (destination === 'plans')
      return {
        label: isManualIntervalChange
          ? billingInterval === 'year'
            ? english
              ? 'Switch to annual billing'
              : 'Mudar para faturação anual'
            : english
              ? 'Switch to monthly billing'
              : 'Mudar para faturação mensal'
          : english
            ? 'Switch to this plan'
            : 'Mudar para este plano',
        disabled: false,
        variant: popular ? ('primary' as const) : ('outline' as const),
      };
    if (tier === 'free' && hasCurrentPaidPlan)
      return {
        label: english ? 'Switch to Free' : 'Mudar para Free',
        disabled: false,
        variant: 'outline' as const,
      };
    if (tier === 'free')
      return {
        label: english ? 'Switch to this plan' : 'Mudar para este plano',
        disabled: false,
        variant: 'outline' as const,
      };
    return {
      label: isManualIntervalChange
        ? billingInterval === 'year'
          ? english
            ? 'Switch to annual billing'
            : 'Mudar para faturação anual'
          : english
            ? 'Switch to monthly billing'
            : 'Mudar para faturação mensal'
        : isUpgrade
          ? english
            ? 'Upgrade plan'
            : 'Fazer upgrade'
          : english
            ? 'Switch to this plan'
            : 'Mudar para este plano',
      disabled: false,
      variant: popular ? ('primary' as const) : ('outline' as const),
    };
  }, [
    destination,
    hasCurrentPaidPlan,
    isAuthenticated,
    isManualIntervalChange,
    isBillingOwner,
    isCurrentPlan,
    isMounted,
    isUpgrade,
    popular,
    tier,
    checkoutLoading,
    billingInterval,
    locale,
  ]);

  const isActivePaidPlan = isCurrentPlan && isPaidPlan(tier);
  const currentPlanLabel = currentPlan
    ? PLAN_NAMES[currentPlan as PlanTier]
    : english
      ? 'Current plan'
      : 'Plano atual';
  const confirmationTitle = isDowngrade
    ? english
      ? 'Confirm switching to a lower plan'
      : 'Confirmar mudança para um plano inferior'
    : english
      ? 'Confirm upgrade'
      : 'Confirmar upgrade';
  const confirmationDescription = english
    ? 'After confirmation, you will continue to the applicable payment flow. Your current subscription will only change after the new payment is complete.'
    : 'Depois da confirmação vais para o processo de pagamento aplicável. A subscrição atual só será alterada depois de o novo pagamento ficar concluído.';

  return (
    <>
      <article
        id={tier}
        className={`flex h-full min-w-0 scroll-mt-28 flex-col border-t pt-6 xl:row-span-3 xl:grid xl:grid-rows-subgrid xl:gap-y-0 ${popular || isActivePaidPlan ? 'border-[var(--color-primary)]' : 'border-[var(--border-strong)]'}`}
      >
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-lg font-semibold tracking-[-0.02em]">
              {title}
            </h3>
            {isCurrentPlan ? (
              <span className="text-sm text-[var(--color-primary)]">
                {english ? 'Active' : 'Ativo'}
              </span>
            ) : popular ? (
              <span className="text-sm text-[var(--text-secondary)]">
                {english ? 'Recommended' : 'Recomendado'}
              </span>
            ) : null}
          </div>

          <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-4xl font-semibold tracking-[-0.045em] tabular-nums">
            {price}
            {tier !== 'free' && tier !== 'enterprise' && (
              <span className="text-base font-normal tracking-normal text-[var(--text-secondary)]">
                {billingInterval === 'year'
                  ? english
                    ? '/year'
                    : '/ano'
                  : english
                    ? '/month'
                    : '/mês'}
              </span>
            )}
            {originalPrice ? (
              <s className="text-base font-normal tracking-normal text-[var(--text-secondary)]">
                {originalPrice}
              </s>
            ) : null}
          </p>
          {priceNote ? (
            <p className="mt-2 text-sm leading-6 text-[var(--text-primary)]">
              {priceNote}
            </p>
          ) : null}
          {tier === 'pro' && trialDays ? (
            <p className="mt-2 text-sm leading-6 text-[var(--text-primary)]">
              {english
                ? '14 days of Pro free for eligible new users with code TRIALPRO.'
                : '14 dias de Pro grátis para novos utilizadores elegíveis com o código TRIALPRO.'}
            </p>
          ) : null}

          <p className="mt-3 text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        </div>

        <div>
          <button
            aria-label={buttonConfig.label}
            type="button"
            onClick={handleAction}
            disabled={
              buttonConfig.disabled ||
              loading ||
              isChangingPlan ||
              checkoutLoading
            }
            className={`mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-[var(--silentra-radius-control)] px-5 text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010] disabled:cursor-not-allowed disabled:opacity-50 ${buttonConfig.variant === 'primary' ? 'bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]' : buttonConfig.variant === 'secondary' ? 'bg-[#202020] text-[var(--text-secondary)]' : 'border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[#202020]'}`}
          >
            {loading || isChangingPlan || checkoutLoading ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              buttonConfig.label
            )}
          </button>
          {tier === 'pro' && !isCurrentPlan && trialDays ? (
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
              {english
                ? '14 days free for eligible new users. The regular price applies after that.'
                : '14 dias grátis para novos utilizadores elegíveis. Depois aplica-se o preço normal.'}
            </p>
          ) : null}
        </div>

        <div>
          <h4 className="mt-8 text-base font-semibold">
            {featuresHeading ?? (english ? 'Includes' : 'Inclui')}
          </h4>
          <ul className="mt-3 space-y-2.5 text-base leading-6">
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
      </article>

      <Dialog
        open={confirmationOpen}
        onOpenChange={(open) => !isChangingPlan && setConfirmationOpen(open)}
      >
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-white/10 bg-[#101010] p-5 text-zinc-50 sm:p-6">
          <DialogHeader>
            <DialogTitle>{confirmationTitle}</DialogTitle>
            <DialogDescription className="text-sm leading-6 text-zinc-400">
              {confirmationDescription}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 grid gap-4 border-y border-[var(--border-subtle)] py-4 text-base sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-zinc-500">
                {english ? 'Current' : 'Atual'}
              </p>
              <p className="mt-1 font-semibold text-zinc-100">
                {currentPlanLabel}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-500">
                {english ? 'New plan' : 'Novo plano'}
              </p>
              <p className="mt-1 font-semibold text-zinc-100">{title}</p>
            </div>
          </div>
          <DialogFooter className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setConfirmationOpen(false)}
              disabled={isChangingPlan}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-200 hover:bg-[#292929] disabled:opacity-50"
            >
              {english ? 'Cancel' : 'Cancelar'}
            </button>
            <button
              type="button"
              onClick={confirmPlanChange}
              disabled={isChangingPlan}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7] disabled:cursor-wait disabled:opacity-60"
            >
              {isChangingPlan ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {english ? 'Continue to checkout' : 'Ir para checkout'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
