'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  getPlanShortName,
  isPaidPlan,
  planIncludes,
} from '@/lib/billing/plan-tiers';
import { hasSupabaseBrowserSession } from '@/lib/supabase/has-browser-session';

type PlanKey = 'free' | 'pro' | 'team' | 'enterprise';

type BillingContext = {
  plan: PlanKey;
  isBillingOwner: boolean;
};

type Props = {
  locale: 'pt' | 'en';
  plan: PlanKey;
  featured: boolean;
};

export function PricingCta({ locale, plan, featured }: Props) {
  const pt = locale === 'pt';
  const planName = getPlanShortName(plan, locale);
  const [billing, setBilling] = useState<BillingContext | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadBillingContext() {
      if (!hasSupabaseBrowserSession()) {
        setBilling(null);
        setBillingLoading(false);
        return;
      }

      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!active) return;
        if (!session?.user) {
          setBilling(null);
          return;
        }

        const response = await fetch('/api/stripe/subscription', {
          cache: 'no-store',
        });
        if (!active) return;
        if (response.status === 401) {
          setBilling(null);
          return;
        }

        const payload = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok || !payload) {
          setBilling(null);
          return;
        }

        setBilling({
          plan: isPaidPlan(payload.plan) ? payload.plan : 'free',
          isBillingOwner: payload.isBillingOwner === true,
        });
      } catch {
        if (active) setBilling(null);
      } finally {
        if (active) setBillingLoading(false);
      }
    }

    void loadBillingContext();
    return () => {
      active = false;
    };
  }, []);

  let label = '';
  let href = '/plans';
  let disabled = billingLoading;

  if (!billingLoading && !billing) {
    label =
      plan === 'free'
        ? pt
          ? 'Começar grátis'
          : 'Start for free'
        : plan !== 'enterprise'
          ? pt
            ? `Escolher o ${planName}`
            : `Choose ${planName}`
          : pt
            ? 'Pedir proposta'
            : 'Request a proposal';
    href =
      plan === 'free'
        ? '/registo'
        : plan === 'enterprise'
          ? '/enterprise'
          : `/plans#${plan}`;
    disabled = false;
  } else if (billing && billing.plan === plan) {
    label = pt ? 'Plano atual' : 'Current plan';
    href = '/dashboard/billing';
    disabled = true;
  } else if (billing && !billing.isBillingOwner) {
    label = pt ? 'Ver planos' : 'View plans';
    href = '/plans';
    disabled = false;
  } else if (billing) {
    label =
      plan === 'free'
        ? pt
          ? 'Manter Free'
          : 'Keep Free'
        : plan !== 'enterprise'
          ? planIncludes(billing.plan, plan)
            ? pt
              ? `Mudar para ${planName}`
              : `Switch to ${planName}`
            : pt
              ? `Escolher o ${planName}`
              : `Choose ${planName}`
          : pt
            ? 'Pedir proposta'
            : 'Request a proposal';
    href =
      plan === 'free'
        ? '/dashboard/billing'
        : plan === 'enterprise'
          ? '/enterprise'
          : `/plans#${plan}`;
    disabled = false;
  }

  const className =
    'mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ' +
    (disabled
      ? 'border border-white/10 bg-white/[0.03] text-zinc-500 disabled:cursor-default'
      : featured
        ? 'bg-[var(--color-primary)] text-[var(--bg-canvas)] hover:bg-[var(--color-light)]'
        : 'border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-white/[0.06]');

  if (disabled) {
    return (
      <button
        type="button"
        disabled
        aria-label={
          billingLoading ? (pt ? 'A carregar plano' : 'Loading plan') : label
        }
        className={className}
      >
        {billingLoading ? <Loader2 className="size-4 animate-spin" /> : label}
      </button>
    );
  }

  return (
    <Link prefetch={false} href={href} className={className}>
      {label}
    </Link>
  );
}
