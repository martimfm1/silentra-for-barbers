'use client';

import { StatItem } from '@/components/ui/stat-item';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import SupportInbox from './support-inbox';
import CommunicationsConsole from './communications-console';
import ChangelogConsole from './changelog-console';

import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  ChevronRight,
  MailCheck,
  Copy,
  Database,
  Gauge,
  Gift,
  Globe2,
  KeyRound,
  MailWarning,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Search,
  ServerCog,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  TimerReset,
  TrendingUp,
  WalletCards,
  Wrench,
} from 'lucide-react';

type Plan = 'free' | 'pro' | 'enterprise';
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
    activePaidSubscriptions: number;
  };
  operations: {
    openPaymentRequests: number;
    paymentSentRequests: number;
    paidManualRequests30d: number;
    manualRevenue30d: number;
    manualConversion30d: number;
    emailFailures: number;
    manualExpiring7d: number;
    newShops7d: number;
    newUsers7d: number;
    appointmentsNext7d: number;
    canceledSubscriptions30d: number;
  };
  system: {
    adminIdentityConfigured: boolean;
    emailConfigured: boolean;
    stripeConfigured: boolean;
    manualPricingConfigured: boolean;
    manualPaymentHostAllowlistConfigured: boolean;
  };
  activity: Array<{
    action: string;
    label: string;
    entityLabel: string;
    detail: string;
    createdAt: string;
  }>;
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

type ApiResponse = { ok?: boolean; error?: string; [key: string]: unknown };

type ApiLog = {
  id: string;
  requestId: string;
  route: string;
  method: string;
  statusCode: number;
  durationMs: number;
  level: 'info' | 'warn' | 'error';
  errorCode: string | null;
  environment: string;
  region: string | null;
  createdAt: string;
};

type ApiHealthCheck = {
  id: string;
  label: string;
  ok: boolean;
  status: 'healthy' | 'degraded' | 'not_configured' | 'failed';
  durationMs: number;
  detail: string | null;
  critical: boolean;
};

type ApiRouteMetric = {
  route: string;
  method: string;
  requests: number;
  errors: number;
  errorRate: number;
  p95LatencyMs: number;
  lastSeenAt: string;
};

type Observability = {
  generatedAt: string;
  windowStart: string;
  overall: 'healthy' | 'degraded' | 'unhealthy';
  paymentMode: 'MANUAL' | 'STRIPE';
  metrics: {
    requests24h: number;
    errors5xx24h: number;
    clientErrors24h: number;
    errorRate: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    logSampleCount: number;
  };
  checks: ApiHealthCheck[];
  routes: ApiRouteMetric[];
  logs: ApiLog[];
  telemetryAvailable: boolean;
};

const tabs = [
  { id: 'overview', label: 'Visão geral', icon: Gauge },
  { id: 'shops', label: 'Barbearias', icon: Building2 },
  { id: 'plans', label: 'Planos e acessos', icon: KeyRound },
  { id: 'subscriptions', label: 'Subscrições', icon: Database },
  { id: 'renewals', label: 'Renovações', icon: TimerReset },
  { id: 'payments', label: 'Pagamentos', icon: CreditCard },
  { id: 'payment_requests', label: 'Pedidos de pagamento', icon: MailCheck },
  { id: 'support', label: 'Suporte', icon: MessageCircle },
  { id: 'communications', label: 'Comunicações', icon: Megaphone },
  { id: 'changelog', label: 'Changelog', icon: Sparkles },
  { id: 'api_health', label: 'Saúde da API', icon: Activity },
  { id: 'diagnostics', label: 'Diagnóstico', icon: Wrench },
] as const;

type Tab = (typeof tabs)[number]['id'];

const navigationGroups: { label: string; items: Tab[] }[] = [
  { label: 'Visão geral', items: ['overview'] },
  { label: 'Negócio', items: ['shops', 'plans', 'subscriptions', 'renewals'] },
  { label: 'Financeiro', items: ['payments', 'payment_requests'] },
  {
    label: 'Acompanhamento',
    items: ['support', 'communications', 'changelog'],
  },
  { label: 'Sistema', items: ['api_health', 'diagnostics'] },
];

/** Areas reachable from Finanças in the command centre. */
const embeddedTabs: Tab[] = [
  'payments',
  'payment_requests',
  'subscriptions',
  'renewals',
  'shops',
  'plans',
];

const tabDescriptions: Record<Tab, string> = {
  overview:
    'Uma visão consolidada do crescimento, receita, clientes e estado do SaaS.',
  shops:
    'Pesquisa e acompanha todas as barbearias e respetivos dados operacionais.',
  plans: 'Gere os planos efetivos, acessos especiais e respetivas condições.',
  subscriptions:
    'Acompanha pedidos, renovações, estados e histórico de subscrições.',
  renewals:
    'Cria renovações antecipadas para subscrições manuais ainda ativas, sem perder o período já pago.',
  payments: 'Configura o método de cobrança e acompanha a operação financeira.',
  payment_requests:
    'Trata pedidos de pagamento, confirma transferências e resolve pendências.',
  support:
    'Responde aos pedidos de ajuda e acompanha as conversas com clientes.',
  communications:
    'Envia comunicados para as dashboards das barbearias e testa os modelos de email da Silentra.',
  changelog:
    'Documenta novidades, melhorias e correções para os barbeiros e a comunidade.',
  api_health: 'Monitoriza disponibilidade, latência, erros e rotas da API.',
  diagnostics:
    'Executa verificações técnicas e consulta informação de segurança.',
};

type PaymentMode = 'MANUAL' | 'STRIPE';

type ManualRequest = {
  id: string;
  user_id: string;
  barbershop_id: string;
  subscription_id: string | null;
  request_type: 'NEW' | 'RENEWAL' | 'CHANGE';
  plan: 'pro' | 'enterprise';
  billing_interval: 'month' | 'year';
  status:
    | 'PENDING'
    | 'PAYMENT_SENT'
    | 'PAID'
    | 'TRIAL'
    | 'REJECTED'
    | 'EXPIRED'
    | 'CANCELLED';
  payment_method: 'MANUAL';
  price: number;
  original_price?: number;
  discount_amount?: number;
  campaign_id?: string | null;
  campaign_cycle?: number | null;
  currency: string;
  payment_link: string | null;
  payment_sent_at: string | null;
  paid_at: string | null;
  processed_at: string | null;
  started_at: string | null;
  expires_at: string | null;
  last_email_error: string | null;
  notes: string | null;
  billing_name: string | null;
  tax_id: string | null;
  billing_email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
  city: string | null;
  country: string;
  website: string | null;
  business_type: string | null;
  location_count: number | null;
  team_size: number | null;
  customer_message: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  customer: {
    id: string;
    name_complete: string | null;
    email: string | null;
  } | null;
  barbershop: { id: string; name: string } | null;
};

type RenewableSubscription = {
  id: string;
  barbershopId: string;
  barbershopName: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  plan: 'pro' | 'enterprise';
  status: string;
  currentPeriodEnd: string;
  billingInterval: 'month' | 'year';
  hasPendingRequest: boolean;
};

function formatMoney(value: number, currency = 'EUR') {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function StatCard({
  label,
  value,
  meta,
  tone = 'default',
}: {
  label: string;
  value: number | string;
  meta?: string;
  tone?: 'default' | 'good' | 'warn' | 'bad';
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

export default function PlatformAdminConsole({
  initialTab = 'overview',
  embedded = false,
}: {
  initialTab?: Tab;
  embedded?: boolean;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const activeTab = tabs.find((item) => item.id === tab) ?? tabs[0];

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    if (
      requestedTab === 'support' ||
      requestedTab === 'communications' ||
      requestedTab === 'changelog'
    ) {
      setTab(requestedTab);
    }
  }, []);
  const [data, setData] = useState<Overview | null>(null);
  const [query, setQuery] = useState('');
  const [selectedShop, setSelectedShop] = useState<
    Overview['recentShops'][number] | null
  >(null);
  const [plan, setPlan] = useState<Plan>('pro');
  const [reason, setReason] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<{
    status: number;
    latencyMs: number;
    ok: boolean;
  } | null>(null);
  const [observability, setObservability] = useState<Observability | null>(
    null,
  );
  const [observabilityLoading, setObservabilityLoading] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logLevelFilter, setLogLevelFilter] = useState<
    'ALL' | 'info' | 'warn' | 'error'
  >('ALL');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('MANUAL');
  const [paymentModeLoading, setPaymentModeLoading] = useState(true);
  const [changingPaymentMode, setChangingPaymentMode] = useState(false);
  const [manualRequests, setManualRequests] = useState<ManualRequest[]>([]);
  const [manualRequestFilter, setManualRequestFilter] = useState<
    'ALL' | ManualRequest['status']
  >('ALL');
  const [selectedRequest, setSelectedRequest] = useState<ManualRequest | null>(
    null,
  );
  const [paymentLink, setPaymentLink] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [paymentAction, setPaymentAction] = useState(false);
  const [requestsRefreshKey, setRequestsRefreshKey] = useState(0);
  const [renewableSubscriptions, setRenewableSubscriptions] = useState<
    RenewableSubscription[]
  >([]);
  const [renewalsLoading, setRenewalsLoading] = useState(false);
  const [creatingRenewalFor, setCreatingRenewalFor] = useState<string | null>(
    null,
  );

  const load = useCallback(
    async (search = query) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/silentra-admin/overview?q=${encodeURIComponent(search)}`,
          { cache: 'no-store' },
        );
        const payload = (await response.json()) as Overview & ApiResponse;
        if (!response.ok || !payload.stats)
          throw new Error(
            payload.error || 'Não foi possível carregar o painel.',
          );
        setData(payload);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro inesperado.');
      } finally {
        setLoading(false);
      }
    },
    [query],
  );

  const loadObservability = useCallback(async () => {
    setObservabilityLoading(true);
    try {
      const response = await fetch('/api/silentra-admin/observability', {
        cache: 'no-store',
      });
      const payload = (await response.json()) as Observability & ApiResponse;
      if (!response.ok || !payload.metrics || !Array.isArray(payload.checks)) {
        throw new Error(
          payload.error || 'Não foi possível carregar a saúde da API.',
        );
      }
      setObservability(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Falha ao carregar a saúde da API.',
      );
    } finally {
      setObservabilityLoading(false);
    }
  }, []);

  const visibleApiLogs = useMemo(() => {
    const logs = observability?.logs ?? [];
    const normalizedQuery = logSearch.trim().toLowerCase();
    return logs.filter((log) => {
      const levelMatches =
        logLevelFilter === 'ALL' || log.level === logLevelFilter;
      const searchMatches =
        !normalizedQuery ||
        [
          log.route,
          log.method,
          log.requestId,
          log.errorCode ?? '',
          String(log.statusCode),
          log.region ?? '',
        ].some((value) => value.toLowerCase().includes(normalizedQuery));
      return levelMatches && searchMatches;
    });
  }, [observability, logLevelFilter, logSearch]);

  useEffect(() => {
    void load('');

    const queryTab = new URLSearchParams(window.location.search).get('tab');
    if (queryTab && tabs.some((item) => item.id === queryTab)) {
      setTab(queryTab as Tab);
      if (queryTab === 'api_health') void loadObservability();
    }
  }, [load, loadObservability]);

  useEffect(() => {
    const loadPaymentMode = async () => {
      try {
        setPaymentModeLoading(true);
        const response = await fetch('/api/silentra-admin/payment-mode', {
          cache: 'no-store',
        });
        const payload = (await response.json()) as {
          paymentMode?: PaymentMode;
          error?: string;
        };
        if (
          !response.ok ||
          (payload.paymentMode !== 'MANUAL' && payload.paymentMode !== 'STRIPE')
        ) {
          throw new Error(
            payload.error || 'Não foi possível carregar o método de pagamento.',
          );
        }
        setPaymentMode(payload.paymentMode);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro inesperado.');
      } finally {
        setPaymentModeLoading(false);
      }
    };

    const loadRequests = async () => {
      try {
        const query =
          manualRequestFilter === 'ALL'
            ? ''
            : `?status=${encodeURIComponent(manualRequestFilter)}`;
        const response = await fetch(
          `/api/silentra-admin/subscription-requests${query}`,
          { cache: 'no-store' },
        );
        const payload = (await response.json()) as {
          requests?: ManualRequest[];
          error?: string;
        };
        if (!response.ok || !Array.isArray(payload.requests)) {
          throw new Error(
            payload.error ||
              'Não foi possível carregar os pedidos de subscrição.',
          );
        }
        const requestId = new URLSearchParams(window.location.search)
          .get('request_id')
          ?.trim();
        const requested = requestId
          ? (payload.requests.find((item) => item.id === requestId) ?? null)
          : null;

        const requests = payload.requests;
        setManualRequests(requests);
        setSelectedRequest(
          (current) =>
            requested ??
            (current
              ? (requests.find((item) => item.id === current.id) ?? null)
              : null),
        );
        if (requested) setPaymentLink(requested.payment_link ?? '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro inesperado.');
      }
    };

    void loadPaymentMode();
    void loadRequests();
  }, [manualRequestFilter, requestsRefreshKey]);

  const loadRenewals = useCallback(async () => {
    setRenewalsLoading(true);
    try {
      const response = await fetch('/api/silentra-admin/renewals', {
        cache: 'no-store',
      });
      const payload = (await response.json()) as {
        renewals?: RenewableSubscription[];
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.renewals)) {
        throw new Error(
          payload.error ||
            'Não foi possível carregar as subscrições renováveis.',
        );
      }
      setRenewableSubscriptions(payload.renewals);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar renovações.',
      );
    } finally {
      setRenewalsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'renewals') void loadRenewals();
  }, [tab, loadRenewals, requestsRefreshKey]);

  const createEarlyRenewal = async (subscription: RenewableSubscription) => {
    if (subscription.hasPendingRequest || creatingRenewalFor) return;
    const confirmed = window.confirm(
      `Criar um pedido de renovação antecipada para ${subscription.barbershopName}? O novo período começa apenas quando terminar o período atual.`,
    );
    if (!confirmed) return;
    try {
      setCreatingRenewalFor(subscription.id);
      setError(null);
      const response = await fetch('/api/silentra-admin/renewals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptionId: subscription.id }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível criar a renovação.');
      setMessage(
        `Pedido de renovação criado para ${subscription.barbershopName}. Já está disponível em Pedidos de pagamento.`,
      );
      setRequestsRefreshKey((value) => value + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar a renovação.',
      );
    } finally {
      setCreatingRenewalFor(null);
    }
  };

  const searchResults = useMemo(() => data?.recentShops ?? [], [data]);

  const assignPlan = async () => {
    if (!selectedShop) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/plan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId: selectedShop.id,
          plan,
          reason,
          expiresAt: expiresAt || null,
        }),
      });
      const payload = (await response.json()) as ApiResponse;
      if (!response.ok)
        throw new Error(payload.error || 'Não foi possível atribuir o plano.');
      setMessage(
        `Plano ${plan.toUpperCase()} atribuído a ${selectedShop.name}.`,
      );
      await load(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSaving(false);
    }
  };

  const clearPlan = async () => {
    if (!selectedShop) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(
        `/api/silentra-admin/plan?barbershopId=${encodeURIComponent(selectedShop.id)}`,
        { method: 'DELETE' },
      );
      const payload = (await response.json()) as ApiResponse;
      if (!response.ok)
        throw new Error(
          payload.error || 'Não foi possível remover a atribuição.',
        );
      setMessage(`A atribuição manual de ${selectedShop.name} foi removida.`);
      await load(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSaving(false);
    }
  };

  const changePaymentMode = async (nextMode: PaymentMode) => {
    if (nextMode === paymentMode || changingPaymentMode) return;

    const confirmed = window.confirm(
      nextMode === 'STRIPE'
        ? 'Tens a certeza que queres ativar os pagamentos Stripe? As novas subscrições utilizarão o checkout automático via Stripe. Subscrições existentes não serão migradas.'
        : 'Tens a certeza que queres ativar os pagamentos manuais? As novas subscrições utilizarão o fluxo manual. Subscrições Stripe existentes não serão migradas.',
    );
    if (!confirmed) return;

    try {
      setChangingPaymentMode(true);
      const response = await fetch('/api/silentra-admin/payment-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMode: nextMode }),
      });
      const payload = (await response.json()) as {
        paymentMode?: PaymentMode;
        error?: string;
      };
      if (!response.ok || !payload.paymentMode)
        throw new Error(
          payload.error || 'Não foi possível alterar o método de pagamento.',
        );

      setPaymentMode(payload.paymentMode);
      setMessage(
        payload.paymentMode === 'STRIPE'
          ? 'Checkout automático via Stripe ativado para novas subscrições.'
          : 'Checkout manual ativado para novas subscrições.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setChangingPaymentMode(false);
    }
  };

  const runManualRequestAction = async (
    request: ManualRequest,
    action:
      | 'send_payment'
      | 'resend_payment'
      | 'confirm_payment'
      | 'create_renewal'
      | 'reject',
  ) => {
    try {
      setPaymentAction(true);
      setError(null);
      const response = await fetch(
        `/api/silentra-admin/subscription-requests/${encodeURIComponent(request.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            ...(action === 'send_payment' || action === 'resend_payment'
              ? { paymentLink }
              : action === 'reject'
                ? { reason: rejectReason }
                : {}),
          }),
        },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || 'Não foi possível atualizar o pedido.',
        );

      setMessage(
        action === 'confirm_payment'
          ? 'Pagamento confirmado e subscrição ativada.'
          : action === 'create_renewal'
            ? 'Pedido de renovação criado.'
            : action === 'reject'
              ? 'Pedido rejeitado.'
              : action === 'resend_payment'
                ? 'Pagamento reenviado.'
                : 'Instruções de pagamento enviadas.',
      );

      const refresh = await fetch(
        `/api/silentra-admin/subscription-requests${manualRequestFilter === 'ALL' ? '' : `?status=${encodeURIComponent(manualRequestFilter)}`}`,
        { cache: 'no-store' },
      );
      const refreshed = (await refresh.json()) as {
        requests?: ManualRequest[];
      };
      const nextRequests = Array.isArray(refreshed.requests)
        ? refreshed.requests
        : [];
      setManualRequests(nextRequests);
      const nextSelected =
        nextRequests.find((item) => item.id === request.id) ?? null;
      setSelectedRequest(nextSelected);
      setPaymentLink(nextSelected?.payment_link ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setPaymentAction(false);
    }
  };

  const runHealth = async () => {
    const started = performance.now();
    try {
      const response = await fetch('/api/health', { cache: 'no-store' });
      setHealth({
        status: response.status,
        latencyMs: Math.round(performance.now() - started),
        ok: response.ok,
      });
    } catch {
      setHealth({
        status: 0,
        latencyMs: Math.round(performance.now() - started),
        ok: false,
      });
    }
  };

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    setMessage('Copiado para a área de transferência.');
  };

  return (
    <div className="min-w-0">
      <div className="w-full">
        <div
          className={
            embedded
              ? 'min-w-0'
              : 'grid min-w-0 gap-4 lg:grid-cols-[248px_minmax(0,1fr)] xl:gap-6'
          }
        >
          {embedded ? (
            <div
              role="group"
              aria-label="Áreas financeiras"
              className="silentra-mask-fade-x mb-8 flex gap-6 overflow-x-auto border-b border-[var(--border-subtle)]"
            >
              {embeddedTabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => {
                    if (id === 'payment_requests')
                      setManualRequestFilter('ALL');
                    setTab(id);
                  }}
                  className={`-mb-px min-h-11 shrink-0 border-b-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)] ${tab === id ? 'border-[var(--color-primary)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                >
                  {tabs.find((item) => item.id === id)?.label}
                </button>
              ))}
            </div>
          ) : (
            <aside className="silentra-panel h-fit min-w-0 lg:sticky lg:top-5">
              <div className="px-3 py-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                      Silentra
                    </p>
                    <p className="text-sm font-semibold text-[var(--text-secondary)]">
                      Centro de controlo
                    </p>
                  </div>
                  <span className="ml-auto text-sm font-semibold text-[var(--text-secondary)]">
                    Administração
                  </span>
                </div>
              </div>

              <Link
                href="/silentra-admin"
                className="mx-2 flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[#202020]"
              >
                <ChevronRight className="size-3 rotate-180" />
                Voltar ao novo centro de controlo
              </Link>

              <nav
                aria-label="Navegação de administração"
                className="mt-2 grid min-w-0 grid-cols-2 gap-3 pb-1 lg:flex lg:flex-col lg:overflow-visible"
              >
                {navigationGroups.map((group) => (
                  <div key={group.label} className="min-w-0">
                    <p className="mb-1 px-2 text-sm font-semibold text-[var(--text-secondary)]">
                      {group.label}
                    </p>
                    <div className="flex min-w-0 flex-col gap-1">
                      {group.items.map((id) => {
                        const item = tabs.find(
                          (candidate) => candidate.id === id,
                        );
                        if (!item) return null;
                        const Icon = item.icon;
                        const selected = tab === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-current={selected ? 'page' : undefined}
                            onClick={() => {
                              if (id === 'payment_requests')
                                setManualRequestFilter('ALL');
                              setTab(id);
                              if (id === 'api_health') void loadObservability();
                            }}
                            className={`flex min-h-11 min-w-0 w-full items-center gap-2 rounded-xl border px-2.5 text-left text-sm font-medium transition sm:px-3 sm:text-sm ${selected ? 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-[#191919] hover:text-[var(--text-primary)]'}`}
                          >
                            <Icon
                              className={`size-4 shrink-0 ${selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
                            />
                            <span className="min-w-0 whitespace-normal break-words leading-4">
                              {item.label}
                            </span>
                            {selected ? (
                              <span className="ml-auto hidden size-1.5 rounded-full bg-[#36E6A0] lg:block" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <Link
                  href="/silentra-admin/manutencao"
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-2.5 text-sm font-medium text-[#FCD58A] transition hover:bg-[#202020] sm:text-sm"
                >
                  <Wrench className="size-4 shrink-0" /> Aviso de manutenção
                  <ArrowUpRight className="ml-auto size-3 opacity-60" />
                </Link>
              </nav>

              <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                <p className="mb-1 hidden px-3 text-sm font-semibold text-[var(--text-secondary)] lg:block">
                  Ferramentas
                </p>
                <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-2 lg:flex lg:flex-col">
                  <Link
                    href="/silentra-admin/reports"
                    className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[#202020] hover:text-[var(--text-primary)]"
                  >
                    <BarChart3 className="size-4 text-[var(--text-secondary)]" />{' '}
                    Relatórios
                    <ArrowUpRight className="ml-auto hidden size-3 text-[var(--text-secondary)] lg:block" />
                  </Link>
                  <Link
                    href="/silentra-admin/websites"
                    className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[#202020] hover:text-[var(--text-primary)]"
                  >
                    <Globe2 className="size-4 text-[var(--text-secondary)]" />{' '}
                    Sites Enterprise
                    <ArrowUpRight className="ml-auto hidden size-3 text-[var(--text-secondary)] lg:block" />
                  </Link>
                  <Link
                    href="/silentra-admin/loyalty"
                    className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-[var(--silentra-radius-control)] px-3 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[#202020] hover:text-[var(--text-primary)]"
                  >
                    <Gift className="size-4 text-[var(--text-secondary)]" />{' '}
                    Programa de pontos
                    <ArrowUpRight className="ml-auto hidden size-3 text-[var(--text-secondary)] lg:block" />
                  </Link>
                </div>
              </div>

              <div className="silentra-panel mt-4 hidden lg:block">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
                  <ShieldCheck className="size-3.5 text-[var(--text-primary)]" />{' '}
                  Acesso restrito
                </div>
                <p className="mt-1.5 text-sm leading-4 text-[var(--text-secondary)]">
                  Ferramentas internas da plataforma. As ações são validadas no
                  servidor.
                </p>
              </div>
            </aside>
          )}

          <section className="min-w-0">
            <header className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                {embedded ? (
                  <h2 className="text-2xl font-semibold tracking-[-0.04em]">
                    {activeTab.label}
                  </h2>
                ) : (
                  <h1 className="silentra-page-title">{activeTab.label}</h1>
                )}
                <p className="mt-1 max-w-2xl text-sm leading-5 text-[var(--text-secondary)]">
                  {tabDescriptions[tab]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void load(query);
                  if (tab === 'api_health') void loadObservability();
                  if (tab === 'payment_requests' || tab === 'subscriptions')
                    setRequestsRefreshKey((value) => value + 1);
                }}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#202020]"
              >
                <RefreshCw
                  className={`size-4 ${loading || observabilityLoading ? 'animate-spin' : ''}`}
                />{' '}
                Atualizar dados
              </button>
            </header>

            {message ? (
              <div
                role="status"
                className="mb-4 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 py-3 text-sm text-[var(--text-primary)]"
              >
                {message}
              </div>
            ) : null}
            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 py-3 text-sm text-[#FDA4A4]"
              >
                {error}
              </div>
            ) : null}

            {tab === 'support' ? <SupportInbox /> : null}
            {tab === 'communications' ? <CommunicationsConsole /> : null}
            {tab === 'changelog' ? <ChangelogConsole /> : null}

            {tab === 'overview' && data ? (
              <section className="min-w-0 space-y-5">
                <div className="silentra-panel">
                  <h2 className="mt-1 text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
                    A tua plataforma, num só lugar
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-5 text-[var(--text-secondary)]">
                    Acompanha a utilização, o desempenho comercial e os pontos
                    que precisam da tua atenção.
                  </p>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                      Utilização da plataforma
                    </h2>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Totais atuais
                    </span>
                  </div>
                  <div className="silentra-stats">
                    <StatCard
                      label="Barbearias"
                      value={data.stats.barbershops}
                      meta="barbearias"
                    />
                    <StatCard
                      label="Utilizadores"
                      value={data.stats.users}
                      meta={`${data.stats.owners} responsáveis · ${data.stats.barbers} barbeiros`}
                    />
                    <StatCard
                      label="Clientes"
                      value={data.stats.clients}
                      meta="CRM por barbearia"
                    />
                    <StatCard
                      label="Marcações"
                      value={data.stats.appointments}
                      meta={`${data.stats.upcomingAppointments} futuros`}
                      tone={
                        data.stats.upcomingAppointments > 0 ? 'good' : 'default'
                      }
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                      Distribuição de planos
                    </h2>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Plano efetivo
                    </span>
                  </div>
                  <div className="silentra-stats">
                    <StatCard
                      label="Free"
                      value={data.plans.free}
                      meta="plano efetivo"
                    />
                    <StatCard
                      label="Pro"
                      value={data.plans.pro}
                      meta="plano efetivo"
                      tone="good"
                    />
                    <StatCard
                      label="Enterprise"
                      value={data.plans.enterprise}
                      meta="plano efetivo"
                      tone="good"
                    />
                    <StatCard
                      label="Subscrições ativas"
                      value={data.stats.activeSubscriptions}
                      meta={`${data.stats.planAssignments} overrides`}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                      Desempenho financeiro
                    </h2>
                    <span className="text-sm text-[var(--text-secondary)]">
                      Últimos 30 dias
                    </span>
                  </div>
                  <div className="silentra-stats">
                    <StatCard
                      label="Receita manual · 30d"
                      value={formatMoney(data.operations.manualRevenue30d)}
                      meta={`${data.operations.paidManualRequests30d} pagamentos confirmados`}
                      tone="good"
                    />
                    <StatCard
                      label="Conversão manual · 30d"
                      value={`${data.operations.manualConversion30d}%`}
                      meta="pedidos → pagos"
                      tone={
                        data.operations.manualConversion30d >= 50
                          ? 'good'
                          : 'warn'
                      }
                    />
                    <button
                      aria-label="Ver pedidos de pagamento"
                      type="button"
                      onClick={() => {
                        setManualRequestFilter('ALL');
                        setTab('payment_requests');
                      }}
                      className="text-left"
                    >
                      <StatCard
                        label="Pedidos por tratar"
                        value={data.operations.openPaymentRequests}
                        meta={`${data.operations.paymentSentRequests} com pagamento enviado`}
                        tone={
                          data.operations.openPaymentRequests > 0
                            ? 'warn'
                            : 'good'
                        }
                      />
                    </button>
                    <StatCard
                      label="Subscrições pagas"
                      value={data.stats.activePaidSubscriptions}
                      meta={`${data.operations.manualExpiring7d} manuais a expirar em 7d`}
                      tone={
                        data.operations.manualExpiring7d > 0 ? 'warn' : 'good'
                      }
                    />
                  </div>
                </div>

                <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
                  <section className="silentra-panel">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="size-4 text-[var(--text-primary)]" />
                      <h2 className="font-semibold">Operação e crescimento</h2>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--text-secondary)]">
                          Novas barbearias
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.newShops7d}
                        </p>
                        <p className="text-sm text-[var(--text-secondary)]">
                          últimos 7 dias
                        </p>
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--text-secondary)]">
                          Novos utilizadores
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.newUsers7d}
                        </p>
                        <p className="text-sm text-[var(--text-secondary)]">
                          últimos 7 dias
                        </p>
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--text-secondary)]">
                          Marcações próximas
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.appointmentsNext7d}
                        </p>
                        <p className="text-sm text-[var(--text-secondary)]">
                          próximos 7 dias
                        </p>
                      </div>
                      <div className="silentra-tile">
                        <p className="text-sm text-[var(--text-secondary)]">
                          Cancelamentos
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.canceledSubscriptions30d}
                        </p>
                        <p className="text-sm text-[var(--text-secondary)]">
                          últimos 30 dias
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="silentra-panel">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="size-4 text-[#FCD58A]" />
                      <h2 className="font-semibold">Atenção</h2>
                    </div>
                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setManualRequestFilter('PAYMENT_SENT');
                          setTab('payment_requests');
                        }}
                        className="flex w-full items-center justify-between rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-left hover:border-[var(--border-subtle)]"
                      >
                        <span className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                          <WalletCards className="size-4 text-[#FCD58A]" />
                          Pagamentos aguardam confirmação
                        </span>
                        <span className="font-semibold text-[#FCD58A]">
                          {data.operations.paymentSentRequests}
                        </span>
                      </button>
                      <div className="silentra-tile flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                          <TimerReset className="size-4 text-[#FCD58A]" />
                          Manuais a expirar em 7d
                        </span>
                        <span className="font-semibold">
                          {data.operations.manualExpiring7d}
                        </span>
                      </div>
                      <div className="silentra-tile flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                          <MailWarning className="size-4 text-[#FDA4A4]" />
                          Pedidos com erro de email
                        </span>
                        <span className="font-semibold text-[#FDA4A4]">
                          {data.operations.emailFailures}
                        </span>
                      </div>
                    </div>
                  </section>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <section className="silentra-panel">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">Atividade recente</h2>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Últimas ações registadas na plataforma.
                        </p>
                      </div>
                      <ServerCog className="size-4 text-[var(--text-secondary)]" />
                    </div>
                    <div className="mt-4 space-y-1">
                      {data.activity.map((event) => (
                        <div
                          key={`${event.createdAt}-${event.action}`}
                          className="flex items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] px-2 py-2 hover:bg-[#191919]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {event.label}
                            </p>
                            <p className="truncate text-sm text-[var(--text-secondary)]">
                              {event.entityLabel}
                              {event.detail ? ` · ${event.detail}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm text-[var(--text-secondary)]">
                            {formatDate(event.createdAt)}
                          </span>
                        </div>
                      ))}
                      {data.activity.length === 0 ? (
                        <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                          Ainda não existem eventos.
                        </p>
                      ) : null}
                    </div>
                  </section>

                  <section className="silentra-panel">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-[var(--text-primary)]" />
                      <h2 className="font-semibold">Estado da plataforma</h2>
                    </div>
                    <div className="mt-4 space-y-2">
                      {[
                        [
                          'Identidade de administrador',
                          data.system.adminIdentityConfigured,
                        ],
                        ['Serviço de email', data.system.emailConfigured],
                        ['Stripe', data.system.stripeConfigured],
                        ['Preços manuais', data.system.manualPricingConfigured],
                        [
                          'Allowlist de pagamentos',
                          data.system.manualPaymentHostAllowlistConfigured,
                        ],
                      ].map(([label, ok]) => (
                        <div
                          key={String(label)}
                          className="silentra-tile flex items-center justify-between"
                        >
                          <span className="text-sm text-[var(--text-secondary)]">
                            {label}
                          </span>
                          <span
                            className={`rounded-full px-2 py-1 text-sm font-semibold ${ok ? 'bg-[#202020] text-[var(--text-primary)]' : 'bg-[#202020] text-[#FDA4A4]'}`}
                          >
                            {ok ? 'OK' : 'Atenção'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="silentra-panel">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">Barbearias recentes</h2>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Pesquisa por nome, endereço público ou ID.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('shops')}
                        className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Ver todas <ChevronRight className="inline size-3" />
                      </button>
                    </div>
                    <div className="mt-4 space-y-2">
                      {data.recentShops.map((shop) => (
                        <button
                          key={shop.id}
                          type="button"
                          onClick={() => {
                            setSelectedShop(shop);
                            setTab('plans');
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-3 text-left hover:border-[var(--border-subtle)]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {shop.name}
                            </p>
                            <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                              {shop.slug || shop.id}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-1 text-sm font-semibold  ${shop.plan === 'enterprise' ? 'bg-[#202020] text-[var(--text-primary)]' : shop.plan === 'pro' ? 'bg-[#202020] text-[var(--text-primary)]' : 'bg-[#202020] text-[var(--text-secondary)]'}`}
                          >
                            {shop.plan}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="silentra-panel">
                    <div className="flex items-center gap-2">
                      <Database className="size-4 text-[var(--text-primary)]" />
                      <h2 className="font-semibold">Estado do sistema</h2>
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Health endpoint público de baixo risco.
                    </p>
                    <button
                      type="button"
                      onClick={() => void runHealth()}
                      className="mt-4 min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-sm hover:bg-[#202020]"
                    >
                      Testar /api/health
                    </button>
                    {health ? (
                      <div className="silentra-tile mt-3 text-sm">
                        <div className="flex items-center justify-between">
                          <span
                            className={
                              health.ok
                                ? 'text-[var(--text-primary)]'
                                : 'text-[#FDA4A4]'
                            }
                          >
                            {health.ok ? 'Operacional' : 'Erro'}
                          </span>
                          <span className="font-mono text-sm text-[var(--text-secondary)]">
                            {health.status} · {health.latencyMs}ms
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
                <p className="text-right text-sm text-[var(--text-secondary)]">
                  Atualizado {formatDate(data.generatedAt)}
                </p>
              </section>
            ) : null}

            {tab === 'shops' ? (
              <section className="silentra-panel">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Barbearias</h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Pesquisa operacional por tenant.
                    </p>
                  </div>
                  <div className="flex w-full gap-2 sm:max-w-xl">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void load(query);
                        }}
                        placeholder="Nome, endereço público ou ID…"
                        className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] pl-9 pr-3 text-sm outline-none focus:border-[var(--border-subtle)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void load(query)}
                      className="min-h-11 shrink-0 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                    >
                      Pesquisar
                    </button>
                  </div>
                </div>
                <div className="mt-5 space-y-2">
                  {searchResults.map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => {
                        setSelectedShop(shop);
                        setTab('plans');
                      }}
                      className="flex w-full items-center justify-between gap-4 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-4 py-3 text-left hover:border-[var(--border-subtle)]"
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
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm text-[var(--text-secondary)]">
                          {shop.plan}
                        </span>
                        <ChevronRight className="size-4 text-[var(--text-secondary)]" />
                      </div>
                    </button>
                  ))}
                  {!loading && searchResults.length === 0 ? (
                    <div className="silentra-empty text-sm text-[var(--text-secondary)]">
                      Nenhuma barbearia encontrada.
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {tab === 'plans' ? (
              <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="silentra-panel">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-[var(--text-primary)]" />
                    <h2 className="font-semibold">Atribuição de plano</h2>
                  </div>
                  <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                    Concede acesso efetivo à barbearia sem alterar a subscrição
                    Stripe. Pode ter expiração automática.
                  </p>
                  <div className="mt-5 grid gap-2 sm:grid-cols-3">
                    {(['free', 'pro', 'enterprise'] as Plan[]).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPlan(item)}
                        className={`rounded-xl border px-4 py-4 text-left ${plan === item ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#101010]'}`}
                      >
                        <div className="text-sm font-semibold">{item}</div>
                        <div className="mt-1 text-sm text-[var(--text-secondary)]">
                          {item === 'free'
                            ? 'Acesso base'
                            : item === 'pro'
                              ? 'Funcionalidades Pro'
                              : 'Acesso Enterprise'}
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <label className="space-y-2">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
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
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Expira em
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
                      disabled={!selectedShop || saving}
                      onClick={() => void assignPlan()}
                      className="min-h-11 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                    >
                      {saving ? 'A guardar…' : 'Atribuir plano'}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedShop || saving}
                      onClick={() => void clearPlan()}
                      className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remover atribuição
                    </button>
                  </div>
                </div>
                <div className="silentra-panel">
                  <h2 className="font-semibold">Barbearia selecionada</h2>
                  {selectedShop ? (
                    <>
                      <div className="silentra-tile mt-4">
                        <p className="font-medium">{selectedShop.name}</p>
                        <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                          {selectedShop.id}
                        </p>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <div className="silentra-tile">
                            <p className="text-sm text-[var(--text-secondary)]">
                              Plano efetivo
                            </p>
                            <p className="mt-1 text-sm font-semibold">
                              {selectedShop.plan}
                            </p>
                          </div>
                          <div className="silentra-tile">
                            <p className="text-sm text-[var(--text-secondary)]">
                              Override
                            </p>
                            <p className="mt-1 text-sm font-semibold">
                              {selectedShop.assigned ? 'Ativo' : 'Não'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copy(selectedShop.id)}
                          className="mt-3 inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Copy className="size-3.5" />
                          Copiar ID
                        </button>
                      </div>
                      <p className="mt-4 text-sm leading-5 text-[var(--text-secondary)]">
                        A atribuição administrativa tem precedência enquanto
                        estiver válida. Quando expirar ou for removida, a
                        resolução volta para a subscrição normal.
                      </p>
                    </>
                  ) : (
                    <div className="silentra-empty mt-4 text-sm text-[var(--text-secondary)]">
                      Seleciona uma barbearia em Overview ou Barbearias.
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {tab === 'payments' ? (
              <section className="space-y-5">
                <div className="silentra-panel">
                  <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <CreditCard className="size-4 text-[var(--text-primary)]" />
                        <h2 className="text-lg font-semibold">
                          Método de pagamento
                        </h2>
                      </div>
                      <p className="mt-1 max-w-2xl text-sm leading-5 text-[var(--text-secondary)]">
                        Controla qual método é usado por novas subscrições.
                        Mudar esta opção não migra nem cancela subscrições
                        existentes.
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-[var(--text-secondary)]">
                      Atual: {paymentMode === 'MANUAL' ? 'Manual' : 'Stripe'}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-3 md:grid-cols-2">
                    {[
                      {
                        mode: 'MANUAL' as const,
                        title: 'Manual',
                        description:
                          'Novos clientes criam um pedido. A equipa envia o link e confirma o pagamento manualmente.',
                      },
                      {
                        mode: 'STRIPE' as const,
                        title: 'Automático (Stripe)',
                        description:
                          'Novas subscrições utilizam o checkout Stripe que já existe no projeto.',
                      },
                    ].map((item) => (
                      <button
                        key={item.mode}
                        type="button"
                        disabled={paymentModeLoading || changingPaymentMode}
                        onClick={() => void changePaymentMode(item.mode)}
                        className={`rounded-2xl border p-5 text-left transition ${
                          paymentMode === item.mode
                            ? 'border-[#F5F5F5] bg-[#202020]'
                            : 'border-[var(--border-subtle)] bg-[#101010] hover:border-[var(--border-subtle)]'
                        } disabled:cursor-wait disabled:opacity-60`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex size-9 items-center justify-center rounded-xl border ${
                                paymentMode === item.mode
                                  ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
                                  : 'border-[var(--border-subtle)] bg-[#191919] text-[var(--text-secondary)]'
                              }`}
                            >
                              <CreditCard className="size-4" />
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-[var(--text-primary)]">
                                {item.title}
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                {paymentMode === item.mode
                                  ? 'Método atual'
                                  : 'Selecionar método'}
                              </p>
                            </div>
                          </div>
                          {paymentMode === item.mode ? (
                            <CheckCircle2 className="size-4 text-[var(--text-primary)]" />
                          ) : null}
                        </div>
                        <p className="mt-4 text-sm leading-5 text-[var(--text-secondary)]">
                          {item.description}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="silentra-tile mt-4 text-sm leading-5 text-[#FCD58A]">
                    O método é aplicado apenas a novas subscrições. Uma
                    subscrição manual continua manual e uma subscrição Stripe
                    continua Stripe, mesmo depois de esta opção mudar.
                  </div>
                </div>
              </section>
            ) : null}

            {tab === 'payment_requests' ? (
              <section className="space-y-5">
                <div className="silentra-panel">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <MailCheck className="size-4 text-[var(--text-primary)]" />
                        <h2 className="text-lg font-semibold">
                          Pedidos de pagamento abertos
                        </h2>
                      </div>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Define o link de pagamento e envia-o diretamente para o
                        email do responsável pela barbearia.
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#FCD58A]">
                      {
                        manualRequests.filter(
                          (item) =>
                            item.status === 'PENDING' ||
                            item.status === 'PAYMENT_SENT',
                        ).length
                      }{' '}
                      abertos
                    </span>
                  </div>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_440px]">
                  <div className="silentra-panel">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">Fila de pedidos</h3>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Apenas pedidos que ainda precisam de tratamento.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRequestsRefreshKey((value) => value + 1)
                        }
                        className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)] hover:bg-[#202020]"
                      >
                        <RefreshCw className="size-3.5" />
                        Atualizar
                      </button>
                    </div>

                    <div className="mt-5 space-y-2">
                      {manualRequests
                        .filter(
                          (request) =>
                            request.status === 'PENDING' ||
                            request.status === 'PAYMENT_SENT',
                        )
                        .map((request) => (
                          <button
                            key={request.id}
                            type="button"
                            onClick={() => {
                              setSelectedRequest(request);
                              setPaymentLink(request.payment_link ?? '');
                              setRejectReason('');
                            }}
                            className={`w-full rounded-2xl border px-4 py-4 text-left transition ${
                              selectedRequest?.id === request.id
                                ? 'border-[#F5F5F5] bg-[#202020]'
                                : 'border-[var(--border-subtle)] bg-[#101010] hover:border-[var(--border-subtle)]'
                            }`}
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                  {request.customer?.name_complete ||
                                    request.customer?.email ||
                                    'Cliente'}
                                </p>
                                <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                                  {request.barbershop?.name ||
                                    request.barbershop_id}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--text-primary)]">
                                  {formatMoney(request.price, request.currency)}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-1 text-sm font-semibold ${
                                    request.status === 'PAYMENT_SENT'
                                      ? 'bg-[#202020] text-[var(--text-primary)]'
                                      : 'bg-[#202020] text-[#FCD58A]'
                                  }`}
                                >
                                  {request.status === 'PAYMENT_SENT'
                                    ? 'LINK ENVIADO'
                                    : 'AGUARDA LINK'}
                                </span>
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-secondary)]">
                              <span>
                                {request.plan === 'enterprise'
                                  ? 'Enterprise'
                                  : 'Pro'}
                              </span>
                              <span>·</span>
                              <span>
                                {request.billing_interval === 'year'
                                  ? 'Anual'
                                  : 'Mensal'}
                              </span>
                              <span>·</span>
                              <span>{formatDate(request.created_at)}</span>
                              {request.campaign_id === 'new-year-2027-pro' &&
                              request.campaign_cycle ? (
                                <span className="font-semibold text-[var(--text-primary)]">
                                  Ano Novo · ciclo {request.campaign_cycle}/3
                                </span>
                              ) : null}
                            </div>
                          </button>
                        ))}

                      {manualRequests.filter(
                        (request) =>
                          request.status === 'PENDING' ||
                          request.status === 'PAYMENT_SENT',
                      ).length === 0 ? (
                        <div className="silentra-empty">
                          <CheckCircle2 className="mx-auto size-8 text-[var(--text-primary)]" />
                          <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                            Não existem pedidos de pagamento abertos.
                          </p>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Quando um cliente pedir uma subscrição manual, o
                            pedido aparece aqui.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="silentra-panel">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">Enviar pagamento</h3>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          O email é enviado para o responsável associado ao
                          pedido.
                        </p>
                      </div>
                      {selectedRequest ? (
                        <span className="text-sm font-medium text-[var(--text-secondary)]">
                          {selectedRequest.status}
                        </span>
                      ) : null}
                    </div>

                    {selectedRequest ? (
                      <div className="mt-5 space-y-4">
                        <div className="silentra-panel">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            {selectedRequest.barbershop?.name ||
                              'Barbearia sem nome'}
                          </p>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            {selectedRequest.customer?.name_complete ||
                              'Responsável'}
                          </p>
                          <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                            {selectedRequest.customer?.email || 'Sem email'}
                          </p>
                        </div>

                        <div className="silentra-tile">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[var(--text-primary)]">
                                Dados enviados no checkout
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                Snapshot preenchido pelo cliente no momento do
                                pedido.
                              </p>
                            </div>
                            {selectedRequest.submitted_at ? (
                              <span className="text-sm text-[var(--text-secondary)]">
                                {formatDate(selectedRequest.submitted_at)}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            <div>
                              <p className="text-sm text-[var(--text-secondary)]">
                                Faturação
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-primary)]">
                                {selectedRequest.billing_name || '—'}
                              </p>
                              <p className="mt-0.5 break-all text-sm text-[var(--text-secondary)]">
                                {selectedRequest.billing_email || '—'}
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                                {selectedRequest.tax_id || 'Sem NIF/VAT'}
                              </p>
                            </div>
                            <div>
                              <p className="text-sm text-[var(--text-secondary)]">
                                Contacto
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-primary)]">
                                {selectedRequest.phone || '—'}
                              </p>
                              <p className="mt-0.5 break-all text-sm text-[var(--text-secondary)]">
                                {selectedRequest.website || 'Sem website'}
                              </p>
                            </div>
                            <div className="sm:col-span-2">
                              <p className="text-sm text-[var(--text-secondary)]">
                                Morada
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-primary)]">
                                {[
                                  selectedRequest.address_line1,
                                  selectedRequest.address_line2,
                                ]
                                  .filter(Boolean)
                                  .join(', ') || '—'}
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                                {[
                                  selectedRequest.postal_code,
                                  selectedRequest.city,
                                  selectedRequest.country,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </p>
                            </div>
                            <div>
                              <p className="text-sm text-[var(--text-secondary)]">
                                Operação
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-primary)]">
                                {selectedRequest.business_type || '—'} ·{' '}
                                {selectedRequest.location_count ?? '—'}{' '}
                                localizações
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                                {selectedRequest.team_size ?? '—'} elementos na
                                equipa
                              </p>
                            </div>
                            <div>
                              <p className="text-sm text-[var(--text-secondary)]">
                                Mensagem
                              </p>
                              <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[var(--text-secondary)]">
                                {selectedRequest.customer_message ||
                                  'Sem mensagem adicional.'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {selectedRequest.campaign_id === 'new-year-2027-pro' &&
                        selectedRequest.campaign_cycle ? (
                          <div className="silentra-tile">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              Campanha Ano Novo 2027
                            </p>
                            <p className="mt-1 text-sm leading-5 text-[var(--text-primary)]">
                              Ciclo promocional {selectedRequest.campaign_cycle}{' '}
                              de 3 · preço normal após a campanha: 9,90 €/mês.
                            </p>
                          </div>
                        ) : null}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="silentra-tile">
                            <p className="text-sm text-[var(--text-secondary)]">
                              Plano
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                              {selectedRequest.plan}
                            </p>
                          </div>
                          <div className="silentra-tile">
                            <p className="text-sm text-[var(--text-secondary)]">
                              Valor
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                              {formatMoney(
                                selectedRequest.price,
                                selectedRequest.currency,
                              )}
                            </p>
                          </div>
                        </div>

                        <label className="block space-y-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            Link de pagamento
                          </span>
                          <input
                            value={paymentLink}
                            onChange={(event) =>
                              setPaymentLink(event.target.value)
                            }
                            placeholder="https://..."
                            inputMode="url"
                            autoComplete="off"
                            maxLength={2048}
                            disabled={paymentAction}
                            className="h-12 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-50"
                          />
                          <p className="text-sm leading-5 text-[var(--text-secondary)]">
                            O servidor valida o URL antes de o guardar e enviar.
                            O cliente nunca pode escolher o preço deste pedido.
                          </p>
                        </label>

                        <label className="block space-y-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            Nota interna para rejeição (opcional)
                          </span>
                          <textarea
                            value={rejectReason}
                            onChange={(event) =>
                              setRejectReason(event.target.value)
                            }
                            maxLength={500}
                            rows={3}
                            placeholder="Ex.: pagamento não identificado, dados incorretos…"
                            disabled={paymentAction}
                            className="w-full resize-none rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)] disabled:opacity-50"
                          />
                        </label>

                        {selectedRequest.last_email_error ? (
                          <div className="silentra-tile text-sm leading-5 text-[#FDA4A4]">
                            Último erro de email:{' '}
                            {selectedRequest.last_email_error}
                          </div>
                        ) : null}

                        <button
                          type="button"
                          disabled={
                            paymentAction ||
                            !paymentLink.trim() ||
                            !['PENDING', 'PAYMENT_SENT'].includes(
                              selectedRequest.status,
                            )
                          }
                          onClick={() =>
                            void runManualRequestAction(
                              selectedRequest,
                              selectedRequest.status === 'PAYMENT_SENT'
                                ? 'resend_payment'
                                : 'send_payment',
                            )
                          }
                          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                        >
                          <MailCheck className="size-4" />
                          {selectedRequest.status === 'PAYMENT_SENT'
                            ? 'Reenviar email com o link'
                            : 'Enviar email com o link'}
                        </button>

                        {selectedRequest.payment_link ? (
                          <a
                            href={selectedRequest.payment_link}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            Abrir link atual
                          </a>
                        ) : null}

                        <div className="grid gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            disabled={
                              paymentAction ||
                              selectedRequest.status !== 'PAYMENT_SENT'
                            }
                            onClick={() =>
                              void runManualRequestAction(
                                selectedRequest,
                                'confirm_payment',
                              )
                            }
                            className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#202020] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Confirmar pagamento
                          </button>
                          <button
                            type="button"
                            disabled={
                              paymentAction ||
                              !['PENDING', 'PAYMENT_SENT'].includes(
                                selectedRequest.status,
                              )
                            }
                            onClick={() =>
                              void runManualRequestAction(
                                selectedRequest,
                                'reject',
                              )
                            }
                            className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] transition hover:bg-[#202020] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Rejeitar pedido
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="silentra-empty mt-5">
                        <MailCheck className="mx-auto size-8 text-[var(--text-secondary)]" />
                        <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                          Seleciona um pedido na fila.
                        </p>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Depois cola o link de pagamento e envia o email.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            {tab === 'renewals' ? (
              <section className="space-y-5">
                <div className="silentra-panel">
                  <div className="flex items-start gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                        Renovação antecipada
                      </h2>
                      <p className="mt-1 max-w-3xl text-sm leading-5 text-[var(--text-secondary)]">
                        Cria pedidos de renovação para planos manuais antes da
                        data de fim. O pagamento é tratado em Pedidos de
                        pagamento e o novo período começa no fim do período já
                        pago — nunca perdes dias.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="silentra-panel">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[var(--text-primary)]">
                        Subscrições elegíveis
                      </h3>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Apenas subscrições manuais ativas com uma data de fim
                        futura.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadRenewals()}
                      disabled={renewalsLoading}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`size-3.5 ${renewalsLoading ? 'animate-spin' : ''}`}
                      />{' '}
                      Atualizar
                    </button>
                  </div>
                  <div className="space-y-2">
                    {renewableSubscriptions.map((subscription) => (
                      <div
                        key={subscription.id}
                        className="silentra-panel flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {subscription.barbershopName}
                          </p>
                          <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                            {subscription.customerName} ·{' '}
                            {subscription.customerEmail}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {subscription.plan}
                            </span>
                            <span>
                              {subscription.billingInterval === 'year'
                                ? 'Anual'
                                : 'Mensal'}
                            </span>
                            <span>·</span>
                            <span>
                              Termina a{' '}
                              {formatDate(subscription.currentPeriodEnd)}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                          {subscription.hasPendingRequest ? (
                            <span className="text-sm font-semibold text-[#FCD58A]">
                              Pedido pendente
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void createEarlyRenewal(subscription)
                              }
                              disabled={creatingRenewalFor !== null}
                              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-wait disabled:opacity-50"
                            >
                              {creatingRenewalFor === subscription.id ? (
                                <RefreshCw className="size-3.5 animate-spin" />
                              ) : (
                                <TimerReset className="size-3.5" />
                              )}
                              Criar renovação
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {!renewalsLoading && renewableSubscriptions.length === 0 ? (
                      <div className="silentra-empty">
                        <CheckCircle2 className="mx-auto size-8 text-[var(--text-primary)]" />
                        <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                          Não existem subscrições elegíveis.
                        </p>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          As subscrições manuais ativas aparecerão aqui.
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              </section>
            ) : null}

            {tab === 'subscriptions' ? (
              <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
                <div className="silentra-panel">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">
                        Pedidos de subscrição
                      </h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Pedidos do fluxo de pagamento manual e respetivo
                        histórico.
                      </p>
                    </div>
                    <select
                      value={manualRequestFilter}
                      onChange={(event) =>
                        setManualRequestFilter(
                          event.target.value as 'ALL' | ManualRequest['status'],
                        )
                      }
                      className="h-10 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none"
                    >
                      <option value="ALL">Todos</option>
                      <option value="PENDING">Pendentes</option>
                      <option value="PAYMENT_SENT">Pagamento enviado</option>
                      <option value="PAID">Pagos</option>
                      <option value="TRIAL">14 dias grátis (TRIALPRO)</option>
                      <option value="REJECTED">Rejeitados</option>
                      <option value="EXPIRED">Expirados</option>
                      <option value="CANCELLED">Cancelados</option>
                    </select>
                  </div>

                  <div className="mt-5 space-y-2">
                    {manualRequests.map((request) => (
                      <button
                        key={request.id}
                        type="button"
                        onClick={() => {
                          setSelectedRequest(request);
                          setPaymentLink(request.payment_link ?? '');
                        }}
                        className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
                          selectedRequest?.id === request.id
                            ? 'border-[#F5F5F5] bg-[#202020]'
                            : 'border-[var(--border-subtle)] bg-[#101010] hover:border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {request.customer?.name_complete ||
                                request.customer?.email ||
                                'Cliente'}
                            </p>
                            <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                              {request.barbershop?.name ||
                                request.barbershop_id}{' '}
                              ·{' '}
                              {request.plan === 'enterprise'
                                ? 'Enterprise'
                                : 'Pro'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--text-primary)]">
                              {formatMoney(request.price, request.currency)}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-1 text-sm font-semibold ${
                                request.status === 'PAID' ||
                                request.status === 'TRIAL'
                                  ? 'bg-[#202020] text-[var(--text-primary)]'
                                  : request.status === 'REJECTED' ||
                                      request.status === 'EXPIRED'
                                    ? 'bg-[#202020] text-[#FDA4A4]'
                                    : 'bg-[#202020] text-[#FCD58A]'
                              }`}
                            >
                              {request.status === 'TRIAL'
                                ? 'TRIALPRO · 14 DIAS GRÁTIS'
                                : request.status.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          {request.request_type} ·{' '}
                          {formatDate(request.created_at)}
                        </p>
                      </button>
                    ))}
                    {manualRequests.length === 0 ? (
                      <div className="silentra-empty text-sm text-[var(--text-secondary)]">
                        Não existem pedidos neste filtro.
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="silentra-panel">
                  <h2 className="font-semibold">Detalhes</h2>
                  {selectedRequest ? (
                    <div className="mt-4 space-y-4">
                      <div className="silentra-tile">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {selectedRequest.customer?.name_complete || 'Cliente'}
                        </p>
                        <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                          {selectedRequest.customer?.email || 'Sem email'}
                        </p>
                        <p className="mt-3 text-sm text-[var(--text-secondary)]">
                          {selectedRequest.barbershop?.name ||
                            selectedRequest.barbershop_id}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="silentra-tile">
                          <p className="text-sm text-[var(--text-secondary)]">
                            Plano
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {selectedRequest.plan}
                          </p>
                        </div>
                        <div className="silentra-tile">
                          <p className="text-sm text-[var(--text-secondary)]">
                            Estado
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {selectedRequest.status}
                          </p>
                        </div>
                        <div className="silentra-tile">
                          <p className="text-sm text-[var(--text-secondary)]">
                            Preço
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {formatMoney(
                              selectedRequest.price,
                              selectedRequest.currency,
                            )}
                          </p>
                        </div>
                        <div className="silentra-tile">
                          <p className="text-sm text-[var(--text-secondary)]">
                            Período
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {selectedRequest.billing_interval === 'year'
                              ? 'Anual'
                              : 'Mensal'}
                          </p>
                        </div>
                      </div>

                      <label className="block space-y-2">
                        <span className="text-sm font-medium text-[var(--text-secondary)]">
                          Link de pagamento
                        </span>
                        <input
                          value={paymentLink}
                          onChange={(event) =>
                            setPaymentLink(event.target.value)
                          }
                          placeholder="https://..."
                          maxLength={2048}
                          disabled={
                            paymentAction ||
                            !['PENDING', 'PAYMENT_SENT'].includes(
                              selectedRequest.status,
                            )
                          }
                          className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm outline-none focus:border-[var(--border-subtle)] disabled:opacity-50"
                        />
                      </label>

                      {selectedRequest.last_email_error ? (
                        <div className="silentra-tile text-sm leading-5 text-[#FDA4A4]">
                          Último erro de email:{' '}
                          {selectedRequest.last_email_error}
                        </div>
                      ) : null}

                      {selectedRequest.payment_link ? (
                        <a
                          href={selectedRequest.payment_link}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {selectedRequest.payment_link}
                        </a>
                      ) : null}

                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={
                            paymentAction ||
                            !['PENDING', 'PAYMENT_SENT'].includes(
                              selectedRequest.status,
                            ) ||
                            !paymentLink.trim()
                          }
                          onClick={() =>
                            void runManualRequestAction(
                              selectedRequest,
                              selectedRequest.status === 'PAYMENT_SENT'
                                ? 'resend_payment'
                                : 'send_payment',
                            )
                          }
                          className="min-h-11 rounded-[var(--silentra-radius-control)] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
                        >
                          {selectedRequest.status === 'PAYMENT_SENT'
                            ? 'Reenviar pagamento'
                            : 'Enviar pagamento'}
                        </button>
                        <button
                          type="button"
                          disabled={
                            paymentAction ||
                            selectedRequest.status !== 'PAYMENT_SENT'
                          }
                          onClick={() =>
                            void runManualRequestAction(
                              selectedRequest,
                              'confirm_payment',
                            )
                          }
                          className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Confirmar pagamento
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={
                            paymentAction ||
                            !['PAID', 'EXPIRED'].includes(
                              selectedRequest.status,
                            )
                          }
                          onClick={() => {
                            if (
                              window.confirm(
                                'Criar um novo pedido de renovação para este plano?',
                              )
                            )
                              void runManualRequestAction(
                                selectedRequest,
                                'create_renewal',
                              );
                          }}
                          className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Criar renovação
                        </button>
                        <button
                          type="button"
                          disabled={
                            paymentAction ||
                            !['PENDING', 'PAYMENT_SENT'].includes(
                              selectedRequest.status,
                            )
                          }
                          onClick={() =>
                            void runManualRequestAction(
                              selectedRequest,
                              'reject',
                            )
                          }
                          className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Rejeitar pedido
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="silentra-empty mt-4 text-sm text-[var(--text-secondary)]">
                      Seleciona um pedido para gerir o pagamento.
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {tab === 'api_health' ? (
              <section className="space-y-5">
                <div className="silentra-panel flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Activity className="size-4 text-[var(--text-primary)]" />
                      <h2 className="text-lg font-semibold">
                        Saúde operacional da API
                      </h2>
                      <span
                        className={`rounded-full border px-2 py-1 text-sm font-semibold  ${observability?.overall === 'healthy' ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : observability?.overall === 'unhealthy' ? 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]' : 'border-[var(--border-subtle)] bg-[#202020] text-[#FCD58A]'}`}
                      >
                        {observability?.overall === 'healthy'
                          ? 'Operacional'
                          : observability?.overall === 'unhealthy'
                            ? 'Indisponível'
                            : 'Atenção'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                      Tráfego, erros, latência, dependências e registos HTTP das
                      últimas 24 horas.
                    </p>
                    {observability ? (
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Atualizado: {formatDate(observability.generatedAt)} ·
                        modo de pagamentos:{' '}
                        {observability.paymentMode === 'STRIPE'
                          ? 'Stripe'
                          : 'Manual'}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadObservability()}
                    disabled={observabilityLoading}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm hover:bg-[#202020] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`size-4 ${observabilityLoading ? 'animate-spin' : ''}`}
                    />
                    Atualizar diagnóstico
                  </button>
                </div>

                {!observability && observabilityLoading ? (
                  <div className="silentra-panel text-center text-sm text-[var(--text-secondary)]">
                    A recolher métricas e a testar os serviços…
                  </div>
                ) : null}
                {observability ? (
                  <>
                    <div className="silentra-stats">
                      <StatCard
                        label="Pedidos HTTP · 24h"
                        value={observability.metrics.requests24h.toLocaleString(
                          'pt-PT',
                        )}
                        meta={`${observability.metrics.logSampleCount.toLocaleString('pt-PT')} registos analisados`}
                      />
                      <StatCard
                        label="Erros de servidor · 24h"
                        value={observability.metrics.errors5xx24h.toLocaleString(
                          'pt-PT',
                        )}
                        meta={`${observability.metrics.clientErrors24h.toLocaleString('pt-PT')} respostas 4xx`}
                        tone={
                          observability.metrics.errors5xx24h > 0
                            ? 'bad'
                            : 'good'
                        }
                      />
                      <StatCard
                        label="Taxa de erro 5xx"
                        value={`${observability.metrics.errorRate.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}%`}
                        meta="sobre pedidos HTTP registados"
                        tone={
                          observability.metrics.errorRate >= 5
                            ? 'bad'
                            : observability.metrics.errorRate > 0
                              ? 'warn'
                              : 'good'
                        }
                      />
                      <StatCard
                        label="Latência p95"
                        value={`${observability.metrics.p95LatencyMs} ms`}
                        meta={`média ${observability.metrics.avgLatencyMs} ms`}
                        tone={
                          observability.metrics.p95LatencyMs >= 1500
                            ? 'warn'
                            : 'good'
                        }
                      />
                    </div>
                    <section className="silentra-panel">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">
                            Verificações de serviços
                          </h3>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Testes reais de ligação à base de dados e aos
                            fornecedores configurados. Não fazem alterações nem
                            cobranças.
                          </p>
                        </div>
                        <span className="text-sm text-[var(--text-secondary)]">
                          {
                            observability.checks.filter((check) => check.ok)
                              .length
                          }
                          /{observability.checks.length} verificações OK
                        </span>
                      </div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {observability.checks.map((check) => (
                          <div
                            key={check.id}
                            className={`rounded-xl border p-3 ${check.ok ? 'border-[#F5F5F5] bg-[#202020]' : check.critical ? 'border-[var(--border-subtle)] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#202020]'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                {check.label}
                              </p>
                              <span
                                className={`shrink-0 text-sm font-semibold  ${check.ok ? 'text-[var(--text-primary)]' : check.critical ? 'text-[#FDA4A4]' : 'text-[#FCD58A]'}`}
                              >
                                {check.status === 'not_configured'
                                  ? 'Não configurado'
                                  : check.ok
                                    ? 'OK'
                                    : 'Falha'}
                              </span>
                            </div>
                            <p className="mt-2 text-sm text-[var(--text-secondary)]">
                              {check.detail ||
                                (check.ok
                                  ? 'Ligação verificada.'
                                  : 'Verificação falhou.')}
                            </p>
                            <p className="mt-2 font-mono text-sm text-[var(--text-secondary)]">
                              {check.durationMs} ms
                            </p>
                          </div>
                        ))}
                      </div>
                      {!observability.telemetryAvailable ? (
                        <p className="silentra-tile mt-4 text-sm text-[#FCD58A]">
                          O armazenamento de logs API não está disponível.
                          Confirma a migração da tabela de telemetria na base de
                          dados.
                        </p>
                      ) : null}
                    </section>
                    <section className="silentra-panel">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">
                            Endpoints com tráfego
                          </h3>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Agrupados pela rota e método, sem guardar query
                            strings, corpos de pedidos ou identificadores dos
                            clientes.
                          </p>
                        </div>
                        <span className="text-sm text-[var(--text-secondary)]">
                          {observability.routes.length} endpoints observados
                        </span>
                      </div>
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead className="text-sm text-[var(--text-secondary)]">
                            <tr>
                              <th className="pb-3 pr-4">Endpoint</th>
                              <th className="pb-3 pr-4">Pedidos</th>
                              <th className="pb-3 pr-4">Erros 5xx</th>
                              <th className="pb-3 pr-4">Taxa de erro</th>
                              <th className="pb-3 pr-4">p95</th>
                              <th className="pb-3">Último pedido</th>
                            </tr>
                          </thead>
                          <tbody>
                            {observability.routes.map((route) => (
                              <tr
                                key={`${route.method}-${route.route}`}
                                className="border-t border-[var(--border-subtle)]"
                              >
                                <td className="py-3 pr-4">
                                  <span className="mr-2 font-mono text-sm text-[var(--text-secondary)]">
                                    {route.method}
                                  </span>
                                  <code className="text-[var(--text-primary)]">
                                    {route.route}
                                  </code>
                                </td>
                                <td className="py-3 pr-4 tabular-nums">
                                  {route.requests}
                                </td>
                                <td
                                  className={`py-3 pr-4 tabular-nums ${route.errors ? 'text-[#FDA4A4]' : 'text-[var(--text-secondary)]'}`}
                                >
                                  {route.errors}
                                </td>
                                <td
                                  className={`py-3 pr-4 tabular-nums ${route.errorRate > 0 ? 'text-[#FCD58A]' : 'text-[var(--text-primary)]'}`}
                                >
                                  {route.errorRate.toLocaleString('pt-PT', {
                                    maximumFractionDigits: 1,
                                  })}
                                  %
                                </td>
                                <td className="py-3 pr-4 font-mono text-[var(--text-secondary)]">
                                  {route.p95LatencyMs} ms
                                </td>
                                <td className="py-3 text-[var(--text-secondary)]">
                                  {formatDate(route.lastSeenAt)}
                                </td>
                              </tr>
                            ))}
                            {observability.routes.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="py-8 text-center text-[var(--text-secondary)]"
                                >
                                  Ainda não existem pedidos registados no
                                  período.
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      </div>
                    </section>
                    <section className="silentra-panel">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <h3 className="font-semibold">
                            Logs de pedidos HTTP
                          </h3>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Até 2.000 registos recentes, com data, endpoint,
                            estado, duração, request ID e código de erro seguro.
                          </p>
                        </div>
                        <span className="text-sm text-[var(--text-secondary)]">
                          {visibleApiLogs.length} apresentados ·{' '}
                          {observability.logs.length} carregados
                        </span>
                      </div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
                        <input
                          value={logSearch}
                          onChange={(event) => setLogSearch(event.target.value)}
                          placeholder="Pesquisar endpoint, request ID, estado ou código de erro"
                          className="h-10 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm outline-none focus:border-[var(--border-subtle)]"
                        />
                        <select
                          value={logLevelFilter}
                          onChange={(event) =>
                            setLogLevelFilter(
                              event.target.value as
                                'ALL' | 'info' | 'warn' | 'error',
                            )
                          }
                          className="h-10 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none"
                        >
                          <option value="ALL">Todos os níveis</option>
                          <option value="error">Erro</option>
                          <option value="warn">Aviso</option>
                          <option value="info">Informação</option>
                        </select>
                      </div>
                      <div className="mt-4 max-h-[620px] space-y-2 overflow-auto pr-1">
                        {visibleApiLogs.map((log) => (
                          <div key={log.id} className="silentra-tile">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`rounded px-1.5 py-1 font-mono text-sm ${log.statusCode >= 500 ? 'bg-[#202020] text-[#FDA4A4]' : log.statusCode >= 400 ? 'bg-[#202020] text-[#FCD58A]' : 'bg-[#202020] text-[var(--text-primary)]'}`}
                                  >
                                    {log.statusCode}
                                  </span>
                                  <span className="font-mono text-sm text-[var(--text-secondary)]">
                                    {log.method}
                                  </span>
                                  <code className="break-all text-sm text-[var(--text-primary)]">
                                    {log.route}
                                  </code>
                                </div>
                                <p className="mt-2 break-all font-mono text-sm text-[var(--text-secondary)]">
                                  ID: {log.requestId}
                                  {log.errorCode
                                    ? ` · Código: ${log.errorCode}`
                                    : ''}
                                  {log.region ? ` · Região: ${log.region}` : ''}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-mono text-sm text-[var(--text-primary)]">
                                  {log.durationMs} ms
                                </p>
                                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                  {formatDate(log.createdAt)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                        {visibleApiLogs.length === 0 ? (
                          <p className="silentra-empty text-sm text-[var(--text-secondary)]">
                            Não foram encontrados logs com estes filtros.
                          </p>
                        ) : null}
                      </div>
                    </section>
                  </>
                ) : null}
              </section>
            ) : null}

            {tab === 'diagnostics' ? (
              <section className="grid gap-5 lg:grid-cols-2">
                <div className="silentra-panel">
                  <div className="flex items-center gap-2">
                    <Activity className="size-4 text-[var(--text-primary)]" />
                    <h2 className="font-semibold">Verificações rápidas</h2>
                  </div>
                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => void runHealth()}
                      className="flex min-h-11 w-full items-center justify-between rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-4 text-sm hover:bg-[#202020]"
                    >
                      <span>GET /api/health</span>
                      <span>
                        {health
                          ? `${health.status} · ${health.latencyMs}ms`
                          : 'Executar'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void load(query)}
                      className="flex min-h-11 w-full items-center justify-between rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-4 text-sm hover:bg-[#202020]"
                    >
                      <span>Resumo administrativo</span>
                      <span>{loading ? 'A executar…' : 'Executar'}</span>
                    </button>
                  </div>
                </div>
                <div className="silentra-panel">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-[#FCD58A]" />
                    <h2 className="font-semibold">Segurança</h2>
                  </div>
                  <p className="mt-2 text-sm leading-5 text-[var(--text-secondary)]">
                    Este painel não aparece na navbar, não é indexável e todas
                    as rotas internas repetem a validação do administrador no
                    servidor.
                  </p>
                  <div className="mt-4 space-y-2 text-sm text-[var(--text-secondary)]">
                    <p>
                      <span className="text-[var(--text-primary)]">
                        Autenticação:
                      </span>{' '}
                      sessão Supabase obrigatória
                    </p>
                    <p>
                      <span className="text-[var(--text-primary)]">
                        Lista de permissões:
                      </span>{' '}
                      SILENTRA_PLATFORM_ADMIN_USER_ID / EMAIL
                    </p>
                    <p>
                      <span className="text-[var(--text-primary)]">
                        Segredos:
                      </span>{' '}
                      nunca expostos ao browser
                    </p>
                    <p>
                      <span className="text-[var(--text-primary)]">
                        Alterações:
                      </span>{' '}
                      apenas via API interna autenticada
                    </p>
                  </div>
                </div>
              </section>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
