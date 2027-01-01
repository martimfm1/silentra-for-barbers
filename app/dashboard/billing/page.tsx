'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { CreditCard, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BillingHub } from '@/components/billing/BillingHub';
import { ManagementPageHeader } from '@/app/dashboard/_components/shared/ManagementPageHeader';
import { useLanguage } from '@/context/LanguageContext';

export default function BillingPage() {
  const { t } = useLanguage();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout');
    const sessionId = params.get('session_id');

    if (checkout === 'return') {
      if (!sessionId) {
        window.location.replace('/checkout/error?reason=confirmation_pending');
        return;
      }

      void fetch(
        `/api/stripe/subscription?session_id=${encodeURIComponent(sessionId)}`,
        { cache: 'no-store' },
      )
        .then(async (response) => {
          const body = await response.json().catch(() => ({}));
          if (response.ok && response.status !== 202) {
            window.location.replace(
              `/checkout/success?session_id=${encodeURIComponent(sessionId)}`,
            );
            return;
          }
          const reason =
            body.checkoutStatus === 'expired'
              ? 'session_expired'
              : 'confirmation_pending';
          const params = new URLSearchParams({ reason, session_id: sessionId });
          window.location.replace(`/checkout/error?${params.toString()}`);
        })
        .catch(() => {
          const params = new URLSearchParams({
            reason: 'confirmation_pending',
            session_id: sessionId,
          });
          window.location.replace(`/checkout/error?${params.toString()}`);
        });
      return;
    }

    if (checkout === 'success') {
      void fetch('/api/stripe/finalize-plan-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
      })
        .then(async (response) => {
          const body = await response.json().catch(() => ({}));
          if (
            response.ok &&
            body.success === true &&
            body.stripeSubscriptionId
          ) {
            window.location.replace('/checkout/success?legacy=plan-change');
            return;
          }
          window.location.replace(
            '/checkout/error?reason=confirmation_pending',
          );
        })
        .catch(() => {
          window.location.replace(
            '/checkout/error?reason=confirmation_pending',
          );
        });
      return;
    }

    if (checkout === 'error') window.location.replace('/checkout/error');
  }, []);

  return (
    <div className="w-full min-w-0">
      <div className="space-y-7">
        <ManagementPageHeader
          icon={CreditCard}
          eyebrow={t('billingPage.section')}
          title={t('billingPage.title')}
          description={t('billingPage.description')}
          accentClassName="border-[var(--border-subtle)] bg-[#202020] text-emerald-400"
          actions={
            <Button
              asChild
              variant="outline"
              className="min-h-11 w-full border-white/10 bg-[#202020] text-zinc-100 hover:bg-[#222222] sm:w-auto"
            >
              <Link href="/dashboard/settings">
                {t('billingPage.settings')}
              </Link>
            </Button>
          }
        />
        <section
          className="grid gap-3 sm:grid-cols-2"
          aria-label={t('billingPage.billingLabel')}
        >
          <div className="border border-white/10 bg-[#191919] px-4 py-4">
            <p className="flex items-center gap-2 text-sm font-medium text-zinc-100">
              <ReceiptText
                className="size-4 text-emerald-400"
                aria-hidden="true"
              />{' '}
              {t('billingPage.receipts')}
            </p>
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              {t('billingPage.receiptsDescription')}
            </p>
          </div>
          <div className="border border-white/10 bg-[#191919] px-4 py-4">
            <p className="flex items-center gap-2 text-sm font-medium text-zinc-100">
              <CreditCard
                className="size-4 text-emerald-400"
                aria-hidden="true"
              />{' '}
              {t('billingPage.simpleManagement')}
            </p>
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              {t('billingPage.managementDescription')}
            </p>
          </div>
        </section>
        <BillingHub />
      </div>
    </div>
  );
}
