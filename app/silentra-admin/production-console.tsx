'use client';

import { PLAN_SHORT_NAMES } from '@/lib/billing/plan-tiers';
import { StatItem } from '@/components/ui/stat-item';
import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Clock3,
  Copy,
  ExternalLink,
  Gauge,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Wrench,
} from 'lucide-react';

type Plan = 'free' | 'pro' | 'team' | 'enterprise';
type Overview = {
  generatedAt: string;
  stats: {
    barbershops: number;
    users: number;
    owners: number;
    barbers: number;
    clients: number;
    appointments: number;
    upcomingAppointments: number;
    activeSubscriptions: number;
    planAssignments: number;
  };
  plans: { free: number; pro: number; enterprise: number };
  recentShops: Array<{
    id: string;
    name: string;
    slug: string | null;
    created_at: string | null;
    plan: Plan;
    assigned: boolean;
    expires_at: string | null;
  }>;
};
type ShopSnapshot = {
  shop: {
    id: string;
    name: string;
    slug: string | null;
    created_at: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
  };
  owner: {
    id: string;
    email: string | null;
    name_complete: string | null;
  } | null;
  plan: {
    effective: Plan;
    source: string;
    assignment: {
      reason: string | null;
      expires_at: string | null;
      assigned_at: string;
    } | null;
    subscription: {
      status: string;
      current_period_end: string | null;
      cancel_at_period_end: boolean;
    } | null;
  };
  metrics: {
    members: number;
    todayAppointments: number;
    upcomingAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
  };
};

type Health = { ok: boolean; status: number; latencyMs: number };
const tabs = ['overview', 'tenants', 'plans', 'diagnostics'] as const;
type Tab = (typeof tabs)[number];

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
function titleForTab(tab: Tab) {
  return {
    overview: 'Visão geral',
    tenants: 'Barbearias',
    plans: 'Planos',
    diagnostics: 'Diagnóstico',
  }[tab];
}
function planClass(plan: Plan) {
  return plan === 'enterprise'
    ? 'bg-[#202020] text-[var(--text-primary)]'
    : plan !== 'free'
      ? 'bg-[#202020] text-[var(--text-primary)]'
      : 'bg-[#202020] text-[var(--text-secondary)]';
}

function Metric({
  label,
  value,
  meta,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  meta?: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}) {
  return (
    <StatItem
      label={label}
      value={value}
      note={meta}
      attention={
        tone === 'warn' ? 'warning' : tone === 'bad' ? 'danger' : undefined
      }
    />
  );
}

export default function ProductionConsole() {
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<Overview | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<
    Overview['recentShops'][number] | null
  >(null);
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [plan, setPlan] = useState<Plan>('pro');
  const [reason, setReason] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const notify = (type: 'ok' | 'error', text: string) =>
    setNotice({ type, text });

  const loadOverview = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/silentra-admin/overview?q=${encodeURIComponent(search)}`,
        { cache: 'no-store' },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.error || 'Não foi possível carregar o overview.',
        );
      setData(payload);
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Erro ao carregar o overview.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSnapshot = useCallback(async (shopId: string) => {
    try {
      const response = await fetch(
        `/api/silentra-admin/shop?barbershopId=${encodeURIComponent(shopId)}`,
        { cache: 'no-store' },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || 'Não foi possível carregar o tenant.');
      setSnapshot(payload);
      const effective = payload.plan?.effective as Plan | undefined;
      if (effective) setPlan(effective);
      setReason(payload.plan?.assignment?.reason ?? '');
      setExpiresAt(
        payload.plan?.assignment?.expires_at
          ? new Date(payload.plan.assignment.expires_at)
              .toISOString()
              .slice(0, 16)
          : '',
      );
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Erro ao carregar o tenant.',
      );
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const selectShop = (shop: Overview['recentShops'][number]) => {
    setSelected(shop);
    setTab('tenants');
    void loadSnapshot(shop.id);
  };

  const assignPlan = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const response = await fetch('/api/silentra-admin/plan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId: selected.id,
          plan,
          reason,
          expiresAt: expiresAt || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || 'Não foi possível atribuir o plano.');
      notify('ok', `Plano ${plan.toUpperCase()} atribuído a ${selected.name}.`);
      await loadOverview(query);
      await loadSnapshot(selected.id);
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Erro ao atribuir o plano.',
      );
    } finally {
      setSaving(false);
    }
  };

  const clearPlan = async () => {
    if (
      !selected ||
      !window.confirm(`Remover a atribuição manual de ${selected.name}?`)
    )
      return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/silentra-admin/plan?barbershopId=${encodeURIComponent(selected.id)}`,
        { method: 'DELETE' },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.error || 'Não foi possível remover a atribuição.',
        );
      notify('ok', `Override removido de ${selected.name}.`);
      await loadOverview(query);
      await loadSnapshot(selected.id);
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Erro ao remover o plano.',
      );
    } finally {
      setSaving(false);
    }
  };

  const runHealth = async () => {
    const started = performance.now();
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      setHealth({
        ok: response.ok,
        status: response.status,
        latencyMs: Math.round(performance.now() - started),
      });
    } catch {
      setHealth({
        ok: false,
        status: 0,
        latencyMs: Math.round(performance.now() - started),
      });
    }
  };

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    notify('ok', 'Copiado.');
  };
  const selectedPublicUrl = selected?.slug
    ? `${window.location.origin}/barbershops/${selected.slug}`
    : null;

  return (
    <main className="min-h-screen bg-[#08090b] text-[var(--text-primary)]">
      <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        <header className="sticky top-3 z-30 mb-5 rounded-2xl border border-[var(--border-subtle)] bg-[#101010] p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#FDA4A4]">
                <ShieldCheck className="size-3.5" /> Silentra / Internal
              </div>
              <div className="mt-2 flex items-center gap-2">
                <h1 className="silentra-page-title">
                  Production Control Center
                </h1>
                <span className="text-sm font-semibold text-[#FDA4A4]">
                  Private
                </span>
              </div>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Operação, diagnósticos e administração do SaaS. Todas as
                mutações passam por autorização server-side.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(query)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-medium hover:bg-[#202020]"
            >
              <RefreshCw
                className={`size-4 ${loading ? 'animate-spin' : ''}`}
              />
              Atualizar
            </button>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`min-h-11 shrink-0 rounded-xl border px-4 text-sm font-medium ${tab === item ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
              >
                {titleForTab(item)}
              </button>
            ))}
          </div>
        </header>

        {notice ? (
          <div
            className={`mb-4 rounded-xl border px-4 py-3 text-sm ${notice.type === 'ok' ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]'}`}
          >
            {notice.text}
          </div>
        ) : null}

        {tab === 'overview' && data ? (
          <section className="space-y-5">
            <div className="silentra-stats">
              <Metric
                label="Barbearias"
                value={data.stats.barbershops}
                meta="tenants"
              />
              <Metric
                label="Utilizadores"
                value={data.stats.users}
                meta={`${data.stats.owners} owners · ${data.stats.barbers} barbeiros`}
              />
              <Metric label="Clientes" value={data.stats.clients} meta="CRM" />
              <Metric
                label="Bookings"
                value={data.stats.appointments}
                meta={`${data.stats.upcomingAppointments} futuros`}
                tone={data.stats.upcomingAppointments ? 'good' : 'neutral'}
              />
            </div>
            <div className="silentra-stats">
              <Metric
                label="Free"
                value={data.plans.free}
                meta="plano efetivo"
              />
              <Metric
                label="Pro"
                value={data.plans.pro}
                meta="plano efetivo"
                tone="good"
              />
              <Metric
                label="Enterprise"
                value={data.plans.enterprise}
                meta="plano efetivo"
                tone="good"
              />
              <Metric
                label="Overrides"
                value={data.stats.planAssignments}
                meta={`${data.stats.activeSubscriptions} subscrições`}
              />
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
              <section className="silentra-panel">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">Acesso rápido aos tenants</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Seleciona uma barbearia para abrir o snapshot operacional.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('tenants')}
                    className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Todos
                  </button>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {data.recentShops.slice(0, 8).map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => selectShop(shop)}
                      className="flex items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-left hover:border-[var(--border-subtle)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {shop.name}
                        </p>
                        <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                          {shop.slug || shop.id}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-sm font-semibold  ${planClass(shop.plan)}`}
                      >
                        {shop.plan}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="silentra-panel">
                <div className="flex items-center gap-2">
                  <Gauge className="size-4 text-[var(--text-primary)]" />
                  <h2 className="font-semibold">Estado do serviço</h2>
                </div>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Verificação operacional rápida do endpoint de saúde.
                </p>
                <button
                  type="button"
                  onClick={() => void runHealth()}
                  className="mt-4 min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-sm hover:bg-[#202020]"
                >
                  Executar
                </button>
                {health ? (
                  <div
                    className={`mt-3 rounded-xl border p-3 ${health.ok ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#202020]'}`}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span>{health.ok ? 'Operacional' : 'Falha'}</span>
                      <span className="font-mono text-sm text-[var(--text-secondary)]">
                        {health.status} · {health.latencyMs}ms
                      </span>
                    </div>
                  </div>
                ) : null}
              </section>
            </div>
            <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <Clock3 className="size-3.5" />
              Última atualização: {formatDate(data.generatedAt)}
            </div>
          </section>
        ) : null}

        {tab === 'tenants' && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="silentra-panel">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="text-sm font-medium text-[var(--text-secondary)]">
                    Pesquisar tenant
                  </label>
                  <div className="mt-2 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void loadOverview(query);
                      }}
                      placeholder="Nome, slug ou UUID"
                      className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] pl-9 pr-3 text-sm outline-none focus:border-[var(--border-subtle)]"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadOverview(query)}
                  className="min-h-11 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                >
                  Pesquisar
                </button>
              </div>
              <div className="mt-5 space-y-2">
                {data?.recentShops.map((shop) => (
                  <button
                    key={shop.id}
                    type="button"
                    onClick={() => selectShop(shop)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left ${selected?.id === shop.id ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#101010] hover:border-[var(--border-subtle)]'}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{shop.name}</p>
                      <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                        {shop.slug || shop.id}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Criada {formatDate(shop.created_at)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-1 text-sm font-semibold  ${planClass(shop.plan)}`}
                    >
                      {shop.plan}
                    </span>
                  </button>
                ))}
                {!loading && (data?.recentShops.length ?? 0) === 0 ? (
                  <p className="silentra-empty text-sm text-[var(--text-secondary)]">
                    Nenhuma barbearia encontrada.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="silentra-panel">
              {snapshot ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Store className="size-4 text-[var(--text-primary)]" />
                        <h2 className="font-semibold">{snapshot.shop.name}</h2>
                      </div>
                      <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                        {snapshot.shop.id}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-1 text-sm font-semibold  ${planClass(snapshot.plan.effective)}`}
                    >
                      {snapshot.plan.effective}
                    </span>
                  </div>
                  <div className="silentra-stats">
                    <Metric label="Membros" value={snapshot.metrics.members} />
                    <Metric
                      label="Hoje"
                      value={snapshot.metrics.todayAppointments}
                    />
                    <Metric
                      label="Próximos"
                      value={snapshot.metrics.upcomingAppointments}
                      tone="good"
                    />
                    <Metric
                      label="Cancelados"
                      value={snapshot.metrics.cancelledAppointments}
                      tone={
                        snapshot.metrics.cancelledAppointments
                          ? 'warn'
                          : 'neutral'
                      }
                    />
                  </div>
                  <div className="silentra-tile mt-4 space-y-2 text-sm">
                    <p>
                      <span className="text-[var(--text-secondary)]">
                        Owner:
                      </span>{' '}
                      {snapshot.owner?.name_complete ||
                        snapshot.owner?.email ||
                        '—'}
                    </p>
                    <p>
                      <span className="text-[var(--text-secondary)]">
                        Plano:
                      </span>{' '}
                      {snapshot.plan.effective} · origem {snapshot.plan.source}
                    </p>
                    <p>
                      <span className="text-[var(--text-secondary)]">
                        Booking públicos:
                      </span>{' '}
                      /barbershops/{snapshot.shop.slug || snapshot.shop.id}
                    </p>
                    {snapshot.plan.assignment?.expires_at ? (
                      <p>
                        <span className="text-[var(--text-secondary)]">
                          Override expira:
                        </span>{' '}
                        {formatDate(snapshot.plan.assignment.expires_at)}
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() =>
                        snapshot.shop.slug
                          ? window.open(
                              `/barbershops/${snapshot.shop.slug}`,
                              '_blank',
                              'noopener,noreferrer',
                            )
                          : null
                      }
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-sm"
                    >
                      <ExternalLink className="size-3.5" />
                      Abrir página
                    </button>
                    <button
                      type="button"
                      onClick={() => void copy(snapshot.shop.id)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-sm"
                    >
                      <Copy className="size-3.5" />
                      Copiar ID
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex min-h-64 flex-col items-center justify-center text-center">
                  <Building2 className="size-7 text-[var(--text-secondary)]" />
                  <p className="mt-3 text-sm text-[var(--text-secondary)]">
                    Seleciona uma barbearia para abrir o snapshot.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'plans' && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="silentra-panel">
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 text-[var(--text-primary)]" />
                <h2 className="font-semibold">Entitlement administrativo</h2>
              </div>
              <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                O override altera o plano efetivo da barbearia sem criar ou
                modificar uma cobrança Stripe.
              </p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(['free', 'pro', 'team', 'enterprise'] as Plan[]).map(
                  (item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPlan(item)}
                      className={`rounded-xl border p-4 text-left ${plan === item ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#101010]'}`}
                    >
                      <p className="font-semibold first-letter:uppercase">
                        {item}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        {item === 'free' ? 'Base' : PLAN_SHORT_NAMES[item]}
                      </p>
                    </button>
                  ),
                )}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="space-y-2">
                  <span className="text-sm text-[var(--text-secondary)]">
                    Motivo
                  </span>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                    placeholder="Beta, compensação, suporte…"
                    className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm outline-none focus:border-[var(--border-subtle)]"
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm text-[var(--text-secondary)]">
                    Expiração opcional
                  </span>
                  <input
                    type="datetime-local"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm outline-none focus:border-[var(--border-subtle)]"
                  />
                </label>
              </div>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={!selected || saving}
                  onClick={() => void assignPlan()}
                  className="min-h-11 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold disabled:opacity-40 bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                >
                  {saving ? 'A guardar…' : 'Atribuir plano'}
                </button>
                <button
                  type="button"
                  disabled={!selected || saving}
                  onClick={() => void clearPlan()}
                  className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] disabled:opacity-40"
                >
                  Remover override
                </button>
              </div>
            </div>
            <div className="silentra-panel">
              <h2 className="font-semibold">Contexto</h2>
              {snapshot ? (
                <div className="mt-4 space-y-3 text-sm">
                  <div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Barbearia
                    </p>
                    <p className="mt-1 font-medium">{snapshot.shop.name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Plano efetivo
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2 py-1 text-sm font-semibold  ${planClass(snapshot.plan.effective)}`}
                    >
                      {snapshot.plan.effective}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Origem
                    </p>
                    <p className="mt-1">{snapshot.plan.source}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Owner
                    </p>
                    <p className="mt-1 break-all text-[var(--text-primary)]">
                      {snapshot.owner?.email || '—'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Seleciona primeiro uma barbearia em Barbearias.
                </p>
              )}
            </div>
          </section>
        )}

        {tab === 'diagnostics' && (
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="silentra-panel">
              <div className="flex items-center gap-2">
                <Wrench className="size-4 text-[var(--text-primary)]" />
                <h2 className="font-semibold">Quick diagnostics</h2>
              </div>
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => void runHealth()}
                  className="flex min-h-11 w-full items-center justify-between rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-4 text-sm"
                >
                  <span>/api/health</span>
                  <span className="text-[var(--text-secondary)]">
                    {health
                      ? `${health.status} · ${health.latencyMs}ms`
                      : 'Executar'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadOverview(query)}
                  className="flex min-h-11 w-full items-center justify-between rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-4 text-sm"
                >
                  <span>Admin overview</span>
                  <span className="text-[var(--text-secondary)]">Executar</span>
                </button>
              </div>
            </div>
            <div className="silentra-panel">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#FCD58A]" />
                <h2 className="font-semibold">Hardening</h2>
              </div>
              <div className="mt-4 space-y-2 text-sm leading-5 text-[var(--text-secondary)]">
                <p>
                  Autorização: sessão Supabase + allowlist de platform admin.
                </p>
                <p>Mutations: apenas endpoints internos server-side.</p>
                <p>Plano: entitlement por barbearia, separado de Stripe.</p>
                <p>Secrets: não são enviados ao browser.</p>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
