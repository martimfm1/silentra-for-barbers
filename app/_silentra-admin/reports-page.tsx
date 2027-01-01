'use client';

import { StatItem } from '@/components/ui/stat-item';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Download,
  Mail,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';

type Daily = {
  date: string;
  barbershops: number;
  users: number;
  appointments: number;
  revenue: number;
  apiRequests: number;
  apiErrors: number;
};
type StatusCount = { status: string; count: number };
type Report = {
  generatedAt: string;
  days: number;
  totals: {
    barbershops: number;
    users: number;
    appointments: number;
    subscriptions: number;
    activeSubscriptions: number;
    marketplaceOrders: number;
    reviews: number;
    loyaltyRedemptions: number;
    inventoryProducts: number;
    locations: number;
    services: number;
    professionals: number;
    posTransactions: number;
    billingDocuments: number;
  };
  period: {
    newBarbershops: number;
    newUsers: number;
    appointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    paidSubscriptionRequests: number;
    subscriptionRevenue: number;
    posRevenue: number;
    posTransactions: number;
    marketplaceOrders: number;
    marketplaceRevenue: number;
    apiRequests: number;
    apiErrors: number;
    marketingSent: number;
    marketingFailed: number;
    automationRuns: number;
    automationFailed: number;
    openSupportConversations: number;
    reviews: number;
    loyaltyRedemptions: number;
    inventoryMovements: number;
    lowStockProducts: number;
    billingDocuments: number;
    emailFailures: number;
    notificationFailures: number;
    commissions: number;
    commissionValue: number;
  };
  appointmentStatuses: StatusCount[];
  subscriptionStatuses: StatusCount[];
  daily: Daily[];
  recentActivity: Array<{
    action: string;
    entityType: string;
    createdAt: string;
    metadata: {
      barbershop_id?: string | null;
      plan?: string | null;
      request_type?: string | null;
    };
  }>;
};

const statusLabels: Record<string, string> = {
  scheduled: 'Agendadas',
  pending: 'Pendentes',
  completed: 'Concluídas',
  cancelled: 'Canceladas',
  canceled: 'Canceladas',
  active: 'Ativas',
  trialing: 'Em período experimental',
  past_due: 'Pagamento em atraso',
  unpaid: 'Por pagar',
  expired: 'Expiradas',
  rejected: 'Rejeitadas',
  refunded: 'Reembolsadas',
  paid: 'Pagas',
};

function number(value: number) {
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 }).format(
    value,
  );
}
function money(value: number) {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(value);
}
function date(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: 'short',
  }).format(new Date(value));
}
function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
function percent(part: number, total: number) {
  return total ? Math.round((part / total) * 100) : 0;
}

function MetricCard({
  title,
  value,
  note,
  accent = 'neutral',
}: {
  title: string;
  value: string;
  note: string;
  icon: typeof Activity;
  accent?: 'neutral' | 'good' | 'warn' | 'bad';
}) {
  return (
    <StatItem
      label={title}
      value={value}
      note={note}
      attention={
        accent === 'warn' ? 'warning' : accent === 'bad' ? 'danger' : undefined
      }
    />
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="silentra-panel min-w-0">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function MiniBars({
  title,
  rows,
  keys,
}: {
  title: string;
  rows: Daily[];
  keys: Array<{ key: 'barbershops' | 'users' | 'appointments'; label: string }>;
}) {
  const max = Math.max(
    1,
    ...rows.flatMap((row) => keys.map((item) => row[item.key])),
  );
  const step = Math.max(1, Math.ceil(rows.length / 15));
  const visible = rows.filter(
    (_, index) => index % step === 0 || index === rows.length - 1,
  );
  return (
    <Panel
      title={title}
      description="Novos registos por dia, agrupados para facilitar a leitura no telemóvel."
    >
      <div className="flex flex-wrap gap-3 pb-4">
        {keys.map((item) => (
          <span
            key={item.key}
            className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]"
          >
            <span className="size-2 rounded-full bg-[#36E6A0]" />
            {item.label}
          </span>
        ))}
      </div>
      <div className="flex h-40 items-end gap-1 border-b border-[var(--border-subtle)] pb-1 sm:h-52">
        {visible.map((row) => (
          <div
            key={row.date}
            title={`${date(row.date)} · ${keys.map((item) => `${item.label}: ${row[item.key]}`).join(' · ')}`}
            className="flex h-full min-w-0 flex-1 items-end gap-px"
          >
            {keys.map((item, index) => (
              <div
                key={item.key}
                className={`min-w-0 flex-1 rounded-t-sm ${index === 0 ? 'bg-[#202020]' : index === 1 ? 'bg-zinc-400/70' : 'bg-zinc-400/70'}`}
                style={{
                  height: `${Math.max(row[item.key] ? 4 : 0, (row[item.key] / max) * 100)}%`,
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-sm text-[var(--text-secondary)]">
        <span>{rows[0] ? date(rows[0].date) : '—'}</span>
        <span>{rows.at(-1) ? date(rows.at(-1)!.date) : '—'}</span>
      </div>
    </Panel>
  );
}

function StatusBars({ title, rows }: { title: string; rows: StatusCount[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Panel title={title}>
      {rows.length ? (
        <div className="space-y-4">
          {rows.map((row) => (
            <div key={row.status}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-[var(--text-primary)]">
                  {statusLabels[row.status] ?? row.status}
                </span>
                <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                  {number(row.count)}{' '}
                  <span className="text-[var(--text-secondary)]">
                    ({percent(row.count, total)}%)
                  </span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#202020]">
                <div
                  className="h-full rounded-full bg-[#202020]"
                  style={{ width: `${percent(row.count, total)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--text-secondary)]">
          Sem dados para apresentar.
        </p>
      )}
    </Panel>
  );
}

export default function PlatformReportsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/silentra-admin/reports?days=${days}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        report?: Report;
      };
      if (!response.ok || !payload.ok || !payload.report)
        throw new Error(
          payload.error || 'Não foi possível carregar os relatórios.',
        );
      setReport(payload.report);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Erro ao carregar os relatórios.',
      );
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const csv = useMemo(() => {
    if (!report) return '';
    const rows = [
      [
        'Data',
        'Barbearias novas',
        'Utilizadores novos',
        'Marcações',
        'Receita (EUR)',
        'Pedidos API',
        'Erros API',
      ],
      ...report.daily.map((row) => [
        row.date,
        row.barbershops,
        row.users,
        row.appointments,
        row.revenue.toFixed(2),
        row.apiRequests,
        row.apiErrors,
      ]),
    ];
    return rows
      .map((row) =>
        row
          .map((value) => `"${String(value).replaceAll('"', '""')}"`)
          .join(';'),
      )
      .join('\r\n');
  }, [report]);

  function exportCsv() {
    if (!csv) return;
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `silentra-relatorios-${days}d.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const p = report?.period;
  const totals = report?.totals;

  return (
    <main className="min-h-screen bg-[#101010] px-4 py-6 text-[var(--text-primary)] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/silentra-admin"
              className="mb-4 inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="size-4" />
              Voltar ao painel admin
            </Link>
            <h1 className="silentra-page-title">Relatórios da plataforma</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              Visão global da utilização, crescimento, faturação registada,
              marcações, marketplace, marketing, automações, suporte e saúde da
              API.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="silentra-tile flex">
              {[7, 30, 90].map((value) => (
                <button
                  key={value}
                  onClick={() => setDays(value)}
                  className={`rounded-[var(--silentra-radius-control)] px-3 py-2 text-sm font-medium transition ${days === value ? 'bg-white text-[#101010]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                >
                  {value} dias
                </button>
              ))}
            </div>
            <button
              onClick={exportCsv}
              disabled={!report || loading}
              className="inline-flex items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-40"
            >
              <Download className="size-4" />
              Exportar CSV
            </button>
            <button
              onClick={() => void load()}
              disabled={loading}
              aria-label="Atualizar relatórios"
              className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] p-2.5 text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-40"
            >
              <RefreshCw
                className={`size-4 ${loading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </header>

        {error ? (
          <div
            role="alert"
            className="silentra-tile flex items-start gap-3 text-sm text-[#FDA4A4]"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">{error}</p>
              <button
                onClick={() => void load()}
                className="mt-2 underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        ) : null}
        {loading && !report ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[#191919]"
              />
            ))}
          </div>
        ) : null}

        {report ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--text-secondary)]">
              <span>
                Período: últimos {report.days} dias · totais de utilização
                acumulados desde o início
              </span>
              <span>
                Atualizado {dateTime(report.generatedAt)}
                {loading ? ' · a atualizar…' : ''}
              </span>
            </div>
            <section className="silentra-stats">
              <MetricCard
                title="Barbearias"
                value={number(totals!.barbershops)}
                note={`+${number(p!.newBarbershops)} no período`}
                icon={Building2}
                accent="good"
              />
              <MetricCard
                title="Utilizadores"
                value={number(totals!.users)}
                note={`+${number(p!.newUsers)} no período`}
                icon={Users}
                accent="good"
              />
              <MetricCard
                title="Marcações"
                value={number(totals!.appointments)}
                note={`${number(p!.completedAppointments)} concluídas no período`}
                icon={CalendarCheck}
              />
              <MetricCard
                title="Subscrições ativas"
                value={number(totals!.activeSubscriptions)}
                note={`${number(totals!.subscriptions)} subscrições no total`}
                icon={CreditCard}
                accent="good"
              />
              <MetricCard
                title="Receita de subscrições"
                value={money(p!.subscriptionRevenue)}
                note={`${number(p!.paidSubscriptionRequests)} pedidos pagos registados`}
                icon={CreditCard}
              />
              <MetricCard
                title="Vendas POS"
                value={money(p!.posRevenue)}
                note={`${number(p!.posTransactions)} transações pagas/concluídas`}
                icon={BarChart3}
              />
              <MetricCard
                title="Marketplace"
                value={money(p!.marketplaceRevenue)}
                note={`${number(p!.marketplaceOrders)} encomendas no período`}
                icon={ShoppingBag}
              />
              <MetricCard
                title="Pedidos API"
                value={number(p!.apiRequests)}
                note={`${number(p!.apiErrors)} erros HTTP 5xx (${percent(p!.apiErrors, p!.apiRequests)}%)`}
                icon={Activity}
                accent={p!.apiErrors ? 'warn' : 'good'}
              />
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <MiniBars
                title="Crescimento da plataforma"
                rows={report.daily}
                keys={[
                  { key: 'barbershops', label: 'Barbearias' },
                  { key: 'users', label: 'Utilizadores' },
                  { key: 'appointments', label: 'Marcações' },
                ]}
              />
              <Panel
                title="Receita diária registada"
                description="Pedidos de subscrição pagos registados + vendas POS concluídas/pagas. Não representa receita Stripe reconciliada."
              >
                <div className="flex h-40 items-end gap-1 border-b border-[var(--border-subtle)] pb-1 sm:h-52">
                  {report.daily.map((row) => {
                    const max = Math.max(
                      1,
                      ...report.daily.map((item) => item.revenue),
                    );
                    return (
                      <div
                        key={row.date}
                        title={`${date(row.date)} · ${money(row.revenue)}`}
                        className="flex h-full min-w-0 flex-1 items-end"
                      >
                        <div
                          className="w-full rounded-t-sm bg-[#202020]"
                          style={{
                            height: `${Math.max(row.revenue ? 3 : 0, (row.revenue / max) * 100)}%`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between text-sm text-[var(--text-secondary)]">
                  <span>
                    {report.daily[0] ? date(report.daily[0].date) : '—'}
                  </span>
                  <span>
                    {report.daily.at(-1)
                      ? date(report.daily.at(-1)!.date)
                      : '—'}
                  </span>
                </div>
              </Panel>
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <StatusBars
                title="Estado das marcações · período selecionado"
                rows={report.appointmentStatuses}
              />
              <StatusBars
                title="Estado das subscrições · total da plataforma"
                rows={report.subscriptionStatuses}
              />
            </section>

            <section className="silentra-stats">
              <MetricCard
                title="Marketing enviado"
                value={number(p!.marketingSent)}
                note={`${number(p!.marketingFailed)} falhas registadas`}
                icon={Mail}
                accent={p!.marketingFailed ? 'warn' : 'good'}
              />
              <MetricCard
                title="Automações"
                value={number(p!.automationRuns)}
                note={`${number(p!.automationFailed)} execuções falhadas`}
                icon={Activity}
                accent={p!.automationFailed ? 'warn' : 'good'}
              />
              <MetricCard
                title="Suporte em aberto"
                value={number(p!.openSupportConversations)}
                note="Conversas que ainda não estão fechadas ou resolvidas"
                icon={Users}
              />
              <MetricCard
                title="Encomendas"
                value={number(totals!.marketplaceOrders)}
                note={`${number(p!.marketplaceOrders)} criadas no período selecionado`}
                icon={ShoppingBag}
              />
            </section>

            <section className="silentra-stats">
              <MetricCard
                title="Avaliações"
                value={number(totals!.reviews)}
                note={`+${number(p!.reviews)} no período`}
                icon={CheckCircle2}
              />
              <MetricCard
                title="Fidelização"
                value={number(totals!.loyaltyRedemptions)}
                note={`+${number(p!.loyaltyRedemptions)} resgates no período`}
                icon={Users}
              />
              <MetricCard
                title="Produtos de inventário"
                value={number(totals!.inventoryProducts)}
                note={`${number(p!.lowStockProducts)} produtos com stock baixo agora`}
                icon={ShoppingBag}
                accent={p!.lowStockProducts ? 'warn' : 'good'}
              />
              <MetricCard
                title="Faturas/documentos"
                value={number(totals!.billingDocuments)}
                note={`+${number(p!.billingDocuments)} emitidos no período`}
                icon={CreditCard}
              />
            </section>
            <section className="silentra-stats">
              <MetricCard
                title="Movimentos de inventário"
                value={number(p!.inventoryMovements)}
                note="Movimentos registados no período"
                icon={ShoppingBag}
              />
              <MetricCard
                title="Comissões registadas"
                value={number(p!.commissions)}
                note={money(p!.commissionValue) + ' em valor de comissão'}
                icon={CreditCard}
              />
              <MetricCard
                title="Falhas de email"
                value={number(p!.emailFailures + p!.marketingFailed)}
                note={`${number(p!.emailFailures)} na fila transacional · ${number(p!.marketingFailed)} no marketing`}
                icon={Mail}
                accent={p!.emailFailures + p!.marketingFailed ? 'warn' : 'good'}
              />
              <MetricCard
                title="Falhas de notificações"
                value={number(p!.notificationFailures)}
                note="Notificações com estado de falha no período"
                icon={AlertTriangle}
                accent={p!.notificationFailures ? 'warn' : 'good'}
              />
            </section>

            <Panel
              title="Atividade administrativa recente"
              description="Registos de auditoria sem expor mensagens, emails ou outros dados pessoais."
            >
              {report.recentActivity.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="pb-3 pr-4 font-medium">Ação</th>
                        <th className="pb-3 pr-4 font-medium">Área</th>
                        <th className="pb-3 text-right font-medium">Data</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.recentActivity.map((item, index) => (
                        <tr
                          key={`${item.createdAt}-${index}`}
                          className="border-b border-[var(--border-subtle)] last:border-0"
                        >
                          <td className="py-3 pr-4 font-medium text-[var(--text-primary)]">
                            {item.action.replace(/[._-]+/g, ' ')}
                          </td>
                          <td className="py-3 pr-4 text-[var(--text-secondary)]">
                            {item.entityType}
                          </td>
                          <td className="py-3 text-right text-[var(--text-secondary)]">
                            {dateTime(item.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-secondary)]">
                  Ainda não existem eventos de auditoria.
                </p>
              )}
            </Panel>
            <p className="text-sm leading-5 text-[var(--text-secondary)]">
              Os valores dependem dos registos disponíveis na base de dados e da
              instrumentação ativa. Os totais de receita apresentados não
              substituem a reconciliação contabilística/Stripe. Última
              atualização: {dateTime(report.generatedAt)}.
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}
