'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

type Tab = 'overview' | 'rules' | 'periods' | 'history';
type Option = { id: string; name: string };
type ProfessionalAssignment = { professional_id: string; location_id: string };
type ProductOption = Option & { location_id: string | null };
type RuleForm = {
  name: string;
  locationId: string;
  professionalId: string;
  itemType: 'all' | 'service' | 'product';
  serviceId: string;
  productId: string;
  calculationType: 'percentage' | 'fixed';
  percentage: string;
  fixedAmount: string;
  priority: string;
};
type Rule = {
  id: string;
  name: string;
  location_id: string | null;
  professional_id: string | null;
  item_type: 'all' | 'service' | 'product';
  service_id: string | null;
  product_id: string | null;
  calculation_type: 'percentage' | 'fixed';
  percentage: number | null;
  fixed_amount: number | null;
  priority: number;
  active: boolean;
  effective_from: string;
  effective_until: string | null;
  locations?: { name: string } | null;
  professionals?: { name: string } | null;
};
type Commission = {
  id: string;
  professional_id: string;
  location_id: string | null;
  gross_amount: number;
  gross_discount: number;
  net_amount: number;
  commission_amount: number;
  status: string;
  created_at: string;
  rule_snapshot: Record<string, unknown>;
  source_type: string;
  professionals?: { name: string } | null;
  locations?: { name: string } | null;
  pos_transaction_items?: {
    description: string;
    quantity: number;
    unit_price: number;
  } | null;
};
type Adjustment = {
  id: string;
  professional_id: string;
  location_id: string | null;
  amount: number;
  reason: string;
  status: string;
  created_at: string;
  adjustment_type: string;
  professionals?: { name: string } | null;
  locations?: { name: string } | null;
};
type AuditEvent = {
  id: string;
  actor_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
};
type Period = {
  id: string;
  location_id: string | null;
  professional_id: string | null;
  period_start: string;
  period_end: string;
  status: string;
  gross_amount: number;
  discount_amount: number;
  net_revenue: number;
  commission_total: number;
  net_after_commission: number;
  locations?: { name: string } | null;
  professionals?: { name: string } | null;
};
type Metrics = {
  overview: {
    posRevenue: number;
    grossAmount: number;
    discountAmount: number;
    commissionAmount: number;
    pending: number;
    approved: number;
    paid: number;
    netRevenue: number;
  };
  professionals: Array<{
    professionalId: string;
    name: string;
    commissionAmount: number;
    netRevenue: number;
  }>;
  locations: Array<{
    locationId: string;
    name: string;
    commissionAmount: number;
    netRevenue: number;
  }>;
  monthly: Array<{ month: string; commissionAmount: number }>;
};

const EMPTY_METRICS: Metrics = {
  overview: {
    posRevenue: 0,
    grossAmount: 0,
    discountAmount: 0,
    commissionAmount: 0,
    pending: 0,
    approved: 0,
    paid: 0,
    netRevenue: 0,
  },
  professionals: [],
  locations: [],
  monthly: [],
};

const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' });
const dateDaysAgo = (days: number) => {
  const d = new Date(today() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const money = (value: number, locale: string) =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
const formatDate = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));

function statusText(status: string, text: (pt: string, en: string) => string) {
  if (status === 'pending') return text('Pendente', 'Pending');
  if (status === 'approved') return text('Aprovado', 'Approved');
  if (status === 'paid') return text('Pago', 'Paid');
  return status;
}
function statusClass(status: string) {
  if (status === 'paid')
    return 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200';
  if (status === 'approved')
    return 'border-sky-400/20 bg-sky-400/10 text-sky-200';
  return 'border-amber-400/20 bg-amber-400/10 text-amber-200';
}

function MetricCard({
  title,
  value,
  note,
  icon: Icon,
  tone = 'emerald',
}: {
  title: string;
  value: string;
  note: string;
  icon: typeof Wallet;
  tone?: 'emerald' | 'sky' | 'amber' | 'purple';
}) {
  const tones = {
    emerald: 'border-emerald-300/15 bg-emerald-300/[0.08] text-emerald-200',
    sky: 'border-sky-300/15 bg-sky-300/[0.08] text-sky-200',
    amber: 'border-amber-300/15 bg-amber-300/[0.08] text-amber-200',
    purple: 'border-violet-300/15 bg-violet-300/[0.08] text-violet-200',
  };
  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl border-white/[0.08] bg-zinc-950/55">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-400">{title}</p>
            <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-white tabular-nums">
              {value}
            </p>
          </div>
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl border',
              tones[tone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </div>
        <p className="mt-3 text-[11px] text-zinc-500">{note}</p>
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs text-zinc-400">
      <span>{label}</span>
      {children}
    </label>
  );
}
const fieldClass =
  'h-10 w-full rounded-xl border border-white/10 bg-zinc-900/90 px-3 text-sm text-zinc-100 outline-none transition focus:border-emerald-300/40 focus:ring-2 focus:ring-emerald-300/15';
const emptyRule: RuleForm = {
  name: '',
  locationId: '',
  professionalId: '',
  itemType: 'all',
  serviceId: '',
  productId: '',
  calculationType: 'percentage',
  percentage: '50',
  fixedAmount: '0',
  priority: '0',
};

export default function EnterpriseCommissionsPage() {
  const { hasFeature, loading: featureLoading } = useFeatureAccess();
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const text = useCallback(
    (pt: string, en: string) => (isEnglish ? en : pt),
    [isEnglish],
  );
  const allowed = hasFeature('commissions');
  const [tab, setTab] = useState<Tab>('overview');
  const [from, setFrom] = useState(dateDaysAgo(29));
  const [to, setTo] = useState(today());
  const [filterLocationId, setFilterLocationId] = useState('');
  const [filterProfessionalId, setFilterProfessionalId] = useState('');
  const [metrics, setMetrics] = useState<Metrics>(EMPTY_METRICS);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [locations, setLocations] = useState<Option[]>([]);
  const [professionals, setProfessionals] = useState<Option[]>([]);
  const [professionalAssignments, setProfessionalAssignments] = useState<
    ProfessionalAssignment[]
  >([]);
  const [services, setServices] = useState<Option[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [canManageGlobalRules, setCanManageGlobalRules] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ruleForm, setRuleForm] = useState<RuleForm>(emptyRule);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [periodForm, setPeriodForm] = useState({
    periodStart: dateDaysAgo(6),
    periodEnd: today(),
    locationId: '',
    professionalId: '',
  });
  const [adjustmentForm, setAdjustmentForm] = useState({
    professionalId: '',
    locationId: '',
    amount: '',
    reason: '',
  });

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ from, to });
      if (filterLocationId) query.set('locationIds', filterLocationId);
      if (filterProfessionalId)
        query.set('professionalId', filterProfessionalId);
      const [
        dashboardResponse,
        rulesResponse,
        periodsResponse,
        optionsResponse,
      ] = await Promise.all([
        fetch('/api/enterprise/commissions?' + query.toString(), {
          cache: 'no-store',
        }),
        fetch('/api/enterprise/commissions/rules', { cache: 'no-store' }),
        fetch('/api/enterprise/commissions/periods', { cache: 'no-store' }),
        fetch('/api/enterprise/commissions/options', { cache: 'no-store' }),
      ]);
      const [dashboard, ruleData, periodData, optionData] = await Promise.all([
        dashboardResponse.json(),
        rulesResponse.json(),
        periodsResponse.json(),
        optionsResponse.json(),
      ]);
      const failure = [
        [dashboardResponse, dashboard],
        [rulesResponse, ruleData],
        [periodsResponse, periodData],
        [optionsResponse, optionData],
      ].find(([response]) => !(response as Response).ok);
      if (failure)
        throw new Error(
          (failure[1] as { error?: string }).error ||
            text(
              'Não foi possível carregar as comissões.',
              'Unable to load commissions.',
            ),
        );
      setMetrics(dashboard.metrics ?? EMPTY_METRICS);
      setCommissions(dashboard.commissions ?? []);
      setAdjustments(dashboard.adjustments ?? []);
      setPeriods(periodData.periods ?? []);
      setAuditEvents(dashboard.auditEvents ?? []);
      setRules(ruleData.rules ?? []);
      setLocations(optionData.locations ?? []);
      setProfessionals(optionData.professionals ?? []);
      setProfessionalAssignments(optionData.professionalAssignments ?? []);
      setServices(optionData.services ?? []);
      setProducts(optionData.products ?? []);
      setCanManageGlobalRules(optionData.canManageGlobalRules === true);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : text('Erro inesperado.', 'Unexpected error.'),
      );
    } finally {
      setLoading(false);
    }
  }, [allowed, from, to, filterLocationId, filterProfessionalId, text]);

  useEffect(() => {
    void load();
  }, [load]);

  const professionalsAtLocation = (locationId: string) => {
    if (!locationId) return professionals;
    const assignedIds = new Set(
      professionalAssignments
        .filter((assignment) => assignment.location_id === locationId)
        .map((assignment) => assignment.professional_id),
    );
    return professionals.filter((professional) =>
      assignedIds.has(professional.id),
    );
  };

  const productsAtLocation = (locationId: string) =>
    locationId
      ? products.filter(
          (product) =>
            product.location_id === null || product.location_id === locationId,
        )
      : products;

  const monthMax = Math.max(
    1,
    ...metrics.monthly.map((item) =>
      Math.abs(Number(item.commissionAmount) || 0),
    ),
  );

  const saveRule = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...(editingRuleId ? { ruleId: editingRuleId } : {}),
        name: ruleForm.name,
        locationId: ruleForm.locationId || null,
        professionalId: ruleForm.professionalId || null,
        itemType: ruleForm.itemType,
        serviceId:
          ruleForm.itemType === 'service' ? ruleForm.serviceId || null : null,
        productId:
          ruleForm.itemType === 'product' ? ruleForm.productId || null : null,
        calculationType: ruleForm.calculationType,
        percentage:
          ruleForm.calculationType === 'percentage'
            ? Number(ruleForm.percentage)
            : null,
        fixedAmount:
          ruleForm.calculationType === 'fixed'
            ? Number(ruleForm.fixedAmount)
            : null,
        priority: Number(ruleForm.priority),
        active: true,
      };
      const response = await fetch('/api/enterprise/commissions/rules', {
        method: editingRuleId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            text(
              'Não foi possível guardar a regra.',
              'Could not save this rule.',
            ),
        );
      setRuleForm(emptyRule);
      setEditingRuleId(null);
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : text('Erro ao guardar.', 'Save failed.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const editRule = (rule: Rule) => {
    setEditingRuleId(rule.id);
    setRuleForm({
      name: rule.name,
      locationId: rule.location_id ?? '',
      professionalId: rule.professional_id ?? '',
      itemType: rule.item_type,
      serviceId: rule.service_id ?? '',
      productId: rule.product_id ?? '',
      calculationType: rule.calculation_type,
      percentage: String(rule.percentage ?? 0),
      fixedAmount: String(rule.fixed_amount ?? 0),
      priority: String(rule.priority),
    });
  };

  const deactivateRule = async (rule: Rule) => {
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/commissions/rules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ruleId: rule.id, active: false }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            text(
              'Não foi possível desativar a regra.',
              'Could not disable the rule.',
            ),
        );
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : text('Update failed.', 'Update failed.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const createPeriod = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/commissions/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodStart: periodForm.periodStart,
          periodEnd: periodForm.periodEnd,
          locationId: periodForm.locationId || null,
          professionalId: periodForm.professionalId || null,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            text(
              'Não foi possível apurar este período.',
              'Could not close this period.',
            ),
        );
      await load();
      setTab('periods');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : text('Erro ao criar apuramento.', 'Could not create settlement.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const transitionPeriod = async (
    period: Period,
    action: 'approve' | 'pay',
  ) => {
    setSaving(true);
    try {
      const response = await fetch(
        '/api/enterprise/commissions/periods/' + period.id,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            text(
              'Não foi possível atualizar o apuramento.',
              'Could not update the settlement.',
            ),
        );
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : text('Erro ao atualizar.', 'Update failed.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const createAdjustment = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch('/api/enterprise/commissions/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId: adjustmentForm.professionalId,
          locationId: adjustmentForm.locationId || null,
          amount: Number(adjustmentForm.amount),
          reason: adjustmentForm.reason,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ||
            text(
              'Não foi possível registar o ajuste.',
              'Could not create the adjustment.',
            ),
        );
      setAdjustmentForm({
        professionalId: '',
        locationId: '',
        amount: '',
        reason: '',
      });
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : text('Erro ao registar ajuste.', 'Adjustment failed.'),
      );
    } finally {
      setSaving(false);
    }
  };

  if (featureLoading || (allowed && loading && metrics === EMPTY_METRICS)) {
    return (
      <div className="dashboard-page mx-auto w-full max-w-[1500px] space-y-4 px-3 py-5 sm:px-5 lg:px-7">
        <Skeleton className="h-10 w-64 bg-white/10" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl bg-white/[0.05]" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl bg-white/[0.05]" />
      </div>
    );
  }
  if (!allowed) {
    return (
      <div className="dashboard-page mx-auto flex min-h-[50vh] max-w-3xl items-center px-4 py-8">
        <Card className="w-full rounded-2xl border-white/10 bg-zinc-950/60">
          <CardContent className="space-y-3 p-6">
            <ShieldCheck className="size-7 text-emerald-200" />
            <h1 className="text-lg font-semibold text-white">
              {text('Gestão de comissões', 'Commission management')}
            </h1>
            <p className="text-sm leading-6 text-zinc-400">
              {text(
                'A gestão de comissões está incluída no plano Enterprise.',
                'Commission management is included in the Enterprise plan.',
              )}
            </p>
            <Link
              href="/dashboard/billing"
              className="inline-flex min-h-10 items-center rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-zinc-950"
            >
              {text('Ver plano', 'View plan')}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1500px] space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 lg:px-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
            <CircleDollarSign className="size-3.5" /> Enterprise · Finance
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {text('Comissões', 'Commissions')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {text(
              'Regras por profissional, serviço, produto e localização. Cada venda guarda o cálculo aplicado.',
              'Rules by professional, service, product and location. Every sale keeps its applied calculation snapshot.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={
              '/api/enterprise/commissions/export?' +
              new URLSearchParams({
                from,
                to,
                ...(filterLocationId ? { locationIds: filterLocationId } : {}),
                ...(filterProfessionalId
                  ? { professionalId: filterProfessionalId }
                  : {}),
              }).toString()
            }
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.07]"
          >
            <Download className="size-3.5" />{' '}
            {text('Exportar CSV', 'Export CSV')}
          </a>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            className="h-9 border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07] hover:text-white"
          >
            <RefreshCw
              className={cn('mr-2 size-3.5', loading && 'animate-spin')}
            />
            {text('Atualizar', 'Refresh')}
          </Button>
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label={text('Fechar aviso', 'Dismiss error')}
            onClick={() => setError('')}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
        <CardContent className="flex flex-wrap items-end gap-3 p-4 sm:p-5">
          <Field label={text('De', 'From')}>
            <Input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label={text('Até', 'To')}>
            <Input
              type="date"
              value={to}
              min={from}
              max={today()}
              onChange={(e) => setTo(e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label={text('Localização', 'Location')}>
            <select
              value={filterLocationId}
              onChange={(e) => {
                setFilterLocationId(e.target.value);
                setFilterProfessionalId('');
              }}
              className={fieldClass}
            >
              <option value="">
                {text('Todas as localizações', 'All locations')}
              </option>
              {locations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={text('Profissional', 'Professional')}>
            <select
              value={filterProfessionalId}
              onChange={(e) => setFilterProfessionalId(e.target.value)}
              className={fieldClass}
            >
              <option value="">
                {text('Todos os profissionais', 'All professionals')}
              </option>
              {professionalsAtLocation(filterLocationId).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <span className="pb-2 text-[11px] text-zinc-500">
            {text(
              'Valores derivados de vendas POS concluídas, descontos e ajustes.',
              'Values derived from completed POS sales, discounts and adjustments.',
            )}
          </span>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-2">
        {(
          [
            ['overview', text('Resumo', 'Overview'), Activity],
            ['rules', text('Regras', 'Rules'), SlidersHorizontal],
            ['periods', text('Apuramentos', 'Settlements'), CalendarDays],
            ['history', text('Histórico', 'History'), FileSpreadsheet],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm transition',
              tab === id
                ? 'bg-emerald-300/10 text-emerald-200'
                : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200',
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title={text('Comissões do período', 'Period commissions')}
              value={money(metrics.overview.commissionAmount, locale)}
              note={text(
                'Comissões mais ajustes registados.',
                'Commissions plus recorded adjustments.',
              )}
              icon={CircleDollarSign}
            />
            <MetricCard
              title={text('Por aprovar', 'Awaiting approval')}
              value={money(metrics.overview.pending, locale)}
              note={text(
                'Valores ainda pendentes.',
                'Values not yet approved.',
              )}
              icon={Activity}
              tone="amber"
            />
            <MetricCard
              title={text('Aprovadas', 'Approved')}
              value={money(metrics.overview.approved, locale)}
              note={text('Prontas para pagamento.', 'Ready for payment.')}
              icon={BadgeCheck}
              tone="sky"
            />
            <MetricCard
              title={text('Pagas', 'Paid')}
              value={money(metrics.overview.paid, locale)}
              note={text('Pagamentos registados.', 'Payments recorded.')}
              icon={Banknote}
              tone="purple"
            />
            <MetricCard
              title={text('Receita POS líquida', 'Net POS revenue')}
              value={money(metrics.overview.posRevenue, locale)}
              note={text(
                'Após descontos e reembolsos.',
                'After discounts and refunds.',
              )}
              icon={Wallet}
            />
            <MetricCard
              title={text('Valor bruto', 'Gross sales')}
              value={money(metrics.overview.grossAmount, locale)}
              note={text('Antes dos descontos.', 'Before discounts.')}
              icon={ArrowUpRight}
              tone="sky"
            />
            <MetricCard
              title={text('Descontos', 'Discounts')}
              value={money(metrics.overview.discountAmount, locale)}
              note={text(
                'Descontos distribuídos pelas linhas.',
                'Discounts apportioned across sale lines.',
              )}
              icon={ArrowDownRight}
              tone="amber"
            />
            <MetricCard
              title={text(
                'Receita após comissões',
                'Revenue after commissions',
              )}
              value={money(metrics.overview.netRevenue, locale)}
              note={text(
                'Receita líquida menos comissões e ajustes.',
                'Net revenue less commissions and adjustments.',
              )}
              icon={Wallet}
              tone="purple"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Card className="min-w-0 rounded-2xl border-white/[0.08] bg-zinc-950/55">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-white">
                  {text(
                    'Evolução mensal de comissões',
                    'Monthly commission trend',
                  )}
                </CardTitle>
                <p className="text-xs text-zinc-500">
                  {text(
                    'Inclui ajustes de devoluções e reversões.',
                    'Includes refund and reversal adjustments.',
                  )}
                </p>
              </CardHeader>
              <CardContent className="space-y-3 pt-2">
                {metrics.monthly.length ? (
                  metrics.monthly.map((item) => {
                    const width = Math.max(
                      2,
                      Math.min(
                        100,
                        (Math.abs(item.commissionAmount) / monthMax) * 100,
                      ),
                    );
                    return (
                      <div
                        key={item.month}
                        className="grid grid-cols-[76px_1fr_90px] items-center gap-3"
                      >
                        <span className="text-xs text-zinc-500 tabular-nums">
                          {item.month}
                        </span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full bg-emerald-300/80"
                            style={{ width: width + '%' }}
                          />
                        </div>
                        <span className="text-right text-xs font-medium text-zinc-200 tabular-nums">
                          {money(item.commissionAmount, locale)}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-10 text-center text-sm text-zinc-500">
                    {text(
                      'Sem movimentos no período selecionado.',
                      'No movements in the selected period.',
                    )}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0 rounded-2xl border-white/[0.08] bg-zinc-950/55">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-white">
                  {text(
                    'Comissões por profissional',
                    'Commissions by professional',
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-2">
                {metrics.professionals.slice(0, 8).map((person) => (
                  <div
                    key={person.professionalId}
                    className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-zinc-400">
                        <Users className="size-4" />
                      </span>
                      <span className="truncate text-sm text-zinc-200">
                        {person.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-white tabular-nums">
                      {money(person.commissionAmount, locale)}
                    </span>
                  </div>
                ))}
                {!metrics.professionals.length ? (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    {text(
                      'Ainda não existem comissões atribuídas.',
                      'No commissions have been assigned yet.',
                    )}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-white">
                {text('Comissões por localização', 'Commissions by location')}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {metrics.locations.map((location) => (
                <div
                  key={location.locationId}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <p className="truncate text-xs text-zinc-500">
                    {location.name}
                  </p>
                  <p className="mt-2 text-lg font-semibold text-white tabular-nums">
                    {money(location.commissionAmount, locale)}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {text('Receita líquida', 'Net revenue')}:{' '}
                    {money(location.netRevenue, locale)}
                  </p>
                </div>
              ))}
              {!metrics.locations.length ? (
                <p className="py-6 text-sm text-zinc-500">
                  {text(
                    'Sem localizações com movimentos neste período.',
                    'No location movements in this period.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === 'rules' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.2fr)]">
          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {editingRuleId
                  ? text('Editar regra', 'Edit rule')
                  : text('Nova regra de comissão', 'New commission rule')}
              </CardTitle>
              <p className="text-xs leading-5 text-zinc-500">
                {text(
                  'Regras específicas prevalecem conforme a prioridade e o nível de detalhe. As vendas anteriores mantêm sempre o snapshot original.',
                  'Specific rules resolve by priority and scope. Previous sales always keep their original snapshot.',
                )}
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveRule} className="space-y-3">
                <Field label={text('Nome da regra', 'Rule name')}>
                  <Input
                    required
                    minLength={2}
                    maxLength={100}
                    value={ruleForm.name}
                    onChange={(e) =>
                      setRuleForm((v) => ({ ...v, name: e.target.value }))
                    }
                    placeholder={text(
                      'Ex.: Comissão base',
                      'e.g. Base commission',
                    )}
                    className={fieldClass}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={text('Localização', 'Location')}>
                    <select
                      value={ruleForm.locationId}
                      onChange={(e) =>
                        setRuleForm((v) => ({
                          ...v,
                          locationId: e.target.value,
                          professionalId: '',
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="">
                        {canManageGlobalRules
                          ? text('Todas as localizações', 'All locations')
                          : text('Selecionar localização', 'Select location')}
                      </option>
                      {locations.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={text('Profissional', 'Professional')}>
                    <select
                      value={ruleForm.professionalId}
                      onChange={(e) =>
                        setRuleForm((v) => ({
                          ...v,
                          professionalId: e.target.value,
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="">
                        {text('Todos os profissionais', 'All professionals')}
                      </option>
                      {professionalsAtLocation(ruleForm.locationId).map(
                        (item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ),
                      )}
                    </select>
                  </Field>
                  <Field label={text('Aplicar a', 'Applies to')}>
                    <select
                      value={ruleForm.itemType}
                      onChange={(e) =>
                        setRuleForm((v) => ({
                          ...v,
                          itemType: e.target.value as typeof emptyRule.itemType,
                          serviceId: '',
                          productId: '',
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="all">
                        {text('Todos os artigos', 'All items')}
                      </option>
                      <option value="service">
                        {text('Serviços', 'Services')}
                      </option>
                      <option value="product">
                        {text('Produtos', 'Products')}
                      </option>
                    </select>
                  </Field>
                  <Field label={text('Tipo de comissão', 'Commission type')}>
                    <select
                      value={ruleForm.calculationType}
                      onChange={(e) =>
                        setRuleForm((v) => ({
                          ...v,
                          calculationType: e.target
                            .value as typeof emptyRule.calculationType,
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="percentage">
                        {text('Percentagem', 'Percentage')}
                      </option>
                      <option value="fixed">
                        {text(
                          'Valor fixo por unidade',
                          'Fixed amount per unit',
                        )}
                      </option>
                    </select>
                  </Field>
                  {ruleForm.itemType === 'service' ? (
                    <Field label={text('Serviço', 'Service')}>
                      <select
                        value={ruleForm.serviceId}
                        onChange={(e) =>
                          setRuleForm((v) => ({
                            ...v,
                            serviceId: e.target.value,
                          }))
                        }
                        className={fieldClass}
                      >
                        <option value="">
                          {text('Todos os serviços', 'All services')}
                        </option>
                        {services.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                  {ruleForm.itemType === 'product' ? (
                    <Field label={text('Produto', 'Product')}>
                      <select
                        value={ruleForm.productId}
                        onChange={(e) =>
                          setRuleForm((v) => ({
                            ...v,
                            productId: e.target.value,
                          }))
                        }
                        className={fieldClass}
                      >
                        <option value="">
                          {text('Todos os produtos', 'All products')}
                        </option>
                        {productsAtLocation(ruleForm.locationId).map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                  {ruleForm.calculationType === 'percentage' ? (
                    <Field label={text('Percentagem (%)', 'Percentage (%)')}>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={ruleForm.percentage}
                        onChange={(e) =>
                          setRuleForm((v) => ({
                            ...v,
                            percentage: e.target.value,
                          }))
                        }
                        className={fieldClass}
                      />
                    </Field>
                  ) : (
                    <Field
                      label={text(
                        'Valor por unidade (€)',
                        'Per-unit amount (€)',
                      )}
                    >
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ruleForm.fixedAmount}
                        onChange={(e) =>
                          setRuleForm((v) => ({
                            ...v,
                            fixedAmount: e.target.value,
                          }))
                        }
                        className={fieldClass}
                      />
                    </Field>
                  )}
                  <Field label={text('Prioridade', 'Priority')}>
                    <Input
                      type="number"
                      min="-10000"
                      max="10000"
                      step="1"
                      value={ruleForm.priority}
                      onChange={(e) =>
                        setRuleForm((v) => ({ ...v, priority: e.target.value }))
                      }
                      className={fieldClass}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    type="submit"
                    disabled={saving || !ruleForm.name.trim()}
                    className="h-10 bg-emerald-300 text-zinc-950 hover:bg-emerald-200"
                  >
                    <Plus className="mr-2 size-4" />
                    {saving
                      ? text('A guardar…', 'Saving…')
                      : editingRuleId
                        ? text('Guardar alterações', 'Save changes')
                        : text('Criar regra', 'Create rule')}
                  </Button>
                  {editingRuleId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditingRuleId(null);
                        setRuleForm(emptyRule);
                      }}
                      className="h-10 border-white/10 text-zinc-300"
                    >
                      {text('Cancelar', 'Cancel')}
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="min-w-0 rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Regras configuradas', 'Configured rules')}
              </CardTitle>
              <p className="text-xs text-zinc-500">
                {text(
                  'Maior prioridade primeiro. Regras inativas ficam guardadas para auditoria.',
                  'Highest priority first. Disabled rules remain stored for audit.',
                )}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-zinc-100">{rule.name}</p>
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px]',
                            rule.active
                              ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200'
                              : 'border-white/10 bg-white/[0.04] text-zinc-500',
                          )}
                        >
                          {rule.active
                            ? text('Ativa', 'Active')
                            : text('Inativa', 'Inactive')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {rule.locations?.name ??
                          text('Todas as localizações', 'All locations')}{' '}
                        ·{' '}
                        {rule.professionals?.name ??
                          text('Todos os profissionais', 'All professionals')}
                      </p>
                      <p className="mt-2 text-sm text-zinc-300">
                        {rule.calculation_type === 'percentage'
                          ? (Number(rule.percentage) || 0) + '%'
                          : money(Number(rule.fixed_amount) || 0, locale) +
                            text(' / unidade', ' / unit')}{' '}
                        ·{' '}
                        {rule.item_type === 'all'
                          ? text('Todos os artigos', 'All items')
                          : rule.item_type === 'service'
                            ? (services.find(
                                (item) => item.id === rule.service_id,
                              )?.name ??
                              text('Todos os serviços', 'All services'))
                            : (products.find(
                                (item) => item.id === rule.product_id,
                              )?.name ??
                              text('Todos os produtos', 'All products'))}{' '}
                        · {text('Prioridade', 'Priority')} {rule.priority}
                      </p>
                      <p className="mt-1 text-[10px] text-zinc-600">
                        {text('Vigente desde', 'Effective from')}{' '}
                        {formatDate(rule.effective_from, locale)}
                        {rule.effective_until
                          ? ' · ' +
                            text('até', 'until') +
                            ' ' +
                            formatDate(rule.effective_until, locale)
                          : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => editRule(rule)}
                        className="h-8 border-white/10 text-zinc-300"
                      >
                        {text('Editar', 'Edit')}
                      </Button>
                      {rule.active ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => void deactivateRule(rule)}
                          className="h-8 border-rose-400/20 text-rose-200"
                        >
                          {text('Desativar', 'Disable')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
              {!rules.length ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  {text(
                    'Ainda não existem regras personalizadas. Será usada a comissão base do profissional.',
                    'There are no custom rules yet. The professional default commission will be used.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'periods' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.7fr)_minmax(0,1.3fr)]">
          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Criar apuramento', 'Create settlement')}
              </CardTitle>
              <p className="text-xs leading-5 text-zinc-500">
                {text(
                  'Agrupa comissões e ajustes pendentes num período. Depois de criado, podes aprovar e registar o pagamento.',
                  'Groups pending commissions and adjustments into a period. After creation, approve and record payment.',
                )}
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={createPeriod} className="space-y-3">
                <Field label={text('Data inicial', 'Start date')}>
                  <Input
                    required
                    type="date"
                    value={periodForm.periodStart}
                    max={periodForm.periodEnd}
                    onChange={(e) =>
                      setPeriodForm((v) => ({
                        ...v,
                        periodStart: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </Field>
                <Field label={text('Data final', 'End date')}>
                  <Input
                    required
                    type="date"
                    value={periodForm.periodEnd}
                    min={periodForm.periodStart}
                    onChange={(e) =>
                      setPeriodForm((v) => ({
                        ...v,
                        periodEnd: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </Field>
                <Field label={text('Localização', 'Location')}>
                  <select
                    required={!canManageGlobalRules}
                    value={periodForm.locationId}
                    onChange={(e) =>
                      setPeriodForm((v) => ({
                        ...v,
                        locationId: e.target.value,
                        professionalId: '',
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="">
                      {text('Todas as localizações', 'All locations')}
                    </option>
                    {locations.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={text('Profissional', 'Professional')}>
                  <select
                    value={periodForm.professionalId}
                    onChange={(e) =>
                      setPeriodForm((v) => ({
                        ...v,
                        professionalId: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="">
                      {text('Todos os profissionais', 'All professionals')}
                    </option>
                    {professionalsAtLocation(periodForm.locationId).map(
                      (item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                <Button
                  type="submit"
                  disabled={
                    saving || !periodForm.periodStart || !periodForm.periodEnd
                  }
                  className="h-10 w-full bg-emerald-300 text-zinc-950 hover:bg-emerald-200"
                >
                  <CalendarDays className="mr-2 size-4" />
                  {text('Apurar período', 'Close period')}
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card className="min-w-0 rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Histórico de apuramentos', 'Settlement history')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {periods.map((period) => (
                <div
                  key={period.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-100">
                        {formatDate(period.period_start, locale)} —{' '}
                        {formatDate(period.period_end, locale)}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {period.locations?.name ??
                          text('Todas as localizações', 'All locations')}{' '}
                        ·{' '}
                        {period.professionals?.name ??
                          text('Todos os profissionais', 'All professionals')}
                      </p>
                      <p className="mt-2 text-lg font-semibold text-white tabular-nums">
                        {money(period.commission_total, locale)}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {text(
                          'Receita após comissão',
                          'Revenue after commission',
                        )}
                        : {money(period.net_after_commission, locale)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px]',
                          statusClass(period.status),
                        )}
                      >
                        {statusText(period.status, text)}
                      </span>
                      {period.status === 'pending' ? (
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() =>
                            void transitionPeriod(period, 'approve')
                          }
                          className="h-8 bg-sky-300 text-zinc-950 hover:bg-sky-200"
                        >
                          {text('Aprovar', 'Approve')}
                        </Button>
                      ) : null}
                      {period.status === 'approved' ? (
                        <Button
                          size="sm"
                          disabled={saving}
                          onClick={() => void transitionPeriod(period, 'pay')}
                          className="h-8 bg-emerald-300 text-zinc-950 hover:bg-emerald-200"
                        >
                          {text('Registar pagamento', 'Mark as paid')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
              {!periods.length ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  {text(
                    'Ainda não existem apuramentos.',
                    'No settlements yet.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'history' ? (
        <div className="space-y-4">
          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Comissões geradas', 'Generated commissions')}
              </CardTitle>
              <p className="text-xs text-zinc-500">
                {text(
                  'Cada linha corresponde a um artigo vendido no POS, com a regra e os valores guardados no momento da venda.',
                  'Each row represents a POS sale item, with the rule and values saved at the time of sale.',
                )}
              </p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="text-zinc-500">
                  <tr className="border-b border-white/[0.08]">
                    <th className="pb-3 pr-3 font-medium">
                      {text('Data', 'Date')}
                    </th>
                    <th className="pb-3 pr-3 font-medium">
                      {text('Profissional', 'Professional')}
                    </th>
                    <th className="pb-3 pr-3 font-medium">
                      {text('Localização', 'Location')}
                    </th>
                    <th className="pb-3 pr-3 font-medium">
                      {text('Artigo', 'Item')}
                    </th>
                    <th className="pb-3 pr-3 text-right font-medium">
                      {text('Líquido', 'Net')}
                    </th>
                    <th className="pb-3 pr-3 text-right font-medium">
                      {text('Comissão', 'Commission')}
                    </th>
                    <th className="pb-3 font-medium">
                      {text('Estado', 'Status')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {commissions.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-white/[0.05] last:border-0"
                    >
                      <td className="py-3 pr-3 text-zinc-400">
                        {formatDate(item.created_at, locale)}
                      </td>
                      <td className="py-3 pr-3 text-zinc-200">
                        {item.professionals?.name ?? '—'}
                      </td>
                      <td className="py-3 pr-3 text-zinc-400">
                        {item.locations?.name ?? '—'}
                      </td>
                      <td className="max-w-52 py-3 pr-3">
                        <p className="truncate text-zinc-200">
                          {item.pos_transaction_items?.description ?? 'POS'}
                        </p>
                        <p className="mt-1 truncate text-[10px] text-zinc-500">
                          {String(
                            item.rule_snapshot?.ruleName ??
                              text(
                                'Regra base do profissional',
                                'Professional default',
                              ),
                          )}{' '}
                          ·{' '}
                          {item.rule_snapshot?.calculationType === 'percentage'
                            ? String(item.rule_snapshot?.percentage ?? 0) + '%'
                            : money(
                                Number(item.rule_snapshot?.fixedAmount ?? 0),
                                locale,
                              ) + text(' / unidade', ' / unit')}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-zinc-300">
                        {money(item.net_amount, locale)}
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold tabular-nums text-white">
                        {money(item.commission_amount, locale)}
                      </td>
                      <td className="py-3">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-1 text-[10px]',
                            statusClass(item.status),
                          )}
                        >
                          {statusText(item.status, text)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!commissions.length ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  {text(
                    'Não existem comissões para este período.',
                    'There are no commissions in this period.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Ajustes e devoluções', 'Adjustments and refunds')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {adjustments.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-zinc-200">
                      {item.professionals?.name ?? '—'} · {item.reason}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      {formatDate(item.created_at, locale)} ·{' '}
                      {item.locations?.name ??
                        text('Sem localização', 'No location')}{' '}
                      · {item.adjustment_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'text-sm font-semibold tabular-nums',
                        Number(item.amount) < 0
                          ? 'text-rose-300'
                          : 'text-emerald-200',
                      )}
                    >
                      {money(item.amount, locale)}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-1 text-[10px]',
                        statusClass(item.status),
                      )}
                    >
                      {statusText(item.status, text)}
                    </span>
                  </div>
                </div>
              ))}
              {!adjustments.length ? (
                <p className="py-8 text-sm text-zinc-500">
                  {text(
                    'Sem ajustes no período.',
                    'No adjustments in this period.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text('Auditoria financeira', 'Financial audit')}
              </CardTitle>
              <p className="text-xs text-zinc-500">
                {text(
                  'Registo de alterações a regras, comissões, ajustes e apuramentos. Os dados são preservados para consulta.',
                  'Recorded changes to rules, commissions, adjustments and settlements. Events are retained for review.',
                )}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {auditEvents.map((event) => (
                <div
                  key={event.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-200">
                        {event.entity_type.replaceAll('_', ' ')} ·{' '}
                        {event.action}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {formatDate(event.created_at, locale)} ·{' '}
                        {text('Responsável', 'Actor')}{' '}
                        {event.actor_id ? event.actor_id.slice(0, 8) : 'system'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-zinc-500">
                      {event.entity_id.slice(0, 8)}
                    </span>
                  </div>
                  {event.before_data || event.after_data ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] text-emerald-200/80">
                        {text(
                          'Ver detalhe da alteração',
                          'View change details',
                        )}
                      </summary>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        {event.before_data ? (
                          <div className="min-w-0 rounded-lg bg-black/20 p-2">
                            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              {text('Antes', 'Before')}
                            </p>
                            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-[10px] leading-5 text-zinc-400">
                              {JSON.stringify(event.before_data, null, 2)}
                            </pre>
                          </div>
                        ) : null}
                        {event.after_data ? (
                          <div className="min-w-0 rounded-lg bg-black/20 p-2">
                            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              {text('Depois', 'After')}
                            </p>
                            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-[10px] leading-5 text-zinc-400">
                              {JSON.stringify(event.after_data, null, 2)}
                            </pre>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  ) : null}
                </div>
              ))}
              {!auditEvents.length ? (
                <p className="py-8 text-sm text-zinc-500">
                  {text(
                    'Ainda não existem alterações registadas neste período.',
                    'No recorded changes in this period yet.',
                  )}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-white/[0.08] bg-zinc-950/55">
            <CardHeader>
              <CardTitle className="text-sm text-white">
                {text(
                  'Registar ajuste autorizado',
                  'Record an authorised adjustment',
                )}
              </CardTitle>
              <p className="text-xs text-zinc-500">
                {text(
                  'Usa valores positivos para créditos e negativos para deduções. O ajuste começa pendente e entra no próximo apuramento.',
                  'Use positive values for credits and negative values for deductions. Adjustments start pending and are included in the next settlement.',
                )}
              </p>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={createAdjustment}
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                <Field label={text('Profissional', 'Professional')}>
                  <select
                    required
                    value={adjustmentForm.professionalId}
                    onChange={(e) =>
                      setAdjustmentForm((v) => ({
                        ...v,
                        professionalId: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="">{text('Selecionar', 'Select')}</option>
                    {professionalsAtLocation(adjustmentForm.locationId).map(
                      (item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                <Field label={text('Localização', 'Location')}>
                  <select
                    required={!canManageGlobalRules}
                    value={adjustmentForm.locationId}
                    onChange={(e) =>
                      setAdjustmentForm((v) => ({
                        ...v,
                        locationId: e.target.value,
                        professionalId: '',
                      }))
                    }
                    className={fieldClass}
                  >
                    <option value="">{text('Todas', 'All')}</option>
                    {locations.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={text('Valor (€)', 'Amount (€)')}>
                  <Input
                    required
                    type="number"
                    step="0.01"
                    min="-1000000"
                    max="1000000"
                    value={adjustmentForm.amount}
                    onChange={(e) =>
                      setAdjustmentForm((v) => ({
                        ...v,
                        amount: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </Field>
                <Field label={text('Motivo', 'Reason')}>
                  <Input
                    required
                    minLength={3}
                    maxLength={300}
                    value={adjustmentForm.reason}
                    onChange={(e) =>
                      setAdjustmentForm((v) => ({
                        ...v,
                        reason: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </Field>
                <div className="sm:col-span-2 lg:col-span-4">
                  <Button
                    type="submit"
                    disabled={
                      saving ||
                      !adjustmentForm.professionalId ||
                      !adjustmentForm.amount ||
                      !adjustmentForm.reason.trim()
                    }
                    className="h-10 bg-emerald-300 text-zinc-950 hover:bg-emerald-200"
                  >
                    <Plus className="mr-2 size-4" />
                    {text('Registar ajuste', 'Record adjustment')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
