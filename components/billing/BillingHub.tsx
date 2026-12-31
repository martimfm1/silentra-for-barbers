'use client';

import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Download,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSubscription } from '@/hooks/useSubscription';
import { useCheckout } from '@/hooks/useCheckout';
import { PLAN_NAMES } from '@/lib/billing/plan-features';
import { useLanguage } from '@/context/LanguageContext';

interface Invoice {
  id: string;
  amount: number;
  currency: string;
  status: string | null;
  plan: string;
  date: string;
  document_number?: string | null;
  invoice_pdf: string | null;
  hosted_invoice_url?: string | null;
  source?: 'STRIPE' | 'MANUAL';
  status_code?: string;
  download_url?: string | null;
}

function formatAmount(amount: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

export function BillingHub() {
  const confirm = useDashboardConfirm();
  const { t, locale } = useLanguage();
  const {
    subscription,
    cancellation,
    plan,
    planSource,
    isAdministrativePlan,
    isTrial,
    loading,
    paymentMode,
    manualRequest,
    cancel,
    resume,
    billingInterval,
  } = useSubscription();
  const { checkout: beginCheckout, loading: checkoutLoading } = useCheckout();
  const [cancelling, setCancelling] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);

  const invoiceStatusLabel = (status: string | null | undefined) => {
    switch (status) {
      case 'paid':
        return t('billingHub.paid');
      case 'open':
        return t('billingHub.open');
      case 'draft':
        return t('billingHub.draft');
      case 'void':
        return t('billingHub.void');
      case 'uncollectible':
        return t('billingHub.uncollectible');
      default:
        return t('billingHub.issued');
    }
  };

  const isStripeSubscription =
    subscription?.payment_method === 'STRIPE' &&
    Boolean(subscription?.stripe_subscription_id);
  const isManualSubscription =
    subscription?.payment_method === 'MANUAL' &&
    subscription.plan !== 'free' &&
    (subscription.status === 'active' || subscription.status === 'trialing');
  const hasSubscription = isStripeSubscription || isManualSubscription;
  const isCanceled =
    subscription?.status === 'canceled' && subscription.plan !== 'free';
  const active =
    subscription?.status === 'active' || subscription?.status === 'trialing';
  const canceledPlan = cancellation?.previousPlan ?? 'free';
  const displayPlan =
    manualRequest && !subscription?.stripe_subscription_id && plan === 'free'
      ? manualRequest.plan
      : plan;
  const renewalPlan =
    canceledPlan === 'pro'
      ? 'enterprise'
      : canceledPlan === 'enterprise'
        ? 'enterprise'
        : 'pro';
  const currentPeriodEnd = subscription?.current_period_end ?? null;
  const nextRenewal = currentPeriodEnd
    ? new Date(currentPeriodEnd).toLocaleDateString(
        locale === 'en' ? 'en-GB' : 'pt-PT',
        {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        },
      )
    : '—';
  const cancellationDate = cancellation?.canceledAt
    ? new Date(cancellation.canceledAt).toLocaleDateString(
        locale === 'en' ? 'en-GB' : 'pt-PT',
        {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        },
      )
    : '—';

  useEffect(() => {
    // Billing history can outlive the current subscription, so always query the owner-scoped history endpoint.
    let cancelled = false;
    setLoadingInvoices(true);
    fetch('/api/billing/history', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(body.error || t('billingHub.invoiceLoadFailed'));
        return body.invoices;
      })
      .then((data) => {
        if (!cancelled) setInvoices(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (!cancelled)
          toast.error(
            error instanceof Error
              ? error.message
              : t('billingHub.invoiceLoadFailed'),
          );
      })
      .finally(() => {
        if (!cancelled) setLoadingInvoices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const handleCancel = async () => {
    if (!active || isAdministrativePlan) return;
    const confirmed = await confirm({
      title:
        locale === 'en'
          ? 'Cancel subscription renewal?'
          : 'Cancelar renovação da subscrição?',
      description: t('billingHub.cancelConfirm'),
      confirmLabel: locale === 'en' ? 'Cancel renewal' : 'Cancelar renovação',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      setCancelling(true);
      await cancel();
      toast.success(t('billingHub.cancelScheduled'));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('billingHub.cancelFailed'),
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleResume = async () => {
    try {
      setResuming(true);
      await resume();
      toast.success(t('billingHub.resumeSuccess'));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('billingHub.resumeFailed'),
      );
    } finally {
      setResuming(false);
    }
  };

  const handleResubscribe = async () => {
    try {
      await beginCheckout({
        plan: renewalPlan === 'enterprise' ? 'enterprise' : 'pro',
        interval: billingInterval ?? 'month',
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('billingHub.checkoutFailed'),
      );
    }
  };

  const handleEarlyRenewal = async () => {
    const confirmed = await confirm({
      title:
        locale === 'en'
          ? 'Request an early renewal?'
          : 'Pedir renovação antecipada?',
      description:
        locale === 'en'
          ? 'A renewal payment request will be created. Your current paid time is preserved and the new period only starts when it ends.'
          : 'Será criado um pedido de pagamento. O período que já tens pago é preservado e a nova subscrição só começa quando terminar.',
      confirmLabel: locale === 'en' ? 'Continue' : 'Continuar',
    });
    if (!confirmed) return;
    try {
      setRenewing(true);
      const response = await fetch('/api/billing/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.redirectUrl !== 'string') {
        throw new Error(
          body.error ||
            (locale === 'en'
              ? 'Could not start the renewal request.'
              : 'Não foi possível iniciar o pedido de renovação.'),
        );
      }
      window.location.assign(body.redirectUrl);
    } catch (error) {
      setRenewing(false);
      toast.error(
        error instanceof Error ? error.message : t('billingHub.checkoutFailed'),
      );
    }
  };

  const hasPendingRenewal =
    manualRequest?.requestType === 'RENEWAL' &&
    ['PENDING', 'PAYMENT_SENT'].includes(manualRequest.status);

  const handleOpenCustomerPortal = async () => {
    try {
      setOpeningPortal(true);
      const response = await fetch('/api/stripe/customer-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.url !== 'string')
        throw new Error(body.error || t('billingHub.portalFailed'));
      window.location.assign(body.url);
    } catch (error) {
      setOpeningPortal(false);
      toast.error(
        error instanceof Error ? error.message : t('billingHub.portalFailed'),
      );
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/10 bg-[#191919] p-5 shadow-none sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-200">
                <ShieldCheck className="size-3.5" />{' '}
                {t('billingHub.subscription')}
              </span>
              {isCanceled && (
                <span className="rounded-full border border-red-400/20 bg-red-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-red-200">
                  {t('billingHub.cancelled')}
                </span>
              )}
              {isTrial && !isCanceled && (
                <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">
                  {t('billingHub.trialActive')}
                </span>
              )}
            </div>

            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white">
              {isCanceled ||
              (manualRequest?.status === 'EXPIRED' && plan === 'free')
                ? PLAN_NAMES[manualRequest?.plan ?? canceledPlan]
                : PLAN_NAMES[displayPlan]}
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
              {isCanceled
                ? t('billingHub.cancelledOn')
                    .replace('{date}', cancellationDate)
                    .replace(
                      '{by}',
                      cancellation?.canceledByName
                        ? t('billingHub.cancelledByName').replace(
                            '{name}',
                            cancellation.canceledByName,
                          )
                        : cancellation?.canceledByEmail
                          ? ` ${cancellation.canceledByEmail}`
                          : '',
                    )
                : isAdministrativePlan
                  ? t('billingHub.adminPlanDescription')
                  : isManualSubscription
                    ? t('billingHub.manualPlanDescription')
                    : hasSubscription
                      ? t('billingHub.stripePlanDescription')
                      : t('billingHub.freePlanDescription')}
            </p>
            {isManualSubscription &&
            subscription?.new_year_2027_campaign_id === 'new-year-2027-pro' ? (
              <div className="mt-4 max-w-2xl rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4">
                <p className="text-xs font-semibold text-emerald-200">
                  {locale === 'en' ? 'New Year 2027 campaign' : 'Campanha Ano Novo 2027'}
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-300">
                  {Number(subscription.new_year_2027_promotional_cycles_paid ?? 0) < 3
                    ? locale === 'en'
                      ? `${Number(subscription.new_year_2027_promotional_cycles_paid ?? 0)} of 3 promotional payments confirmed. Next renewal: €4.95/month. After the third payment: €9.90/month.`
                      : `${Number(subscription.new_year_2027_promotional_cycles_paid ?? 0)} de 3 pagamentos promocionais confirmados. Próxima renovação: 4,95 €/mês. Depois do terceiro pagamento: 9,90 €/mês.`
                    : locale === 'en'
                      ? 'The three promotional payments are complete. Future renewals are €9.90/month.'
                      : 'Os três pagamentos promocionais estão concluídos. As próximas renovações são de 9,90 €/mês.'}
                </p>
              </div>
            ) : null}
          </div>

          <div className="grid min-w-[220px] grid-cols-2 gap-2 text-sm">
            <div className="rounded-2xl border border-white/8 bg-black/20 p-4">
              <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                {t('billingHub.state')}
              </p>
              <p className="mt-2 font-medium text-zinc-100">
                {isAdministrativePlan && !isCanceled
                  ? t('billingHub.assigned')
                  : isCanceled
                    ? t('billingHub.cancelled')
                    : subscription?.cancel_at_period_end
                      ? t('billingHub.scheduledCancellation')
                      : active
                        ? isTrial
                          ? t('billingHub.trial')
                          : t('billingHub.active')
                        : t('billingHub.free')}
              </p>
            </div>

            <div className="rounded-2xl border border-white/8 bg-black/20 p-4">
              <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                {isCanceled
                  ? t('billingHub.cancelledOnLabel')
                  : isManualSubscription
                    ? locale === 'en'
                      ? 'Access until'
                      : 'Acesso até'
                    : t('billingHub.renewal')}
              </p>
              <p className="mt-2 font-medium text-zinc-100">
                {isCanceled
                  ? cancellationDate
                  : isAdministrativePlan
                    ? '—'
                    : nextRenewal}
              </p>
              {active && billingInterval ? (
                <p className="mt-1 text-[11px] leading-5 text-zinc-500">
                  {billingInterval === 'year'
                    ? locale === 'en'
                      ? 'Annual billing'
                      : 'Faturação anual'
                    : locale === 'en'
                      ? 'Monthly billing'
                      : 'Faturação mensal'}
                  {isManualSubscription
                    ? locale === 'en'
                      ? ' · paid manually, no automatic renewal'
                      : ' · pagamento manual, sem renovação automática'
                    : ''}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {isCanceled && cancellation?.canceledByName ? (
          <div className="mt-3 rounded-2xl border border-white/8 bg-black/20 p-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
              {t('billingHub.cancelledBy')}
            </p>
            <p className="mt-1 text-sm font-medium text-zinc-100">
              {cancellation.canceledByName}
              {cancellation.canceledByEmail
                ? ` · ${cancellation.canceledByEmail}`
                : ''}
            </p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 border-t border-white/8 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-500">
            {t('billingHub.source')}{' '}
            {isAdministrativePlan
              ? t('billingHub.silentraAdmin')
              : planSource === 'stripe'
                ? 'Stripe'
                : planSource === 'manual'
                  ? t('billingHub.manualPayment')
                  : 'Plano gratuito'}
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            {!isCanceled && (
              <Link
                href="/plans"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-100 transition hover:bg-[#292929]"
              >
                {t('billingHub.comparePlans')} <ArrowRight className="size-4" />
              </Link>
            )}

            {isCanceled ? (
              <button
                type="button"
                onClick={handleResubscribe}
                disabled={checkoutLoading}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-60"
              >
                {checkoutLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
                {canceledPlan === 'pro'
                  ? t('billingHub.upgradeEnterprise')
                  : t('billingHub.resubscribe').replace(
                      '{plan}',
                      PLAN_NAMES[canceledPlan],
                    )}
              </button>
            ) : null}

            {isManualSubscription &&
            active &&
            !isAdministrativePlan &&
            !isCanceled &&
            !subscription?.cancel_at_period_end &&
            currentPeriodEnd &&
            new Date(currentPeriodEnd).getTime() > Date.now() ? (
              hasPendingRenewal ? (
                <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 text-sm font-medium text-amber-200">
                  <CalendarDays className="size-4" />
                  {locale === 'en'
                    ? 'Renewal request in progress'
                    : 'Renovação em processamento'}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleEarlyRenewal()}
                  disabled={renewing || loading}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-60"
                >
                  {renewing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowUpRight className="size-4" />
                  )}
                  {locale === 'en' ? 'Renew now' : 'Renovar agora'}
                </button>
              )
            ) : null}

            {isStripeSubscription && !isAdministrativePlan && !isCanceled && (
              <button
                type="button"
                onClick={() => void handleOpenCustomerPortal()}
                disabled={openingPortal || loading}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-200 transition hover:bg-[#292929] disabled:cursor-wait disabled:opacity-60"
              >
                {openingPortal ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {t('billingHub.manageStripe')}
              </button>
            )}

            {active &&
              !isAdministrativePlan &&
              !subscription?.cancel_at_period_end &&
              !isCanceled && (
                <button
                  type="button"
                  onClick={() => void handleCancel()}
                  disabled={cancelling || loading}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-400/20 bg-red-400/[0.06] px-4 text-sm font-semibold text-red-200 transition hover:bg-red-400/10 disabled:cursor-wait disabled:opacity-60"
                >
                  {cancelling ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <XCircle className="size-4" />
                  )}
                  {t('billingHub.cancelSubscription')}
                </button>
              )}

            {subscription?.cancel_at_period_end &&
            (isStripeSubscription || isManualSubscription) &&
            !isCanceled ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 text-sm font-medium text-amber-200">
                  <CalendarDays className="size-4" />{' '}
                  {t('billingHub.scheduledCancellation')} ({nextRenewal})
                </span>
                <button
                  type="button"
                  onClick={() => void handleResume()}
                  disabled={resuming || loading}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/10 disabled:cursor-wait disabled:opacity-60"
                >
                  {resuming ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  {t('billingHub.resumeSubscription')}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {paymentMode === 'MANUAL' && !isStripeSubscription ? (
        <section className="rounded-3xl border border-white/10 bg-[#191919] p-5 sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300/80">
                {t('billingHub.manualPayment')}
              </p>
              <h3 className="mt-1 text-xl font-semibold text-white">
                {t('billingHub.paymentStatus')}
              </h3>
            </div>
            {manualRequest ? (
              <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                {manualRequest.status.replace('_', ' ')}
              </span>
            ) : null}
          </div>
          <div className="mt-5">
            {manualRequest?.campaignId === 'new-year-2027-pro' && manualRequest.campaignCycle ? (
              <div className="mb-3 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4">
                <p className="text-xs font-semibold text-emerald-200">
                  {locale === 'en' ? 'New Year 2027 campaign' : 'Campanha Ano Novo 2027'} · {locale === 'en' ? `promotional cycle ${manualRequest.campaignCycle} of 3` : `ciclo promocional ${manualRequest.campaignCycle} de 3`}
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-300">
                  {locale === 'en' ? '€4.95/month for this payment. The regular price is €9.90/month after the third confirmed payment.' : '4,95 €/mês neste pagamento. O preço normal passa a 9,90 €/mês depois do terceiro pagamento confirmado.'}
                </p>
              </div>
            ) : null}
            {manualRequest?.status === 'PENDING' ? (
              <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.04] p-4 text-sm leading-6 text-amber-100/80">
                {t('billingHub.requestReceived')}
              </div>
            ) : manualRequest?.status === 'PAYMENT_SENT' &&
              manualRequest.paymentLink ? (
              <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4">
                <p className="text-sm leading-6 text-zinc-300">
                  {t('billingHub.paymentLinkSent')}
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <a
                    href={manualRequest.paymentLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-zinc-950"
                  >
                    {t('billingHub.payNow')}
                  </a>
                  <span className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-[#202020] px-4 text-xs text-zinc-500">
                    {manualRequest.plan === 'enterprise' ? 'Enterprise' : 'Pro'}{' '}
                    ·{' '}
                    {manualRequest.billingInterval === 'year'
                      ? t('billingHub.yearly')
                      : t('billingHub.monthly')}{' '}
                    ·{' '}
                    {formatAmount(
                      manualRequest.price,
                      manualRequest.currency,
                      locale,
                    )}
                  </span>
                </div>
              </div>
            ) : manualRequest?.status === 'PAID' ? (
              <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4 text-sm leading-6 text-emerald-100/80">
                {t('billingHub.paymentConfirmed')}
              </div>
            ) : manualRequest?.status === 'EXPIRED' ? (
              <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.04] p-4 text-sm leading-6 text-amber-100/80">
                {t('billingHub.expiredRequest')}{' '}
                <Link
                  href="/plans"
                  className="font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  /plans
                </Link>
                .
              </div>
            ) : manualRequest?.status === 'REJECTED' ? (
              <div className="rounded-2xl border border-red-400/15 bg-red-400/[0.04] p-4 text-sm leading-6 text-red-200">
                {t('billingHub.rejectedRequest')}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/8 bg-black/20 p-4 text-sm text-zinc-500">
                {t('billingHub.noPendingRequest')}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <section className="rounded-3xl border border-white/10 bg-[#191919] p-5 sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300/80">
              {t('billingHub.receipts')}
            </p>
            <h3 className="mt-1 text-xl font-semibold text-white">
              {t('billingHub.billingHistory')}
            </h3>
            <p className="mt-1 text-sm text-zinc-500">
              {t('billingHub.receiptsDescription')}
            </p>
          </div>
          {hasSubscription && !isAdministrativePlan && (
            <span className="text-xs text-zinc-600">
              {t('billingHub.last12')}
            </span>
          )}
        </div>
        <div className="mt-5 space-y-2">
          {loadingInvoices ? (
            <div
              className="space-y-3 rounded-2xl border border-white/8 bg-black/20 p-4"
              role="status"
              aria-busy="true"
            >
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-black/20 p-5 text-sm text-zinc-500">
              {t('billingHub.noReceipts')}
            </div>
          ) : (
            invoices.map((invoice) => (
              <div
                key={invoice.id}
                className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-zinc-100">
                      {invoice.plan}
                    </p>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${invoice.source === 'MANUAL' ? 'border-sky-400/15 bg-sky-400/[0.06] text-sky-200' : 'border-violet-400/15 bg-violet-400/[0.06] text-violet-200'}`}
                    >
                      {invoice.source === 'MANUAL'
                        ? t('billingHub.manualReceipt')
                        : t('billingHub.stripeInvoice')}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${invoice.status_code === 'paid' ? 'border-emerald-400/15 bg-emerald-400/[0.06] text-emerald-200' : 'border-amber-400/15 bg-amber-400/[0.06] text-amber-200'}`}
                    >
                      {invoiceStatusLabel(
                        invoice.status_code ?? invoice.status,
                      )}
                    </span>
                  </div>
                  {invoice.document_number ? (
                    <p className="mt-2 text-[11px] font-medium text-zinc-400">
                      {t('billingHub.documentNumber')}:{' '}
                      <span className="font-mono text-zinc-300">
                        {invoice.document_number}
                      </span>
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-zinc-500">
                    {invoice.date} ·{' '}
                    {formatAmount(invoice.amount, invoice.currency, locale)}
                  </p>
                </div>
                {invoice.invoice_pdf ||
                invoice.download_url ||
                invoice.hosted_invoice_url ? (
                  <a
                    href={
                      invoice.invoice_pdf ??
                      invoice.download_url ??
                      invoice.hosted_invoice_url ??
                      undefined
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-3.5 text-xs font-semibold text-zinc-200 transition hover:bg-[#292929]"
                  >
                    <Download className="size-3.5" />
                    {invoice.source === 'MANUAL'
                      ? t('billingHub.downloadProof')
                      : invoice.invoice_pdf
                        ? t('billingHub.downloadInvoice')
                        : t('billingHub.viewInvoice')}
                  </a>
                ) : (
                  <span className="text-xs text-zinc-600">
                    {t('billingHub.receiptUnavailable')}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <div className="flex items-center gap-2 text-xs text-zinc-600">
        <Check className="size-3.5 text-emerald-400" />{' '}
        {t('billingHub.securePayments')}
      </div>
    </div>
  );
}
