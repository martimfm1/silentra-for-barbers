'use client';

import { isPaidPlan } from '@/lib/billing/plan-tiers';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { trackMarketingEvent } from '@/lib/analytics/marketing';
import { useEffect, useState, type ReactNode } from 'react';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { AccountFacts, AccountShell } from '@/components/auth/account-shell';
import {
  LightPanel,
  publicOutline,
  publicPrimary,
} from '@/components/marketing/public-ui';

type Payload = {
  success?: boolean;
  plan?: 'free' | 'pro' | 'team' | 'enterprise';
  status?: string;
  trialEnd?: string | null;
  currentPeriodEnd?: string | null;
  error?: string;
  barbershopName?: string | null;
  promotion?: {
    applied: boolean;
    code: string | null;
    discountAmount: number;
    currency: string | null;
    percentOff: number | null;
    amountOff: number | null;
  } | null;
};

const PLAN_NAMES = {
  free: 'Barbers Free',
  pro: 'Barbers Pro',
  team: 'Barbers Equipa',
  enterprise: 'Barbers Enterprise',
} as const;

function formatDate(value?: string | null, locale: 'pt' | 'en' = 'pt') {
  return value
    ? new Date(value).toLocaleDateString(locale === 'en' ? 'en-GB' : 'pt-PT', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;
}

function formatMoney(
  amountInCents: number,
  currency: string | null,
  locale: 'pt' | 'en' = 'pt',
) {
  if (!currency || !Number.isFinite(amountInCents)) return null;
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amountInCents / 100);
}

export default function CheckoutSuccessPage() {
  const { locale } = useLanguage();
  const english = locale === 'en';
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<Payload | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get('session_id')?.trim() || null;
      const legacyPlanChange = params.get('legacy') === 'plan-change';
      const redirectToCheckoutError = (
        reason: 'session_expired' | 'confirmation_pending',
      ) => {
        const errorParams = new URLSearchParams({ reason });
        if (sessionId) errorParams.set('session_id', sessionId);
        window.location.replace(`/checkout/error?${errorParams.toString()}`);
      };

      if (!sessionId && !legacyPlanChange) {
        redirectToCheckoutError('confirmation_pending');
        return;
      }

      for (let attempt = 0; attempt < 6 && !cancelled; attempt += 1) {
        try {
          if (!sessionId) {
            await fetch('/api/stripe/checkout-complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              cache: 'no-store',
            }).catch(() => undefined);
          }

          const subscriptionEndpoint = sessionId
            ? `/api/stripe/subscription?session_id=${encodeURIComponent(sessionId)}`
            : '/api/stripe/subscription';

          const [subscriptionResponse, summaryResponse, promotionResponse] =
            await Promise.all([
              fetch(subscriptionEndpoint, { cache: 'no-store' }),
              fetch('/api/stripe/billing-summary', { cache: 'no-store' }),
              fetch('/api/stripe/checkout-promotion', { cache: 'no-store' }),
            ]);

          const subscriptionBody = await subscriptionResponse
            .json()
            .catch(() => ({}));
          const summaryBody = await summaryResponse.json().catch(() => ({}));
          const promotionBody = await promotionResponse
            .json()
            .catch(() => ({}));

          if (
            sessionId &&
            subscriptionResponse.status === 202 &&
            subscriptionBody.checkoutStatus === 'expired'
          ) {
            redirectToCheckoutError('session_expired');
            return;
          }

          if (subscriptionResponse.ok) {
            const subscription = subscriptionBody.subscription;
            const plan = subscriptionBody.plan as Payload['plan'];
            const stripeSubscriptionId =
              subscriptionBody.stripeSubscriptionId ??
              subscription?.stripe_subscription_id ??
              null;
            const active = Boolean(
              stripeSubscriptionId &&
              isPaidPlan(plan) &&
              subscription &&
              ['active', 'trialing'].includes(subscription.status),
            );

            if (active) {
              if (!cancelled) {
                const conversionKey = stripeSubscriptionId
                  ? `silentra-subscription-activated:${stripeSubscriptionId}`
                  : null;
                let shouldTrackConversion = Boolean(conversionKey);
                if (conversionKey) {
                  try {
                    if (window.sessionStorage.getItem(conversionKey)) {
                      shouldTrackConversion = false;
                    } else {
                      window.sessionStorage.setItem(conversionKey, '1');
                    }
                  } catch {
                    // Tracking must never block the successful checkout experience.
                  }
                }
                if (shouldTrackConversion) {
                  trackMarketingEvent('silentra_subscription_activated', {
                    plan: String(plan),
                    subscription_status: String(subscription.status),
                  });
                }

                setPayload({
                  success: true,
                  plan,
                  status: subscription.status,
                  trialEnd: subscription.trial_end ?? null,
                  currentPeriodEnd: subscription.current_period_end ?? null,
                  barbershopName: summaryBody.barbershopName ?? null,
                  promotion: promotionBody.applied ? promotionBody : null,
                });
                setLoading(false);
              }
              return;
            }
          }

          if (attempt < 5) {
            await new Promise((resolve) => window.setTimeout(resolve, 1000));
            continue;
          }

          if (!cancelled) redirectToCheckoutError('confirmation_pending');
        } catch {
          if (attempt < 5) {
            await new Promise((resolve) => window.setTimeout(resolve, 1000));
            continue;
          }
          if (!cancelled) redirectToCheckoutError('confirmation_pending');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <SilentraLoading
        message={
          english
            ? 'Confirming your subscription…'
            : 'A confirmar a tua subscrição…'
        }
      />
    );
  }

  if (!payload?.success) {
    return (
      <AccountShell
        navbar={false}
        title={
          english
            ? 'Could not confirm your subscription'
            : 'Não foi possível confirmar a subscrição'
        }
        intro={
          english
            ? 'We could not confirm the subscription yet. Open billing to review its status or try again.'
            : payload?.error || 'Não foi possível concluir a sincronização.'
        }
      >
        <Link href="/dashboard/billing" className={publicPrimary}>
          {english ? 'Go to billing' : 'Abrir faturação'}
        </Link>
      </AccountShell>
    );
  }

  const planName = payload.plan
    ? PLAN_NAMES[payload.plan]
    : english
      ? 'Your subscription'
      : 'A tua subscrição';
  const trialEnd = formatDate(payload.trialEnd, locale);
  const periodEnd = formatDate(payload.currentPeriodEnd, locale);
  const barbershopName =
    payload.barbershopName?.trim() || (english ? 'Barbershop' : 'Barbearia');
  const promotionAmount = payload.promotion
    ? formatMoney(
        payload.promotion.discountAmount,
        payload.promotion.currency,
        locale,
      )
    : null;
  const promotionLabel =
    payload.promotion?.percentOff != null
      ? `${payload.promotion.percentOff}% ${english ? 'discount' : 'de desconto'}`
      : promotionAmount
        ? english
          ? `${promotionAmount} discount`
          : `${promotionAmount} de desconto`
        : english
          ? 'Discount applied'
          : 'Desconto aplicado';

  const facts: Array<readonly [string, ReactNode]> = [
    [english ? 'Plan' : 'Plano', planName],
    [english ? 'Barbershop' : 'Barbearia', barbershopName],
  ];
  if (payload.promotion?.applied) {
    facts.push([
      english ? 'Promo code' : 'Código promocional',
      payload.promotion.code || (english ? 'Code applied' : 'Código aplicado'),
    ]);
    facts.push([english ? 'Discount' : 'Desconto', promotionLabel]);
    if (promotionAmount) {
      facts.push([english ? 'You save' : 'Poupas', promotionAmount]);
    }
  }
  if (trialEnd) {
    facts.push([
      english ? 'Trial active until' : 'Período de teste até',
      trialEnd,
    ]);
  } else if (periodEnd) {
    facts.push([
      english ? 'Current period ends' : 'Período atual até',
      periodEnd,
    ]);
  }

  return (
    <AccountShell
      navbar={false}
      title={
        english
          ? 'All set. Your plan is active.'
          : 'Tudo certo. O teu plano está ativo.'
      }
      intro={
        <>
          <p>
            {english
              ? 'Your subscription is linked to your barbershop.'
              : 'A subscrição ficou associada à tua barbearia.'}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/dashboard" className={publicPrimary}>
              {english ? 'Go to dashboard' : 'Abrir o painel'}
            </Link>
            <Link href="/dashboard/billing" className={publicOutline}>
              {english ? 'View billing' : 'Ver faturação'}
            </Link>
          </div>
        </>
      }
    >
      <LightPanel>
        <h2 className="mb-6 text-2xl font-semibold tracking-[-0.04em]">
          {english ? 'Your subscription' : 'A tua subscrição'}
        </h2>
        <AccountFacts items={facts} />
      </LightPanel>
    </AccountShell>
  );
}
