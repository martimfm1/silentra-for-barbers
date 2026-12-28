'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import SupportInbox from './support-inbox';
import CommunicationsConsole from './communications-console';
import ChangelogConsole from './changelog-console';

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  ChevronRight,
  MailCheck,
  Clock3,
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
  UserRoundCog,
  Wrench,
  XCircle,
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
  { id: 'promotions', label: 'Promoções', icon: Gift },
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
  { label: 'Financeiro', items: ['payments', 'promotions', 'payment_requests'] },
  {
    label: 'Acompanhamento',
    items: ['support', 'communications', 'changelog'],
  },
  { label: 'Sistema', items: ['api_health', 'diagnostics'] },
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
  promotions: 'Ativa, pausa e acompanha os códigos promocionais disponíveis para novos clientes.',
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
  const Icon =
    tone === 'good'
      ? CheckCircle2
      : tone === 'warn'
        ? AlertTriangle
        : tone === 'bad'
          ? XCircle
          : Activity;
  return (
    <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {value}
          </p>
          {meta ? <p className="mt-1 text-xs text-zinc-400">{meta}</p> : null}
        </div>
        <Icon
          className={`size-4 ${tone === 'good' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : tone === 'bad' ? 'text-red-400' : 'text-zinc-400'}`}
        />
      </div>
    </div>
  );
}

export default function PlatformAdminConsole() {
  const [tab, setTab] = useState<Tab>('overview');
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
  const [newYearCampaignEnabled, setNewYearCampaignEnabled] = useState(false);
  const [newYearCampaignLoading, setNewYearCampaignLoading] = useState(false);
  const [changingNewYearCampaign, setChangingNewYearCampaign] = useState(false);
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

  const loadNewYearCampaign = useCallback(async () => {
    setNewYearCampaignLoading(true);
    try {
      const response = await fetch('/api/silentra-admin/new-year-2027-campaign', {
        cache: 'no-store',
      });
      const payload = (await response.json()) as {
        campaign?: { enabled?: boolean };
        error?: string;
      };
      if (!response.ok || typeof payload.campaign?.enabled !== 'boolean') {
        throw new Error(payload.error || 'Não foi possível carregar a campanha.');
      }
      setNewYearCampaignEnabled(payload.campaign.enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar a campanha.');
    } finally {
      setNewYearCampaignLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'promotions') void loadNewYearCampaign();
  }, [tab, loadNewYearCampaign]);

  const changeNewYearCampaign = async (enabled: boolean) => {
    if (changingNewYearCampaign || enabled === newYearCampaignEnabled) return;
    const confirmed = window.confirm(
      enabled
        ? 'Ativar a campanha Ano Novo 2027? O código NEW2027 poderá ser utilizado por novas contas elegíveis entre 1 e 15 de janeiro de 2027. Os pagamentos continuam manuais.'
        : 'Desativar a campanha Ano Novo 2027? O código NEW2027 deixa imediatamente de ser aceite. Os clientes que já aderiram mantêm os ciclos promocionais atribuídos.',
    );
    if (!confirmed) return;

    try {
      setChangingNewYearCampaign(true);
      setError(null);
      const response = await fetch('/api/silentra-admin/new-year-2027-campaign', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const payload = (await response.json()) as {
        campaign?: { enabled?: boolean };
        error?: string;
      };
      if (!response.ok || payload.campaign?.enabled !== enabled) {
        throw new Error(payload.error || 'Não foi possível alterar a campanha.');
      }
      setNewYearCampaignEnabled(enabled);
      setMessage(
        enabled
          ? 'Campanha Ano Novo 2027 ativada. O código NEW2027 fica sujeito à janela de adesão e à elegibilidade.'
          : 'Campanha Ano Novo 2027 desativada. As adesões com NEW2027 foram bloqueadas.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar a campanha.');
    } finally {
      setChangingNewYearCampaign(false);
    }
  };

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
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <div className="mx-auto w-full max-w-[1680px] px-3 pb-10 pt-4 sm:px-5 lg:px-7 lg:pt-6">
        <div className="grid min-w-0 gap-4 lg:grid-cols-[248px_minmax(0,1fr)] xl:gap-6">
          <aside className="h-fit min-w-0 rounded-3xl border border-white/[0.08] bg-[#101013] p-3 shadow-xl lg:sticky lg:top-5">
            <div className="px-3 py-3">
              <div className="flex items-center gap-2">
                <div className="flex size-9 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08]">
                  <ShieldCheck className="size-4 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-tight text-white">
                    Silentra
                  </p>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                    Centro de controlo
                  </p>
                </div>
                <span className="ml-auto rounded-full border border-white/10 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Administração
                </span>
              </div>
            </div>

            <Link
              href="/silentra-admin"
              className="mx-2 flex min-h-9 items-center gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] px-3 text-[10px] font-semibold text-emerald-200/90 transition-colors hover:bg-emerald-400/[0.09]"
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
                  <p className="mb-1 px-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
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
                          className={`flex min-h-10 min-w-0 w-full items-center gap-2 rounded-xl border px-2.5 text-left text-[11px] font-medium transition sm:px-3 sm:text-xs ${selected ? 'border-emerald-400/20 bg-emerald-400/[0.09] text-emerald-100 shadow-sm' : 'border-transparent text-zinc-400 hover:border-white/[0.06] hover:bg-[#191919] hover:text-zinc-200'}`}
                        >
                          <Icon
                            className={`size-4 shrink-0 ${selected ? 'text-emerald-300' : 'text-zinc-400'}`}
                          />
                          <span className="min-w-0 whitespace-normal break-words leading-4">
                            {item.label}
                          </span>
                          {selected ? (
                            <span className="ml-auto hidden size-1.5 rounded-full bg-emerald-300 lg:block" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <Link
                href="/silentra-admin/manutencao"
                className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl border border-amber-300/10 bg-amber-300/[0.035] px-2.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-300/[0.08] sm:text-xs"
              >
                <Wrench className="size-4 shrink-0" /> Aviso de manutenção
                <ArrowUpRight className="ml-auto size-3 opacity-60" />
              </Link>
            </nav>

            <div className="mt-4 border-t border-white/[0.07] pt-3">
              <p className="mb-1 hidden px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-zinc-400 lg:block">
                Ferramentas
              </p>
              <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-2 lg:flex lg:flex-col">
                <Link
                  href="/silentra-admin/reports"
                  className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-zinc-400 transition hover:bg-[#202020] hover:text-zinc-100"
                >
                  <BarChart3 className="size-4 text-zinc-400" /> Relatórios
                  <ArrowUpRight className="ml-auto hidden size-3 text-zinc-400 lg:block" />
                </Link>
                <Link
                  href="/silentra-admin/websites"
                  className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-zinc-400 transition hover:bg-[#202020] hover:text-zinc-100"
                >
                  <Globe2 className="size-4 text-zinc-400" /> Sites Enterprise
                  <ArrowUpRight className="ml-auto hidden size-3 text-zinc-400 lg:block" />
                </Link>
                <Link
                  href="/silentra-admin/loyalty"
                  className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-zinc-400 transition hover:bg-[#202020] hover:text-zinc-100"
                >
                  <Gift className="size-4 text-zinc-400" /> Programa de pontos
                  <ArrowUpRight className="ml-auto hidden size-3 text-zinc-400 lg:block" />
                </Link>
              </div>
            </div>

            <div className="mt-4 hidden rounded-2xl border border-white/[0.06] bg-[#101010] p-3 lg:block">
              <div className="flex items-center gap-2 text-[10px] font-medium text-zinc-400">
                <ShieldCheck className="size-3.5 text-emerald-300" /> Acesso
                restrito
              </div>
              <p className="mt-1.5 text-[10px] leading-4 text-zinc-400">
                Ferramentas internas da plataforma. As ações são validadas no
                servidor.
              </p>
            </div>
          </aside>

          <section className="min-w-0">
            <header className="mb-4 flex flex-col gap-4 rounded-3xl border border-white/[0.08] bg-[#101013] p-4 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  <span>Administração da plataforma</span>
                  <span className="rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-2 py-1 text-[9px] text-emerald-200">
                    Privado
                  </span>
                </div>
                <h1 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {activeTab.label}
                </h1>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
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
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-xs font-semibold text-zinc-200 transition hover:bg-[#292929]"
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
                className="mb-4 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-200"
              >
                {message}
              </div>
            ) : null}
            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-400/20 bg-red-400/[0.06] px-4 py-3 text-sm text-red-200"
              >
                {error}
              </div>
            ) : null}

            {tab === 'support' ? <SupportInbox /> : null}
            {tab === 'communications' ? <CommunicationsConsole /> : null}
            {tab === 'changelog' ? <ChangelogConsole /> : null}

            {tab === 'overview' && data ? (
              <section className="min-w-0 space-y-5">
                <div className="rounded-2xl border border-white/[0.07] bg-[#191919] p-4 sm:p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                    Resumo executivo
                  </p>
                  <h2 className="mt-1 text-base font-semibold tracking-tight text-white sm:text-lg">
                    A tua plataforma, num só lugar
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                    Acompanha a utilização, o desempenho comercial e os pontos
                    que precisam da tua atenção.
                  </p>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Utilização da plataforma
                    </h2>
                    <span className="text-[10px] text-zinc-400">
                      Totais atuais
                    </span>
                  </div>
                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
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
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Distribuição de planos
                    </h2>
                    <span className="text-[10px] text-zinc-400">
                      Plano efetivo
                    </span>
                  </div>
                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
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
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Desempenho financeiro
                    </h2>
                    <span className="text-[10px] text-zinc-400">
                      Últimos 30 dias
                    </span>
                  </div>
                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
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
                  <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="size-4 text-emerald-300" />
                      <h2 className="font-semibold">Operação e crescimento</h2>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                        <p className="text-[10px] uppercase text-zinc-400">
                          Novas barbearias
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.newShops7d}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          últimos 7 dias
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                        <p className="text-[10px] uppercase text-zinc-400">
                          Novos utilizadores
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.newUsers7d}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          últimos 7 dias
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                        <p className="text-[10px] uppercase text-zinc-400">
                          Marcações próximas
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.appointmentsNext7d}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          próximos 7 dias
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                        <p className="text-[10px] uppercase text-zinc-400">
                          Cancelamentos
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {data.operations.canceledSubscriptions30d}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          últimos 30 dias
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="size-4 text-amber-300" />
                      <h2 className="font-semibold">Atenção</h2>
                    </div>
                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setManualRequestFilter('PAYMENT_SENT');
                          setTab('payment_requests');
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-white/8 bg-[#101010] p-3 text-left hover:border-white/15"
                      >
                        <span className="flex items-center gap-2 text-xs text-zinc-300">
                          <WalletCards className="size-4 text-amber-300" />
                          Pagamentos aguardam confirmação
                        </span>
                        <span className="font-semibold text-amber-200">
                          {data.operations.paymentSentRequests}
                        </span>
                      </button>
                      <div className="flex items-center justify-between rounded-xl border border-white/8 bg-[#101010] p-3">
                        <span className="flex items-center gap-2 text-xs text-zinc-300">
                          <TimerReset className="size-4 text-amber-300" />
                          Manuais a expirar em 7d
                        </span>
                        <span className="font-semibold">
                          {data.operations.manualExpiring7d}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/8 bg-[#101010] p-3">
                        <span className="flex items-center gap-2 text-xs text-zinc-300">
                          <MailWarning className="size-4 text-red-300" />
                          Pedidos com erro de email
                        </span>
                        <span className="font-semibold text-red-200">
                          {data.operations.emailFailures}
                        </span>
                      </div>
                    </div>
                  </section>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">Atividade recente</h2>
                        <p className="mt-1 text-xs text-zinc-400">
                          Últimas ações registadas na plataforma.
                        </p>
                      </div>
                      <ServerCog className="size-4 text-zinc-400" />
                    </div>
                    <div className="mt-4 space-y-1">
                      {data.activity.map((event) => (
                        <div
                          key={`${event.createdAt}-${event.action}`}
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-[#191919]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-zinc-200">
                              {event.label}
                            </p>
                            <p className="truncate text-[10px] text-zinc-400">
                              {event.entityLabel}
                              {event.detail ? ` · ${event.detail}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] text-zinc-400">
                            {formatDate(event.createdAt)}
                          </span>
                        </div>
                      ))}
                      {data.activity.length === 0 ? (
                        <p className="py-6 text-center text-xs text-zinc-400">
                          Ainda não existem eventos.
                        </p>
                      ) : null}
                    </div>
                  </section>

                  <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-emerald-300" />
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
                          className="flex items-center justify-between rounded-xl border border-white/8 bg-[#101010] p-3"
                        >
                          <span className="text-xs text-zinc-400">{label}</span>
                          <span
                            className={`rounded-full px-2 py-1 text-[10px] font-semibold ${ok ? 'bg-emerald-400/10 text-emerald-200' : 'bg-red-400/10 text-red-200'}`}
                          >
                            {ok ? 'OK' : 'Atenção'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">Barbearias recentes</h2>
                        <p className="mt-1 text-xs text-zinc-400">
                          Pesquisa por nome, endereço público ou ID.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('shops')}
                        className="text-xs text-zinc-400 hover:text-white"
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
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#101010] px-3 py-3 text-left hover:border-white/15"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-200">
                              {shop.name}
                            </p>
                            <p className="mt-1 truncate text-[11px] text-zinc-400">
                              {shop.slug || shop.id}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${shop.plan === 'enterprise' ? 'bg-violet-400/10 text-violet-200' : shop.plan === 'pro' ? 'bg-emerald-400/10 text-emerald-200' : 'bg-[#202020] text-zinc-400'}`}
                          >
                            {shop.plan}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Database className="size-4 text-emerald-300" />
                      <h2 className="font-semibold">Estado do sistema</h2>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      Health endpoint público de baixo risco.
                    </p>
                    <button
                      type="button"
                      onClick={() => void runHealth()}
                      className="mt-4 min-h-10 w-full rounded-xl border border-white/10 bg-[#202020] text-sm hover:bg-[#292929]"
                    >
                      Testar /api/health
                    </button>
                    {health ? (
                      <div className="mt-3 rounded-xl border border-white/8 bg-[#101010] p-3 text-sm">
                        <div className="flex items-center justify-between">
                          <span
                            className={
                              health.ok ? 'text-emerald-300' : 'text-red-300'
                            }
                          >
                            {health.ok ? 'Operacional' : 'Erro'}
                          </span>
                          <span className="font-mono text-xs text-zinc-400">
                            {health.status} · {health.latencyMs}ms
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
                <p className="text-right text-[11px] text-zinc-400">
                  Atualizado {formatDate(data.generatedAt)}
                </p>
              </section>
            ) : null}

            {tab === 'shops' ? (
              <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Barbearias</h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      Pesquisa operacional por tenant.
                    </p>
                  </div>
                  <div className="flex w-full gap-2 sm:max-w-xl">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void load(query);
                        }}
                        placeholder="Nome, endereço público ou ID…"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] pl-9 pr-3 text-sm outline-none focus:border-emerald-400/30"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void load(query)}
                      className="min-h-11 shrink-0 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950"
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
                      className="flex w-full items-center justify-between gap-4 rounded-xl border border-white/8 bg-[#101010] px-4 py-3 text-left hover:border-white/15"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{shop.name}</p>
                        <p className="mt-1 truncate text-xs text-zinc-400">
                          {shop.slug || shop.id}
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Criada {formatDate(shop.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-[#202020] px-2 py-1 text-[10px] uppercase text-zinc-400">
                          {shop.plan}
                        </span>
                        <ChevronRight className="size-4 text-zinc-400" />
                      </div>
                    </button>
                  ))}
                  {!loading && searchResults.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-400">
                      Nenhuma barbearia encontrada.
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {tab === 'plans' ? (
              <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-emerald-300" />
                    <h2 className="font-semibold">Atribuição de plano</h2>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-zinc-400">
                    Concede acesso efetivo à barbearia sem alterar a subscrição
                    Stripe. Pode ter expiração automática.
                  </p>
                  <div className="mt-5 grid gap-2 sm:grid-cols-3">
                    {(['free', 'pro', 'enterprise'] as Plan[]).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPlan(item)}
                        className={`rounded-xl border px-4 py-4 text-left ${plan === item ? 'border-emerald-400/30 bg-emerald-400/[0.08]' : 'border-white/10 bg-[#101010]'}`}
                      >
                        <div className="text-sm font-semibold uppercase">
                          {item}
                        </div>
                        <div className="mt-1 text-xs text-zinc-400">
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
                      <span className="text-xs font-medium text-zinc-400">
                        Motivo
                      </span>
                      <input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        placeholder="Beta, compensação, suporte…"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm outline-none focus:border-emerald-400/30"
                      />
                    </label>
                    <label className="space-y-2">
                      <span className="text-xs font-medium text-zinc-400">
                        Expira em
                      </span>
                      <input
                        type="datetime-local"
                        value={expiresAt}
                        onChange={(e) => setExpiresAt(e.target.value)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm outline-none focus:border-emerald-400/30"
                      />
                    </label>
                  </div>
                  <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      disabled={!selectedShop || saving}
                      onClick={() => void assignPlan()}
                      className="min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {saving ? 'A guardar…' : 'Atribuir plano'}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedShop || saving}
                      onClick={() => void clearPlan()}
                      className="min-h-11 rounded-xl border border-red-400/15 bg-red-400/[0.05] px-4 text-sm font-semibold text-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remover atribuição
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <h2 className="font-semibold">Barbearia selecionada</h2>
                  {selectedShop ? (
                    <>
                      <div className="mt-4 rounded-xl border border-white/8 bg-[#101010] p-4">
                        <p className="font-medium">{selectedShop.name}</p>
                        <p className="mt-1 break-all text-xs text-zinc-400">
                          {selectedShop.id}
                        </p>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <div className="rounded-lg bg-[#191919] p-3">
                            <p className="text-[10px] uppercase text-zinc-400">
                              Plano efetivo
                            </p>
                            <p className="mt-1 text-sm font-semibold uppercase">
                              {selectedShop.plan}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#191919] p-3">
                            <p className="text-[10px] uppercase text-zinc-400">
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
                          className="mt-3 inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          <Copy className="size-3.5" />
                          Copiar ID
                        </button>
                      </div>
                      <p className="mt-4 text-[11px] leading-5 text-zinc-400">
                        A atribuição administrativa tem precedência enquanto
                        estiver válida. Quando expirar ou for removida, a
                        resolução volta para a subscrição normal.
                      </p>
                    </>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-400">
                      Seleciona uma barbearia em Overview ou Barbearias.
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {tab === 'payments' ? (
              <section className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <CreditCard className="size-4 text-emerald-300" />
                        <h2 className="text-lg font-semibold">
                          Método de pagamento
                        </h2>
                      </div>
                      <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                        Controla qual método é usado por novas subscrições.
                        Mudar esta opção não migra nem cancela subscrições
                        existentes.
                      </p>
                    </div>
                    <span className="rounded-full border border-white/10 bg-[#101010] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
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
                            ? 'border-emerald-400/30 bg-emerald-400/[0.07]'
                            : 'border-white/10 bg-[#101010] hover:border-white/20'
                        } disabled:cursor-wait disabled:opacity-60`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex size-9 items-center justify-center rounded-xl border ${
                                paymentMode === item.mode
                                  ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
                                  : 'border-white/10 bg-[#191919] text-zinc-400'
                              }`}
                            >
                              <CreditCard className="size-4" />
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-zinc-100">
                                {item.title}
                              </p>
                              <p className="mt-1 text-xs text-zinc-400">
                                {paymentMode === item.mode
                                  ? 'Método atual'
                                  : 'Selecionar método'}
                              </p>
                            </div>
                          </div>
                          {paymentMode === item.mode ? (
                            <CheckCircle2 className="size-4 text-emerald-300" />
                          ) : null}
                        </div>
                        <p className="mt-4 text-xs leading-5 text-zinc-400">
                          {item.description}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 rounded-xl border border-amber-400/10 bg-amber-400/[0.025] p-4 text-xs leading-5 text-amber-100/70">
                    O método é aplicado apenas a novas subscrições. Uma
                    subscrição manual continua manual e uma subscrição Stripe
                    continua Stripe, mesmo depois de esta opção mudar.
                  </div>
                </div>
              </section>
            ) : null}

            {tab === 'promotions' ? (
              <section className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <Gift className="size-4 text-emerald-300" />
                        <h2 className="text-lg font-semibold">Campanha Ano Novo 2027</h2>
                      </div>
                      <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                        Controla a aceitação do código promocional. A ativação não ignora as datas da campanha nem as regras de elegibilidade.
                      </p>
                    </div>
                    <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${newYearCampaignEnabled ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-[#101010] text-zinc-400'}`}>
                      <span className={`size-1.5 rounded-full ${newYearCampaignEnabled ? 'bg-emerald-300' : 'bg-zinc-500'}`} />
                      {newYearCampaignLoading ? 'A carregar' : newYearCampaignEnabled ? 'Ativa' : 'Desativada'}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-white/8 bg-[#101010] p-4">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Código obrigatório</p>
                      <p className="mt-2 font-mono text-lg font-semibold tracking-wider text-emerald-200">NEW2027</p>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#101010] p-4">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Preço promocional</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-100">4,50 €/mês</p>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#101010] p-4">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Duração</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-100">3 pagamentos</p>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-[#101010] p-4">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Preço seguinte</p>
                      <p className="mt-2 text-lg font-semibold text-zinc-100">9,90 €/mês</p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-white/8 bg-[#101010] p-4">
                    <p className="text-xs font-semibold text-zinc-200">Regras de utilização</p>
                    <ul className="mt-2 space-y-1.5 text-xs leading-5 text-zinc-400">
                      <li>• Exclusivo para novas contas sem histórico de subscrição paga, pedidos pagos, trial ou conta de faturação anterior.</li>
                      <li>• Apenas no plano Pro mensal, entre 1 e 15 de janeiro de 2027 (Europe/Lisbon).</li>
                      <li>• O código é obrigatório na primeira adesão. Os dois pagamentos promocionais seguintes são associados à subscrição após confirmação manual.</li>
                      <li>• A desativação bloqueia novas adesões, mas não retira os ciclos já atribuídos a clientes elegíveis.</li>
                      <li>• Não altera subscrições existentes nem ativa pagamentos Stripe.</li>
                    </ul>
                  </div>

                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-xl text-xs leading-5 text-zinc-400">
                      {newYearCampaignEnabled
                        ? 'A campanha está autorizada na plataforma. O código só é aceite durante a janela definida e após validação de elegibilidade.'
                        : 'A campanha está bloqueada. Ativa-a aqui quando quiseres permitir a utilização de NEW2027.'}
                    </p>
                    <button
                      type="button"
                      disabled={newYearCampaignLoading || changingNewYearCampaign}
                      onClick={() => void changeNewYearCampaign(!newYearCampaignEnabled)}
                      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-50 ${newYearCampaignEnabled ? 'border border-red-400/20 bg-red-400/10 text-red-200 hover:bg-red-400/15' : 'bg-emerald-300 text-zinc-950 hover:bg-emerald-200'}`}
                    >
                      {changingNewYearCampaign ? 'A guardar…' : newYearCampaignEnabled ? 'Desativar campanha' : 'Ativar campanha'}
                    </button>
                  </div>
                </div>
              </section>
            ) : null}

            {tab === 'payment_requests' ? (
              <section className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <MailCheck className="size-4 text-emerald-300" />
                        <h2 className="text-lg font-semibold">
                          Pedidos de pagamento abertos
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">
                        Define o link de pagamento e envia-o diretamente para o
                        email do responsável pela barbearia.
                      </p>
                    </div>
                    <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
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
                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">Fila de pedidos</h3>
                        <p className="mt-1 text-xs text-zinc-400">
                          Apenas pedidos que ainda precisam de tratamento.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRequestsRefreshKey((value) => value + 1)
                        }
                        className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#191919] px-3 text-xs text-zinc-300 hover:bg-[#202020]"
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
                                ? 'border-emerald-400/30 bg-emerald-400/[0.06]'
                                : 'border-white/8 bg-[#101010] hover:border-white/15'
                            }`}
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-zinc-100">
                                  {request.customer?.name_complete ||
                                    request.customer?.email ||
                                    'Cliente'}
                                </p>
                                <p className="mt-1 truncate text-xs text-zinc-400">
                                  {request.barbershop?.name ||
                                    request.barbershop_id}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="text-sm font-semibold text-zinc-200">
                                  {formatMoney(request.price, request.currency)}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                    request.status === 'PAYMENT_SENT'
                                      ? 'bg-blue-400/10 text-blue-200'
                                      : 'bg-amber-400/10 text-amber-200'
                                  }`}
                                >
                                  {request.status === 'PAYMENT_SENT'
                                    ? 'LINK ENVIADO'
                                    : 'AGUARDA LINK'}
                                </span>
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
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
                              {request.campaign_id === 'new-year-2027-pro' && request.campaign_cycle ? (
                                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-2 py-0.5 font-semibold text-emerald-200">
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
                        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
                          <CheckCircle2 className="mx-auto size-8 text-emerald-300/60" />
                          <p className="mt-3 text-sm font-medium text-zinc-300">
                            Não existem pedidos de pagamento abertos.
                          </p>
                          <p className="mt-1 text-xs text-zinc-400">
                            Quando um cliente pedir uma subscrição manual, o
                            pedido aparece aqui.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">Enviar pagamento</h3>
                        <p className="mt-1 text-xs text-zinc-400">
                          O email é enviado para o responsável associado ao
                          pedido.
                        </p>
                      </div>
                      {selectedRequest ? (
                        <span className="rounded-full border border-white/10 bg-[#191919] px-2 py-1 text-[10px] font-medium text-zinc-400">
                          {selectedRequest.status}
                        </span>
                      ) : null}
                    </div>

                    {selectedRequest ? (
                      <div className="mt-5 space-y-4">
                        <div className="rounded-2xl border border-white/8 bg-[#101010] p-4">
                          <p className="text-sm font-semibold text-zinc-100">
                            {selectedRequest.barbershop?.name ||
                              'Barbearia sem nome'}
                          </p>
                          <p className="mt-1 text-xs text-zinc-400">
                            {selectedRequest.customer?.name_complete ||
                              'Responsável'}
                          </p>
                          <p className="mt-1 break-all text-xs text-zinc-400">
                            {selectedRequest.customer?.email || 'Sem email'}
                          </p>
                        </div>

                        <div className="rounded-xl border border-emerald-400/10 bg-emerald-400/[0.025] p-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold text-zinc-200">
                                Dados enviados no checkout
                              </p>
                              <p className="mt-1 text-[11px] text-zinc-400">
                                Snapshot preenchido pelo cliente no momento do
                                pedido.
                              </p>
                            </div>
                            {selectedRequest.submitted_at ? (
                              <span className="text-[10px] text-zinc-400">
                                {formatDate(selectedRequest.submitted_at)}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            <div>
                              <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                                Faturação
                              </p>
                              <p className="mt-1 text-xs text-zinc-300">
                                {selectedRequest.billing_name || '—'}
                              </p>
                              <p className="mt-0.5 break-all text-xs text-zinc-400">
                                {selectedRequest.billing_email || '—'}
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-400">
                                {selectedRequest.tax_id || 'Sem NIF/VAT'}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                                Contacto
                              </p>
                              <p className="mt-1 text-xs text-zinc-300">
                                {selectedRequest.phone || '—'}
                              </p>
                              <p className="mt-0.5 break-all text-xs text-zinc-400">
                                {selectedRequest.website || 'Sem website'}
                              </p>
                            </div>
                            <div className="sm:col-span-2">
                              <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                                Morada
                              </p>
                              <p className="mt-1 text-xs text-zinc-300">
                                {[
                                  selectedRequest.address_line1,
                                  selectedRequest.address_line2,
                                ]
                                  .filter(Boolean)
                                  .join(', ') || '—'}
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-400">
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
                              <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                                Operação
                              </p>
                              <p className="mt-1 text-xs text-zinc-300">
                                {selectedRequest.business_type || '—'} ·{' '}
                                {selectedRequest.location_count ?? '—'}{' '}
                                localizações
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-400">
                                {selectedRequest.team_size ?? '—'} elementos na
                                equipa
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">
                                Mensagem
                              </p>
                              <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-zinc-400">
                                {selectedRequest.customer_message ||
                                  'Sem mensagem adicional.'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {selectedRequest.campaign_id === 'new-year-2027-pro' && selectedRequest.campaign_cycle ? (
                          <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4">
                            <p className="text-xs font-semibold text-emerald-200">Campanha Ano Novo 2027</p>
                            <p className="mt-1 text-xs leading-5 text-zinc-300">
                              Ciclo promocional {selectedRequest.campaign_cycle} de 3 · preço normal após a campanha: 9,90 €/mês.
                            </p>
                          </div>
                        ) : null}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                            <p className="text-[10px] uppercase tracking-wide text-zinc-400">
                              Plano
                            </p>
                            <p className="mt-1 text-sm font-semibold uppercase text-zinc-200">
                              {selectedRequest.plan}
                            </p>
                          </div>
                          <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                            <p className="text-[10px] uppercase tracking-wide text-zinc-400">
                              Valor
                            </p>
                            <p className="mt-1 text-sm font-semibold text-zinc-200">
                              {formatMoney(
                                selectedRequest.price,
                                selectedRequest.currency,
                              )}
                            </p>
                          </div>
                        </div>

                        <label className="block space-y-2">
                          <span className="text-xs font-medium text-zinc-300">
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
                            className="h-12 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-400 focus:border-emerald-400/40 focus:ring-2 focus:ring-emerald-400/10 disabled:opacity-50"
                          />
                          <p className="text-[11px] leading-5 text-zinc-400">
                            O servidor valida o URL antes de o guardar e enviar.
                            O cliente nunca pode escolher o preço deste pedido.
                          </p>
                        </label>

                        <label className="block space-y-2">
                          <span className="text-xs font-medium text-zinc-300">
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
                            className="w-full resize-none rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-400 focus:border-red-400/30 disabled:opacity-50"
                          />
                        </label>

                        {selectedRequest.last_email_error ? (
                          <div className="rounded-xl border border-red-400/15 bg-red-400/[0.05] p-3 text-xs leading-5 text-red-200">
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
                          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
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
                            className="block truncate text-xs text-zinc-400 hover:text-zinc-300"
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
                            className="min-h-11 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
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
                            className="min-h-11 rounded-xl border border-red-400/15 bg-red-400/[0.05] px-4 text-sm font-semibold text-red-200 transition hover:bg-red-400/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Rejeitar pedido
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 rounded-2xl border border-dashed border-white/10 p-12 text-center">
                        <MailCheck className="mx-auto size-8 text-zinc-400" />
                        <p className="mt-3 text-sm font-medium text-zinc-400">
                          Seleciona um pedido na fila.
                        </p>
                        <p className="mt-1 text-xs text-zinc-400">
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
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08]">
                      <TimerReset className="size-5 text-emerald-300" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-white">
                        Renovação antecipada
                      </h2>
                      <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-400">
                        Cria pedidos de renovação para planos manuais antes da
                        data de fim. O pagamento é tratado em Pedidos de
                        pagamento e o novo período começa no fim do período já
                        pago — nunca perdes dias.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-white">
                        Subscrições elegíveis
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Apenas subscrições manuais ativas com uma data de fim
                        futura.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadRenewals()}
                      disabled={renewalsLoading}
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#191919] px-3 text-xs text-zinc-300 hover:bg-[#202020] disabled:opacity-50"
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
                        className="flex flex-col gap-4 rounded-2xl border border-white/8 bg-[#101010] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-100">
                            {subscription.barbershopName}
                          </p>
                          <p className="mt-1 truncate text-xs text-zinc-400">
                            {subscription.customerName} ·{' '}
                            {subscription.customerEmail}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-2 py-1 font-semibold uppercase text-emerald-200">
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
                            <span className="rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-3 py-1.5 text-[11px] font-semibold text-amber-200">
                              Pedido pendente
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void createEarlyRenewal(subscription)
                              }
                              disabled={creatingRenewalFor !== null}
                              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-50"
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
                      <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center">
                        <CheckCircle2 className="mx-auto size-8 text-emerald-300/60" />
                        <p className="mt-3 text-sm font-medium text-zinc-300">
                          Não existem subscrições elegíveis.
                        </p>
                        <p className="mt-1 text-xs text-zinc-400">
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
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">
                        Pedidos de subscrição
                      </h2>
                      <p className="mt-1 text-xs text-zinc-400">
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
                      className="h-10 rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-zinc-200 outline-none"
                    >
                      <option value="ALL">Todos</option>
                      <option value="PENDING">Pendentes</option>
                      <option value="PAYMENT_SENT">Pagamento enviado</option>
                      <option value="PAID">Pagos</option>
                      <option value="TRIAL">Mês grátis (TRIALPRO)</option>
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
                            ? 'border-emerald-400/30 bg-emerald-400/[0.06]'
                            : 'border-white/8 bg-[#101010] hover:border-white/15'
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-100">
                              {request.customer?.name_complete ||
                                request.customer?.email ||
                                'Cliente'}
                            </p>
                            <p className="mt-1 truncate text-xs text-zinc-400">
                              {request.barbershop?.name ||
                                request.barbershop_id}{' '}
                              ·{' '}
                              {request.plan === 'enterprise'
                                ? 'Enterprise'
                                : 'Pro'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-200">
                              {formatMoney(request.price, request.currency)}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                request.status === 'PAID' ||
                                request.status === 'TRIAL'
                                  ? 'bg-emerald-400/10 text-emerald-200'
                                  : request.status === 'REJECTED' ||
                                      request.status === 'EXPIRED'
                                    ? 'bg-red-400/10 text-red-200'
                                    : 'bg-amber-400/10 text-amber-200'
                              }`}
                            >
                              {request.status === 'TRIAL'
                                ? 'TRIALPRO · MÊS GRÁTIS'
                                : request.status.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                        <p className="mt-2 text-[11px] text-zinc-400">
                          {request.request_type} ·{' '}
                          {formatDate(request.created_at)}
                        </p>
                      </button>
                    ))}
                    {manualRequests.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-zinc-400">
                        Não existem pedidos neste filtro.
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <h2 className="font-semibold">Detalhes</h2>
                  {selectedRequest ? (
                    <div className="mt-4 space-y-4">
                      <div className="rounded-xl border border-white/8 bg-[#101010] p-4">
                        <p className="text-sm font-semibold text-zinc-100">
                          {selectedRequest.customer?.name_complete || 'Cliente'}
                        </p>
                        <p className="mt-1 break-all text-xs text-zinc-400">
                          {selectedRequest.customer?.email || 'Sem email'}
                        </p>
                        <p className="mt-3 text-xs text-zinc-400">
                          {selectedRequest.barbershop?.name ||
                            selectedRequest.barbershop_id}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                          <p className="text-[10px] uppercase text-zinc-400">
                            Plano
                          </p>
                          <p className="mt-1 text-sm font-semibold uppercase">
                            {selectedRequest.plan}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                          <p className="text-[10px] uppercase text-zinc-400">
                            Estado
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {selectedRequest.status}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                          <p className="text-[10px] uppercase text-zinc-400">
                            Preço
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {formatMoney(
                              selectedRequest.price,
                              selectedRequest.currency,
                            )}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/8 bg-[#101010] p-3">
                          <p className="text-[10px] uppercase text-zinc-400">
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
                        <span className="text-xs font-medium text-zinc-400">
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
                          className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm outline-none focus:border-emerald-400/30 disabled:opacity-50"
                        />
                      </label>

                      {selectedRequest.last_email_error ? (
                        <div className="rounded-xl border border-red-400/15 bg-red-400/[0.05] p-3 text-xs leading-5 text-red-200">
                          Último erro de email:{' '}
                          {selectedRequest.last_email_error}
                        </div>
                      ) : null}

                      {selectedRequest.payment_link ? (
                        <a
                          href={selectedRequest.payment_link}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-xs text-zinc-400 hover:text-zinc-200"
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
                          className="min-h-11 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40"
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
                          className="min-h-11 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 text-sm font-semibold text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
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
                          className="min-h-11 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm font-semibold text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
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
                          className="min-h-11 rounded-xl border border-red-400/15 bg-red-400/[0.05] px-4 text-sm font-semibold text-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Rejeitar pedido
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-white/10 p-10 text-center text-sm text-zinc-400">
                      Seleciona um pedido para gerir o pagamento.
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {tab === 'api_health' ? (
              <section className="space-y-5">
                <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#191919] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Activity className="size-4 text-emerald-300" />
                      <h2 className="text-lg font-semibold">
                        Saúde operacional da API
                      </h2>
                      <span
                        className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase ${observability?.overall === 'healthy' ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : observability?.overall === 'unhealthy' ? 'border-red-400/20 bg-red-400/10 text-red-200' : 'border-amber-400/20 bg-amber-400/10 text-amber-200'}`}
                      >
                        {observability?.overall === 'healthy'
                          ? 'Operacional'
                          : observability?.overall === 'unhealthy'
                            ? 'Indisponível'
                            : 'Atenção'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-zinc-400">
                      Tráfego, erros, latência, dependências e registos HTTP das
                      últimas 24 horas.
                    </p>
                    {observability ? (
                      <p className="mt-1 text-[11px] text-zinc-400">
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
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-sm hover:bg-[#292929] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`size-4 ${observabilityLoading ? 'animate-spin' : ''}`}
                    />
                    Atualizar diagnóstico
                  </button>
                </div>

                {!observability && observabilityLoading ? (
                  <div className="rounded-2xl border border-white/10 bg-[#191919] p-10 text-center text-sm text-zinc-400">
                    A recolher métricas e a testar os serviços…
                  </div>
                ) : null}
                {observability ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
                    <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">
                            Verificações de serviços
                          </h3>
                          <p className="mt-1 text-xs text-zinc-400">
                            Testes reais de ligação à base de dados e aos
                            fornecedores configurados. Não fazem alterações nem
                            cobranças.
                          </p>
                        </div>
                        <span className="text-xs text-zinc-400">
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
                            className={`rounded-xl border p-3 ${check.ok ? 'border-emerald-400/15 bg-emerald-400/[0.035]' : check.critical ? 'border-red-400/20 bg-red-400/[0.04]' : 'border-amber-400/15 bg-amber-400/[0.035]'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-zinc-200">
                                {check.label}
                              </p>
                              <span
                                className={`shrink-0 text-[10px] font-semibold uppercase ${check.ok ? 'text-emerald-300' : check.critical ? 'text-red-300' : 'text-amber-300'}`}
                              >
                                {check.status === 'not_configured'
                                  ? 'Não configurado'
                                  : check.ok
                                    ? 'OK'
                                    : 'Falha'}
                              </span>
                            </div>
                            <p className="mt-2 text-xs text-zinc-400">
                              {check.detail ||
                                (check.ok
                                  ? 'Ligação verificada.'
                                  : 'Verificação falhou.')}
                            </p>
                            <p className="mt-2 font-mono text-[10px] text-zinc-400">
                              {check.durationMs} ms
                            </p>
                          </div>
                        ))}
                      </div>
                      {!observability.telemetryAvailable ? (
                        <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3 text-xs text-amber-200">
                          O armazenamento de logs API não está disponível.
                          Confirma a migração da tabela de telemetria na base de
                          dados.
                        </p>
                      ) : null}
                    </section>
                    <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">
                            Endpoints com tráfego
                          </h3>
                          <p className="mt-1 text-xs text-zinc-400">
                            Agrupados pela rota e método, sem guardar query
                            strings, corpos de pedidos ou identificadores dos
                            clientes.
                          </p>
                        </div>
                        <span className="text-xs text-zinc-400">
                          {observability.routes.length} endpoints observados
                        </span>
                      </div>
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-xs">
                          <thead className="text-[10px] uppercase tracking-wider text-zinc-400">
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
                                className="border-t border-white/[0.06]"
                              >
                                <td className="py-3 pr-4">
                                  <span className="mr-2 rounded bg-[#202020] px-1.5 py-1 font-mono text-[10px] text-zinc-400">
                                    {route.method}
                                  </span>
                                  <code className="text-zinc-200">
                                    {route.route}
                                  </code>
                                </td>
                                <td className="py-3 pr-4 tabular-nums">
                                  {route.requests}
                                </td>
                                <td
                                  className={`py-3 pr-4 tabular-nums ${route.errors ? 'text-red-300' : 'text-zinc-400'}`}
                                >
                                  {route.errors}
                                </td>
                                <td
                                  className={`py-3 pr-4 tabular-nums ${route.errorRate > 0 ? 'text-amber-300' : 'text-emerald-300'}`}
                                >
                                  {route.errorRate.toLocaleString('pt-PT', {
                                    maximumFractionDigits: 1,
                                  })}
                                  %
                                </td>
                                <td className="py-3 pr-4 font-mono text-zinc-400">
                                  {route.p95LatencyMs} ms
                                </td>
                                <td className="py-3 text-zinc-400">
                                  {formatDate(route.lastSeenAt)}
                                </td>
                              </tr>
                            ))}
                            {observability.routes.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="py-8 text-center text-zinc-400"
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
                    <section className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <h3 className="font-semibold">
                            Logs de pedidos HTTP
                          </h3>
                          <p className="mt-1 text-xs text-zinc-400">
                            Até 2.000 registos recentes, com data, endpoint,
                            estado, duração, request ID e código de erro seguro.
                          </p>
                        </div>
                        <span className="text-xs text-zinc-400">
                          {visibleApiLogs.length} apresentados ·{' '}
                          {observability.logs.length} carregados
                        </span>
                      </div>
                      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
                        <input
                          value={logSearch}
                          onChange={(event) => setLogSearch(event.target.value)}
                          placeholder="Pesquisar endpoint, request ID, estado ou código de erro"
                          className="h-10 rounded-xl border border-white/10 bg-[#101010] px-3 text-xs outline-none focus:border-emerald-400/30"
                        />
                        <select
                          value={logLevelFilter}
                          onChange={(event) =>
                            setLogLevelFilter(
                              event.target.value as
                                'ALL' | 'info' | 'warn' | 'error',
                            )
                          }
                          className="h-10 rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-zinc-300 outline-none"
                        >
                          <option value="ALL">Todos os níveis</option>
                          <option value="error">Erro</option>
                          <option value="warn">Aviso</option>
                          <option value="info">Informação</option>
                        </select>
                      </div>
                      <div className="mt-4 max-h-[620px] space-y-2 overflow-auto pr-1">
                        {visibleApiLogs.map((log) => (
                          <div
                            key={log.id}
                            className="rounded-xl border border-white/[0.07] bg-[#101010] p-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`rounded px-1.5 py-1 font-mono text-[10px] ${log.statusCode >= 500 ? 'bg-red-400/10 text-red-200' : log.statusCode >= 400 ? 'bg-amber-400/10 text-amber-200' : 'bg-emerald-400/10 text-emerald-200'}`}
                                  >
                                    {log.statusCode}
                                  </span>
                                  <span className="rounded bg-[#202020] px-1.5 py-1 font-mono text-[10px] text-zinc-400">
                                    {log.method}
                                  </span>
                                  <code className="break-all text-xs text-zinc-200">
                                    {log.route}
                                  </code>
                                </div>
                                <p className="mt-2 break-all font-mono text-[10px] text-zinc-400">
                                  ID: {log.requestId}
                                  {log.errorCode
                                    ? ` · Código: ${log.errorCode}`
                                    : ''}
                                  {log.region ? ` · Região: ${log.region}` : ''}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-mono text-xs text-zinc-300">
                                  {log.durationMs} ms
                                </p>
                                <p className="mt-1 text-[10px] text-zinc-400">
                                  {formatDate(log.createdAt)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                        {visibleApiLogs.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-white/10 py-10 text-center text-xs text-zinc-400">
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
                <div className="rounded-2xl border border-white/10 bg-[#191919] p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <Activity className="size-4 text-emerald-300" />
                    <h2 className="font-semibold">Verificações rápidas</h2>
                  </div>
                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => void runHealth()}
                      className="flex min-h-11 w-full items-center justify-between rounded-xl border border-white/10 bg-[#101010] px-4 text-sm hover:bg-[#202020]"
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
                      className="flex min-h-11 w-full items-center justify-between rounded-xl border border-white/10 bg-[#101010] px-4 text-sm hover:bg-[#202020]"
                    >
                      <span>Resumo administrativo</span>
                      <span>{loading ? 'A executar…' : 'Executar'}</span>
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-400/10 bg-amber-400/[0.025] p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-amber-300" />
                    <h2 className="font-semibold">Segurança</h2>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-zinc-400">
                    Este painel não aparece na navbar, não é indexável e todas
                    as rotas internas repetem a validação do administrador no
                    servidor.
                  </p>
                  <div className="mt-4 space-y-2 text-xs text-zinc-400">
                    <p>
                      <span className="text-zinc-300">Autenticação:</span>{' '}
                      sessão Supabase obrigatória
                    </p>
                    <p>
                      <span className="text-zinc-300">
                        Lista de permissões:
                      </span>{' '}
                      SILENTRA_PLATFORM_ADMIN_USER_ID / EMAIL
                    </p>
                    <p>
                      <span className="text-zinc-300">Segredos:</span> nunca
                      expostos ao browser
                    </p>
                    <p>
                      <span className="text-zinc-300">Alterações:</span> apenas
                      via API interna autenticada
                    </p>
                  </div>
                </div>
              </section>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
