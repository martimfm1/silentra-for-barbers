'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type Locale = 'pt' | 'en';
type PortalData = {
  organization: { name: string };
  contract: null | {
    contractNumber: number;
    status: string;
    paymentMethod: string;
    billingInterval: 'month' | 'year';
    baseAmountCents: number;
    recurringAmountCents: number;
    monthlyEquivalentCents: number;
    oneTimeAmountCents: number;
    taxAmountCents: number;
    totalAmountCents: number;
    locationsContracted: number;
    professionalsContracted: number;
    billableLocations: number;
    billableProfessionals: number;
    startsAt: string;
    renewsAt: string | null;
    endsAt: string | null;
    lastPaymentStatus: string;
    versionNumber: number | null;
    extras: Array<{
      name: string;
      quantity: number;
      interval: string;
      totalCents: number;
    }>;
    resources: Array<{
      type: string;
      name: string;
      status: string;
      billable: boolean;
      included: boolean;
    }>;
  };
  history: {
    invoices: Array<{
      id: string;
      number: string | null;
      status: string;
      totalCents: number;
      paidCents: number;
      remainingCents: number;
      dueAt: string | null;
      paidAt: string | null;
      createdAt: string;
    }>;
    payments: Array<{
      id: string;
      status: string;
      amountCents: number;
      refundedCents: number;
      paidAt: string | null;
      createdAt: string;
    }>;
    events: Array<{
      id: string;
      type: string;
      status?: string;
      date: string;
      financialImpactCents?: number;
    }>;
  };
};

export function EnterpriseCommercialPortal({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/commercial-portal', {
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          response.status === 401 || response.status === 403
            ? en
              ? 'This area is only available to organization owners and administrators.'
              : 'Esta área está disponível apenas para proprietários e administradores da organização.'
            : result.error ||
                (en
                  ? 'Unable to load your commercial information.'
                  : 'Não foi possível carregar a informação comercial.'),
        );
      setData(result as PortalData);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }, [en]);
  useEffect(() => {
    void load();
  }, [load]);

  const money = useMemo(
    () =>
      new Intl.NumberFormat(en ? 'en-IE' : 'pt-PT', {
        style: 'currency',
        currency: 'EUR',
      }),
    [en],
  );
  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(en ? 'en-IE' : 'pt-PT', {
          dateStyle: 'medium',
        }).format(new Date(value))
      : '—';
  const labels: Record<string, string> = en
    ? {
        active: 'Active',
        pending_payment: 'Pending payment',
        past_due: 'Past due',
        suspended: 'Suspended',
        cancelled: 'Cancelled',
        expired: 'Expired',
        paid: 'Paid',
        open: 'Open',
        void: 'Void',
        succeeded: 'Successful',
        pending: 'Pending',
        failed: 'Failed',
        refunded: 'Refunded',
        partially_refunded: 'Partially refunded',
        unpaid: 'Unpaid',
        inactive: 'Inactive',
        temporarily_disabled: 'Temporarily disabled',
        month: 'Monthly',
        year: 'Annual',
        manual: 'Manual billing',
      }
    : {
        active: 'Ativo',
        pending_payment: 'Pagamento pendente',
        past_due: 'Pagamento em atraso',
        suspended: 'Suspenso',
        cancelled: 'Cancelado',
        expired: 'Expirado',
        paid: 'Pago',
        open: 'Em aberto',
        void: 'Anulado',
        succeeded: 'Concluído',
        pending: 'Pendente',
        failed: 'Falhado',
        refunded: 'Reembolsado',
        partially_refunded: 'Parcialmente reembolsado',
        unpaid: 'Por pagar',
        inactive: 'Inativo',
        temporarily_disabled: 'Desativado temporariamente',
        month: 'Mensal',
        year: 'Anual',
        manual: 'Faturação manual',
      };
  const c = data?.contract;
  const eventLabel = (value: string) => {
    const labels: Record<string, [string, string]> = {
      created: ['Contrato criado', 'Contract created'],
      activated: ['Contrato ativado', 'Contract activated'],
      suspended: ['Contrato suspenso', 'Contract suspended'],
      reactivated: ['Contrato reativado', 'Contract reactivated'],
      renewed: ['Contrato renovado', 'Contract renewed'],
      cancelled: ['Contrato cancelado', 'Contract cancelled'],
      professionals_changed: [
        'Profissionais atualizados',
        'Professionals updated',
      ],
      locations_changed: ['Localizações atualizadas', 'Locations updated'],
      extras_changed: ['Extras atualizados', 'Extras updated'],
      interval_changed: ['Periodicidade alterada', 'Billing interval changed'],
      discount_changed: [
        'Condições comerciais alteradas',
        'Commercial terms updated',
      ],
      manual_adjustment: ['Ajuste manual', 'Manual adjustment'],
      terms_changed: ['Condições atualizadas', 'Terms updated'],
      renewal: ['Renovação', 'Renewal'],
      reactivation: ['Reativação', 'Reactivation'],
      suspension: ['Suspensão', 'Suspension'],
      cancellation: ['Cancelamento', 'Cancellation'],
    };
    return labels[value]?.[en ? 1 : 0] ?? value.replaceAll('_', ' ');
  };
  const billableProfessionals =
    c?.resources.filter(
      (resource) =>
        resource.type === 'professional' &&
        resource.billable &&
        resource.status === 'active',
    ).length ?? 0;
  const billableLocations =
    c?.resources.filter(
      (resource) =>
        resource.type === 'location' &&
        resource.billable &&
        resource.status === 'active',
    ).length ?? 0;

  return (
    <div className="min-h-screen bg-zinc-950 px-4 pb-16 pt-8 text-zinc-50 sm:px-6 sm:pt-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-emerald-300">
              SILENTRA FOR BARBERS
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              {en ? 'Commercial overview' : 'Área comercial'}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              {data?.organization.name ??
                (en ? 'Your organization' : 'A tua organização')}
            </p>
          </div>
          <Link
            href="/dashboard"
            className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-zinc-300 hover:bg-white/[0.04]"
          >
            {en ? 'Back to dashboard' : 'Voltar à dashboard'}
          </Link>
        </div>
        {loading ? (
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
              />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-rose-300/20 bg-rose-300/[0.05] p-5"
          >
            <p className="text-sm text-rose-200">{error}</p>
            <button
              onClick={() => void load()}
              className="mt-4 rounded-lg border border-white/10 px-3 py-2 text-xs"
            >
              {en ? 'Try again' : 'Tentar novamente'}
            </button>
          </div>
        ) : !data || !c ? (
          <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.025] p-7">
            <h2 className="text-xl font-semibold">
              {en
                ? 'No Enterprise contract found'
                : 'Não foi encontrado um contrato Enterprise'}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-500">
              {en
                ? 'When your Enterprise agreement is activated, your plan, billing and financial history will appear here.'
                : 'Quando o teu acordo Enterprise estiver ativo, o plano, a faturação e o histórico financeiro serão apresentados aqui.'}
            </p>
            <Link
              href="/enterprise"
              className="mt-5 inline-flex rounded-xl bg-emerald-400 px-4 py-3 text-xs font-semibold text-zinc-950"
            >
              {en ? 'Contact Silentra' : 'Contactar a Silentra'}
            </Link>
          </div>
        ) : (
          <>
            <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <article className="rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.04] p-4">
                <p className="text-xs text-zinc-500">
                  {en ? 'Contracted plan' : 'Plano contratado'}
                </p>
                <p className="mt-2 text-xl font-semibold">Enterprise</p>
                <p className="mt-1 text-xs text-zinc-500">
                  #{c.contractNumber} · v{c.versionNumber ?? '—'}
                </p>
              </article>
              <article className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-xs text-zinc-500">
                  {en ? 'Recurring amount' : 'Valor recorrente'}
                </p>
                <p className="mt-2 text-xl font-semibold tabular-nums">
                  {money.format(c.recurringAmountCents / 100)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {labels[c.billingInterval] ?? c.billingInterval}
                </p>
              </article>
              <article className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-xs text-zinc-500">
                  {en ? 'Next renewal' : 'Próxima renovação'}
                </p>
                <p className="mt-2 text-xl font-semibold">{date(c.renewsAt)}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {en ? 'Contract starts' : 'Início do contrato'}:{' '}
                  {date(c.startsAt)}
                </p>
              </article>
              <article className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-xs text-zinc-500">
                  {en ? 'Subscription' : 'Subscrição'}
                </p>
                <p className="mt-2 text-xl font-semibold">
                  {labels[c.paymentMethod] ?? c.paymentMethod}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {labels[c.status] ?? c.status} ·{' '}
                  {labels[c.lastPaymentStatus] ?? c.lastPaymentStatus}
                </p>
              </article>
            </section>
            <section className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <h2 className="text-base font-semibold">
                  {en ? 'Contract scope' : 'Âmbito do contrato'}
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-zinc-500">
                      {en ? 'Contracted locations' : 'Localizações contratadas'}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {c.locationsContracted}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">
                      {en ? 'Billable locations' : 'Localizações faturáveis'}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {c.billableLocations}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">
                      {en
                        ? 'Contracted professionals'
                        : 'Profissionais contratados'}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {c.professionalsContracted}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">
                      {en
                        ? 'Billable professionals'
                        : 'Profissionais faturáveis'}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {c.billableProfessionals}
                    </p>
                  </div>
                </div>
                <div className="mt-5 border-t border-white/[0.07] pt-4">
                  <h3 className="text-xs font-semibold text-zinc-300">
                    {en ? 'Assigned resources' : 'Recursos associados'}
                  </h3>
                  {c.resources.length ? (
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {c.resources.map((resource, index) => (
                        <li
                          key={resource.type + resource.name + index}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] px-3 py-2.5"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-xs text-zinc-200">
                              {resource.name}
                            </span>
                            <span className="mt-0.5 block text-[10px] text-zinc-500">
                              {resource.type === 'professional'
                                ? en
                                  ? 'Professional'
                                  : 'Profissional'
                                : en
                                  ? 'Location'
                                  : 'Localização'}{' '}
                              · {labels[resource.status] ?? resource.status}
                            </span>
                          </span>
                          <span className="shrink-0 text-[10px] text-zinc-500">
                            {resource.billable
                              ? en
                                ? 'Billable'
                                : 'Faturável'
                              : en
                                ? 'Included'
                                : 'Incluído'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-zinc-500">
                      {en
                        ? 'No individually assigned resources. Contracted quantities apply.'
                        : 'Sem recursos associados individualmente. Aplicam-se as quantidades contratadas.'}
                    </p>
                  )}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <h2 className="text-base font-semibold">
                  {en ? 'Billing summary' : 'Resumo de faturação'}
                </h2>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex justify-between gap-3 text-zinc-400">
                    <span>
                      {en ? 'Monthly equivalent' : 'Equivalente mensal'}
                    </span>
                    <span className="font-medium tabular-nums text-zinc-200">
                      {money.format(c.monthlyEquivalentCents / 100)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-zinc-400">
                    <span>
                      {en ? 'One-time services' : 'Serviços pontuais'}
                    </span>
                    <span className="font-medium tabular-nums text-zinc-200">
                      {money.format(c.oneTimeAmountCents / 100)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-zinc-400">
                    <span>{en ? 'Taxes' : 'Impostos'}</span>
                    <span className="font-medium tabular-nums text-zinc-200">
                      {money.format(c.taxAmountCents / 100)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-white/[0.07] pt-3 text-zinc-300">
                    <span>{en ? 'Contract total' : 'Total do contrato'}</span>
                    <span className="font-semibold tabular-nums text-white">
                      {money.format(c.totalAmountCents / 100)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-zinc-500">
                    <span>{en ? 'Payment method' : 'Método de pagamento'}</span>
                    <span>{labels[c.paymentMethod] ?? c.paymentMethod}</span>
                  </div>
                </div>
                <div className="mt-5 border-t border-white/[0.07] pt-4">
                  <h3 className="text-xs font-semibold text-zinc-300">
                    {en ? 'Contracted extras' : 'Extras contratados'}
                  </h3>
                  {c.extras.length ? (
                    <ul className="mt-2 space-y-2">
                      {c.extras.map((extra, index) => (
                        <li
                          key={extra.name + index}
                          className="flex justify-between gap-3 text-xs"
                        >
                          <span className="min-w-0 text-zinc-400">
                            {extra.name} × {extra.quantity}
                          </span>
                          <span className="shrink-0 tabular-nums text-zinc-200">
                            {money.format(extra.totalCents / 100)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-zinc-500">
                      {en
                        ? 'No additional extras in this contract.'
                        : 'Sem extras adicionais neste contrato.'}
                    </p>
                  )}
                </div>
              </div>
            </section>
            <section className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <h2 className="text-base font-semibold">
                  {en ? 'Invoices' : 'Faturas'}
                </h2>
                {data.history.invoices.length ? (
                  <div className="mt-3 divide-y divide-white/[0.06]">
                    {data.history.invoices.map((invoice) => (
                      <div
                        key={invoice.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-xs font-medium text-zinc-200">
                            {invoice.number || (en ? 'Invoice' : 'Fatura')}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-500">
                            {date(invoice.createdAt)} ·{' '}
                            {labels[invoice.status] ?? invoice.status}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold tabular-nums">
                            {money.format(invoice.totalCents / 100)}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {en ? 'Paid' : 'Pago'}:{' '}
                            {money.format(invoice.paidCents / 100)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-zinc-500">
                    {en
                      ? 'No invoices recorded yet.'
                      : 'Ainda não existem faturas registadas.'}
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <h2 className="text-base font-semibold">
                  {en ? 'Payments' : 'Pagamentos'}
                </h2>
                {data.history.payments.length ? (
                  <div className="mt-3 divide-y divide-white/[0.06]">
                    {data.history.payments.map((payment) => (
                      <div
                        key={payment.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-xs font-medium text-zinc-200">
                            {labels[payment.status] ?? payment.status}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-500">
                            {date(payment.paidAt ?? payment.createdAt)}
                          </p>
                        </div>
                        <p className="text-sm font-semibold tabular-nums">
                          {money.format(payment.amountCents / 100)}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-zinc-500">
                    {en
                      ? 'No payments recorded yet.'
                      : 'Ainda não existem pagamentos registados.'}
                  </p>
                )}
              </div>
            </section>
            <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.025] p-5">
              <h2 className="text-base font-semibold">
                {en ? 'Commercial history' : 'Histórico comercial'}
              </h2>
              {data.history.events.length ? (
                <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                  {data.history.events.map((event) => (
                    <li
                      key={event.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] px-3 py-2.5"
                    >
                      <span className="min-w-0 text-xs text-zinc-300">
                        {eventLabel(event.type)}
                      </span>
                      <span className="shrink-0 text-[10px] text-zinc-500">
                        {date(event.date)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-xs text-zinc-500">
                  {en
                    ? 'No commercial events recorded.'
                    : 'Ainda não existem eventos comerciais.'}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
