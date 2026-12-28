'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import EnterprisePricingConsole from '@/app/silentra-admin/enterprise-pricing/console';
import PlanCatalogAdmin from './plan-catalog-admin';
import AssistedProvisioningAdmin from './assisted-provisioning-admin';
import CustomWebsitesAdmin from '@/app/silentra-admin/websites/custom-websites-admin';
import MaintenanceAdmin from '@/app/silentra-admin/manutencao/maintenance-admin';
import LoyaltyPointsConsole from '@/app/silentra-admin/loyalty/points-console';
import PlatformReportsPage from './reports-page';
import SupportInbox from './support-inbox';
import CommunicationsConsole from './communications-console';
import ChangelogConsole from './changelog-console';
import HighRiskConsole from './high-risk-console';
import PlatformAdminConsole from './platform-admin-console';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  ExternalLink,
  FileText,
  Gauge,
  Gift,
  Globe2,
  LifeBuoy,
  LockKeyhole,
  MessageSquareText,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Layers,
  UserPlus,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

type Section =
  | 'overview'
  | 'organizations'
  | 'clients'
  | 'moderation'
  | 'incidents'
  | 'enterprise'
  | 'plans'
  | 'promotions'
  | 'provisioning'
  | 'finance'
  | 'websites'
  | 'loyalty'
  | 'maintenance'
  | 'reports'
  | 'support'
  | 'communications'
  | 'changelog'
  | 'high_risk';
type NavItem = {
  id: Section;
  label: string;
  detail: string;
  icon: typeof Activity;
};
type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};
type Shop = {
  id: string;
  name: string;
  slug: string | null;
  created_at: string | null;
  plan: 'free' | 'pro' | 'enterprise';
  assigned: boolean;
  expires_at: string | null;
};
type ClientAccount = {
  id: string;
  name_complete: string;
  email: string | null;
  num_phone: string | null;
  barbershop_id: string | null;
  created_at: string | null;
  barbershop: { id: string; name: string; slug: string | null } | null;
};
type PlanOfferOption = {
  id: string;
  name: string;
  tier: 'free' | 'pro' | 'enterprise';
  pricing_mode: 'free' | 'manual' | 'quote';
  monthly_price_eur: number | null;
  is_active: boolean;
};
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
  activity: Array<{
    action: string;
    label: string;
    entityLabel: string;
    detail: string;
    createdAt: string;
  }>;
  plans: { free: number; pro: number; enterprise: number };
  recentShops: Shop[];
};
type Report = {
  period?: Record<string, number>;
  daily?: Array<{ date: string; appointments: number; revenue: number }>;
};
type Observability = {
  generatedAt: string;
  overall: 'healthy' | 'degraded' | 'unhealthy';
  metrics: {
    requests24h: number;
    errors5xx24h: number;
    clientErrors24h: number;
    errorRate: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    logSampleCount: number;
  };
  checks: Array<{
    id: string;
    label: string;
    ok: boolean;
    status: string;
    durationMs: number;
    detail: string | null;
    critical: boolean;
  }>;
  logs: Array<{
    id: string;
    requestId: string;
    route: string;
    method: string;
    statusCode: number;
    durationMs: number;
    level: string;
    errorCode: string | null;
    createdAt: string;
  }>;
};
type ShopDetails = {
  shop: {
    id: string;
    name: string;
    slug: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    allow_online_bookings: boolean | null;
    is_public_in_directory: boolean;
  };
  owner: {
    id: string;
    email: string | null;
    name_complete: string | null;
  } | null;
  professionals: Array<{
    id: string;
    name: string;
    active: boolean;
    commission_percentage: number | null;
    user_id?: string | null;
  }>;
  members: Array<{
    id: string;
    name_complete: string | null;
    email: string | null;
    num_phone: string | null;
    role: string;
  }>;
  plan: {
    effective: 'free' | 'pro' | 'enterprise';
    source: string;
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
  commercial: {
    available: boolean;
    contract: {
      id: string;
      contract_number: number;
      status: string;
      current_version_id: string | null;
      billing_interval: string;
      recurring_amount_cents: number;
      monthly_equivalent_cents: number;
      discount_amount_cents: number;
      locations_contracted: number;
      professionals_contracted: number;
      starts_at: string;
      renews_at: string | null;
      ends_at: string | null;
      last_payment_status: string;
    } | null;
    currentVersion: {
      snapshot: Record<string, unknown>;
      pricing_result: {
        lines?: Array<{
          name: string;
          category: string;
          quantity: number;
          totalCents: number;
        }>;
        discounts?: Array<{ name: string; amountCents: number }>;
      };
    } | null;
    history: Array<{
      id: string;
      type: string;
      label: string;
      detail: string;
      created_at: string;
    }>;
    catalog: {
      id: string;
      name: string;
      status: string;
      updated_at: string;
    } | null;
    quotes: Array<{
      id: string;
      quote_number: number;
      status: string;
      recipient_name: string;
      recipient_email: string;
      valid_until: string;
      created_at: string;
    }>;
    invoices: Array<{
      id: string;
      invoice_number: string | null;
      external_reference: string;
      status: string;
      total_cents: number;
      amount_paid_cents: number;
      amount_remaining_cents: number;
      due_at: string | null;
      created_at: string;
    }>;
    payments: Array<{
      id: string;
      status: string;
      amount_cents: number;
      amount_refunded_cents: number;
      reference: string | null;
      paid_at: string | null;
      created_at: string;
    }>;
    stripe: {
      status: string;
      plan: string | null;
      priceId: string | null;
    } | null;
  };
};

const navGroups: NavGroup[] = [
  {
    id: 'operations',
    label: 'Operação',
    items: [
      { id: 'overview', label: 'Visão geral', detail: 'Fila de trabalho e estado da plataforma.', icon: Gauge },
      { id: 'organizations', label: 'Organizações', detail: 'Barbearias, planos e atividade dos tenants.', icon: Building2 },
      { id: 'clients', label: 'Clientes', detail: 'Contas, contactos e histórico de associação.', icon: Users },
      { id: 'provisioning', label: 'Criar cliente', detail: 'Conta, barbearia e convite assistido.', icon: UserPlus },
      { id: 'moderation', label: 'Moderação', detail: 'Restrições reversíveis por organização.', icon: ShieldCheck },
      { id: 'support', label: 'Suporte', detail: 'Pedidos de ajuda e conversas com clientes.', icon: LifeBuoy },
    ],
  },
  {
    id: 'finance',
    label: 'Financeiro',
    items: [
      { id: 'finance', label: 'Finanças', detail: 'Pagamentos, pedidos, confirmações e renovações manuais.', icon: CircleDollarSign },
    ],
  },
  {
    id: 'commercial',
    label: 'Comercial',
    items: [
      { id: 'plans', label: 'Planos e características', detail: 'Ofertas, características e limites de acesso.', icon: Layers },
      { id: 'promotions', label: 'Promoções', detail: 'Ativa códigos promocionais e controla a elegibilidade.', icon: Gift },
      { id: 'enterprise', label: 'Enterprise', detail: 'Propostas, contratos e faturação.', icon: CircleDollarSign },
      { id: 'websites', label: 'Sites personalizados', detail: 'Pedidos e projetos de websites.', icon: Globe2 },
      { id: 'loyalty', label: 'Programa de pontos', detail: 'Membros e ajustes de fidelização.', icon: Gift },
      { id: 'reports', label: 'Relatórios', detail: 'Indicadores operacionais e comerciais.', icon: BarChart3 },
    ],
  },
  {
    id: 'platform',
    label: 'Plataforma',
    items: [
      { id: 'incidents', label: 'Incidentes', detail: 'Erros, integrações e disponibilidade.', icon: Activity },
      { id: 'maintenance', label: 'Manutenção', detail: 'Modo de manutenção e avisos.', icon: Wrench },
      { id: 'communications', label: 'Comunicações', detail: 'Comunicados e testes de email.', icon: MessageSquareText },
      { id: 'changelog', label: 'Changelog', detail: 'Novidades e atualizações da Silentra.', icon: FileText },
      { id: 'high_risk', label: 'Zona de alto risco', detail: 'Operações sensíveis com validações adicionais.', icon: ShieldAlert },
    ],
  },
];
const nav: NavItem[] = navGroups.flatMap((group) => group.items);

const activeNav =
  'border border-white/[0.08] bg-[#202020] text-white shadow-[inset_2px_0_0_rgba(110,231,183,0.8)]';
const idleNav =
  'border border-transparent text-zinc-400 hover:bg-[#202020] hover:text-zinc-200';
const n = (value: number | undefined) =>
  (Number.isFinite(value) ? Number(value) : 0).toLocaleString('pt-PT');
const eur = (value: number | undefined) =>
  new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? Number(value) : 0);
const shortDate = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(
        new Date(value),
      )
    : '—';
const dateTime = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('pt-PT', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value))
    : '—';
const planName = (plan: string) =>
  plan === 'enterprise' ? 'Enterprise' : plan === 'pro' ? 'Pro' : 'Free';

function Panel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={
        'rounded-[24px] border border-white/[0.075] bg-[#191919]  ' +
        className
      }
    >
      {children}
    </section>
  );
}
function Metric({
  label,
  value,
  note,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  tone?: 'default' | 'good' | 'warning' | 'danger';
}) {
  const iconClass =
    tone === 'good'
      ? 'bg-emerald-300/10 text-emerald-300'
      : tone === 'warning'
        ? 'bg-amber-300/10 text-amber-300'
        : tone === 'danger'
          ? 'bg-rose-300/10 text-rose-300'
          : 'bg-[#202020] text-zinc-300';
  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-zinc-400">{label}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[30px]">
            {value}
          </p>
          <p className="mt-1.5 text-[11px] leading-5 text-zinc-400">{note}</p>
        </div>
        <span
          className={
            'flex size-10 shrink-0 items-center justify-center rounded-2xl ' +
            iconClass
          }
        >
          <Icon className="size-[18px]" />
        </span>
      </div>
    </Panel>
  );
}
function Status({ value }: { value: Observability['overall'] }) {
  const text =
    value === 'healthy'
      ? 'Operacional'
      : value === 'unhealthy'
        ? 'Incidente'
        : 'Atenção';
  const styles =
    value === 'healthy'
      ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
      : value === 'unhealthy'
        ? 'border-rose-400/20 bg-rose-400/10 text-rose-200'
        : 'border-amber-400/20 bg-amber-400/10 text-amber-200';
  const dot =
    value === 'healthy'
      ? 'bg-emerald-300'
      : value === 'unhealthy'
        ? 'bg-rose-300'
        : 'bg-amber-300';
  return (
    <span
      className={
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold ' +
        styles
      }
    >
      <span className={'size-1.5 rounded-full ' + dot} />
      {text}
    </span>
  );
}
function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/70">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl">
          {title}
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}

export default function SilentraAdminCommandCenter({
  adminEmail,
}: {
  adminEmail: string | null;
}) {
  const [section, setSection] = useState<Section>('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [health, setHealth] = useState<Observability | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [clientsTotal, setClientsTotal] = useState(0);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [clientSearch, setClientSearch] = useState('');
  const [provisioningPrefillEmail, setProvisioningPrefillEmail] = useState('');
  const [selectedClient, setSelectedClient] = useState<ClientAccount | null>(null);
  const [clientNameDraft, setClientNameDraft] = useState('');
  const [clientPhoneDraft, setClientPhoneDraft] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [details, setDetails] = useState<ShopDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingProfessionalId, setSavingProfessionalId] = useState<string | null>(null);
  const [editingProfessionalId, setEditingProfessionalId] = useState<string | null>(null);
  const [professionalNameDraft, setProfessionalNameDraft] = useState('');
  const [savingProfessionalNameId, setSavingProfessionalNameId] = useState<string | null>(null);
  const [memberToRemoveId, setMemberToRemoveId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [savingAction, setSavingAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shopTab, setShopTab] = useState<'profile' | 'commercial'>('profile');
  const [planOffers, setPlanOffers] = useState<PlanOfferOption[]>([]);
  const [selectedPlanOfferId, setSelectedPlanOfferId] = useState('');
  const [planReason, setPlanReason] = useState('');
  const [planExpiry, setPlanExpiry] = useState('');
  const [savingPlanAssignment, setSavingPlanAssignment] = useState(false);
  const [newYearCampaignEnabled, setNewYearCampaignEnabled] = useState(false);
  const [newYearCampaignLoading, setNewYearCampaignLoading] = useState(false);
  const [newYearCampaignSaving, setNewYearCampaignSaving] = useState(false);

  const load = useCallback(async (query = '') => {
    setLoading(true);
    setRefreshing(true);
    setError(null);
    try {
      const results = await Promise.all([
        fetch('/api/silentra-admin/overview?q=' + encodeURIComponent(query), {
          cache: 'no-store',
        }),
        fetch('/api/silentra-admin/reports?days=30', { cache: 'no-store' }),
        fetch('/api/silentra-admin/observability', { cache: 'no-store' }),
      ]);
      const overviewData = (await results[0].json()) as Overview & {
        error?: string;
      };
      if (!results[0].ok || !overviewData.stats)
        throw new Error(
          overviewData.error || 'Não foi possível carregar a visão geral.',
        );
      setOverview(overviewData);
      const reportsData = (await results[1].json()) as { report?: Report };
      setReport(results[1].ok ? (reportsData.report ?? null) : null);
      const healthData = (await results[2].json()) as Observability;
      setHealth(
        results[2].ok && healthData.metrics && Array.isArray(healthData.checks)
          ? healthData
          : null,
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Erro inesperado ao carregar a consola.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  useEffect(() => {
    let active = true;
    void fetch('/api/silentra-admin/plan-catalog', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Não foi possível carregar as ofertas.');
        return payload as { plans?: PlanOfferOption[] };
      })
      .then((payload) => {
        if (active) setPlanOffers((payload.plans ?? []).filter((offer) => offer.is_active));
      })
      .catch((cause) => {
        if (active) console.error('[SILENTRA_ADMIN_PLAN_OFFERS]', cause);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!details || !selectedShop || !planOffers.length || selectedPlanOfferId) return;
    const fallback = planOffers.find((offer) => offer.is_active && offer.tier === details.plan.effective && offer.id);
    if (fallback) setSelectedPlanOfferId(fallback.id);
  }, [details, planOffers, selectedPlanOfferId, selectedShop]);

  const loadClients = useCallback(async (query = '') => {
    setClientsLoading(true);
    setClientsError(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/clients?q=' + encodeURIComponent(query),
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        total?: number;
        clients?: ClientAccount[];
        error?: string;
      };
      if (!response.ok || !payload.ok || !Array.isArray(payload.clients)) {
        throw new Error(payload.error || 'Não foi possível carregar os clientes.');
      }
      setClients(payload.clients);
      setClientsTotal(payload.total ?? payload.clients.length);
    } catch (loadError) {
      setClientsError(
        loadError instanceof Error ? loadError.message : 'Erro ao carregar clientes.',
      );
    } finally {
      setClientsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'clients') void loadClients('');
  }, [loadClients, section]);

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
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar a campanha.',
      );
    } finally {
      setNewYearCampaignLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'promotions') void loadNewYearCampaign();
  }, [loadNewYearCampaign, section]);

  const changeNewYearCampaign = useCallback(async () => {
    if (newYearCampaignSaving) return;
    const enabled = !newYearCampaignEnabled;
    const confirmed = window.confirm(
      enabled
        ? 'Ativar a campanha Ano Novo 2027? O código NEW2027 será aceite apenas para novas contas elegíveis entre 1 e 15 de janeiro de 2027. Os pagamentos continuam manuais.'
        : 'Desativar a campanha Ano Novo 2027? O código NEW2027 deixa imediatamente de ser aceite. Os ciclos promocionais já atribuídos mantêm-se.',
    );
    if (!confirmed) return;

    setNewYearCampaignSaving(true);
    setError(null);
    setFeedback(null);
    try {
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
      setFeedback(
        enabled
          ? 'Campanha Ano Novo 2027 ativada. NEW2027 está sujeito às datas e à elegibilidade.'
          : 'Campanha Ano Novo 2027 desativada. Novas adesões com NEW2027 foram bloqueadas.',
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Não foi possível alterar a campanha.',
      );
    } finally {
      setNewYearCampaignSaving(false);
    }
  }, [newYearCampaignEnabled, newYearCampaignSaving]);



  const openProvisioning = useCallback((initialEmail = '') => {
    setProvisioningPrefillEmail(initialEmail.trim().toLowerCase());
    setSection('provisioning');
  }, []);

  const openClientEditor = useCallback((client: ClientAccount) => {
    setSelectedClient(client);
    setClientNameDraft(client.name_complete);
    setClientPhoneDraft(client.num_phone ?? '');
    setFeedback(null);
  }, []);

  const saveClientProfile = useCallback(async () => {
    if (!selectedClient) return;
    setSavingClient(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/silentra-admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedClient.id,
          nameComplete: clientNameDraft,
          phone: clientPhoneDraft,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        client?: { id: string; name_complete: string; num_phone: string | null };
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.client) {
        throw new Error(payload.error || 'Não foi possível guardar o perfil.');
      }
      const updated = payload.client;
      setClients((current) =>
        current.map((client) =>
          client.id === updated.id
            ? { ...client, name_complete: updated.name_complete, num_phone: updated.num_phone }
            : client,
        ),
      );
      setSelectedClient(null);
      setFeedback('Perfil do cliente atualizado e registado na auditoria.');
    } catch (saveError) {
      setFeedback(
        saveError instanceof Error ? saveError.message : 'Erro ao atualizar o cliente.',
      );
    } finally {
      setSavingClient(false);
    }
  }, [clientNameDraft, clientPhoneDraft, selectedClient]);

  const openShop = useCallback(async (shop: Shop) => {
    setSelectedShop(shop);
    setShopTab('profile');
    setDetails(null);
    setDetailLoading(true);
    setReason('');
    setPlanReason('');
    setPlanExpiry('');
    setSelectedPlanOfferId('');
    setMemberToRemoveId(null);
    setEditingProfessionalId(null);
    setProfessionalNameDraft('');
    setFeedback(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/shop?barbershopId=' + encodeURIComponent(shop.id),
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as {
        shop?: ShopDetails['shop'];
        owner?: ShopDetails['owner'];
        professionals?: ShopDetails['professionals'];
        members?: ShopDetails['members'];
        plan?: ShopDetails['plan'];
        metrics?: ShopDetails['metrics'];
        commercial: ShopDetails['commercial'];
        error?: string;
      };
      if (!response.ok || !payload.shop || !payload.plan || !payload.metrics)
        throw new Error(
          payload.error || 'Não foi possível abrir a organização.',
        );
      setDetails({
        shop: payload.shop,
        owner: payload.owner ?? null,
        professionals: payload.professionals ?? [],
        members: payload.members ?? [],
        plan: payload.plan,
        metrics: payload.metrics,
        commercial: payload.commercial,
      });
    } catch (openError) {
      setFeedback(
        openError instanceof Error
          ? openError.message
          : 'Erro ao carregar a organização.',
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const assignPlan = useCallback(async () => {
    if (!selectedShop || !selectedPlanOfferId) {
      setFeedback('Escolhe uma oferta válida.');
      return;
    }
    const selectedOffer = planOffers.find((offer) => offer.id === selectedPlanOfferId);
    if (!selectedOffer) {
      setFeedback('A oferta selecionada já não está disponível.');
      return;
    }
    setSavingPlanAssignment(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/silentra-admin/plan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barbershopId: selectedShop.id,
          plan: selectedOffer.tier,
          planCatalogId: selectedOffer.id,
          reason: planReason.trim() || null,
          expiresAt: planExpiry ? new Date(planExpiry).toISOString() : null,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível atualizar a oferta.');
      setFeedback('Oferta e perfil de acesso atualizados. A alteração ficou registada na auditoria.');
      setSelectedPlanOfferId(selectedOffer.id);
      await openShop(selectedShop);
      await load(search);
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Erro ao atualizar o plano.');
    } finally {
      setSavingPlanAssignment(false);
    }
  }, [load, openShop, planExpiry, planOffers, planReason, search, selectedPlanOfferId, selectedShop]);

  const removeMemberAccess = useCallback(
    async (memberId: string) => {
      if (!selectedShop) return;
      setRemovingMemberId(memberId);
      setFeedback(null);
      try {
        const response = await fetch('/api/silentra-admin/members', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            barbershopId: selectedShop.id,
            userId: memberId,
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
        };
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error || 'Não foi possível revogar o acesso.');
        }
        setDetails((current) =>
          current
            ? {
                ...current,
                members: current.members.filter((member) => member.id !== memberId),
              }
            : current,
        );
        setMemberToRemoveId(null);
        setFeedback('Acesso revogado. A conta mantém-se ativa como cliente e o histórico foi preservado.');
        await load(search);
      } catch (removeError) {
        setFeedback(
          removeError instanceof Error
            ? removeError.message
            : 'Erro ao revogar o acesso.',
        );
      } finally {
        setRemovingMemberId(null);
      }
    },
    [load, search, selectedShop],
  );

  const updateProfessional = useCallback(
    async (professionalId: string, active: boolean) => {
      if (!selectedShop) return;
      setSavingProfessionalId(professionalId);
      setFeedback(null);
      try {
        const response = await fetch('/api/silentra-admin/professionals', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            barbershopId: selectedShop.id,
            professionalId,
            active,
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          professional?: ShopDetails['professionals'][number];
          error?: string;
        };
        if (!response.ok || !payload.ok || !payload.professional) {
          throw new Error(payload.error || 'Não foi possível atualizar o profissional.');
        }
        setDetails((current) =>
          current
            ? {
                ...current,
                professionals: current.professionals.map((professional) =>
                  professional.id === professionalId
                    ? payload.professional!
                    : professional,
                ),
              }
            : current,
        );
        setFeedback('Estado do profissional atualizado e registado na auditoria.');
      } catch (saveError) {
        setFeedback(
          saveError instanceof Error
            ? saveError.message
            : 'Erro ao atualizar o profissional.',
        );
      } finally {
        setSavingProfessionalId(null);
      }
    },
    [selectedShop],
  );

  const saveProfessionalName = useCallback(
    async (professionalId: string) => {
      if (!selectedShop) return;
      const name = professionalNameDraft.trim();
      if (name.length < 2 || name.length > 120) {
        setFeedback('O nome deve ter entre 2 e 120 caracteres.');
        return;
      }
      setSavingProfessionalNameId(professionalId);
      setFeedback(null);
      try {
        const response = await fetch('/api/silentra-admin/professionals', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            barbershopId: selectedShop.id,
            professionalId,
            name,
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          professional?: ShopDetails['professionals'][number];
          error?: string;
        };
        if (!response.ok || !payload.ok || !payload.professional) {
          throw new Error(payload.error || 'Não foi possível atualizar o nome do profissional.');
        }
        setDetails((current) =>
          current
            ? {
                ...current,
                professionals: current.professionals.map((professional) =>
                  professional.id === professionalId
                    ? payload.professional!
                    : professional,
                ),
              }
            : current,
        );
        setEditingProfessionalId(null);
        setProfessionalNameDraft('');
        setFeedback('Nome do profissional atualizado e registado na auditoria.');
      } catch (saveError) {
        setFeedback(
          saveError instanceof Error
            ? saveError.message
            : 'Erro ao atualizar o nome do profissional.',
        );
      } finally {
        setSavingProfessionalNameId(null);
      }
    },
    [professionalNameDraft, selectedShop],
  );

  const moderate = useCallback(
    async (
      action: 'directory_visibility' | 'online_bookings',
      enabled: boolean,
    ) => {
      if (!selectedShop || !details) return;
      if (reason.trim().length < 8) {
        setFeedback('Regista um motivo com pelo menos 8 caracteres.');
        return;
      }
      const key = action + ':' + enabled;
      setSavingAction(key);
      setFeedback(null);
      try {
        const response = await fetch('/api/silentra-admin/moderation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            barbershopId: selectedShop.id,
            action,
            enabled,
            reason: reason.trim(),
          }),
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          state?: Pick<
            ShopDetails['shop'],
            'allow_online_bookings' | 'is_public_in_directory'
          >;
          error?: string;
        };
        if (!response.ok || !payload.ok || !payload.state)
          throw new Error(
            payload.error || 'Não foi possível atualizar a moderação.',
          );
        setDetails((current) =>
          current
            ? { ...current, shop: { ...current.shop, ...payload.state } }
            : current,
        );
        setFeedback('Alteração aplicada e registada na auditoria.');
        await load(search);
      } catch (saveError) {
        setFeedback(
          saveError instanceof Error
            ? saveError.message
            : 'Erro ao atualizar a moderação.',
        );
      } finally {
        setSavingAction(null);
      }
    },
    [details, load, reason, search, selectedShop],
  );

  const priorities = useMemo(() => {
    const items: Array<{
      title: string;
      detail: string;
      tone: 'danger' | 'warning' | 'neutral';
      target: Section;
    }> = [];
    if (health?.overall === 'unhealthy')
      items.push({
        title: 'API com estado crítico',
        detail: 'Uma dependência essencial ou a base de dados não respondeu.',
        tone: 'danger',
        target: 'incidents',
      });
    else if (health?.overall === 'degraded')
      items.push({
        title: 'Verificações com avisos',
        detail: 'Há componentes ou integrações que precisam de revisão.',
        tone: 'warning',
        target: 'incidents',
      });
    if ((overview?.operations.emailFailures ?? 0) > 0)
      items.push({
        title: 'Falhas de email por tratar',
        detail:
          n(overview?.operations.emailFailures) + ' envios apresentam erros.',
        tone: 'warning',
        target: 'communications',
      });
    if ((overview?.operations.openPaymentRequests ?? 0) > 0)
      items.push({
        title: 'Pedidos de pagamento pendentes',
        detail:
          n(overview?.operations.openPaymentRequests) +
          ' pedidos precisam de decisão.',
        tone: 'neutral',
        target: 'enterprise',
      });
    if ((overview?.operations.manualExpiring7d ?? 0) > 0)
      items.push({
        title: 'Renovações a expirar',
        detail:
          n(overview?.operations.manualExpiring7d) +
          ' subscrições precisam de acompanhamento.',
        tone: 'warning',
        target: 'enterprise',
      });
    if (!items.length)
      items.push({
        title: 'Sem alertas prioritários',
        detail: 'Não foram detetados bloqueios nos sinais monitorizados.',
        tone: 'neutral',
        target: 'incidents',
      });
    return items;
  }, [health, overview]);

  const chartDays = report?.daily?.slice(-14) ?? [];
  const maxAppointments = Math.max(
    1,
    ...chartDays.map((item) => item.appointments),
  );

  return (
    <main className="min-h-screen bg-[#101010] text-zinc-100 selection:bg-emerald-300/20">
            <div className="relative mx-auto grid min-h-screen w-full max-w-[1740px] gap-4 px-3 py-3 sm:px-5 sm:py-5 lg:grid-cols-[252px_minmax(0,1fr)] lg:gap-6 lg:px-7">
        <aside className="h-fit rounded-[26px] border border-white/[0.075] bg-[#191919] p-3  lg:sticky lg:top-5">
          <div className="flex items-center gap-3 px-3 py-3">
            <div className="flex size-10 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#202020] text-emerald-200">
              <Sparkles className="size-[18px]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight text-white">
                Silentra
              </p>
              <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                Control plane
              </p>
            </div>
            <span className="ml-auto rounded-full border border-white/[0.08] bg-[#202020] px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-zinc-300">
              Admin
            </span>
          </div>
          <div className="my-3 h-px bg-[#202020]" />
          <nav
            aria-label="Navegação da Silentra Admin"
            className="grid max-h-[min(68vh,720px)] grid-cols-1 gap-1.5 overflow-y-auto pr-1"
          >
            {navGroups.map((group) => (
              <div key={group.id} className="mb-3 last:mb-0">
                <p className="px-3 pb-1.5 pt-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  {group.label}
                </p>
                <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSection(item.id)}
                        aria-current={selected ? 'page' : undefined}
                        className={
                          'group flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-left transition-colors duration-150 sm:gap-3 sm:px-3 ' +
                          (selected ? activeNav : idleNav)
                        }
                      >
                        <Icon
                          className={
                            'size-4 shrink-0 ' +
                            (selected
                              ? 'text-emerald-200'
                              : 'text-zinc-400 group-hover:text-zinc-300')
                          }
                        />
                        <span className="min-w-0 flex-1 truncate text-[11px] font-medium sm:text-xs">
                          {item.label}
                        </span>
                        {selected ? (
                          <ChevronRight className="size-3 shrink-0 text-emerald-300/70" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

          </nav>
          <div className="my-4 h-px bg-[#202020]" />
          <div className="mt-5 rounded-2xl border border-white/[0.06] bg-[#101010] p-3">
            <div className="flex items-center gap-2 text-[10px] font-semibold text-zinc-400">
              <ShieldCheck className="size-3.5 text-emerald-300" />
              Sessão administrativa
            </div>
            <p
              className="mt-2 truncate text-[11px] text-zinc-400"
              title={adminEmail ?? undefined}
            >
              {adminEmail ?? 'Identidade verificada'}
            </p>
            <p className="mt-1 text-[9px] text-zinc-400">
              Acesso restrito à identidade autorizada.
            </p>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="mb-5 flex flex-col gap-4 rounded-[26px] border border-white/[0.075] bg-[#191919] p-4  sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300/70">
                Silentra · Administração de plataforma
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
                {nav.find((item) => item.id === section)?.label}
              </h1>
              <p className="mt-1 text-xs leading-5 text-zinc-400">
                {nav.find((item) => item.id === section)?.detail}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {health ? (
                <Status value={health.overall} />
              ) : (
                <span className="rounded-full border border-white/10 bg-[#191919] px-3 py-1.5 text-[11px] text-zinc-400">
                  A verificar estado
                </span>
              )}
              <button
                type="button"
                onClick={() => void load(search)}
                disabled={refreshing}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:bg-[#292929] disabled:opacity-50"
              >
                <RefreshCw
                  className={'size-3.5 ' + (refreshing ? 'animate-spin' : '')}
                />
                Atualizar
              </button>
            </div>
          </header>

          {error ? (
            <div
              role="alert"
              className="mb-4 flex items-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-400/[0.06] p-4 text-sm text-rose-200"
            >
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          ) : null}
          {loading && !overview ? (
            <div className="space-y-4">
              <div className="h-36 animate-pulse rounded-[26px] border border-white/[0.06] bg-[#191919]" />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-32 animate-pulse rounded-[24px] border border-white/[0.06] bg-[#191919]"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-[26px] border border-white/[0.06] bg-[#191919]" />
            </div>
          ) : null}

          {overview && section === 'overview' ? (
            <div className="space-y-5">
              <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-[#191919] p-5 sm:p-7">
                
                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                  <div className="max-w-2xl">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/15 bg-[#101010] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-300">
                      <Zap className="size-3.5" />
                      Centro de operações
                    </div>
                    <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                      Tudo sob controlo.
                      <br className="hidden sm:block" /> Uma plataforma, uma
                      visão.
                    </h2>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-300">
                      Acompanha as operações, resolve pendências e gere clientes, planos
                      e a plataforma num só lugar.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openProvisioning()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#36E6A0] px-4 text-xs font-bold text-[#07120d] hover:bg-[#9AF2C7]"
                    >
                      <UserPlus className="size-3.5" />
                      Criar cliente
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('plans')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-xs font-semibold text-zinc-200 hover:bg-[#292929]"
                    >
                      <Layers className="size-3.5" />
                      Gerir planos
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('incidents')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#202020] px-4 text-xs font-semibold text-zinc-200 hover:bg-[#292929]"
                    >
                      Diagnóstico técnico
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </section>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric
                  label="Organizações"
                  value={n(overview.stats.barbershops)}
                  note={
                    '+' +
                    n(overview.operations.newShops7d) +
                    ' nos últimos 7 dias'
                  }
                  icon={Building2}
                />
                <Metric
                  label="Contas e perfis"
                  value={n(overview.stats.users)}
                  note={
                    n(overview.stats.clients) +
                    ' clientes · ' +
                    n(overview.stats.owners + overview.stats.barbers) +
                    ' equipa e proprietários'
                  }
                  icon={Users}
                />
                <Metric
                  label="Subscrições pagas ativas"
                  value={n(overview.stats.activePaidSubscriptions)}
                  note={
                    n(overview.plans.enterprise) +
                    ' Enterprise · ' +
                    n(overview.plans.pro) +
                    ' Pro'
                  }
                  icon={CircleDollarSign}
                  tone="good"
                />
                <Metric
                  label="Marcações futuras"
                  value={n(overview.stats.upcomingAppointments)}
                  note={
                    n(overview.operations.appointmentsNext7d) +
                    ' previstas nos próximos 7 dias'
                  }
                  icon={Clock3}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric
                  label="Pagamentos pendentes"
                  value={n(overview.operations.openPaymentRequests)}
                  note="Pedidos à espera de decisão."
                  icon={CircleDollarSign}
                  tone={
                    overview.operations.openPaymentRequests > 0
                      ? 'warning'
                      : 'good'
                  }
                />
                <Metric
                  label="Falhas de email"
                  value={n(overview.operations.emailFailures)}
                  note="Envios que precisam de revisão."
                  icon={AlertCircle}
                  tone={
                    overview.operations.emailFailures > 0 ? 'danger' : 'good'
                  }
                />
                <Metric
                  label="Renovações a expirar"
                  value={n(overview.operations.manualExpiring7d)}
                  note="Subscrições nos próximos 7 dias."
                  icon={Clock3}
                  tone={
                    overview.operations.manualExpiring7d > 0
                      ? 'warning'
                      : 'default'
                  }
                />
                <Metric
                  label="Cancelamentos"
                  value={n(overview.operations.canceledSubscriptions30d)}
                  note="Subscrições canceladas em 30 dias."
                  icon={Activity}
                />
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
                <Panel className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                        Atividade recente
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        Evolução da plataforma
                      </h3>
                    </div>
                    <span className="rounded-full border border-white/[0.07] px-2.5 py-1 text-[10px] text-zinc-400">
                      Últimos 14 dias
                    </span>
                  </div>
                  {chartDays.length ? (
                    <>
                      <div className="mt-6 flex h-40 items-end gap-1.5 sm:gap-2">
                        {chartDays.map((day) => (
                          <div
                            key={day.date}
                            className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-2"
                          >
                            <div
                              className="w-full rounded-t-md bg-emerald-300/70 transition-colors group-hover:bg-emerald-200"
                              style={{
                                height:
                                  Math.max(
                                    4,
                                    (day.appointments / maxAppointments) * 112,
                                  ) + 'px',
                              }}
                              title={n(day.appointments) + ' marcações'}
                            />
                            <span className="text-[9px] text-zinc-400">
                              {day.date.slice(8, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                        <span className="flex items-center gap-2 text-[10px] text-zinc-400">
                          <span className="size-2 rounded-sm bg-emerald-300/70" />
                          Marcações por dia
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {n(
                            chartDays.reduce(
                              (sum, day) => sum + day.appointments,
                              0,
                            ),
                          )}{' '}
                          no período apresentado
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-zinc-400">
                      Os dados de evolução ainda não estão disponíveis.
                    </div>
                  )}
                </Panel>
                <Panel className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                        Fila de atenção
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        Prioridades operacionais
                      </h3>
                    </div>
                    <Bell className="size-4 text-zinc-400" />
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {priorities.map((item, index) => (
                      <button
                        key={item.title + index}
                        type="button"
                        onClick={() => setSection(item.target)}
                        className="flex w-full items-start gap-3 rounded-2xl border border-white/[0.06] bg-[#101010] p-3 text-left transition-colors hover:border-white/10 hover:bg-[#202020]"
                      >
                        <span
                          className={
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl ' +
                            (item.tone === 'danger'
                              ? 'bg-rose-300/10 text-rose-200'
                              : item.tone === 'warning'
                                ? 'bg-amber-300/10 text-amber-200'
                                : 'bg-[#202020] text-zinc-400')
                          }
                        >
                          {item.tone === 'danger' ? (
                            <AlertCircle className="size-4" />
                          ) : item.tone === 'warning' ? (
                            <ShieldAlert className="size-4" />
                          ) : (
                            <CheckCircle2 className="size-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-zinc-200">
                            {item.title}
                          </span>
                          <span className="mt-1 block text-[11px] leading-5 text-zinc-400">
                            {item.detail}
                          </span>
                        </span>
                        <ChevronRight className="mt-2 size-3.5 shrink-0 text-zinc-400" />
                      </button>
                    ))}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)]">
                <Panel className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                        Negócio
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        Desempenho comercial · 30 dias
                      </h3>
                    </div>
                    <Link
                      href="/silentra-admin"
                      className="text-[11px] font-semibold text-emerald-200"
                    >
                      Ver relatório
                      <ArrowUpRight className="ml-1 inline size-3" />
                    </Link>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                      <p className="text-[10px] text-zinc-400">
                        Receita registada
                      </p>
                      <p className="mt-2 text-xl font-semibold text-white tabular-nums">
                        {eur(report?.period?.subscriptionRevenue)}
                      </p>
                      <p className="mt-1 text-[10px] text-zinc-400">
                        Subscrições confirmadas
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                      <p className="text-[10px] text-zinc-400">
                        Novas organizações
                      </p>
                      <p className="mt-2 text-xl font-semibold text-white tabular-nums">
                        {n(report?.period?.newBarbershops)}
                      </p>
                      <p className="mt-1 text-[10px] text-zinc-400">
                        No período selecionado
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                      <p className="text-[10px] text-zinc-400">
                        Conversas por resolver
                      </p>
                      <p className="mt-2 text-xl font-semibold text-white tabular-nums">
                        {n(report?.period?.openSupportConversations)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSection('support')}
                        className="mt-1 inline-flex min-h-11 items-center text-[10px] font-semibold text-emerald-200"
                      >
                        Abrir suporte
                        <ArrowUpRight className="ml-1 inline size-3" />
                      </button>
                    </div>
                  </div>
                </Panel>
                <Panel className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                        Atividade
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        Últimas ações
                      </h3>
                    </div>
                    <FileText className="size-4 text-zinc-400" />
                  </div>
                  <div className="mt-4 space-y-3">
                    {overview.activity.slice(0, 5).map((event, index) => (
                      <div
                        key={event.action + event.createdAt + index}
                        className="flex gap-3"
                      >
                        <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#202020]">
                          <Activity className="size-3 text-zinc-400" />
                        </span>
                        <div className="min-w-0 flex-1 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
                          <p className="text-xs font-medium text-zinc-300">
                            {event.label}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                            {event.entityLabel}
                            {event.detail ? ' · ' + event.detail : ''}
                          </p>
                          <p className="mt-1 text-[9px] text-zinc-400">
                            {dateTime(event.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                    {overview.activity.length === 0 ? (
                      <p className="py-5 text-center text-xs text-zinc-400">
                        Ainda não há atividade registada.
                      </p>
                    ) : null}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(18rem,.85fr)]">
                <Panel className="p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Clientes</p>
                      <h3 className="mt-1 text-base font-semibold text-white">Organizações recentes</h3>
                    </div>
                    <button type="button" onClick={() => setSection('organizations')} className="inline-flex min-h-11 items-center gap-1 text-[11px] font-semibold text-emerald-200">
                      Ver todas <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 divide-y divide-white/[.055]">
                    {overview.recentShops.slice(0, 5).map((shop) => (
                      <div key={shop.id} className="flex min-w-0 items-center gap-3 py-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/[.07] bg-[#202020] text-zinc-400">
                          <Building2 className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-zinc-200">{shop.name}</p>
                          <p className="mt-1 truncate text-[10px] text-zinc-400">
                            {shop.slug ? '/' + shop.slug : shop.id.slice(0, 8)} · {shortDate(shop.created_at)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-white/[.08] bg-[#202020] px-2 py-1 text-[9px] font-medium text-zinc-400">
                          {planName(shop.plan)}
                        </span>
                        <button type="button" onClick={() => void openShop(shop)} className="min-h-11 shrink-0 rounded-lg border border-white/[.08] px-2 text-[10px] font-semibold text-zinc-300 hover:bg-[#242424]">
                          Abrir
                        </button>
                      </div>
                    ))}
                    {overview.recentShops.length === 0 ? (
                      <p className="py-8 text-center text-xs text-zinc-400">Ainda não existem barbearias registadas.</p>
                    ) : null}
                  </div>
                </Panel>
                <Panel className="p-4 sm:p-5">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Ações diretas</p>
                    <h3 className="mt-1 text-base font-semibold text-white">O que precisas de fazer?</h3>
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                    {[
                      { title: 'Criar cliente', description: 'Conta, barbearia e convite.', target: 'provisioning' as const, icon: UserPlus },
                      { title: 'Gerir planos', description: 'Preços e características comerciais.', target: 'plans' as const, icon: Layers },
                      { title: 'Ver pagamentos', description: 'Propostas e contratos Enterprise.', target: 'enterprise' as const, icon: CircleDollarSign },
                      { title: 'Abrir suporte', description: 'Conversas e pedidos de ajuda.', target: 'support' as const, icon: LifeBuoy },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button key={item.target} type="button" onClick={() => setSection(item.target)} className="group flex min-h-16 items-center gap-3 rounded-xl border border-white/[.07] bg-[#101010] px-3 text-left transition-colors hover:border-white/[.13] hover:bg-[#202020]">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#202020] text-emerald-200">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-zinc-200">{item.title}</span>
                            <span className="mt-1 block text-[10px] text-zinc-400">{item.description}</span>
                          </span>
                          <ChevronRight className="size-3.5 text-zinc-400 group-hover:text-zinc-300" />
                        </button>
                      );
                    })}
                  </div>
                </Panel>
              </div>
              <p className="text-right text-[10px] text-zinc-400">
                Atualizado {dateTime(overview.generatedAt)} · Totais obtidos dos
                serviços de produção disponíveis.
              </p>
            </div>
          ) : null}

          {overview && section === 'organizations' ? (
            <div className="space-y-5">
              <Heading
                eyebrow="Gestão de tenants"
                title="Organizações"
                description="Pesquisa e acompanha as barbearias, os planos atribuídos e os indicadores operacionais."
                action={
                  <button
                    type="button"
                    onClick={() => openProvisioning()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#36E6A0] px-3 text-xs font-semibold text-[#101010] hover:bg-[#9AF2C7]"
                  >
                    <UserPlus className="size-3.5" />
                    Criar cliente
                  </button>
                }
              />
              <Panel className="p-4 sm:p-5">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void load(search);
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Nome, slug ou ID…"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] pl-10 pr-3 text-sm text-white outline-none focus:border-emerald-300/30"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-11 rounded-xl bg-emerald-300 px-5 text-xs font-bold text-[#07120d] hover:bg-emerald-200"
                  >
                    Pesquisar organizações
                  </button>
                </form>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <p className="text-xs text-zinc-400">
                    {overview.recentShops.length} resultados apresentados
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    Até 30 resultados por pesquisa
                  </p>
                </div>
                <div className="mt-3 divide-y divide-white/[0.055]">
                  {overview.recentShops.map((shop) => (
                    <div
                      key={shop.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/[0.07] bg-[#202020] text-zinc-400">
                          <Building2 className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-200">
                            {shop.name}
                          </p>
                          <p className="mt-1 truncate font-mono text-[10px] text-zinc-400">
                            {shop.slug ? '/' + shop.slug : shop.id}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-400">
                            Criada em {shortDate(shop.created_at)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span className="rounded-full border border-white/10 bg-[#202020] px-2.5 py-1 text-[10px] font-semibold text-zinc-300">
                          {planName(shop.plan)}
                        </span>
                        {shop.assigned ? (
                          <span className="text-[10px] text-zinc-400">
                            Atribuído
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void openShop(shop)}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-[11px] font-semibold text-zinc-300 hover:border-white/[0.08] hover:bg-[#202020]"
                        >
                          Abrir ficha
                          <ChevronRight className="size-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {overview.recentShops.length === 0 ? (
                    <div className="py-12 text-center text-xs text-zinc-400">
                      Não foram encontradas organizações.
                    </div>
                  ) : null}
                </div>
              </Panel>
            </div>
          ) : null}

          {overview && section === 'clients' ? (
            <div className="space-y-5">
              <Heading
                eyebrow="Gestão global de contas"
                title="Clientes"
                description="Pesquisa contas de cliente em toda a plataforma, consulta a barbearia associada e corrige dados de contacto sem alterar credenciais ou histórico."
                action={
                  <button
                    type="button"
                    onClick={() => openProvisioning()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#36E6A0] px-3 text-xs font-semibold text-[#101010] hover:bg-[#9AF2C7]"
                  >
                    <UserPlus className="size-3.5" />
                    Criar cliente
                  </button>
                }
              />
              <Panel className="p-4 sm:p-5">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void loadClients(clientSearch.trim());
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      value={clientSearch}
                      onChange={(event) => setClientSearch(event.target.value)}
                      placeholder="Nome, email, telemóvel ou ID…"
                      maxLength={80}
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] pl-10 pr-3 text-sm text-white outline-none focus:border-emerald-300/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={clientsLoading}
                    className="min-h-11 rounded-xl bg-emerald-300 px-5 text-xs font-bold text-[#07120d] hover:bg-emerald-200 disabled:opacity-50"
                  >
                    {clientsLoading ? 'A pesquisar…' : 'Pesquisar clientes'}
                  </button>
                </form>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-zinc-400">
                    {n(clientsTotal)} contas de cliente · {clients.length} resultados apresentados
                  </p>
                  <p className="text-[10px] text-zinc-400">Até 50 resultados por pesquisa</p>
                </div>
                {clientsError ? (
                  <div className="mt-4 rounded-xl border border-rose-300/15 bg-rose-300/[.06] p-3 text-xs text-rose-200">
                    {clientsError}
                  </div>
                ) : null}
                <div className="mt-3 divide-y divide-white/[.055]">
                  {clients.map((client) => (
                    <div
                      key={client.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[.07] bg-[#202020] text-zinc-400">
                          <Users className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-200">
                            {client.name_complete}
                          </p>
                          <p className="mt-1 break-all text-[10px] text-zinc-400">
                            {client.email || 'Sem email'} · {client.num_phone || 'Sem telemóvel'}
                          </p>
                          <p className="mt-1 truncate text-[10px] text-zinc-400">
                            {client.barbershop
                              ? 'Associado a ' + client.barbershop.name
                              : 'Sem barbearia associada'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        <span className="rounded-full border border-white/10 bg-[#202020] px-2.5 py-1 text-[10px] text-zinc-400">
                          {shortDate(client.created_at)}
                        </span>
                        {client.barbershop ? (
                          <button
                            type="button"
                            onClick={() =>
                              void openShop({
                                id: client.barbershop!.id,
                                name: client.barbershop!.name,
                                slug: client.barbershop!.slug,
                                created_at: client.created_at,
                                plan: 'free',
                                assigned: false,
                                expires_at: null,
                              })
                            }
                            className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 hover:bg-[#202020]"
                          >
                            Abrir barbearia
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openProvisioning(client.email ?? '')}
                            disabled={!client.email}
                            title={!client.email ? 'Este cliente não tem um email de acesso registado.' : undefined}
                            className="min-h-11 rounded-xl border border-emerald-300/20 px-3 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-300/[.06] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Preparar barbearia
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openClientEditor(client)}
                          className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 hover:bg-[#202020]"
                        >
                          Editar contacto
                        </button>
                      </div>
                    </div>
                  ))}
                  {clientsLoading && clients.length === 0 ? (
                    <div className="py-12 text-center text-xs text-zinc-400">A carregar clientes…</div>
                  ) : null}
                  {!clientsLoading && clients.length === 0 && !clientsError ? (
                    <div className="py-12 text-center text-xs text-zinc-400">
                      Não foram encontrados clientes com estes critérios.
                    </div>
                  ) : null}
                </div>
                {clientsTotal > clients.length ? (
                  <p className="mt-3 text-[10px] text-zinc-400">
                    Existem mais contas. Refina a pesquisa para encontrar clientes específicos.
                  </p>
                ) : null}
              </Panel>
            </div>
          ) : null}

          {overview && section === 'moderation' ? (
            <div className="space-y-5">
              <Heading
                eyebrow="Proteção da plataforma"
                title="Moderação operacional"
                description="Aplica restrições reversíveis a um tenant: ocultar do diretório público ou suspender temporariamente novas marcações online."
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Metric
                  label="Organizações"
                  value={n(overview.stats.barbershops)}
                  note="O estado individual é verificado antes de cada alteração."
                  icon={Building2}
                />
                <Metric
                  label="Auditoria"
                  value="Ativa"
                  note="Cada ação exige motivo e fica no registo administrativo."
                  icon={ShieldCheck}
                  tone="good"
                />
              </div>
              <Panel className="p-4 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Seleciona uma organização
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Abre a ficha para rever o estado atual antes de aplicar
                      uma restrição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('organizations')}
                    className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-emerald-200"
                  >
                    Pesquisar todas
                    <ArrowRight className="size-3.5" />
                  </button>
                </div>
                <div className="mt-4 grid gap-2 md:grid-cols-2">
                  {overview.recentShops.slice(0, 8).map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => void openShop(shop)}
                      className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#101010] p-3 text-left transition-colors hover:border-white/[0.08] hover:bg-[#202020]"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#202020] text-zinc-400">
                        <Building2 className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-zinc-200">
                          {shop.name}
                        </span>
                        <span className="mt-1 block text-[10px] text-zinc-400">
                          {planName(shop.plan)} ·{' '}
                          {shop.slug ?? shop.id.slice(0, 8)}
                        </span>
                      </span>
                      <ChevronRight className="size-3.5 text-zinc-400" />
                    </button>
                  ))}
                  {overview.recentShops.length === 0 ? (
                    <p className="col-span-full py-8 text-center text-xs text-zinc-400">
                      Sem organizações para moderar.
                    </p>
                  ) : null}
                </div>
              </Panel>
            </div>
          ) : null}

          {overview && section === 'incidents' ? (
            <div className="space-y-5">
              <Heading
                eyebrow="Fiabilidade"
                title="Incidentes e diagnóstico"
                description="Deteta problemas de disponibilidade, erros HTTP, latência elevada e integrações externas."
                action={
                  <button
                    type="button"
                    onClick={() => void load(search)}
                    disabled={refreshing}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-semibold text-zinc-300 hover:bg-[#202020] disabled:opacity-50"
                  >
                    <RefreshCw className={'size-3.5 ' + (refreshing ? 'animate-spin' : '')} />
                    Atualizar diagnóstico
                  </button>
                }
              />
              {health ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric
                      label="Pedidos API · 24h"
                      value={n(health.metrics.requests24h)}
                      note="Registos de telemetria disponíveis."
                      icon={Activity}
                    />
                    <Metric
                      label="Erros de servidor"
                      value={n(health.metrics.errors5xx24h)}
                      note="Respostas HTTP 5xx."
                      icon={AlertCircle}
                      tone={health.metrics.errors5xx24h > 0 ? 'danger' : 'good'}
                    />
                    <Metric
                      label="Taxa de erro"
                      value={
                        health.metrics.errorRate.toLocaleString('pt-PT', {
                          maximumFractionDigits: 2,
                        }) + '%'
                      }
                      note="Erros de servidor / pedidos."
                      icon={Activity}
                      tone={health.metrics.errorRate > 2 ? 'warning' : 'good'}
                    />
                    <Metric
                      label="Latência p95"
                      value={health.metrics.p95LatencyMs + ' ms'}
                      note={'Média ' + health.metrics.avgLatencyMs + ' ms.'}
                      icon={Gauge}
                      tone={
                        health.metrics.p95LatencyMs > 1500
                          ? 'warning'
                          : 'default'
                      }
                    />
                  </div>
                  <Panel className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Verificações de serviços
                        </h3>
                        <p className="mt-1 text-xs text-zinc-400">
                          Estado de dependências e tabelas essenciais.
                        </p>
                      </div>
                      <Status value={health.overall} />
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {health.checks.map((check) => (
                        <div
                          key={check.id}
                          className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-medium text-zinc-300">
                              {check.label}
                            </p>
                            <span
                              className={
                                'text-[9px] font-semibold uppercase ' +
                                (check.ok
                                  ? 'text-emerald-300'
                                  : check.critical
                                    ? 'text-rose-300'
                                    : 'text-amber-300')
                              }
                            >
                              {check.ok
                                ? 'OK'
                                : check.status === 'not_configured'
                                  ? 'Não configurado'
                                  : 'Falha'}
                            </span>
                          </div>
                          <p className="mt-2 text-[10px] leading-5 text-zinc-400">
                            {check.detail ?? 'Ligação verificada.'}
                          </p>
                          <p className="mt-1 font-mono text-[9px] text-zinc-400">
                            {check.durationMs} ms
                          </p>
                        </div>
                      ))}
                    </div>
                  </Panel>
                  <Panel className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Erros HTTP recentes
                        </h3>
                        <p className="mt-1 text-xs text-zinc-400">
                          Registos sem corpos de pedido nem dados pessoais.
                        </p>
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {
                          health.logs.filter((log) => log.statusCode >= 500)
                            .length
                        }{' '}
                        erros carregados
                      </span>
                    </div>
                    <div className="mt-4 space-y-2">
                      {health.logs
                        .filter((log) => log.statusCode >= 500)
                        .slice(0, 12)
                        .map((log) => (
                          <div
                            key={log.id}
                            className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#101010] p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-rose-300/10 px-2 py-1 font-mono text-[10px] text-rose-200">
                                  {log.statusCode}
                                </span>
                                <span className="font-mono text-[10px] text-zinc-400">
                                  {log.method}
                                </span>
                                <code className="break-all text-[11px] text-zinc-300">
                                  {log.route}
                                </code>
                              </div>
                              <p className="mt-1 break-all font-mono text-[9px] text-zinc-400">
                                {log.requestId}
                                {log.errorCode ? ' · ' + log.errorCode : ''}
                              </p>
                            </div>
                            <div className="shrink-0 text-left sm:text-right">
                              <p className="text-[10px] text-zinc-400">
                                {log.durationMs} ms
                              </p>
                              <p className="mt-1 text-[9px] text-zinc-400">
                                {dateTime(log.createdAt)}
                              </p>
                            </div>
                          </div>
                        ))}
                      {!health.logs.some((log) => log.statusCode >= 500) ? (
                        <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-zinc-400">
                          Não foram encontrados erros 5xx nos registos
                          carregados.
                        </div>
                      ) : null}
                    </div>
                  </Panel>
                </>
              ) : (
                <Panel className="p-8 text-center">
                  <Server className="mx-auto size-6 text-zinc-400" />
                  <p className="mt-3 text-sm font-semibold text-zinc-300">
                    Telemetria indisponível
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    A API de observabilidade não devolveu dados. Abre o
                    diagnóstico para verificar o serviço e as migrações.
                  </p>
                  <button
                    type="button"
                    onClick={() => void load(search)}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-semibold text-zinc-300"
                  >
                    Tentar novamente
                    <RefreshCw className="size-3" />
                  </button>
                </Panel>
              )}
            </div>
          ) : null}

          {section === 'promotions' ? (
            <Panel>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Gift className="size-4 text-emerald-300" />
                    <h2 className="text-lg font-semibold text-white">Campanha Ano Novo 2027</h2>
                  </div>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
                    Gere a ativação do código promocional. O estado administrativo não contorna a janela de adesão nem as verificações de novos clientes.
                  </p>
                </div>
                <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${newYearCampaignEnabled ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-[#101010] text-zinc-400'}`}>
                  <span className={`size-1.5 rounded-full ${newYearCampaignEnabled ? 'bg-emerald-300' : 'bg-zinc-500'}`} />
                  {newYearCampaignLoading ? 'A carregar' : newYearCampaignEnabled ? 'Ativa' : 'Desativada'}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-white/[0.07] bg-[#101010] p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Código obrigatório</p>
                  <p className="mt-2 font-mono text-lg font-semibold tracking-wider text-emerald-200">NEW2027</p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#101010] p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Preço promocional</p>
                  <p className="mt-2 text-lg font-semibold text-white">4,50 €/mês</p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#101010] p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Duração</p>
                  <p className="mt-2 text-lg font-semibold text-white">3 pagamentos</p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#101010] p-4">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-400">Depois da campanha</p>
                  <p className="mt-2 text-lg font-semibold text-white">9,90 €/mês</p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#101010] p-4">
                <p className="text-xs font-semibold text-zinc-200">Condições de utilização</p>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-zinc-400">
                  <li>• Apenas novas contas elegíveis, sem histórico de subscrição paga, trial, pedido pago, cliente Stripe ou conta de faturação anterior.</li>
                  <li>• Exclusivo para o plano Pro mensal, entre 1 e 15 de janeiro de 2027 (Europe/Lisbon).</li>
                  <li>• NEW2027 é obrigatório na primeira adesão. Os pagamentos promocionais seguintes são associados à subscrição após confirmação manual.</li>
                  <li>• Desativar a campanha bloqueia novas adesões, sem retirar os ciclos já atribuídos a clientes elegíveis.</li>
                  <li>• Não altera subscrições existentes e não utiliza Stripe.</li>
                </ul>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-xl text-xs leading-5 text-zinc-400">
                  {newYearCampaignEnabled
                    ? 'A campanha está autorizada na plataforma. NEW2027 só é aceite durante a janela definida e após validação de elegibilidade.'
                    : 'A campanha está bloqueada. Ativa-a aqui quando quiseres permitir a utilização de NEW2027.'}
                </p>
                <button
                  type="button"
                  disabled={newYearCampaignLoading || newYearCampaignSaving}
                  onClick={() => void changeNewYearCampaign()}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-50 ${newYearCampaignEnabled ? 'border border-red-400/20 bg-red-400/10 text-red-200 hover:bg-red-400/15' : 'bg-emerald-300 text-zinc-950 hover:bg-emerald-200'}`}
                >
                  {newYearCampaignSaving ? 'A guardar…' : newYearCampaignEnabled ? 'Desativar campanha' : 'Ativar campanha'}
                </button>
              </div>
            </Panel>
          ) : null}

          {section === 'finance' ? <PlatformAdminConsole initialTab="payments" /> : null}
          {section === 'enterprise' ? <EnterprisePricingConsole /> : null}
          {section === 'plans' ? <PlanCatalogAdmin /> : null}
          {section === 'provisioning' ? (
            <AssistedProvisioningAdmin initialEmail={provisioningPrefillEmail} />
          ) : null}
          {section === 'websites' ? <CustomWebsitesAdmin /> : null}
          {section === 'loyalty' ? <LoyaltyPointsConsole /> : null}
          {section === 'maintenance' ? <MaintenanceAdmin /> : null}
          {section === 'reports' ? <PlatformReportsPage /> : null}
          {section === 'support' ? <SupportInbox /> : null}
          {section === 'communications' ? <CommunicationsConsole /> : null}
          {section === 'changelog' ? <ChangelogConsole /> : null}
          {section === 'high_risk' ? <HighRiskConsole /> : null}

          <footer className="mt-8 flex flex-col gap-2 border-t border-white/[0.05] py-4 text-[10px] text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
            <span>Silentra Admin · Control plane</span>
            <span>Dados operacionais privados · Acesso restrito</span>
          </footer>
        </div>
      </div>

      {selectedClient ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingClient) setSelectedClient(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-dialog-title"
            className="w-full max-w-lg rounded-t-[28px] border border-white/10 bg-[#191919] p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-zinc-400">Conta de cliente</p>
                <h2 id="client-dialog-title" className="mt-1 text-lg font-semibold text-white">
                  Editar contacto
                </h2>
                <p className="mt-1 break-all text-xs text-zinc-400">{selectedClient.email || selectedClient.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                disabled={savingClient}
                aria-label="Fechar edição de cliente"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-5 space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Nome completo</span>
                <input
                  value={clientNameDraft}
                  onChange={(event) => setClientNameDraft(event.target.value)}
                  maxLength={150}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm text-white outline-none focus:border-emerald-300/30"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Telemóvel</span>
                <input
                  type="tel"
                  value={clientPhoneDraft}
                  onChange={(event) => setClientPhoneDraft(event.target.value)}
                  maxLength={25}
                  placeholder="+351 9xx xxx xxx"
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-sm text-white outline-none focus:border-emerald-300/30"
                />
              </label>
              <p className="text-[10px] leading-5 text-zinc-400">
                O email de autenticação e a palavra-passe não são alterados. A edição fica registada na auditoria.
              </p>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                disabled={savingClient}
                className="min-h-11 rounded-xl border border-white/10 px-4 text-xs font-semibold text-zinc-300 disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void saveClientProfile()}
                disabled={savingClient || clientNameDraft.trim().length < 2}
                className="min-h-11 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-[#07120d] disabled:opacity-40"
              >
                {savingClient ? 'A guardar…' : 'Guardar alterações'}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {selectedShop ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedShop(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="shop-dialog-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] border border-white/10 bg-[#191919] p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-emerald-300/[0.07] text-emerald-200">
                  <Building2 className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    Ficha da organização
                  </p>
                  <h2
                    id="shop-dialog-title"
                    className="mt-1 truncate text-lg font-semibold text-white"
                  >
                    {selectedShop.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShop(null)}
                aria-label="Fechar ficha"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:bg-[#202020] hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            {detailLoading ? (
              <div className="mt-5 h-44 animate-pulse rounded-2xl bg-[#202020]" />
            ) : null}
            {details ? (
              <>
                <nav
                  className="mt-5 grid grid-cols-2 gap-2"
                  aria-label="Separadores da organização"
                >
                  <button
                    type="button"
                    onClick={() => setShopTab('profile')}
                    className={
                      'min-h-11 rounded-xl border text-xs font-semibold ' +
                      (shopTab === 'profile'
                        ? 'border-emerald-300/25 bg-[#292929] text-emerald-100'
                        : 'border-white/[0.07] text-zinc-400')
                    }
                  >
                    Geral
                  </button>
                  <button
                    type="button"
                    onClick={() => setShopTab('commercial')}
                    className={
                      'min-h-11 rounded-xl border text-xs font-semibold ' +
                      (shopTab === 'commercial'
                        ? 'border-emerald-300/25 bg-[#292929] text-emerald-100'
                        : 'border-white/[0.07] text-zinc-400')
                    }
                  >
                    Comercial
                  </button>
                </nav>
                {shopTab === 'profile' ? (
                  <>
                    <div className="mt-5 grid gap-2 sm:grid-cols-3">
                      {[
                        ['Plano', planName(details.plan.effective)],
                        ['Equipa', n(details.metrics.members)],
                        [
                          'Marcações hoje',
                          n(details.metrics.todayAppointments),
                        ],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3"
                        >
                          <p className="text-[10px] text-zinc-400">{label}</p>
                          <p className="mt-1 text-base font-semibold text-white">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3">
                        <p className="text-[10px] text-zinc-400">
                          Proprietário
                        </p>
                        <p className="mt-1 text-xs font-medium text-zinc-200">
                          {details.owner?.name_complete ?? 'Não identificado'}
                        </p>
                        <p className="mt-1 break-all text-[10px] text-zinc-400">
                          {details.owner?.email ?? 'Sem email disponível'}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3">
                        <p className="text-[10px] text-zinc-400">Subscrição</p>
                        <p className="mt-1 text-xs font-medium text-zinc-200">
                          {details.plan.subscription?.status ??
                            'Sem subscrição ativa'}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-400">
                          Expira:{' '}
                          {shortDate(
                            details.plan.subscription?.current_period_end,
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-xs font-semibold text-zinc-200">Acessos à barbearia</h3>
                          <p className="mt-1 text-[10px] leading-5 text-zinc-400">
                            Consulta os membros existentes e revoga apenas o acesso a esta organização. As contas e o histórico mantêm-se.
                          </p>
                        </div>
                        <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-zinc-300">
                          {details.members.length}
                        </span>
                      </div>
                      {details.members.length ? (
                        <div className="mt-3 divide-y divide-white/[0.06]">
                          {details.members.map((member) => {
                            const roleLabel =
                              member.role === 'owner' ? 'Proprietário' :
                              member.role === 'admin' ? 'Administrador' :
                              member.role === 'manager' ? 'Gestor' :
                              member.role === 'professional' || member.role === 'barber' ? 'Profissional' :
                              member.role === 'reception' || member.role === 'receptionist' ? 'Receção' :
                              member.role === 'staff' ? 'Equipa' : member.role;
                            return (
                              <div key={member.id} className="py-3">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-medium text-zinc-200">
                                      {member.name_complete || member.email || 'Membro sem nome'}
                                    </p>
                                    <p className="mt-1 break-all text-[10px] text-zinc-400">
                                      {member.email || 'Sem email'} <span className="mx-1.5">·</span>{roleLabel}
                                    </p>
                                  </div>
                                  {member.role === 'owner' ? (
                                    <span className="min-h-11 shrink-0 self-start rounded-lg border border-emerald-300/15 px-3 py-2 text-[10px] font-medium text-emerald-200 sm:self-center">
                                      Acesso protegido
                                    </span>
                                  ) : memberToRemoveId === member.id ? (
                                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                                      <span className="text-[10px] text-zinc-400">Revogar acesso?</span>
                                      <button
                                        type="button"
                                        onClick={() => setMemberToRemoveId(null)}
                                        disabled={removingMemberId === member.id}
                                        className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 disabled:opacity-40"
                                      >
                                        Cancelar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void removeMemberAccess(member.id)}
                                        disabled={Boolean(removingMemberId)}
                                        className="min-h-11 rounded-xl border border-rose-400/20 bg-rose-400/[.08] px-3 text-[10px] font-semibold text-rose-200 disabled:opacity-40"
                                      >
                                        {removingMemberId === member.id ? 'A revogar…' : 'Confirmar'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setMemberToRemoveId(member.id)}
                                      disabled={Boolean(removingMemberId)}
                                      className="min-h-11 shrink-0 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 hover:bg-[#202020] disabled:opacity-40"
                                    >
                                      Revogar acesso
                                    </button>
                                  )}
                                </div>
                                {memberToRemoveId === member.id && member.role !== 'owner' ? (
                                  <p className="mt-2 text-[10px] leading-5 text-rose-200/80">
                                    A conta continuará ativa, mas passará a cliente e perderá os acessos e permissões desta barbearia.
                                  </p>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-zinc-400">Ainda não existem membros com acesso a esta barbearia.</p>
                      )}
                    </div>
                    <div className="mt-4 rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-xs font-semibold text-zinc-200">Profissionais</h3>
                          <p className="mt-1 text-[10px] leading-5 text-zinc-400">
                            Gere o estado dos profissionais sem apagar o respetivo histórico de marcações.
                          </p>
                        </div>
                        <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-zinc-300">
                          {details.professionals.length}
                        </span>
                      </div>
                      {details.professionals.length ? (
                        <div className="mt-3 divide-y divide-white/[0.06]">
                          {details.professionals.map((professional) => {
                            const editingName = editingProfessionalId === professional.id;
                            const savingName = savingProfessionalNameId === professional.id;
                            return (
                              <div
                                key={professional.id}
                                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0 flex-1">
                                  {editingName ? (
                                    <label className="block min-w-0 space-y-1">
                                      <span className="text-[10px] font-medium text-zinc-400">
                                        Nome do profissional
                                      </span>
                                      <input
                                        autoFocus
                                        value={professionalNameDraft}
                                        onChange={(event) => setProfessionalNameDraft(event.target.value)}
                                        maxLength={120}
                                        onKeyDown={(event) => {
                                          if (event.key === 'Enter') {
                                            event.preventDefault();
                                            void saveProfessionalName(professional.id);
                                          }
                                          if (event.key === 'Escape') {
                                            setEditingProfessionalId(null);
                                            setProfessionalNameDraft('');
                                          }
                                        }}
                                        className="min-h-11 w-full max-w-sm rounded-lg border border-white/10 bg-[#101010] px-3 text-xs text-zinc-100 outline-none focus:border-emerald-300/35"
                                      />
                                    </label>
                                  ) : (
                                    <p className="truncate text-xs font-medium text-zinc-200">
                                      {professional.name}
                                    </p>
                                  )}
                                  <p className="mt-1 text-[10px] text-zinc-400">
                                    Comissão: {professional.commission_percentage ?? 100}%
                                    <span className="mx-1.5">·</span>
                                    <span className={professional.active ? 'text-emerald-200' : 'text-zinc-400'}>
                                      {professional.active ? 'Ativo' : 'Inativo'}
                                    </span>
                                  </p>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  {editingName ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingProfessionalId(null);
                                          setProfessionalNameDraft('');
                                        }}
                                        disabled={savingName}
                                        className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 disabled:opacity-40"
                                      >
                                        Cancelar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void saveProfessionalName(professional.id)}
                                        disabled={savingName || professionalNameDraft.trim().length < 2}
                                        className="min-h-11 rounded-xl bg-emerald-300 px-3 text-[10px] font-bold text-[#07120d] disabled:opacity-40"
                                      >
                                        {savingName ? 'A guardar…' : 'Guardar nome'}
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProfessionalId(professional.id);
                                        setProfessionalNameDraft(professional.name);
                                      }}
                                      disabled={Boolean(savingProfessionalNameId)}
                                      className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-300 hover:bg-[#202020] disabled:opacity-40"
                                    >
                                      Editar nome
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateProfessional(professional.id, !professional.active)
                                    }
                                    disabled={Boolean(savingProfessionalId) || Boolean(savingProfessionalNameId) || editingName}
                                    className="min-h-11 shrink-0 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-200 hover:bg-[#202020] disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    {savingProfessionalId === professional.id
                                      ? 'A guardar…'
                                      : professional.active
                                        ? 'Desativar'
                                        : 'Reativar'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-zinc-400">
                          Ainda não existem profissionais nesta barbearia.
                        </p>
                      )}
                    </div>
                    <div className="mt-5 rounded-2xl border border-amber-300/15 bg-amber-300/[0.04] p-4">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="size-4 text-amber-200" />
                        <h3 className="text-xs font-semibold text-amber-100">
                          Moderação reversível
                        </h3>
                      </div>
                      <p className="mt-1 text-[10px] leading-5 text-zinc-400">
                        Estas ações não apagam dados nem cancelam subscrições.
                        Podem ser revertidas na mesma ficha.
                      </p>
                      <label
                        htmlFor="shop-moderation-reason"
                        className="mt-3 block text-[10px] font-semibold text-zinc-400"
                      >
                        Motivo obrigatório
                      </label>
                      <textarea
                        id="shop-moderation-reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        rows={2}
                        maxLength={300}
                        placeholder="Descreve o motivo operacional desta alteração…"
                        className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-[#101010] px-3 py-2 text-xs text-white outline-none focus:border-amber-300/30"
                      />
                      <div className="mt-3 space-y-2">
                        <div className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#101010] p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-xs font-medium text-zinc-200">
                              Visibilidade no diretório
                            </p>
                            <p className="mt-0.5 text-[10px] text-zinc-400">
                              {details.shop.is_public_in_directory
                                ? 'Visível publicamente'
                                : 'Oculta do diretório'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void moderate(
                                'directory_visibility',
                                !details.shop.is_public_in_directory,
                              )
                            }
                            disabled={Boolean(savingAction)}
                            className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-200 hover:bg-[#202020] disabled:opacity-40"
                          >
                            {savingAction ===
                            'directory_visibility:' +
                              !details.shop.is_public_in_directory
                              ? 'A guardar…'
                              : details.shop.is_public_in_directory
                                ? 'Ocultar do diretório'
                                : 'Restaurar visibilidade'}
                          </button>
                        </div>
                        <div className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#101010] p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-xs font-medium text-zinc-200">
                              Novas marcações online
                            </p>
                            <p className="mt-0.5 text-[10px] text-zinc-400">
                              {details.shop.allow_online_bookings
                                ? 'Reservas online ativas'
                                : 'Reservas online suspensas'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void moderate(
                                'online_bookings',
                                !details.shop.allow_online_bookings,
                              )
                            }
                            disabled={Boolean(savingAction)}
                            className="min-h-11 rounded-xl border border-white/10 px-3 text-[10px] font-semibold text-zinc-200 hover:bg-[#202020] disabled:opacity-40"
                          >
                            {savingAction ===
                            'online_bookings:' +
                              !details.shop.allow_online_bookings
                              ? 'A guardar…'
                              : details.shop.allow_online_bookings
                                ? 'Suspender novas marcações'
                                : 'Reativar marcações'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                ) : null}
                {shopTab === 'commercial' ? (
                  <section className="mt-5 space-y-4">
                    <div className="rounded-2xl border border-white/[0.08] bg-[#191919] p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-100">Atribuição de plano</h3>
                          <p className="mt-1 text-[11px] leading-5 text-zinc-400">
                            Altera a oferta comercial e o perfil técnico desta barbearia. As alterações respeitam a faturação existente e ficam registadas na auditoria.
                          </p>
                        </div>
                        <Layers className="size-4 shrink-0 text-zinc-400" />
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1.5 sm:col-span-2">
                          <span className="text-[10px] font-medium text-zinc-400">Oferta</span>
                          <select
                            value={selectedPlanOfferId}
                            onChange={(event) => setSelectedPlanOfferId(event.target.value)}
                            className="min-h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-zinc-100 outline-none focus:border-emerald-400/40"
                          >
                            <option value="">Escolher oferta</option>
                            {planOffers.map((offer) => (
                              <option key={offer.id} value={offer.id}>
                                {offer.name} · {planName(offer.tier)}
                                {offer.pricing_mode === 'quote' ? ' · Sob orçamento' : offer.pricing_mode === 'free' ? ' · Gratuito' : offer.monthly_price_eur === null ? '' : ' · ' + eur(offer.monthly_price_eur) + '/mês'}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1.5">
                          <span className="text-[10px] font-medium text-zinc-400">Expira em (opcional)</span>
                          <input
                            type="datetime-local"
                            value={planExpiry}
                            onChange={(event) => setPlanExpiry(event.target.value)}
                            className="min-h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-zinc-100 outline-none focus:border-emerald-400/40"
                          />
                        </label>
                        <label className="space-y-1.5">
                          <span className="text-[10px] font-medium text-zinc-400">Motivo (opcional)</span>
                          <input
                            value={planReason}
                            onChange={(event) => setPlanReason(event.target.value)}
                            maxLength={500}
                            placeholder="Ex.: Oferta de fundador"
                            className="min-h-11 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-zinc-100 outline-none focus:border-emerald-400/40"
                          />
                        </label>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-[10px] text-zinc-400">
                          Atual: {planName(details.plan.effective)} · {details.plan.source}
                        </p>
                        <button
                          type="button"
                          onClick={() => void assignPlan()}
                          disabled={savingPlanAssignment || !selectedPlanOfferId || !planOffers.length}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#36E6A0] px-3.5 text-xs font-semibold text-[#101010] hover:bg-[#9AF2C7] disabled:opacity-40"
                        >
                          {savingPlanAssignment ? 'A guardar…' : 'Guardar oferta'}
                        </button>
                      </div>
                      {!planOffers.length ? (
                        <p className="mt-2 text-[10px] text-zinc-400">O catálogo ainda não está disponível. Confirma a migração de planos no ambiente de preview.</p>
                      ) : null}
                    </div>
                    {!details.commercial?.available ? (
                      <div className="rounded-2xl border border-amber-300/15 bg-amber-300/[0.04] p-4 text-xs leading-5 text-amber-100">
                        Os módulos comerciais ainda não estão disponíveis nesta
                        base de dados. Confirma a integração e as migrações das
                        Fases 2–4.
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3">
                            <p className="text-[10px] text-zinc-400">
                              Plano efetivo
                            </p>
                            <p className="mt-1 text-sm font-semibold text-white">
                              {planName(details.plan.effective)}
                            </p>
                            <p className="mt-1 text-[10px] text-zinc-400">
                              Origem: {details.plan.source}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-3">
                            <p className="text-[10px] text-zinc-400">
                              Subscrição Stripe
                            </p>
                            <p className="mt-1 text-sm font-semibold text-white">
                              {details.commercial.stripe?.status ??
                                'Sem registo Stripe'}
                            </p>
                            <p className="mt-1 break-all text-[10px] text-zinc-400">
                              {details.commercial.stripe?.priceId ?? '—'}
                            </p>
                          </div>
                        </div>
                        <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold text-zinc-200">
                              Contrato atual
                            </h3>
                            <Link
                              href="/silentra-admin"
                              className="text-[10px] font-semibold text-emerald-200"
                            >
                              Abrir contratos
                            </Link>
                          </div>
                          {details.commercial.contract ? (
                            <>
                              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Contrato
                                  </p>
                                  <p className="text-sm font-semibold">
                                    #
                                    {
                                      details.commercial.contract
                                        .contract_number
                                    }
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Estado
                                  </p>
                                  <p className="text-sm font-semibold">
                                    {details.commercial.contract.status}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Preço atual
                                  </p>
                                  <p className="text-sm font-semibold">
                                    {eur(
                                      details.commercial.contract
                                        .recurring_amount_cents / 100,
                                    )}{' '}
                                    /{' '}
                                    {details.commercial.contract
                                      .billing_interval === 'year'
                                      ? 'ano'
                                      : 'mês'}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Profissionais faturáveis
                                  </p>
                                  <p className="text-sm font-semibold">
                                    {
                                      details.commercial.contract
                                        .professionals_contracted
                                    }
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Localizações faturáveis
                                  </p>
                                  <p className="text-sm font-semibold">
                                    {
                                      details.commercial.contract
                                        .locations_contracted
                                    }
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Descontos
                                  </p>
                                  <p className="text-sm font-semibold">
                                    {eur(
                                      details.commercial.contract
                                        .discount_amount_cents / 100,
                                    )}
                                  </p>
                                </div>
                              </div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Extras contratados
                                  </p>
                                  {(
                                    details.commercial.currentVersion
                                      ?.pricing_result.lines ?? []
                                  )
                                    .filter(
                                      (line) =>
                                        ![
                                          'base',
                                          'locations',
                                          'professionals',
                                        ].includes(line.category),
                                    )
                                    .map((line) => (
                                      <p
                                        key={line.name}
                                        className="mt-1 text-[10px] text-zinc-400"
                                      >
                                        {line.name} × {line.quantity} ·{' '}
                                        {eur(line.totalCents / 100)}
                                      </p>
                                    ))}
                                  {!(
                                    details.commercial.currentVersion
                                      ?.pricing_result.lines ?? []
                                  ).some(
                                    (line) =>
                                      ![
                                        'base',
                                        'locations',
                                        'professionals',
                                      ].includes(line.category),
                                  ) && (
                                    <p className="mt-1 text-[10px] text-zinc-400">
                                      Sem extras.
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[10px] text-zinc-400">
                                    Descontos aplicados
                                  </p>
                                  {(
                                    details.commercial.currentVersion
                                      ?.pricing_result.discounts ?? []
                                  ).map((discount) => (
                                    <p
                                      key={discount.name}
                                      className="mt-1 text-[10px] text-emerald-200"
                                    >
                                      {discount.name} · −
                                      {eur(discount.amountCents / 100)}
                                    </p>
                                  ))}
                                  {!(
                                    details.commercial.currentVersion
                                      ?.pricing_result.discounts ?? []
                                  ).length && (
                                    <p className="mt-1 text-[10px] text-zinc-400">
                                      Sem descontos aplicados.
                                    </p>
                                  )}
                                </div>
                              </div>
                              <p className="mt-3 text-[10px] text-zinc-400">
                                Renovação:{' '}
                                {shortDate(
                                  details.commercial.contract.renews_at,
                                )}{' '}
                                · Pagamento:{' '}
                                {
                                  details.commercial.contract
                                    .last_payment_status
                                }
                              </p>
                            </>
                          ) : (
                            <p className="mt-3 text-xs text-zinc-400">
                              Sem contrato Enterprise registado.
                            </p>
                          )}
                        </div>
                        <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                          <h3 className="text-xs font-semibold text-zinc-200">
                            Catálogo e propostas
                          </h3>
                          <p className="mt-2 text-xs text-zinc-400">
                            Catálogo:{' '}
                            {details.commercial.catalog?.name ?? 'Sem catálogo'}{' '}
                            · {details.commercial.catalog?.status ?? '—'}
                          </p>
                          {details.commercial.quotes.length ? (
                            details.commercial.quotes
                              .slice(0, 5)
                              .map((quote) => (
                                <p
                                  key={quote.id}
                                  className="mt-2 flex flex-wrap justify-between gap-2 border-t border-white/[0.05] pt-2 text-[10px] text-zinc-400"
                                >
                                  <span>
                                    Proposta #{quote.quote_number} ·{' '}
                                    {quote.recipient_name}
                                  </span>
                                  <span>
                                    {quote.status} ·{' '}
                                    {shortDate(quote.valid_until)}
                                  </span>
                                </p>
                              ))
                          ) : (
                            <p className="mt-2 text-xs text-zinc-400">
                              Sem propostas registadas.
                            </p>
                          )}
                          <Link
                            href="/silentra-admin"
                            className="mt-3 inline-flex text-xs font-semibold text-emerald-200"
                          >
                            Abrir Enterprise Pricing{' '}
                            <ArrowUpRight className="ml-1 size-3" />
                          </Link>
                        </div>
                        <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                          <h3 className="text-xs font-semibold text-zinc-200">
                            Histórico comercial
                          </h3>
                          {details.commercial.history.length ? (
                            details.commercial.history
                              .slice(0, 8)
                              .map((event) => (
                                <p
                                  key={event.id}
                                  className="mt-2 border-t border-white/[0.05] pt-2 text-[10px] text-zinc-400"
                                >
                                  <span className="text-emerald-200">
                                    {event.label}
                                  </span>{' '}
                                  · {event.type} · {shortDate(event.created_at)}
                                  <span className="mt-1 block truncate text-zinc-400">
                                    {event.detail}
                                  </span>
                                </p>
                              ))
                          ) : (
                            <p className="mt-2 text-xs text-zinc-400">
                              Sem atividade comercial registada.
                            </p>
                          )}
                        </div>
                        <div className="rounded-2xl border border-white/[0.06] bg-[#101010] p-4">
                          <h3 className="text-xs font-semibold text-zinc-200">
                            Faturação e recebimentos
                          </h3>
                          {details.commercial.invoices.length ? (
                            details.commercial.invoices
                              .slice(0, 5)
                              .map((invoice) => (
                                <p
                                  key={invoice.id}
                                  className="mt-2 flex flex-wrap justify-between gap-2 border-t border-white/[0.05] pt-2 text-[10px] text-zinc-400"
                                >
                                  <span>
                                    {invoice.invoice_number ||
                                      invoice.external_reference}{' '}
                                    · {invoice.status}
                                  </span>
                                  <span>
                                    {eur(invoice.total_cents / 100)} · dívida{' '}
                                    {eur(invoice.amount_remaining_cents / 100)}
                                  </span>
                                </p>
                              ))
                          ) : (
                            <p className="mt-2 text-xs text-zinc-400">
                              Sem faturas registadas.
                            </p>
                          )}
                          {details.commercial.payments
                            .slice(0, 5)
                            .map((payment) => (
                              <p
                                key={payment.id}
                                className="mt-2 flex flex-wrap justify-between gap-2 border-t border-white/[0.05] pt-2 text-[10px] text-zinc-400"
                              >
                                <span>
                                  Pagamento · {payment.status} ·{' '}
                                  {payment.reference || 'sem referência'}
                                </span>
                                <span>{eur(payment.amount_cents / 100)}</span>
                              </p>
                            ))}
                        </div>
                      </>
                    )}
                  </section>
                ) : null}
              </>
            ) : null}
            {feedback ? (
              <p
                role="status"
                className="mt-3 rounded-xl border border-white/[0.07] bg-[#191919] p-3 text-xs text-zinc-300"
              >
                {feedback}
              </p>
            ) : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Link
                href="/silentra-admin"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-400/15 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-400/[0.06]"
              >
                Abrir zona de alto risco
                <LockKeyhole className="size-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedShop(null)}
                className="min-h-11 rounded-xl bg-[#292929] px-4 text-xs font-semibold text-zinc-200 hover:bg-[#292929]"
              >
                Concluído
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
