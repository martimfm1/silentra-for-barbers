'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { ArrowLeft, Plus, RefreshCw, TrendingUp } from 'lucide-react';

type Cost = {
  id: string;
  channel: string;
  campaign: string | null;
  cost_category: string;
  amount_minor: number;
  currency: string;
  occurred_on: string;
  allocation_method: string;
  notes: string | null;
  created_at: string;
};
type Payload = {
  ok?: boolean;
  error?: string;
  costs?: Cost[];
  totalsMinor?: Record<string, number>;
};
type Lead = {
  id: string;
  business_name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  channel: string;
  campaign: string | null;
  stage: string;
  notes: string | null;
  converted_barbershop_id?: string | null;
  created_at: string;
};
type ShopOption = { id: string; name: string };
type GrowthMetrics = {
  period: { from: string; to: string };
  totals: {
    leads: number;
    leadStages: Record<string, number>;
    payingCustomers: number;
    payments: number;
    spend: Array<{ currency: string; amountMinor: number; entries: number }>;
    revenue: Array<{ currency: string; amountMinor: number; payments: number }>;
  };
  channels: Array<{
    channel: string;
    acquiredPayingCustomers: number;
    revenue: Array<{ currency: string; amountMinor: number; payments: number }>;
    spend: Array<{
      currency: string;
      amountMinor: number;
      cacMinor: number | null;
      roiPercent: number | null;
    }>;
  }>;
  campaigns: Array<{
    channel: string;
    campaign: string | null;
    acquiredPayingCustomers: number;
    revenue: Array<{ currency: string; amountMinor: number; payments: number }>;
    spend: Array<{
      currency: string;
      amountMinor: number;
      cacMinor: number | null;
      roiPercent: number | null;
    }>;
  }>;
  funnel: {
    crmPipeline: Array<{
      stage: string;
      leads: number;
      shareOfLeadsPercent: number | null;
    }>;
    crmConvertedMarked: number;
    trialStartsConfirmed: number;
    paidSubscriptionsConfirmed: number;
    crmConvertedWithPaidSubscription: number;
    interpretation: string;
  };
  dailySeries: Array<{
    date: string;
    leads: number;
    payingCustomers: number;
    payments: Array<{ currency: string; amountMinor: number; count: number }>;
    spend: Array<{ currency: string; amountMinor: number }>;
  }>;
  dataQuality: { truncated: boolean; ltv: string; roiBasis?: string };
};

const categories = [
  ['paid_ads', 'Publicidade paga'],
  ['agency', 'Agência'],
  ['software', 'Software'],
  ['influencer', 'Influenciadores'],
  ['partnership', 'Parcerias'],
  ['sales_time', 'Tempo comercial'],
  ['outreach', 'Prospecção'],
  ['event', 'Eventos'],
  ['other', 'Outro'],
] as const;
const allocationLabels: Record<string, string> = {
  direct: 'Direto',
  shared: 'Partilhado',
  estimated: 'Estimado',
};
function money(minor: number, currency = 'EUR') {
  return new Intl.NumberFormat('pt-PT', { style: 'currency', currency }).format(
    minor / 100,
  );
}

export default function GrowthConsole() {
  const [costs, setCosts] = useState<Cost[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [channel, setChannel] = useState('outreach');
  const [campaign, setCampaign] = useState('');
  const [category, setCategory] = useState('outreach');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [allocation, setAllocation] = useState('direct');
  const [notes, setNotes] = useState('');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [leadName, setLeadName] = useState('');
  const [leadContact, setLeadContact] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadChannel, setLeadChannel] = useState('instagram');
  const [leadCampaign, setLeadCampaign] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [savingLead, setSavingLead] = useState(false);
  const [metrics, setMetrics] = useState<GrowthMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsTo, setMetricsTo] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [metricsFrom, setMetricsFrom] = useState(() =>
    new Date(Date.now() - 89 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(
        '/api/silentra-admin/growth/costs?limit=250',
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as Payload;
      if (!response.ok || !Array.isArray(payload.costs))
        throw new Error(
          payload.error || 'Não foi possível carregar os custos.',
        );
      setCosts(payload.costs);
      setTotals(payload.totalsMinor ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMetrics = useCallback(async () => {
    setMetricsLoading(true);
    try {
      const query = new URLSearchParams({ from: metricsFrom, to: metricsTo });
      const response = await fetch(
        '/api/silentra-admin/growth/metrics?' + query.toString(),
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      } & Partial<GrowthMetrics>;
      if (
        !response.ok ||
        !payload.ok ||
        !payload.totals ||
        !payload.channels ||
        !payload.period ||
        !payload.dataQuality
      ) {
        throw new Error(
          payload.error || 'Não foi possível carregar as métricas.',
        );
      }
      setMetrics(payload as GrowthMetrics);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar métricas.',
      );
    } finally {
      setMetricsLoading(false);
    }
  }, [metricsFrom, metricsTo]);

  const loadLeads = useCallback(async () => {
    try {
      const response = await fetch(
        '/api/silentra-admin/growth/leads?limit=200',
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        leads?: Lead[];
        barbershops?: ShopOption[];
      };
      if (response.ok && Array.isArray(payload.leads)) {
        setLeads(payload.leads);
        setShops(Array.isArray(payload.barbershops) ? payload.barbershops : []);
      }
    } catch {
      /* Mantém a restante dashboard disponível. */
    }
  }, []);
  useEffect(() => {
    void load();
    void loadLeads();
    void loadMetrics();
  }, [load, loadLeads, loadMetrics]);

  const createLead = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingLead(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/silentra-admin/growth/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: leadName.trim(),
          contactName: leadContact.trim() || null,
          email: leadEmail.trim() || null,
          phone: leadPhone.trim() || null,
          channel: leadChannel.trim(),
          campaign: leadCampaign.trim() || null,
          notes: leadNotes.trim() || null,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível adicionar o lead.');
      setLeadName('');
      setLeadContact('');
      setLeadEmail('');
      setLeadPhone('');
      setLeadCampaign('');
      setLeadNotes('');
      setNotice('Lead adicionado ao pipeline.');
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSavingLead(false);
    }
  };

  const changeLeadStage = async (
    id: string,
    stage: string,
    barbershopId?: string | null,
  ) => {
    setError('');
    try {
      const response = await fetch('/api/silentra-admin/growth/leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          stage,
          ...(barbershopId !== undefined ? { barbershopId } : {}),
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível atualizar o lead.');
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    }
  };

  const totalEntries = useMemo(() => Object.entries(totals), [totals]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const normalizedAmount = amount.trim().replace(',', '.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalizedAmount)) {
      setError('Indica um valor válido com até duas casas decimais.');
      setSaving(false);
      return;
    }
    const [whole, fraction = ''] = normalizedAmount.split('.');
    const amountMinor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
      setError('O valor indicado é demasiado elevado.');
      setSaving(false);
      return;
    }
    try {
      const response = await fetch('/api/silentra-admin/growth/costs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          campaign: campaign.trim() || null,
          costCategory: category,
          amountMinor,
          currency: 'EUR',
          occurredOn: date,
          allocationMethod: allocation,
          notes: notes.trim() || null,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível guardar o custo.');
      setAmount('');
      setCampaign('');
      setNotes('');
      setNotice('Custo registado.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#08090b] px-4 py-5 text-zinc-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/silentra-admin"
              className="mb-3 inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-white"
            >
              <ArrowLeft className="size-4" /> Silentra Admin
            </Link>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              Growth Intelligence
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Aquisição e custos
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-zinc-500">
              Regista investimento comercial e de marketing para preparar o
              cálculo fiável do CAC. Os valores aqui são custos registados, não
              CAC calculado.
            </p>
          </div>
          <button
            onClick={() => void load()}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm hover:bg-white/5"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />{' '}
            Atualizar
          </button>
        </header>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Performance
              </p>
              <h2 className="mt-1 text-xl font-semibold">
                Resultados atribuídos
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                {metrics
                  ? `${new Date(metrics.period.from + 'T12:00:00').toLocaleDateString('pt-PT')} — ${new Date(metrics.period.to + 'T12:00:00').toLocaleDateString('pt-PT')}`
                  : 'Últimos 90 dias'}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-zinc-500">
                De
                <input
                  type="date"
                  value={metricsFrom}
                  max={metricsTo}
                  onChange={(event) => setMetricsFrom(event.target.value)}
                  className="mt-1 block min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-sm text-zinc-200"
                />
              </label>
              <label className="text-xs text-zinc-500">
                Até
                <input
                  type="date"
                  value={metricsTo}
                  min={metricsFrom}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => setMetricsTo(event.target.value)}
                  className="mt-1 block min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-sm text-zinc-200"
                />
              </label>
              <button
                type="button"
                onClick={() => void loadMetrics()}
                disabled={
                  !metricsFrom ||
                  !metricsTo ||
                  metricsFrom > metricsTo ||
                  metricsLoading
                }
                className="min-h-9 rounded-lg border border-white/10 px-3 text-xs text-zinc-300 hover:bg-white/5 disabled:opacity-40"
              >
                {metricsLoading ? 'A calcular…' : 'Aplicar período'}
              </button>
            </div>
          </div>
          {metricsLoading ? (
            <p className="text-sm text-zinc-500">A calcular métricas…</p>
          ) : metrics ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <p className="text-xs text-zinc-500">Leads no período</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {metrics.totals.leads}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <p className="text-xs text-zinc-500">
                    Novos clientes pagantes atribuídos
                  </p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {metrics.totals.payingCustomers}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <p className="text-xs text-zinc-500">Pagamentos registados</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {metrics.totals.payments}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <p className="text-xs text-zinc-500">
                    Investimento registado
                  </p>
                  <div className="mt-2 space-y-1">
                    {metrics.totals.spend.length ? (
                      metrics.totals.spend.map((item) => (
                        <p
                          key={item.currency}
                          className="text-xl font-semibold tabular-nums"
                        >
                          {money(item.amountMinor, item.currency)}
                        </p>
                      ))
                    ) : (
                      <p className="text-sm text-zinc-500">Sem custos</p>
                    )}
                  </div>
                </div>
              </div>
              <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-4">
                  <h3 className="font-semibold">Funil comercial</h3>
                  <p className="mt-1 text-xs text-zinc-500">
                    Leads criados no período, agrupados pelo estado atual no
                    CRM; eventos Stripe contam apenas inícios ocorridos no
                    período
                  </p>
                </div>
                <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
                  {[
                    ['Novo', 'new'],
                    ['Contactado', 'contacted'],
                    ['Demo', 'demo'],
                    ['Trial (CRM)', 'trial'],
                    ['Convertido (CRM)', 'converted'],
                    ['Perdido', 'lost'],
                  ].map(([label, stage]) => {
                    const row = metrics.funnel.crmPipeline.find(
                      (item) => item.stage === stage,
                    );
                    return (
                      <div
                        key={stage}
                        className="rounded-xl border border-white/[0.07] bg-black/20 p-3"
                      >
                        <p className="text-xs text-zinc-500">{label}</p>
                        <p className="mt-1 text-xl font-semibold tabular-nums">
                          {row?.leads ?? 0}
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-600">
                          {row?.shareOfLeadsPercent == null
                            ? '—'
                            : row.shareOfLeadsPercent.toLocaleString('pt-PT') +
                              '% dos leads'}
                        </p>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] p-3">
                    <p className="text-xs text-zinc-500">
                      Trials iniciados · Stripe
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {metrics.funnel.trialStartsConfirmed}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-3">
                    <p className="text-xs text-zinc-500">
                      Subscrições pagas iniciadas · Stripe
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {metrics.funnel.paidSubscriptionsConfirmed}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/20 p-3">
                    <p className="text-xs text-zinc-500">
                      Convertidos no CRM ligados a subscrição paga
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {metrics.funnel.crmConvertedWithPaidSubscription}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-zinc-600">
                  “Convertido” e “Trial” no CRM são estados manuais, não prova
                  de pagamento. Os números Stripe contam eventos de início de
                  trial e de subscrição ativa no período; não representam
                  necessariamente a mesma coorte de leads.
                </p>
              </section>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">Evolução diária</h3>
                    <p className="mt-1 text-xs text-zinc-500">
                      Leads, novas subscrições pagas, pagamentos e investimento
                      por dia
                    </p>
                  </div>
                  <span className="text-xs text-zinc-500">
                    {metrics.dailySeries.length} dias
                  </span>
                </div>
                {metrics.dailySeries.length ? (
                  <div className="max-h-80 overflow-auto">
                    <div className="min-w-[620px]">
                      <div className="grid grid-cols-[1.2fr_repeat(5,1fr)] gap-3 border-b border-white/10 px-2 py-2 text-[10px] uppercase tracking-wider text-zinc-600">
                        <span>Data</span>
                        <span className="text-right">Leads</span>
                        <span className="text-right">Clientes</span>
                        <span className="text-right">Pagamentos</span>
                        <span className="text-right">Receita</span>
                        <span className="text-right">Investimento</span>
                      </div>
                      {metrics.dailySeries
                        .slice()
                        .reverse()
                        .map((day) => (
                          <div
                            key={day.date}
                            className="grid grid-cols-[1.2fr_repeat(5,1fr)] gap-3 border-b border-white/[0.05] px-2 py-2 text-sm last:border-0"
                          >
                            <span className="text-zinc-400">
                              {new Date(
                                day.date + 'T12:00:00',
                              ).toLocaleDateString('pt-PT')}
                            </span>
                            <span className="text-right tabular-nums">
                              {day.leads}
                            </span>
                            <span className="text-right tabular-nums">
                              {day.payingCustomers}
                            </span>
                            <span className="text-right tabular-nums">
                              {day.payments.reduce(
                                (sum, item) => sum + item.count,
                                0,
                              )}
                            </span>
                            <span className="text-right tabular-nums">
                              {day.payments.length
                                ? day.payments
                                    .map((item) =>
                                      money(item.amountMinor, item.currency),
                                    )
                                    .join(' · ')
                                : '—'}
                            </span>
                            <span className="text-right tabular-nums">
                              {day.spend.length
                                ? day.spend
                                    .map((item) =>
                                      money(item.amountMinor, item.currency),
                                    )
                                    .join(' · ')
                                : '—'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-zinc-500">
                    Sem dados diários neste período.
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Desempenho por canal</h3>
                  <span className="text-xs text-zinc-500">
                    CAC e ROI de receita bruta, apenas com dados comparáveis
                  </span>
                </div>
                {metrics.channels.length ? (
                  <div className="space-y-3">
                    {metrics.channels.map((channel) => (
                      <article
                        key={channel.channel}
                        className="rounded-xl border border-white/[0.07] bg-black/20 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium capitalize">
                            {channel.channel}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {channel.acquiredPayingCustomers} novos clientes
                            pagantes atribuídos
                          </p>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-600">
                              Investimento e CAC
                            </p>
                            {channel.spend.length ? (
                              channel.spend.map((item) => (
                                <p
                                  key={item.currency}
                                  className="mt-1 text-sm text-zinc-300"
                                >
                                  {money(item.amountMinor, item.currency)}{' '}
                                  investidos · CAC{' '}
                                  {item.cacMinor === null
                                    ? '—'
                                    : money(item.cacMinor, item.currency)}
                                </p>
                              ))
                            ) : (
                              <p className="mt-1 text-sm text-zinc-500">
                                Sem custos registados
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-600">
                              Receita e ROI
                            </p>
                            {channel.revenue.length ? (
                              channel.revenue.map((item) => {
                                const spend = channel.spend.find(
                                  (cost) => cost.currency === item.currency,
                                );
                                return (
                                  <p
                                    key={item.currency}
                                    className="mt-1 text-sm text-zinc-300"
                                  >
                                    {money(item.amountMinor, item.currency)} ·
                                    ROI{' '}
                                    {spend?.roiPercent === null ||
                                    spend?.roiPercent === undefined
                                      ? '—'
                                      : `${spend.roiPercent.toLocaleString('pt-PT')}%`}
                                  </p>
                                );
                              })
                            ) : (
                              <p className="mt-1 text-sm text-zinc-500">
                                Sem pagamentos atribuídos
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-zinc-500">
                    Ainda não existem conversões pagantes atribuídas por canal.
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Desempenho por campanha</h3>
                  <span className="text-xs text-zinc-500">
                    Atribuição de primeira interação
                  </span>
                </div>
                {metrics.campaigns.length ? (
                  <div className="space-y-2">
                    {metrics.campaigns.map((campaign, index) => (
                      <article
                        key={
                          campaign.channel +
                          ':' +
                          (campaign.campaign ?? 'none') +
                          ':' +
                          index
                        }
                        className="rounded-xl border border-white/[0.07] bg-black/20 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-medium">
                              {campaign.campaign || 'Sem campanha identificada'}
                            </p>
                            <p className="mt-1 text-xs capitalize text-zinc-500">
                              {campaign.channel}
                            </p>
                          </div>
                          <p className="text-xs text-zinc-500">
                            {campaign.acquiredPayingCustomers} novos clientes
                            pagantes
                          </p>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-600">
                              Investimento · CAC
                            </p>
                            {campaign.spend.length ? (
                              campaign.spend.map((item) => (
                                <p
                                  key={item.currency}
                                  className="mt-1 text-sm text-zinc-300"
                                >
                                  {money(item.amountMinor, item.currency)} · CAC{' '}
                                  {item.cacMinor === null
                                    ? '—'
                                    : money(item.cacMinor, item.currency)}
                                </p>
                              ))
                            ) : (
                              <p className="mt-1 text-sm text-zinc-500">
                                Sem custos registados
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-600">
                              Receita · ROI bruto
                            </p>
                            {campaign.revenue.length ? (
                              campaign.revenue.map((item) => {
                                const spend = campaign.spend.find(
                                  (cost) => cost.currency === item.currency,
                                );
                                return (
                                  <p
                                    key={item.currency}
                                    className="mt-1 text-sm text-zinc-300"
                                  >
                                    {money(item.amountMinor, item.currency)} ·
                                    ROI{' '}
                                    {spend?.roiPercent == null
                                      ? '—'
                                      : spend.roiPercent.toLocaleString(
                                          'pt-PT',
                                        ) + '%'}
                                  </p>
                                );
                              })
                            ) : (
                              <p className="mt-1 text-sm text-zinc-500">
                                Sem receita atribuída
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-zinc-500">
                    Ainda não existem campanhas com custos ou conversões
                    atribuídas.
                  </p>
                )}
              </div>
              <p className="text-xs text-zinc-600">
                O ROI compara receita bruta atribuída com investimento de
                marketing; não representa lucro nem desconta custos
                operacionais. LTV ainda não disponível: é necessário histórico
                completo de coortes e receita por cliente.{' '}
                {metrics.dataQuality.truncated
                  ? 'Atenção: o limite de registos foi atingido; os resultados podem estar incompletos.'
                  : 'Os resultados refletem apenas eventos e custos registados no sistema.'}
              </p>
            </>
          ) : (
            <p className="text-sm text-zinc-500">
              Não foi possível carregar as métricas. Atualiza para tentar
              novamente.
            </p>
          )}
        </section>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-200"
          >
            {error}
          </div>
        ) : null}
        {notice ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-200"
          >
            {notice}
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2">
          {totalEntries.length ? (
            totalEntries.map(([currency, value]) => (
              <div
                key={currency}
                className="rounded-2xl border border-white/10 bg-white/[0.035] p-5"
              >
                <p className="text-xs uppercase tracking-wider text-zinc-500">
                  Custos registados · {currency}
                </p>
                <p className="mt-2 text-3xl font-semibold">
                  {money(value, currency)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Soma dos últimos {costs.length} registos carregados
                </p>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:col-span-2">
              <p className="text-sm text-zinc-400">
                Ainda não existem custos registados.
              </p>
            </div>
          )}
        </section>

        <section className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <form
            onSubmit={submit}
            className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.025] p-5"
          >
            <div className="flex items-center gap-2">
              <Plus className="size-4 text-emerald-300" />
              <h2 className="font-semibold">Registar custo</h2>
            </div>
            <label className="block text-sm text-zinc-400">
              Canal
              <input
                required
                maxLength={60}
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                placeholder="ex.: instagram, google, outreach"
                className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white outline-none focus:border-emerald-400/50"
              />
            </label>
            <label className="block text-sm text-zinc-400">
              Campanha (opcional)
              <input
                maxLength={120}
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
                placeholder="Nome da campanha"
                className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white outline-none focus:border-emerald-400/50"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-zinc-400">
                Categoria
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#111216] px-3 text-white"
                >
                  {categories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm text-zinc-400">
                Valor (€)
                <input
                  required
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white outline-none focus:border-emerald-400/50"
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-zinc-400">
                Data do custo
                <input
                  required
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
                />
              </label>
              <label className="block text-sm text-zinc-400">
                Imputação
                <select
                  value={allocation}
                  onChange={(e) => setAllocation(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#111216] px-3 text-white"
                >
                  <option value="direct">Direto</option>
                  <option value="shared">Partilhado</option>
                  <option value="estimated">Estimado</option>
                </select>
              </label>
            </div>
            <label className="block text-sm text-zinc-400">
              Notas (opcional)
              <textarea
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-emerald-400/50"
              />
            </label>
            <button
              disabled={saving}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 font-semibold text-black disabled:opacity-50"
            >
              <Plus className="size-4" />{' '}
              {saving ? 'A guardar…' : 'Guardar custo'}
            </button>
          </form>

          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-semibold">Histórico de custos</h2>
              <span className="text-xs text-zinc-500">
                {costs.length} registos
              </span>
            </div>
            {loading ? (
              <p className="text-sm text-zinc-500">A carregar…</p>
            ) : costs.length ? (
              <div className="space-y-2">
                {costs.map((cost) => (
                  <article
                    key={cost.id}
                    className="rounded-xl border border-white/[0.07] bg-black/20 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {cost.campaign || cost.channel}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {cost.channel} ·{' '}
                          {categories.find(
                            ([key]) => key === cost.cost_category,
                          )?.[1] ?? cost.cost_category}
                        </p>
                      </div>
                      <p className="font-semibold tabular-nums">
                        {money(Number(cost.amount_minor), cost.currency)}
                      </p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600">
                      <span>
                        {new Date(
                          cost.occurred_on + 'T12:00:00',
                        ).toLocaleDateString('pt-PT')}
                      </span>
                      <span>
                        {allocationLabels[cost.allocation_method] ??
                          cost.allocation_method}
                      </span>
                    </div>
                    {cost.notes ? (
                      <p className="mt-2 text-xs text-zinc-500">{cost.notes}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-zinc-500">
                Sem custos para apresentar.
              </p>
            )}
            {costs.length === 250 ? (
              <p className="mt-3 text-xs text-amber-300">
                A mostrar os 250 registos mais recentes. Usa filtros de período
                na próxima iteração.
              </p>
            ) : null}
          </section>
        </section>

        <section className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <form
            onSubmit={createLead}
            className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.025] p-5"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                CRM comercial
              </p>
              <h2 className="mt-1 font-semibold">
                Adicionar potencial cliente
              </h2>
            </div>
            <label className="block text-sm text-zinc-400">
              Barbearia *
              <input
                required
                maxLength={160}
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
              />
            </label>
            <label className="block text-sm text-zinc-400">
              Pessoa de contacto
              <input
                maxLength={120}
                value={leadContact}
                onChange={(e) => setLeadContact(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-zinc-400">
                Email
                <input
                  type="email"
                  maxLength={254}
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
                />
              </label>
              <label className="block text-sm text-zinc-400">
                Telefone
                <input
                  maxLength={30}
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-zinc-400">
                Canal
                <input
                  required
                  maxLength={60}
                  value={leadChannel}
                  onChange={(e) => setLeadChannel(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
                />
              </label>
              <label className="block text-sm text-zinc-400">
                Campanha
                <input
                  maxLength={120}
                  value={leadCampaign}
                  onChange={(e) => setLeadCampaign(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-white"
                />
              </label>
            </div>
            <label className="block text-sm text-zinc-400">
              Notas
              <textarea
                rows={2}
                maxLength={2000}
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white"
              />
            </label>
            <button
              disabled={savingLead}
              className="min-h-11 w-full rounded-xl bg-emerald-400 px-4 font-semibold text-black disabled:opacity-50"
            >
              {savingLead ? 'A adicionar…' : 'Adicionar lead'}
            </button>
          </form>
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Pipeline comercial</h2>
              <span className="text-xs text-zinc-500">
                {leads.length} leads
              </span>
            </div>
            {leads.length ? (
              <div className="space-y-2">
                {leads.map((lead) => (
                  <article
                    key={lead.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{lead.business_name}</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {[lead.contact_name, lead.email, lead.phone]
                          .filter(Boolean)
                          .join(' · ') || 'Sem contacto'}{' '}
                        · {lead.channel}
                        {lead.campaign ? ' / ' + lead.campaign : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label={'Estado de ' + lead.business_name}
                        value={lead.stage}
                        onChange={(e) =>
                          void changeLeadStage(lead.id, e.target.value)
                        }
                        className="min-h-10 rounded-lg border border-white/10 bg-[#111216] px-3 text-sm text-white"
                      >
                        {[
                          ['new', 'Novo'],
                          ['contacted', 'Contactado'],
                          ['demo', 'Demo'],
                          ['trial', 'Trial'],
                          ['converted', 'Convertido'],
                          ['lost', 'Perdido'],
                        ].map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={
                          'Barbearia associada a ' + lead.business_name
                        }
                        value={lead.converted_barbershop_id ?? ''}
                        onChange={(e) =>
                          void changeLeadStage(
                            lead.id,
                            lead.stage,
                            e.target.value || null,
                          )
                        }
                        className="min-h-10 max-w-56 rounded-lg border border-white/10 bg-[#111216] px-3 text-xs text-white"
                      >
                        <option value="">Sem barbearia associada</option>
                        {shops.map((shop) => (
                          <option key={shop.id} value={shop.id}>
                            {shop.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-zinc-500">
                Ainda não existem leads. Adiciona o primeiro potencial cliente.
              </p>
            )}
          </section>
        </section>

        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-zinc-500">
          <TrendingUp className="mr-2 inline size-4" /> O CAC só será
          apresentado depois de existir atribuição consistente de novos clientes
          pagantes e custos completos por período. Não inferimos conversões a
          partir destes registos.
        </div>
      </div>
    </main>
  );
}
