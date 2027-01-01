'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CircleDollarSign,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

type Quote = {
  id: string;
  barbershop_id: string;
  quote_number: number;
  status: string;
  organization_name: string;
};
type Contract = {
  id: string;
  barbershop_id: string;
  contract_number: number;
  quote_id: string;
  status: string;
  billing_interval: 'month' | 'year';
  base_amount_cents: number;
  recurring_amount_cents: number;
  monthly_equivalent_cents: number;
  one_time_amount_cents: number;
  discount_amount_cents: number;
  tax_amount_cents: number;
  total_amount_cents: number;
  special_conditions: string;
  extras_snapshot: unknown[];
  discounts_snapshot: unknown[];
  locations_contracted: number;
  professionals_contracted: number;
  starts_at: string;
  renews_at: string | null;
  ends_at: string | null;
  last_payment_status: string;
  organization: { name: string; slug: string | null } | null;
};
type Metrics = {
  contracts: {
    total: number;
    active: number;
    pendingPayment: number;
    pastDue: number;
    suspended: number;
    cancelled: number;
  };
  mrrCents: number;
  arrCents: number;
  invoicedCents: number;
  receivedCents: number;
  debtCents: number;
  discountsCents: number;
  vatCents: number;
  creditsCents: number;
  adjustmentsCents: number;
  refundsCents: number;
};
type Details = Record<string, any>;

const eur = (cents: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(
    (Number(cents) || 0) / 100,
  );
const date = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(
        new Date(value),
      )
    : '—';
const inputClass =
  'h-10 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--border-subtle)]';
const labelClass =
  'mb-1.5 block text-sm font-medium text-[var(--text-secondary)]';
const cardClass = 'silentra-panel';
const buttonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-medium text-[var(--text-primary)] transition hover:bg-[#202020] disabled:opacity-50';

export default function EnterpriseContractsConsole() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [details, setDetails] = useState<Details | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [quoteId, setQuoteId] = useState('');
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [professionals, setProfessionals] = useState('1');
  const [locations, setLocations] = useState('1');
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [amendmentEffectiveAt, setAmendmentEffectiveAt] = useState(
    new Date().toISOString().slice(0, 16),
  );
  const [extrasJson, setExtrasJson] = useState('[]');
  const [customPricesJson, setCustomPricesJson] = useState('[]');
  const [discountCodesInput, setDiscountCodesInput] = useState('');
  const [customerTerms, setCustomerTerms] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('succeeded');
  const [invoiceReference, setInvoiceReference] = useState('');
  const [invoiceSubtotal, setInvoiceSubtotal] = useState('');
  const [invoiceDiscount, setInvoiceDiscount] = useState('0');
  const [invoiceTax, setInvoiceTax] = useState('0');
  const [invoicePaid, setInvoicePaid] = useState('0');
  const [invoiceStatus, setInvoiceStatus] = useState('open');
  const [resourceType, setResourceType] = useState<'professional' | 'location'>(
    'professional',
  );
  const [resourceId, setResourceId] = useState('');
  const [resourceStatus, setResourceStatus] = useState('active');
  const [resourceBillable, setResourceBillable] = useState(true);
  const [resourceIncluded, setResourceIncluded] = useState(false);
  const [adjustmentType, setAdjustmentType] = useState('credit');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');

  const selected = useMemo(
    () => contracts.find((row) => row.id === selectedId) ?? null,
    [contracts, selectedId],
  );
  const filtered = useMemo(
    () =>
      contracts.filter(
        (row) =>
          (row.organization?.name ?? '')
            .toLowerCase()
            .includes(search.toLowerCase()) ||
          String(row.contract_number).includes(search) ||
          row.status.toLowerCase().includes(search.toLowerCase()),
      ),
    [contracts, search],
  );

  const load = useCallback(
    async (preferredId?: string) => {
      setLoading(true);
      setError('');
      try {
        const [listResponse, metricsResponse] = await Promise.all([
          fetch('/api/enterprise/contracts', { cache: 'no-store' }),
          fetch('/api/enterprise/contracts/metrics', { cache: 'no-store' }),
        ]);
        const [list, metricData] = await Promise.all([
          listResponse.json(),
          metricsResponse.json(),
        ]);
        if (!listResponse.ok)
          throw new Error(
            list.error || 'Não foi possível carregar os contratos.',
          );
        if (!metricsResponse.ok)
          throw new Error(
            metricData.error || 'Não foi possível carregar as métricas.',
          );
        setContracts(list.contracts ?? []);
        setQuotes(list.eligibleQuotes ?? []);
        setMetrics(metricData);
        const next = preferredId || selectedId || list.contracts?.[0]?.id || '';
        setSelectedId(next);
        if (next) {
          const row = (list.contracts ?? []).find(
            (item: Contract) => item.id === next,
          );
          if (row) {
            const response = await fetch(
              '/api/enterprise/contracts/' +
                next +
                '?barbershopId=' +
                row.barbershop_id,
              { cache: 'no-store' },
            );
            const payload = await response.json();
            if (!response.ok)
              throw new Error(
                payload.error || 'Não foi possível abrir o contrato.',
              );
            setDetails(payload);
            setProfessionals(
              String(payload.contract?.professionals_contracted ?? 1),
            );
            setLocations(String(payload.contract?.locations_contracted ?? 1));
            setInterval(payload.contract?.billing_interval ?? 'month');
          }
        } else setDetails(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Erro inesperado.');
      } finally {
        setLoading(false);
      }
    },
    [selectedId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const call = async (
    url: string,
    method: string,
    body: Record<string, unknown>,
    idempotent = false,
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(idempotent ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
        },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'A operação falhou.');
      setNotice('Alterações guardadas com sucesso.');
      return payload;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'A operação falhou.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const createContract = async () => {
    const quote = quotes.find((row) => row.id === quoteId);
    if (!quote) return;
    const result = await call('/api/enterprise/contracts', 'POST', {
      quoteId,
      barbershopId: quote.barbershop_id,
      startsAt: new Date(startDate + 'T00:00:00').toISOString(),
    });
    if (result?.contract?.id) {
      setQuoteId('');
      await load(result.contract.id);
    }
  };
  const amend = async () => {
    if (!selected) return;
    let extras: unknown, customPrices: unknown;
    try {
      extras = JSON.parse(extrasJson);
      customPrices = JSON.parse(customPricesJson);
    } catch {
      setError(
        'Os extras e preços personalizados têm de estar em JSON válido.',
      );
      return;
    }
    if (!Array.isArray(extras) || !Array.isArray(customPrices)) {
      setError('Os extras e preços personalizados têm de ser listas JSON.');
      return;
    }
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/amendments',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        professionals: Number(professionals),
        locations: Number(locations),
        interval,
        reason: amendmentReason,
        effectiveAt: new Date(amendmentEffectiveAt).toISOString(),
        extras,
        customPrices,
        discountCodes: discountCodesInput
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
        customerTerms,
      },
      true,
    );
    if (result) {
      setAmendmentReason('');
      setNotice(
        'Nova versão guardada. Impacto financeiro: ' +
          eur(result.financialImpactCents ?? 0) +
          ' (equivalente mensal + valor pontual).',
      );
      await load(selected.id);
    }
  };
  const contractAction = async (action: string) => {
    if (!selected) return;
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/actions',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        action,
        reason: 'Ação administrativa manual',
        effectiveAt: new Date().toISOString(),
      },
      true,
    );
    if (result) await load(selected.id);
  };
  const addPayment = async () => {
    if (!selected) return;
    const amountCents = Math.round(
      Number(paymentAmount.replace(',', '.')) * 100,
    );
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/payments',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        amountCents,
        status: paymentStatus,
        reference: paymentReference,
      },
      true,
    );
    if (result) {
      setPaymentAmount('');
      setPaymentReference('');
      await load(selected.id);
    }
  };
  const addInvoice = async () => {
    if (!selected) return;
    const cents = (value: string) =>
      Math.round(Number(value.replace(',', '.')) * 100);
    const subtotalCents = cents(invoiceSubtotal),
      discountCents = cents(invoiceDiscount),
      taxCents = cents(invoiceTax);
    const totalCents = subtotalCents - discountCents + taxCents,
      amountPaidCents = cents(invoicePaid);
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/invoices',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        reference: invoiceReference,
        subtotalCents,
        discountCents,
        taxCents,
        totalCents,
        amountPaidCents,
        status: invoiceStatus,
      },
      true,
    );
    if (result) {
      setInvoiceReference('');
      setInvoiceSubtotal('');
      setInvoicePaid('0');
      await load(selected.id);
    }
  };
  const addResource = async () => {
    if (!selected) return;
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/resources',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        resourceType,
        resourceId,
        status: resourceStatus,
        billable: resourceBillable,
        includedInMinimum:
          resourceType === 'professional' ? resourceIncluded : false,
        includedInContract:
          resourceType === 'location' ? resourceIncluded : false,
      },
      true,
    );
    if (result) {
      setResourceId('');
      await load(selected.id);
    }
  };
  const addAdjustment = async () => {
    if (!selected) return;
    const amountCents = Math.round(
      Number(adjustmentAmount.replace(',', '.')) * 100,
    );
    const result = await call(
      '/api/enterprise/contracts/' + selected.id + '/adjustments',
      'POST',
      {
        barbershopId: selected.barbershop_id,
        type: adjustmentType,
        amountCents,
        reason: adjustmentReason,
      },
      true,
    );
    if (result) {
      setAdjustmentAmount('');
      setAdjustmentReason('');
      await load(selected.id);
    }
  };

  const metric = (label: string, value: number, icon: typeof Wallet) => {
    const Icon = icon;
    return (
      <div className={cardClass}>
        <div className="flex items-center justify-between">
          <p className="text-sm text-[var(--text-secondary)]">{label}</p>
          <Icon className="size-4 text-[var(--text-primary)]" />
        </div>
        <p className="mt-3 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
          {eur(value)}
        </p>
      </div>
    );
  };

  return (
    <main className="min-h-screen bg-[#101010] px-3 py-5 text-[var(--text-primary)] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/silentra-admin"
              className="flex size-10 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)] hover:bg-[#202020]"
              aria-label="Voltar à Silentra Admin"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <div>
              <h1 className="silentra-page-title">Contratos Enterprise</h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Gestão comercial e financeira manual por organização.
              </p>
            </div>
          </div>
          <button
            type="button"
            className={secondaryClass}
            onClick={() => void load(selectedId)}
            disabled={loading || busy}
          >
            <RefreshCw className="size-4" /> Atualizar
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[#202020] px-4 py-3 text-sm text-[var(--text-primary)]">
          <ShieldCheck className="size-4 shrink-0" /> Modo manual ativo. Sem
          Stripe, cobranças automáticas ou emissão de documentos fiscais.
        </div>
        {error && (
          <div role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="silentra-tile text-sm text-[var(--text-primary)]"
          >
            {notice}
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metric('MRR contratado', metrics?.mrrCents ?? 0, CircleDollarSign)}
          {metric('ARR contratado', metrics?.arrCents ?? 0, CalendarClock)}
          {metric(
            'Valor faturado (registado)',
            metrics?.invoicedCents ?? 0,
            FileText,
          )}
          {metric('Valor recebido', metrics?.receivedCents ?? 0, Wallet)}
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">
              Dívida registada
            </p>
            <p className="mt-3 text-xl font-semibold tabular-nums text-[#FCD58A]">
              {eur(metrics?.debtCents ?? 0)}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">
              Contratos ativos
            </p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {metrics?.contracts.active ?? 0}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">Descontos</p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {eur(metrics?.discountsCents ?? 0)}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">
              IVA registado
            </p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {eur(metrics?.vatCents ?? 0)}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">Créditos</p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {eur(metrics?.creditsCents ?? 0)}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">Ajustes</p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {eur(metrics?.adjustmentsCents ?? 0)}
            </p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-[var(--text-secondary)]">Reembolsos</p>
            <p className="mt-3 text-xl font-semibold text-[var(--text-primary)]">
              {eur(metrics?.refundsCents ?? 0)}
            </p>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.6fr)]">
          <div className={cardClass + ' space-y-4'}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Contratos</h2>
              <span className="text-sm text-[var(--text-secondary)]">
                {contracts.length}
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-3 size-4 text-[var(--text-secondary)]" />
              <input
                className={inputClass + ' pl-9'}
                placeholder="Pesquisar organização, contrato…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="max-h-[520px] space-y-2 overflow-y-auto">
              {filtered.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(row.id);
                    void load(row.id);
                  }}
                  className={
                    'w-full rounded-[var(--silentra-radius-control)] border p-3 text-left transition ' +
                    (row.id === selectedId
                      ? 'border-[#F5F5F5] bg-[#202020]'
                      : 'border-[var(--border-subtle)] bg-[#191919] hover:bg-[#202020]')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {row.organization?.name ?? 'Organização'} · #
                      {row.contract_number}
                    </p>
                    <span className="text-sm text-[var(--text-secondary)]">
                      {row.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {row.professionals_contracted} profissionais ·{' '}
                    {row.locations_contracted} localizações ·{' '}
                    {row.billing_interval === 'year' ? 'Anual' : 'Mensal'}
                  </p>
                  <p className="mt-2 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {eur(row.recurring_amount_cents)}{' '}
                    <span className="text-sm font-normal text-[var(--text-secondary)]">
                      /{row.billing_interval === 'year' ? 'ano' : 'mês'}
                    </span>
                  </p>
                </button>
              ))}
              {!filtered.length && (
                <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  Ainda não existem contratos Enterprise.
                </p>
              )}
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <h3 className="mb-3 text-sm font-semibold">
                Converter proposta aceite
              </h3>
              <label className={labelClass}>Proposta</label>
              <select
                className={inputClass}
                value={quoteId}
                onChange={(e) => setQuoteId(e.target.value)}
              >
                <option value="">Selecionar proposta…</option>
                {quotes.map((q) => (
                  <option key={q.id} value={q.id}>
                    #{q.quote_number} · {q.organization_name} · {q.status}
                  </option>
                ))}
              </select>
              <label className={labelClass + ' mt-3'}>Início do contrato</label>
              <input
                className={inputClass}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <button
                type="button"
                className={buttonClass + ' mt-3 w-full'}
                disabled={busy || !quoteId}
                onClick={() => void createContract()}
              >
                <Plus className="size-4" /> Criar contrato manual
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {!selected || !details ? (
              <div
                className={
                  cardClass +
                  ' flex min-h-64 items-center justify-center text-sm text-[var(--text-secondary)]'
                }
              >
                {loading
                  ? 'A carregar contratos…'
                  : 'Seleciona um contrato para gerir os detalhes.'}
              </div>
            ) : (
              <>
                <section className={cardClass + ' space-y-4'}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-[var(--text-primary)]">
                        {selected.organization?.name ?? 'Organização'}
                      </p>
                      <h2 className="mt-1 text-xl font-semibold">
                        Contrato #{selected.contract_number}
                      </h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Início {date(selected.starts_at)} · Renovação{' '}
                        {date(selected.renews_at)} · Fim{' '}
                        {date(selected.ends_at)}
                      </p>
                    </div>
                    <span className="text-sm text-[var(--text-primary)]">
                      {selected.status}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Valor recorrente
                      </p>
                      <p className="mt-1 font-semibold">
                        {eur(selected.recurring_amount_cents)} /{' '}
                        {selected.billing_interval === 'year' ? 'ano' : 'mês'}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Profissionais
                      </p>
                      <p className="mt-1 font-semibold">
                        {selected.professionals_contracted}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Localizações
                      </p>
                      <p className="mt-1 font-semibold">
                        {selected.locations_contracted}
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Preço base
                      </p>
                      <p className="mt-1 font-semibold">
                        {eur(selected.base_amount_cents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Descontos
                      </p>
                      <p className="mt-1 font-semibold">
                        {eur(selected.discount_amount_cents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        IVA registado
                      </p>
                      <p className="mt-1 font-semibold">
                        {eur(selected.tax_amount_cents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Total contratual
                      </p>
                      <p className="mt-1 font-semibold">
                        {eur(selected.total_amount_cents)}
                      </p>
                    </div>
                  </div>
                  {selected.special_conditions ? (
                    <div className="silentra-tile">
                      <p className="text-sm text-[var(--text-secondary)]">
                        Condições especiais
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                        {selected.special_conditions}
                      </p>
                    </div>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Duração
                      </p>
                      <p className="mt-1 text-sm">
                        {details.contract?.duration_months
                          ? details.contract.duration_months + ' meses'
                          : 'Sem termo definido'}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Extras contratados
                      </p>
                      <p className="mt-1 text-sm">
                        {Array.isArray(selected.extras_snapshot)
                          ? selected.extras_snapshot.length
                          : 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Funcionalidades autorizadas
                      </p>
                      <p className="mt-1 text-sm">
                        {Array.isArray(details.contract?.authorized_features)
                          ? details.contract.authorized_features.length
                          : 0}
                      </p>
                    </div>
                  </div>
                  {Array.isArray(details.contract?.authorized_features) &&
                  details.contract.authorized_features.length > 0 ? (
                    <p className="break-words text-sm text-[var(--text-secondary)]">
                      {details.contract.authorized_features
                        .map((feature: unknown) =>
                          typeof feature === 'string'
                            ? feature
                            : JSON.stringify(feature),
                        )
                        .join(' · ')}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={secondaryClass}
                      disabled={busy || selected.status === 'suspended'}
                      onClick={() => void contractAction('suspend')}
                    >
                      Suspender
                    </button>
                    <button
                      className={secondaryClass}
                      disabled={busy || selected.status !== 'suspended'}
                      onClick={() => void contractAction('reactivate')}
                    >
                      Reativar
                    </button>
                    <button
                      className={secondaryClass}
                      disabled={
                        busy ||
                        ['cancelled', 'expired'].includes(selected.status)
                      }
                      onClick={() => void contractAction('renew')}
                    >
                      Renovar
                    </button>
                    <button
                      className="inline-flex min-h-11 items-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm text-[#FDA4A4] hover:bg-[#202020]"
                      disabled={
                        busy ||
                        ['cancelled', 'expired'].includes(selected.status)
                      }
                      onClick={() => {
                        if (
                          confirm(
                            'Cancelar este contrato? O histórico será preservado.',
                          )
                        )
                          void contractAction('cancel');
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </section>

                <section className={cardClass + ' space-y-3'}>
                  <h3 className="font-semibold">Alteração contratual</h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className={labelClass}>
                        Profissionais contratados
                      </label>
                      <input
                        className={inputClass}
                        type="number"
                        min="1"
                        max="500"
                        value={professionals}
                        onChange={(e) => setProfessionals(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Localizações contratadas
                      </label>
                      <input
                        className={inputClass}
                        type="number"
                        min="1"
                        max="500"
                        value={locations}
                        onChange={(e) => setLocations(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Periodicidade</label>
                      <select
                        className={inputClass}
                        value={interval}
                        onChange={(e) =>
                          setInterval(e.target.value as 'month' | 'year')
                        }
                      >
                        <option value="month">Mensal</option>
                        <option value="year">Anual</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Extras (JSON)</label>
                      <textarea
                        className={inputClass + ' min-h-20 py-2'}
                        value={extrasJson}
                        onChange={(e) => setExtrasJson(e.target.value)}
                        placeholder='[{"componentId":"…","quantity":1}]'
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Preços personalizados (JSON)
                      </label>
                      <textarea
                        className={inputClass + ' min-h-20 py-2'}
                        value={customPricesJson}
                        onChange={(e) => setCustomPricesJson(e.target.value)}
                        placeholder='[{"componentId":"…","unitAmountCents":5000}]'
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Códigos de desconto</label>
                      <input
                        className={inputClass}
                        value={discountCodesInput}
                        onChange={(e) => setDiscountCodesInput(e.target.value)}
                        placeholder="PARCERIA, ANUAL"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Condições especiais</label>
                    <textarea
                      className={inputClass + ' min-h-20 py-2'}
                      value={customerTerms}
                      onChange={(e) => setCustomerTerms(e.target.value)}
                      placeholder="Condições comerciais acordadas com a organização"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Data de eficácia</label>
                      <input
                        className={inputClass}
                        type="datetime-local"
                        value={amendmentEffectiveAt}
                        onChange={(e) =>
                          setAmendmentEffectiveAt(e.target.value)
                        }
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Motivo da alteração</label>
                      <input
                        className={inputClass}
                        value={amendmentReason}
                        onChange={(e) => setAmendmentReason(e.target.value)}
                        placeholder="Descrever a alteração"
                      />
                    </div>
                  </div>
                  <button
                    className={buttonClass}
                    disabled={busy || !amendmentReason.trim()}
                    onClick={() => void amend()}
                  >
                    Guardar nova versão contratual
                  </button>
                </section>

                <section className={cardClass + ' space-y-3'}>
                  <h3 className="font-semibold">
                    Profissionais e localizações faturáveis
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Tipo</label>
                      <select
                        className={inputClass}
                        value={resourceType}
                        onChange={(e) =>
                          setResourceType(
                            e.target.value as 'professional' | 'location',
                          )
                        }
                      >
                        <option value="professional">Profissional</option>
                        <option value="location">Localização</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>ID do recurso</label>
                      <input
                        className={inputClass}
                        value={resourceId}
                        onChange={(e) => setResourceId(e.target.value)}
                        placeholder="UUID do profissional/localização"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Estado</label>
                      <select
                        className={inputClass}
                        value={resourceStatus}
                        onChange={(e) => setResourceStatus(e.target.value)}
                      >
                        <option value="active">Ativo</option>
                        <option value="inactive">Inativo</option>
                        <option value="temporarily_disabled">
                          Temporariamente desativado
                        </option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={resourceBillable}
                        onChange={(e) => setResourceBillable(e.target.checked)}
                      />{' '}
                      Faturável
                    </label>
                    <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={resourceIncluded}
                        onChange={(e) => setResourceIncluded(e.target.checked)}
                      />{' '}
                      Incluído no mínimo/contrato
                    </label>
                  </div>
                  <button
                    className={secondaryClass}
                    disabled={busy || !resourceId.trim()}
                    onClick={() => void addResource()}
                  >
                    Registar recurso (mantém histórico)
                  </button>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['professionals', 'locations'] as const).map((key) => (
                      <div key={key} className="silentra-tile">
                        <p className="text-sm text-[var(--text-secondary)]">
                          {key === 'professionals'
                            ? 'Profissionais'
                            : 'Localizações'}
                        </p>
                        <p className="mt-1 text-sm">
                          Ativos: {details.resourceSummary?.[key]?.active ?? 0}{' '}
                          · Inativos:{' '}
                          {details.resourceSummary?.[key]?.inactive ?? 0}
                        </p>
                        <p className="text-sm">
                          Temporários:{' '}
                          {details.resourceSummary?.[key]
                            ?.temporarilyDisabled ?? 0}{' '}
                          · Faturáveis:{' '}
                          {details.resourceSummary?.[key]?.billableQuantity ??
                            0}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="max-h-44 space-y-1 overflow-y-auto">
                    {(details.resources ?? []).map((r: any) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-subtle)] py-2 text-sm"
                      >
                        <span>
                          {r.resource_type} · {r.resource_id}
                        </span>
                        <span>
                          {r.status} ·{' '}
                          {r.billable ? 'Faturável' : 'Não faturável'} · desde{' '}
                          {date(r.effective_from)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="grid gap-4 lg:grid-cols-2">
                  <div className={cardClass + ' space-y-3'}>
                    <h3 className="font-semibold">Registar pagamento manual</h3>
                    <div>
                      <label className={labelClass}>Valor recebido (€)</label>
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        Referência / comprovativo
                      </label>
                      <input
                        className={inputClass}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Estado</label>
                      <select
                        className={inputClass}
                        value={paymentStatus}
                        onChange={(e) => setPaymentStatus(e.target.value)}
                      >
                        <option value="succeeded">Recebido</option>
                        <option value="pending">Pendente</option>
                        <option value="failed">Falhado</option>
                      </select>
                    </div>
                    <button
                      className={buttonClass}
                      disabled={
                        busy ||
                        !paymentReference.trim() ||
                        Number(paymentAmount.replace(',', '.')) <= 0
                      }
                      onClick={() => void addPayment()}
                    >
                      Guardar pagamento
                    </button>
                    <div className="space-y-1">
                      {(details.payments ?? []).map((p: any) => (
                        <div
                          key={p.id}
                          className="flex justify-between gap-2 border-t border-[var(--border-subtle)] py-2 text-sm"
                        >
                          <span>
                            {p.status} · {p.reference}
                          </span>
                          <strong>{eur(p.amount_cents)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className={cardClass + ' space-y-3'}>
                    <h3 className="font-semibold">Registar fatura externa</h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Regista uma referência de fatura emitida por um sistema
                      externo. A Silentra não emite documentos fiscais.
                    </p>
                    <div>
                      <label className={labelClass}>Referência</label>
                      <input
                        className={inputClass}
                        value={invoiceReference}
                        onChange={(e) => setInvoiceReference(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelClass}>Subtotal (€)</label>
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          value={invoiceSubtotal}
                          onChange={(e) => setInvoiceSubtotal(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Desconto (€)</label>
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          value={invoiceDiscount}
                          onChange={(e) => setInvoiceDiscount(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>IVA (€)</label>
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          value={invoiceTax}
                          onChange={(e) => setInvoiceTax(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Já recebido (€)</label>
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          value={invoicePaid}
                          onChange={(e) => setInvoicePaid(e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Estado</label>
                      <select
                        className={inputClass}
                        value={invoiceStatus}
                        onChange={(e) => setInvoiceStatus(e.target.value)}
                      >
                        <option value="open">Em aberto</option>
                        <option value="paid">Paga</option>
                        <option value="void">Anulada</option>
                      </select>
                    </div>
                    <button
                      className={buttonClass}
                      disabled={
                        busy ||
                        invoiceReference.trim().length < 2 ||
                        Number(invoiceSubtotal.replace(',', '.')) <= 0
                      }
                      onClick={() => void addInvoice()}
                    >
                      Guardar referência
                    </button>
                    <div className="space-y-1">
                      {(details.invoices ?? []).map((inv: any) => (
                        <div
                          key={inv.id}
                          className="flex justify-between gap-2 border-t border-[var(--border-subtle)] py-2 text-sm"
                        >
                          <span>
                            {inv.invoice_number} · {inv.status}
                          </span>
                          <strong>{eur(inv.total_cents)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <section className={cardClass + ' space-y-3'}>
                  <h3 className="font-semibold">
                    Créditos, descontos e ajustes
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      className={inputClass}
                      value={adjustmentType}
                      onChange={(e) => setAdjustmentType(e.target.value)}
                    >
                      <option value="credit">Crédito</option>
                      <option value="debit">Débito</option>
                      <option value="discount">Desconto</option>
                      <option value="tax_correction">Correção de IVA</option>
                      <option value="refund">Reembolso</option>
                    </select>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      placeholder="Valor (€)"
                      value={adjustmentAmount}
                      onChange={(e) => setAdjustmentAmount(e.target.value)}
                    />
                    <input
                      className={inputClass}
                      placeholder="Motivo obrigatório"
                      value={adjustmentReason}
                      onChange={(e) => setAdjustmentReason(e.target.value)}
                    />
                  </div>
                  <button
                    className={secondaryClass}
                    disabled={
                      busy ||
                      Number(adjustmentAmount.replace(',', '.')) <= 0 ||
                      adjustmentReason.trim().length < 3
                    }
                    onClick={() => void addAdjustment()}
                  >
                    Registar ajuste
                  </button>
                  <div className="space-y-1">
                    {(details.adjustments ?? []).map((a: any) => (
                      <div
                        key={a.id}
                        className="flex justify-between gap-2 border-t border-[var(--border-subtle)] py-2 text-sm"
                      >
                        <span>
                          {a.adjustment_type} · {a.reason}
                        </span>
                        <strong>{eur(a.amount_cents)}</strong>
                      </div>
                    ))}
                  </div>
                </section>

                <section className={cardClass + ' space-y-3'}>
                  <h3 className="font-semibold">
                    Histórico contratual imutável
                  </h3>
                  {(details.versions ?? []).map((v: any) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap justify-between gap-3 border-t border-[var(--border-subtle)] py-2 text-sm"
                    >
                      <span>
                        v{v.version_number} · {v.source} ·{' '}
                        {date(v.effective_at)}
                      </span>
                      <strong>{eur(v.total_amount_cents)}</strong>
                    </div>
                  ))}
                  {(details.amendments ?? []).map((a: any) => (
                    <div
                      key={a.id}
                      className="border-t border-[var(--border-subtle)] py-2 text-sm text-[var(--text-secondary)]"
                    >
                      {a.amendment_type} · {a.reason} · impacto{' '}
                      {eur(a.financial_impact_cents)}
                    </div>
                  ))}
                  {(details.events ?? []).map((e: any) => (
                    <div
                      key={e.id}
                      className="border-t border-[var(--border-subtle)] py-2 text-sm text-[var(--text-secondary)]"
                    >
                      {e.event_type} · {date(e.created_at)}
                    </div>
                  ))}
                </section>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
