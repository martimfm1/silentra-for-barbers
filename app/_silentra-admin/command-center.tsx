'use client';

import { BarberIcon } from '@/components/BarberIcon';
import { StatItem } from '@/components/ui/stat-item';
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
  Users,
  Wrench,
  X,
} from 'lucide-react';

type Section =
  | 'overview'
  | 'organizations'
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
    allow_online_bookings: boolean;
    is_public_in_directory: boolean;
  };
  professionals: Array<{
    id: string;
    name: string;
    active: boolean;
  }>;
  plan: {
    effective: 'free' | 'pro' | 'enterprise';
    source: string;
  };
  members: Array<{
    id: string;
    role: string;
    display_name: string;
    active: boolean | null;
  }>;
};

const navGroups: NavGroup[] = [
  {
    id: 'operations',
    label: 'Operação',
    items: [
      {
        id: 'overview',
        label: 'Visão geral',
        detail: 'Fila de trabalho e estado da plataforma.',
        icon: Gauge,
      },
      {
        id: 'organizations',
        label: 'Organizações',
        detail: 'Barbearias, planos e atividade dos tenants.',
        icon: Building2,
      },
      {
        id: 'provisioning',
        label: 'Criar barbearia',
        detail: 'Conta de proprietário, barbearia e convite assistido.',
        icon: UserPlus,
      },
      {
        id: 'moderation',
        label: 'Moderação',
        detail: 'Restrições reversíveis por organização.',
        icon: ShieldCheck,
      },
      {
        id: 'support',
        label: 'Suporte',
        detail: 'Pedidos de ajuda e conversas com clientes.',
        icon: LifeBuoy,
      },
    ],
  },
  {
    id: 'finance',
    label: 'Financeiro',
    items: [
      {
        id: 'finance',
        label: 'Finanças',
        detail: 'Pagamentos, pedidos, confirmações e renovações manuais.',
        icon: CircleDollarSign,
      },
    ],
  },
  {
    id: 'commercial',
    label: 'Comercial',
    items: [
      {
        id: 'plans',
        label: 'Planos e características',
        detail: 'Ofertas, características e limites de acesso.',
        icon: Layers,
      },
      {
        id: 'promotions',
        label: 'Promoções',
        detail: 'Ativa códigos promocionais e controla a elegibilidade.',
        icon: Gift,
      },
      {
        id: 'enterprise',
        label: 'Enterprise',
        detail: 'Propostas, contratos e faturação.',
        icon: CircleDollarSign,
      },
      {
        id: 'websites',
        label: 'Sites personalizados',
        detail: 'Pedidos e projetos de websites.',
        icon: Globe2,
      },
      {
        id: 'loyalty',
        label: 'Programa de pontos',
        detail: 'Membros e ajustes de fidelização.',
        icon: Gift,
      },
      {
        id: 'reports',
        label: 'Relatórios',
        detail: 'Indicadores operacionais e comerciais.',
        icon: BarChart3,
      },
    ],
  },
  {
    id: 'platform',
    label: 'Plataforma',
    items: [
      {
        id: 'incidents',
        label: 'Incidentes',
        detail: 'Erros, integrações e disponibilidade.',
        icon: Activity,
      },
      {
        id: 'maintenance',
        label: 'Manutenção',
        detail: 'Modo de manutenção e avisos.',
        icon: Wrench,
      },
      {
        id: 'communications',
        label: 'Comunicações',
        detail: 'Comunicados e testes de email.',
        icon: MessageSquareText,
      },
      {
        id: 'changelog',
        label: 'Changelog',
        detail: 'Novidades e atualizações da Silentra.',
        icon: FileText,
      },
      {
        id: 'high_risk',
        label: 'Zona de alto risco',
        detail: 'Operações sensíveis com validações adicionais.',
        icon: ShieldAlert,
      },
    ],
  },
];
const nav: NavItem[] = navGroups.flatMap((group) => group.items);

const activeNav = 'bg-[#202020] text-[var(--text-primary)]';
const idleNav =
  'text-[var(--text-secondary)] hover:bg-[#191919] hover:text-[var(--text-primary)]';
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
    <section className={'silentra-panel ' + className}>{children}</section>
  );
}
function Metric({
  label,
  value,
  note,
  tone = 'default',
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  tone?: 'default' | 'good' | 'warning' | 'danger';
}) {
  return (
    <StatItem
      label={label}
      value={value}
      note={note}
      attention={
        tone === 'warning'
          ? 'warning'
          : tone === 'danger'
            ? 'danger'
            : undefined
      }
    />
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
      ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
      : value === 'unhealthy'
        ? 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]'
        : 'border-[var(--border-subtle)] bg-[#202020] text-[#FCD58A]';
  const dot =
    value === 'healthy'
      ? 'bg-[#36E6A0]'
      : value === 'unhealthy'
        ? 'bg-rose-300'
        : 'bg-amber-300';
  return (
    <span
      className={
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold ' +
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
        <p className="text-sm font-semibold text-[var(--text-secondary)]">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {title}
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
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
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [details, setDetails] = useState<ShopDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [memberToRemoveId, setMemberToRemoveId] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [savingAction, setSavingAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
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
        if (!response.ok)
          throw new Error(
            payload.error || 'Não foi possível carregar as ofertas.',
          );
        return payload as { plans?: PlanOfferOption[] };
      })
      .then((payload) => {
        if (active)
          setPlanOffers(
            (payload.plans ?? []).filter((offer) => offer.is_active),
          );
      })
      .catch((cause) => {
        if (active) console.error('[SILENTRA_ADMIN_PLAN_OFFERS]', cause);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!details || !selectedShop || !planOffers.length || selectedPlanOfferId)
      return;
    const fallback = planOffers.find(
      (offer) =>
        offer.is_active && offer.tier === details.plan.effective && offer.id,
    );
    if (fallback) setSelectedPlanOfferId(fallback.id);
  }, [details, planOffers, selectedPlanOfferId, selectedShop]);

  const loadNewYearCampaign = useCallback(async () => {
    setNewYearCampaignLoading(true);
    try {
      const response = await fetch(
        '/api/silentra-admin/new-year-2027-campaign',
        {
          cache: 'no-store',
        },
      );
      const payload = (await response.json()) as {
        campaign?: { enabled?: boolean };
        error?: string;
      };
      if (!response.ok || typeof payload.campaign?.enabled !== 'boolean') {
        throw new Error(
          payload.error || 'Não foi possível carregar a campanha.',
        );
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
      const response = await fetch(
        '/api/silentra-admin/new-year-2027-campaign',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled }),
        },
      );
      const payload = (await response.json()) as {
        campaign?: { enabled?: boolean };
        error?: string;
      };
      if (!response.ok || payload.campaign?.enabled !== enabled) {
        throw new Error(
          payload.error || 'Não foi possível alterar a campanha.',
        );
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

  const openProvisioning = useCallback(() => {
    setSection('provisioning');
  }, []);

  const openShop = useCallback(async (shop: Shop) => {
    setSelectedShop(shop);
    setDetails(null);
    setDetailLoading(true);
    setReason('');
    setPlanReason('');
    setPlanExpiry('');
    setSelectedPlanOfferId('');
    setMemberToRemoveId(null);
    setFeedback(null);
    try {
      const [response, membersResponse] = await Promise.all([
        fetch(
          '/api/silentra-admin/shop?barbershopId=' +
            encodeURIComponent(shop.id),
          { cache: 'no-store' },
        ),
        fetch(
          '/api/silentra-admin/members?barbershopId=' +
            encodeURIComponent(shop.id),
          { cache: 'no-store' },
        ),
      ]);
      const payload = (await response.json()) as {
        shop?: ShopDetails['shop'];
        professionals?: ShopDetails['professionals'];
        plan?: ShopDetails['plan'];
        error?: string;
      };
      const membersPayload = (await membersResponse.json()) as {
        members?: ShopDetails['members'];
        error?: string;
      };
      if (!response.ok || !payload.shop || !payload.plan)
        throw new Error(
          payload.error || 'Não foi possível abrir a organização.',
        );
      if (!membersResponse.ok || !membersPayload.members)
        throw new Error(
          membersPayload.error ||
            'Não foi possível carregar os acessos da organização.',
        );
      setDetails({
        shop: payload.shop,
        professionals: payload.professionals ?? [],
        plan: payload.plan,
        members: membersPayload.members,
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
        if (!response.ok || !payload.ok)
          throw new Error(
            payload.error || 'Não foi possível revogar o acesso.',
          );
        setDetails((current) =>
          current
            ? {
                ...current,
                members: current.members.filter(
                  (member) => member.id !== memberId,
                ),
              }
            : current,
        );
        setMemberToRemoveId(null);
        setFeedback('Acesso revogado e registado na auditoria.');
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

  const assignPlan = useCallback(async () => {
    if (!selectedShop || !selectedPlanOfferId) {
      setFeedback('Escolhe uma oferta válida.');
      return;
    }
    const selectedOffer = planOffers.find(
      (offer) => offer.id === selectedPlanOfferId,
    );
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
        throw new Error(
          payload.error || 'Não foi possível atualizar a oferta.',
        );
      setFeedback(
        'Oferta e perfil de acesso atualizados. A alteração ficou registada na auditoria.',
      );
      setSelectedPlanOfferId(selectedOffer.id);
      await openShop(selectedShop);
      await load(search);
    } catch (cause) {
      setFeedback(
        cause instanceof Error ? cause.message : 'Erro ao atualizar o plano.',
      );
    } finally {
      setSavingPlanAssignment(false);
    }
  }, [
    load,
    openShop,
    planExpiry,
    planOffers,
    planReason,
    search,
    selectedPlanOfferId,
    selectedShop,
  ]);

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
    <main className="min-h-screen bg-[#101010] text-[var(--text-primary)] selection:bg-[#202020]">
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1740px] gap-8 px-4 py-5 sm:px-6 sm:py-8 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-12 lg:px-10">
        <aside className="min-w-0 lg:sticky lg:top-8 lg:h-fit">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <BarberIcon className="size-7 shrink-0 text-[var(--text-primary)]" />
              <p className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                Silentra Admin
              </p>
            </div>
          </div>
          <label className="mt-5 block lg:hidden">
            <span className="text-sm text-[var(--text-secondary)]">Secção</span>
            <select
              value={section}
              onChange={(event) => setSection(event.target.value as Section)}
              className="mt-2 min-h-12 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-strong)] bg-[#191919] px-4 text-base text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
            >
              {navGroups.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {group.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <nav
            aria-label="Navegação da Silentra Admin"
            className="mt-6 hidden max-h-[calc(100dvh-11rem)] gap-5 overflow-y-auto pb-2 pr-1 lg:grid"
          >
            {navGroups.map((group) => (
              <div key={group.id}>
                <p className="px-3 pb-1.5 text-sm text-[var(--text-secondary)]">
                  {group.label}
                </p>
                <div className="grid">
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
                          'group flex min-h-10 items-center gap-3 rounded-[var(--silentra-radius-control)] px-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)] ' +
                          (selected ? activeNav : idleNav)
                        }
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <p
            className="mt-5 hidden truncate border-t border-[var(--border-subtle)] px-3 pt-4 text-sm text-[var(--text-secondary)] lg:block"
            title={adminEmail ?? undefined}
          >
            {adminEmail ?? 'Identidade verificada'}
          </p>
        </aside>

        <div className="min-w-0">
          <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="silentra-page-title">
                {nav.find((item) => item.id === section)?.label}
              </h1>
              <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                {nav.find((item) => item.id === section)?.detail}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {health ? (
                <Status value={health.overall} />
              ) : (
                <span className="text-sm text-[var(--text-secondary)]">
                  A verificar estado
                </span>
              )}
              <button
                type="button"
                onClick={() => void load(search)}
                disabled={refreshing}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[#202020] disabled:opacity-50"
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
              className="silentra-panel mb-4 flex items-center gap-3 text-sm text-[#FDA4A4]"
            >
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          ) : null}
          {loading && !overview ? (
            <div className="space-y-4">
              <div className="h-36 animate-pulse rounded-[26px] border border-[var(--border-subtle)] bg-[#191919]" />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-32 animate-pulse rounded-[24px] border border-[var(--border-subtle)] bg-[#191919]"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-[26px] border border-[var(--border-subtle)] bg-[#191919]" />
            </div>
          ) : null}

          {overview && section === 'overview' ? (
            <div className="space-y-5">
              <section className="silentra-panel relative">
                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                  <div className="max-w-2xl">
                    <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                      Tudo sob controlo.
                      <br className="hidden sm:block" /> Uma plataforma, uma
                      visão.
                    </h2>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--text-primary)]">
                      Acompanha as operações, resolve pendências e gere
                      clientes, planos e a plataforma num só lugar.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openProvisioning()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7]"
                    >
                      <UserPlus className="size-3.5" />
                      Criar barbearia
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('plans')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020]"
                    >
                      <Layers className="size-3.5" />
                      Gerir planos
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('incidents')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020]"
                    >
                      Diagnóstico técnico
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </section>
              <div className="silentra-stats">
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
              <div className="silentra-stats">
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
                <Panel>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                        Evolução da plataforma
                      </h3>
                    </div>
                    <span className="text-sm text-[var(--text-secondary)]">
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
                              className="w-full bg-[#36E6A0] transition-colors group-hover:bg-[#9AF2C7]"
                              style={{
                                height:
                                  Math.max(
                                    4,
                                    (day.appointments / maxAppointments) * 112,
                                  ) + 'px',
                              }}
                              title={n(day.appointments) + ' marcações'}
                            />
                            <span className="text-sm text-[var(--text-secondary)]">
                              {day.date.slice(8, 10)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                        <span className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                          <span className="size-2 rounded-sm bg-[#36E6A0]" />
                          Marcações por dia
                        </span>
                        <span className="text-sm text-[var(--text-secondary)]">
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
                    <div className="silentra-empty mt-5 text-sm text-[var(--text-secondary)]">
                      Os dados de evolução ainda não estão disponíveis.
                    </div>
                  )}
                </Panel>
                <Panel>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                        Prioridades operacionais
                      </h3>
                    </div>
                    <Bell className="size-4 text-[var(--text-secondary)]" />
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {priorities.map((item, index) => (
                      <button
                        key={item.title + index}
                        type="button"
                        onClick={() => setSection(item.target)}
                        className="flex w-full items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[#101010] p-3 text-left transition-colors hover:border-[var(--border-subtle)] hover:bg-[#202020]"
                      >
                        <span
                          className={
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] ' +
                            (item.tone === 'danger'
                              ? 'bg-[#202020] text-[#FDA4A4]'
                              : item.tone === 'warning'
                                ? 'bg-[#202020] text-[#FCD58A]'
                                : 'bg-[#202020] text-[var(--text-secondary)]')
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
                          <span className="block text-sm font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </span>
                          <span className="mt-1 block text-sm leading-5 text-[var(--text-secondary)]">
                            {item.detail}
                          </span>
                        </span>
                        <ChevronRight className="mt-2 size-3.5 shrink-0 text-[var(--text-secondary)]" />
                      </button>
                    ))}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)]">
                <Panel>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                        Desempenho comercial · 30 dias
                      </h3>
                    </div>
                    <Link
                      href="/silentra-admin"
                      className="text-sm font-semibold text-[var(--text-primary)]"
                    >
                      Ver relatório
                      <ArrowUpRight className="ml-1 inline size-3" />
                    </Link>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="silentra-panel">
                      <p className="text-sm text-[var(--text-secondary)]">
                        Receita registada
                      </p>
                      <p className="mt-2 text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                        {eur(report?.period?.subscriptionRevenue)}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Subscrições confirmadas
                      </p>
                    </div>
                    <div className="silentra-panel">
                      <p className="text-sm text-[var(--text-secondary)]">
                        Novas organizações
                      </p>
                      <p className="mt-2 text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                        {n(report?.period?.newBarbershops)}
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        No período selecionado
                      </p>
                    </div>
                    <div className="silentra-panel">
                      <p className="text-sm text-[var(--text-secondary)]">
                        Conversas por resolver
                      </p>
                      <p className="mt-2 text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                        {n(report?.period?.openSupportConversations)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSection('support')}
                        className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--text-primary)]"
                      >
                        Abrir suporte
                        <ArrowUpRight className="ml-1 inline size-3" />
                      </button>
                    </div>
                  </div>
                </Panel>
                <Panel>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                        Últimas ações
                      </h3>
                    </div>
                    <FileText className="size-4 text-[var(--text-secondary)]" />
                  </div>
                  <div className="mt-4 space-y-3">
                    {overview.activity.slice(0, 5).map((event, index) => (
                      <div
                        key={event.action + event.createdAt + index}
                        className="flex gap-3"
                      >
                        <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#202020]">
                          <Activity className="size-3 text-[var(--text-secondary)]" />
                        </span>
                        <div className="min-w-0 flex-1 border-b border-[var(--border-subtle)] pb-3 last:border-0 last:pb-0">
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {event.label}
                          </p>
                          <p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">
                            {event.entityLabel}
                            {event.detail ? ' · ' + event.detail : ''}
                          </p>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            {dateTime(event.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                    {overview.activity.length === 0 ? (
                      <p className="py-5 text-center text-sm text-[var(--text-secondary)]">
                        Ainda não há atividade registada.
                      </p>
                    ) : null}
                  </div>
                </Panel>
              </div>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(18rem,.85fr)]">
                <Panel>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                        Organizações recentes
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSection('organizations')}
                      className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--text-primary)]"
                    >
                      Ver todas <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                    {overview.recentShops.slice(0, 5).map((shop) => (
                      <div
                        key={shop.id}
                        className="flex min-w-0 items-center gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {shop.name}
                          </p>
                          <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">
                            {shop.slug ? '/' + shop.slug : shop.id.slice(0, 8)}{' '}
                            · {shortDate(shop.created_at)}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-medium text-[var(--text-secondary)]">
                          {planName(shop.plan)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void openShop(shop)}
                          className="min-h-11 shrink-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#222222]"
                        >
                          Abrir
                        </button>
                      </div>
                    ))}
                    {overview.recentShops.length === 0 ? (
                      <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                        Ainda não existem barbearias registadas.
                      </p>
                    ) : null}
                  </div>
                </Panel>
                <Panel>
                  <div>
                    <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                      O que precisas de fazer?
                    </h3>
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                    {[
                      {
                        title: 'Criar cliente',
                        description: 'Conta, barbearia e convite.',
                        target: 'provisioning' as const,
                        icon: UserPlus,
                      },
                      {
                        title: 'Gerir planos',
                        description: 'Preços e características comerciais.',
                        target: 'plans' as const,
                        icon: Layers,
                      },
                      {
                        title: 'Ver pagamentos',
                        description: 'Propostas e contratos Enterprise.',
                        target: 'enterprise' as const,
                        icon: CircleDollarSign,
                      },
                      {
                        title: 'Abrir suporte',
                        description: 'Conversas e pedidos de ajuda.',
                        target: 'support' as const,
                        icon: LifeBuoy,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.target}
                          type="button"
                          onClick={() => setSection(item.target)}
                          className="group flex min-h-16 items-center gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-left transition-colors hover:border-[var(--border-subtle)] hover:bg-[#202020]"
                        >
                          <span className="mt-0.5 shrink-0 text-[var(--text-primary)]">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[var(--text-primary)]">
                              {item.title}
                            </span>
                            <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                              {item.description}
                            </span>
                          </span>
                          <ChevronRight className="size-3.5 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]" />
                        </button>
                      );
                    })}
                  </div>
                </Panel>
              </div>
              <p className="text-right text-sm text-[var(--text-secondary)]">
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
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-3 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7]"
                  >
                    <UserPlus className="size-3.5" />
                    Criar barbearia
                  </button>
                }
              />
              <Panel>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void load(search);
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Nome, slug ou ID…"
                      className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] pl-10 pr-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-11 rounded-[var(--silentra-radius-control)] bg-primary px-5 text-sm font-semibold text-[#101010] hover:bg-primary/85"
                  >
                    Pesquisar organizações
                  </button>
                </form>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {overview.recentShops.length} resultados apresentados
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Até 30 resultados por pesquisa
                  </p>
                </div>
                <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                  {overview.recentShops.map((shop) => (
                    <div
                      key={shop.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {shop.name}
                          </p>
                          <p className="mt-1 truncate font-mono text-sm text-[var(--text-secondary)]">
                            {shop.slug ? '/' + shop.slug : shop.id}
                          </p>
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            Criada em {shortDate(shop.created_at)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {planName(shop.plan)}
                        </span>
                        {shop.assigned ? (
                          <span className="text-sm text-[var(--text-secondary)]">
                            Atribuído
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void openShop(shop)}
                          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-subtle)] hover:bg-[#202020]"
                        >
                          Abrir ficha
                          <ChevronRight className="size-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {overview.recentShops.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
                      Não foram encontradas organizações.
                    </div>
                  ) : null}
                </div>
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
              <div className="silentra-stats">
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
              <Panel>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Seleciona uma organização
                    </h3>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Abre a ficha para rever o estado atual antes de aplicar
                      uma restrição.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('organizations')}
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--text-primary)]"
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
                      className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[#101010] p-3 text-left transition-colors hover:border-[var(--border-subtle)] hover:bg-[#202020]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
                          {shop.name}
                        </span>
                        <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                          {planName(shop.plan)} ·{' '}
                          {shop.slug ?? shop.id.slice(0, 8)}
                        </span>
                      </span>
                      <ChevronRight className="size-3.5 text-[var(--text-secondary)]" />
                    </button>
                  ))}
                  {overview.recentShops.length === 0 ? (
                    <p className="col-span-full py-8 text-center text-sm text-[var(--text-secondary)]">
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
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={
                        'size-3.5 ' + (refreshing ? 'animate-spin' : '')
                      }
                    />
                    Atualizar diagnóstico
                  </button>
                }
              />
              {health ? (
                <>
                  <div className="silentra-stats">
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
                  <Panel>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Verificações de serviços
                        </h3>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Estado de dependências e tabelas essenciais.
                        </p>
                      </div>
                      <Status value={health.overall} />
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {health.checks.map((check) => (
                        <div key={check.id} className="silentra-panel">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-[var(--text-primary)]">
                              {check.label}
                            </p>
                            <span
                              className={
                                'text-sm font-semibold ' +
                                (check.ok
                                  ? 'text-[var(--text-primary)]'
                                  : check.critical
                                    ? 'text-[#FDA4A4]'
                                    : 'text-[#FCD58A]')
                              }
                            >
                              {check.ok
                                ? 'OK'
                                : check.status === 'not_configured'
                                  ? 'Não configurado'
                                  : 'Falha'}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-5 text-[var(--text-secondary)]">
                            {check.detail ?? 'Ligação verificada.'}
                          </p>
                          <p className="mt-1 font-mono text-sm text-[var(--text-secondary)]">
                            {check.durationMs} ms
                          </p>
                        </div>
                      ))}
                    </div>
                  </Panel>
                  <Panel>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Erros HTTP recentes
                        </h3>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          Registos sem corpos de pedido nem dados pessoais.
                        </p>
                      </div>
                      <span className="text-sm text-[var(--text-secondary)]">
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
                            className="silentra-tile flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm text-[#FDA4A4]">
                                  {log.statusCode}
                                </span>
                                <span className="font-mono text-sm text-[var(--text-secondary)]">
                                  {log.method}
                                </span>
                                <code className="break-all text-sm text-[var(--text-primary)]">
                                  {log.route}
                                </code>
                              </div>
                              <p className="mt-1 break-all font-mono text-sm text-[var(--text-secondary)]">
                                {log.requestId}
                                {log.errorCode ? ' · ' + log.errorCode : ''}
                              </p>
                            </div>
                            <div className="shrink-0 text-left sm:text-right">
                              <p className="text-sm text-[var(--text-secondary)]">
                                {log.durationMs} ms
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                {dateTime(log.createdAt)}
                              </p>
                            </div>
                          </div>
                        ))}
                      {!health.logs.some((log) => log.statusCode >= 500) ? (
                        <div className="silentra-empty text-sm text-[var(--text-secondary)]">
                          Não foram encontrados erros 5xx nos registos
                          carregados.
                        </div>
                      ) : null}
                    </div>
                  </Panel>
                </>
              ) : (
                <Panel>
                  <Server className="mx-auto size-6 text-[var(--text-secondary)]" />
                  <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                    Telemetria indisponível
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    A API de observabilidade não devolveu dados. Abre o
                    diagnóstico para verificar o serviço e as migrações.
                  </p>
                  <button
                    type="button"
                    onClick={() => void load(search)}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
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
                    <Gift className="size-4 text-[var(--text-primary)]" />
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                      Campanha Ano Novo 2027
                    </h2>
                  </div>
                  <p className="mt-1 max-w-2xl text-sm leading-5 text-[var(--text-secondary)]">
                    Gere a ativação do código promocional. O estado
                    administrativo não contorna a janela de adesão nem as
                    verificações de novos clientes.
                  </p>
                </div>
                <span
                  className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold ${newYearCampaignEnabled ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)]'}`}
                >
                  <span
                    className={`size-1.5 rounded-full ${newYearCampaignEnabled ? 'bg-[#36E6A0]' : 'bg-zinc-500'}`}
                  />
                  {newYearCampaignLoading
                    ? 'A carregar'
                    : newYearCampaignEnabled
                      ? 'Ativa'
                      : 'Desativada'}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Código obrigatório
                  </p>
                  <p className="mt-2 font-mono text-lg font-semibold text-[var(--text-primary)]">
                    NEW2027
                  </p>
                </div>
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Preço promocional
                  </p>
                  <p className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                    4,95 €/mês
                  </p>
                </div>
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Duração
                  </p>
                  <p className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                    3 pagamentos
                  </p>
                </div>
                <div className="silentra-tile">
                  <p className="text-sm text-[var(--text-secondary)]">
                    Depois da campanha
                  </p>
                  <p className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                    9,90 €/mês
                  </p>
                </div>
              </div>

              <div className="silentra-tile mt-4">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Condições de utilização
                </p>
                <ul className="mt-2 space-y-1.5 text-sm leading-5 text-[var(--text-secondary)]">
                  <li>
                    • Apenas novas contas elegíveis, sem histórico de subscrição
                    paga, trial, pedido pago, cliente Stripe ou conta de
                    faturação anterior.
                  </li>
                  <li>
                    • Exclusivo para o plano Pro mensal, entre 1 e 15 de janeiro
                    de 2027 (Europe/Lisbon).
                  </li>
                  <li>
                    • NEW2027 é obrigatório na primeira adesão. Os pagamentos
                    promocionais seguintes são associados à subscrição após
                    confirmação manual.
                  </li>
                  <li>
                    • Desativar a campanha bloqueia novas adesões, sem retirar
                    os ciclos já atribuídos a clientes elegíveis.
                  </li>
                  <li>
                    • Não altera subscrições existentes e não utiliza Stripe.
                  </li>
                </ul>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-xl text-sm leading-5 text-[var(--text-secondary)]">
                  {newYearCampaignEnabled
                    ? 'A campanha está autorizada na plataforma. NEW2027 só é aceite durante a janela definida e após validação de elegibilidade.'
                    : 'A campanha está bloqueada. Ativa-a aqui quando quiseres permitir a utilização de NEW2027.'}
                </p>
                <button
                  type="button"
                  disabled={newYearCampaignLoading || newYearCampaignSaving}
                  onClick={() => void changeNewYearCampaign()}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-50 ${newYearCampaignEnabled ? 'border border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4] hover:bg-[#202020]' : 'bg-primary text-[#101010] hover:bg-primary/85'}`}
                >
                  {newYearCampaignSaving
                    ? 'A guardar…'
                    : newYearCampaignEnabled
                      ? 'Desativar campanha'
                      : 'Ativar campanha'}
                </button>
              </div>
            </Panel>
          ) : null}

          {section === 'finance' ? (
            <PlatformAdminConsole initialTab="payments" />
          ) : null}
          {section === 'enterprise' ? <EnterprisePricingConsole /> : null}
          {section === 'plans' ? <PlanCatalogAdmin /> : null}
          {section === 'provisioning' ? (
            <AssistedProvisioningAdmin initialEmail="" />
          ) : null}
          {section === 'websites' ? <CustomWebsitesAdmin /> : null}
          {section === 'loyalty' ? <LoyaltyPointsConsole /> : null}
          {section === 'maintenance' ? <MaintenanceAdmin /> : null}
          {section === 'reports' ? <PlatformReportsPage /> : null}
          {section === 'support' ? <SupportInbox /> : null}
          {section === 'communications' ? <CommunicationsConsole /> : null}
          {section === 'changelog' ? <ChangelogConsole /> : null}
          {section === 'high_risk' ? <HighRiskConsole /> : null}

          <footer className="mt-8 flex flex-col gap-2 border-t border-[var(--border-subtle)] py-4 text-sm text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
            <span>Silentra Admin</span>
            <span>Dados operacionais privados · Acesso restrito</span>
          </footer>
        </div>
      </div>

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
            className="silentra-panel max-h-[92vh] w-full max-w-2xl overflow-y-auto sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="min-w-0">
                  <h2
                    id="shop-dialog-title"
                    className="mt-1 truncate text-lg font-semibold text-[var(--text-primary)]"
                  >
                    {selectedShop.name}
                  </h2>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={`/silentra-admin/barbershops/${selectedShop.id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#202020]"
                >
                  Gerir barbearia
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedShop(null)}
                  aria-label="Fechar ficha"
                  className="flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[#202020] hover:text-[var(--text-primary)]"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            {detailLoading ? (
              <div className="mt-5 h-44 animate-pulse rounded-2xl bg-[#202020]" />
            ) : null}
            {details ? (
              <>
                <div className="mt-5 grid gap-2 sm:grid-cols-3">
                  <div className="silentra-panel">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Plano atribuído
                    </p>
                    <p className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                      {planName(details.plan.effective)}
                    </p>
                  </div>
                  <div className="silentra-panel">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Visibilidade pública
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {details.shop.is_public_in_directory
                        ? 'Visível'
                        : 'Oculta'}
                    </p>
                  </div>
                  <div className="silentra-panel">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Marcações online
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {details.shop.allow_online_bookings
                        ? 'Ativas'
                        : 'Suspensas'}
                    </p>
                  </div>
                </div>

                <section className="silentra-panel mt-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Atribuição de plano
                      </h3>
                      <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                        Altera o nível de acesso da organização. O histórico de
                        pagamentos, contratos, faturas e referências financeiras
                        não é apresentado nesta ficha.
                      </p>
                    </div>
                    <Layers className="size-4 shrink-0 text-[var(--text-secondary)]" />
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5 sm:col-span-2">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Oferta
                      </span>
                      <select
                        value={selectedPlanOfferId}
                        onChange={(event) =>
                          setSelectedPlanOfferId(event.target.value)
                        }
                        className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                      >
                        <option value="">Escolher oferta</option>
                        {planOffers.map((offer) => (
                          <option key={offer.id} value={offer.id}>
                            {offer.name} · {planName(offer.tier)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Expira em (opcional)
                      </span>
                      <input
                        type="datetime-local"
                        value={planExpiry}
                        onChange={(event) => setPlanExpiry(event.target.value)}
                        className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Motivo (opcional)
                      </span>
                      <input
                        value={planReason}
                        onChange={(event) => setPlanReason(event.target.value)}
                        maxLength={500}
                        placeholder="Ex.: Oferta de fundador"
                        className="min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                      />
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Plano atual: {planName(details.plan.effective)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void assignPlan()}
                      disabled={
                        savingPlanAssignment ||
                        !selectedPlanOfferId ||
                        !planOffers.length
                      }
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-3.5 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7] disabled:opacity-40"
                    >
                      {savingPlanAssignment ? 'A guardar…' : 'Guardar oferta'}
                    </button>
                  </div>
                  {!planOffers.length ? (
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">
                      O catálogo de ofertas ainda não está disponível.
                    </p>
                  ) : null}
                </section>

                <section className="silentra-panel mt-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Profissionais
                      </h3>
                      <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                        Apenas nomes e estado público dos perfis. Os dados das
                        contas associadas e comissões não são apresentados.
                      </p>
                    </div>
                    <span className="text-sm text-[var(--text-primary)]">
                      {details.professionals.length}
                    </span>
                  </div>
                  {details.professionals.length ? (
                    <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                      {details.professionals.map((professional) => (
                        <div
                          key={professional.id}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <p className="min-w-0 truncate text-sm font-medium text-[var(--text-primary)]">
                            {professional.name}
                          </p>
                          <span
                            className={
                              professional.active
                                ? 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-sm text-[var(--text-primary)]'
                                : 'shrink-0 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-sm text-[var(--text-secondary)]'
                            }
                          >
                            {professional.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--text-secondary)]">
                      Ainda não existem profissionais nesta barbearia.
                    </p>
                  )}
                </section>

                <section className="silentra-panel mt-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Acessos à organização
                      </h3>
                      <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                        Mostra apenas identificador interno, papel e nome
                        público do profissional. Emails, telefones e dados
                        pessoais das contas não são apresentados.
                      </p>
                    </div>
                    <span className="text-sm text-[var(--text-primary)]">
                      {details.members.length}
                    </span>
                  </div>
                  {details.members.length ? (
                    <div className="mt-3 divide-y divide-[var(--border-subtle)]">
                      {details.members.map((member) => {
                        const roleLabel =
                          member.role === 'owner'
                            ? 'Proprietário'
                            : member.role === 'admin'
                              ? 'Administrador'
                              : member.role === 'manager'
                                ? 'Gestor'
                                : member.role === 'professional' ||
                                    member.role === 'barber'
                                  ? 'Profissional'
                                  : member.role === 'reception' ||
                                      member.role === 'receptionist'
                                    ? 'Receção'
                                    : member.role === 'staff'
                                      ? 'Equipa'
                                      : member.role;
                        return (
                          <div
                            key={member.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                                {member.display_name || 'Membro'}
                              </p>
                              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                                {roleLabel}
                                <span className="mx-1.5">·</span>
                                {member.active === false
                                  ? 'Perfil inativo'
                                  : 'Acesso ativo'}
                              </p>
                            </div>
                            {member.role === 'owner' ? (
                              <span className="shrink-0 text-sm text-[var(--text-secondary)]">
                                Acesso protegido
                              </span>
                            ) : memberToRemoveId === member.id ? (
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setMemberToRemoveId(null)}
                                  disabled={removingMemberId === member.id}
                                  className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] disabled:opacity-40"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void removeMemberAccess(member.id)
                                  }
                                  disabled={Boolean(removingMemberId)}
                                  className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-2.5 py-1.5 text-sm font-semibold text-[#FDA4A4] disabled:opacity-40"
                                >
                                  {removingMemberId === member.id
                                    ? 'A revogar…'
                                    : 'Confirmar'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setMemberToRemoveId(member.id)}
                                disabled={Boolean(removingMemberId)}
                                className="shrink-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-subtle)] hover:text-[#FDA4A4] disabled:opacity-40"
                              >
                                Revogar acesso
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--text-secondary)]">
                      Não existem membros com acesso a esta organização.
                    </p>
                  )}
                </section>

                <section className="silentra-panel mt-4">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="size-4 text-[#FCD58A]" />
                    <h3 className="text-sm font-semibold text-[#FCD58A]">
                      Moderação reversível
                    </h3>
                  </div>
                  <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                    Estas ações não apagam dados nem cancelam subscrições. Podem
                    ser revertidas.
                  </p>
                  <label
                    htmlFor="shop-moderation-reason"
                    className="mt-3 block text-sm font-semibold text-[var(--text-secondary)]"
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
                    className="mt-1 w-full resize-y rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                  />
                  <div className="mt-3 space-y-2">
                    <div className="silentra-tile flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          Visibilidade no diretório
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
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
                        className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-40"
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
                    <div className="silentra-tile flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          Novas marcações online
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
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
                        className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-40"
                      >
                        {savingAction ===
                        'online_bookings:' + !details.shop.allow_online_bookings
                          ? 'A guardar…'
                          : details.shop.allow_online_bookings
                            ? 'Suspender novas marcações'
                            : 'Reativar marcações'}
                      </button>
                    </div>
                  </div>
                </section>
              </>
            ) : null}
            {feedback ? (
              <p
                role="status"
                className="silentra-tile mt-3 text-sm text-[var(--text-primary)]"
              >
                {feedback}
              </p>
            ) : null}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Link
                href="/silentra-admin"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[#FDA4A4] hover:bg-[#202020]"
              >
                Abrir zona de alto risco
                <LockKeyhole className="size-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setSelectedShop(null)}
                className="min-h-11 rounded-[var(--silentra-radius-control)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020]"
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
