'use client';

import Link from 'next/link';
import { ArrowUpRight, AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useSubscription } from '@/hooks/useSubscription';

const LISBON_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getLisbonDateKey(value: Date): string {
  const parts = LISBON_DATE_FORMATTER.formatToParts(value);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

export function SubscriptionExpiryBanner() {
  const { locale } = useLanguage();
  const {
    subscription,
    plan,
    planSource,
    isAuthenticated,
    isBillingOwner,
  } = useSubscription();

  if (
    !isAuthenticated ||
    !isBillingOwner ||
    !subscription ||
    (plan !== 'pro' && plan !== 'enterprise') ||
    (planSource !== 'manual' && planSource !== 'stripe') ||
    !['active', 'trialing'].includes(subscription.status)
  ) {
    return null;
  }

  const periodEndValue = subscription.current_period_end;
  if (!periodEndValue) return null;

  const periodEnd = new Date(periodEndValue);
  const now = new Date();
  if (
    Number.isNaN(periodEnd.getTime()) ||
    periodEnd.getTime() <= now.getTime()
  ) {
    return null;
  }

  const scheduledToEnd =
    subscription.payment_method === 'MANUAL' ||
    (subscription.payment_method === 'STRIPE' &&
      subscription.cancel_at_period_end);

  if (
    !scheduledToEnd ||
    getLisbonDateKey(periodEnd) !== getLisbonDateKey(now)
  ) {
    return null;
  }

  const isEnglish = locale === 'en';
  const isEnterprise = plan === 'enterprise';
  const planName = isEnterprise ? 'Enterprise' : 'Pro';
  const assetName = isEnterprise
    ? isEnglish
      ? 'your barbershop website'
      : 'o website da tua barbearia'
    : isEnglish
      ? 'your own barbershop page'
      : 'a página própria da tua barbearia';

  const title = isEnglish
    ? `Last day of your ${planName} plan`
    : `Último dia do teu plano ${planName}`;
  const description = isEnglish
    ? `Your subscription ends today. When it ends, ${assetName} will no longer be available. Renew your plan to keep it online.`
    : `A tua subscrição termina hoje. Quando terminar, ${assetName} deixa de estar disponível. Renova o plano para manteres ${isEnterprise ? 'o website' : 'a página'} online.`;

  return (
    <section
      aria-labelledby="subscription-expiry-banner-title"
      className="mx-4 mt-4 mb-1 flex min-w-0 flex-col gap-4 rounded-2xl border border-amber-400/20 bg-[linear-gradient(115deg,rgba(120,72,16,0.22),rgba(24,24,27,0.92)_58%)] p-4 shadow-[0_12px_36px_rgba(0,0,0,0.16)] sm:mx-7 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5 sm:py-4 lg:mx-8"
      role="alert"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-amber-300/20 bg-amber-300/10 text-amber-200"
        >
          <AlertTriangle className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2
            id="subscription-expiry-banner-title"
            className="text-sm font-semibold tracking-tight text-amber-50 sm:text-[15px]"
          >
            {title}
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-300 sm:text-[13px]">
            {description}
          </p>
        </div>
      </div>

      <Link
        href="/dashboard/billing"
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-200/20 bg-amber-200/10 px-4 py-2 text-xs font-semibold text-amber-100 transition duration-200 hover:border-amber-200/35 hover:bg-amber-200/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 sm:min-w-[156px]"
      >
        {isEnglish ? 'Manage subscription' : 'Gerir subscrição'}
        <ArrowUpRight aria-hidden="true" className="size-3.5" />
      </Link>
    </section>
  );
}
