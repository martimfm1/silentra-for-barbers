'use client';

import { StatItem } from '@/components/ui/stat-item';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  FileText,
  Layers3,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

type Organization = { id: string; name: string; slug: string | null };
type Row = {
  id: string;
  barbershop_id: string;
  created_at?: string;
  updated_at?: string;
  organization?: Organization | null;
  name?: string;
  status?: string;
  quote_number?: number;
  recipient_name?: string;
  recipient_email?: string;
  valid_until?: string;
  contract_number?: number;
  professionals_contracted?: number;
  locations_contracted?: number;
  recurring_amount_cents?: number;
  discount_amount_cents?: number;
  billing_interval?: string;
  renews_at?: string;
  total_cents?: number;
  amount_paid_cents?: number;
  amount_remaining_cents?: number;
  due_at?: string;
  amount_cents?: number;
  amount_refunded_cents?: number;
  reference?: string;
  paid_at?: string;
  entity?: string;
  label?: string;
  reason?: string;
  message?: string;
  event_type?: string;
  catalog_id?: string;
  version_number?: number;
  catalog_version_id?: string;
  component_key?: string;
  category?: string;
  interval?: string;
  unit_amount_cents?: number;
  included_quantity?: number;
  active?: boolean;
  external_reference?: string;
  code?: string | null;
  discount_type?: string;
  value?: number;
  rule_key?: string;
  threshold?: number;
  actual_value?: number;
  snapshot?: Record<string, unknown>;
  current_version_id?: string;
  public_token_expires_at?: string | null;
  public_token_revoked_at?: string | null;
  version_id?: string;
  starts_at?: string;
  ends_at?: string | null;
  effective_at?: string;
  amendment_type?: string;
  financial_impact_cents?: number;
  resource_type?: string;
  professional_id?: string | null;
  location_id?: string | null;
  billable?: boolean;
  included_in_minimum?: boolean;
  included_in_contract?: boolean;
  last_payment_status?: string;
  special_conditions?: string;
  adjustment_type?: string;
  base_amount_cents?: number;
  one_time_amount_cents?: number;
  tax_amount_cents?: number;
  monthly_equivalent_cents?: number;
  source?: string;
  invoice_number?: string | null;
};
type Payload = {
  generatedAt: string;
  organizations: Organization[];
  catalogs: Row[];
  versions: Row[];
  components: Row[];
  discounts: Row[];
  quotes: Row[];
  contracts: Row[];
  invoices: Row[];
  payments: Row[];
  adjustments: Row[];
  audit: Row[];
  metrics: {
    mrrCents: number;
    arrCents: number;
    contractedRecurringCents: number;
    invoicedCents: number;
    receivedCents: number;
    averageTicketCents: number;
    averageDiscountCents: number;
    pendingQuotes: number;
    conversionRateBps: number;
    activeContracts: number;
    upcomingRenewals: number;
    failedPayments: number;
    overdueInvoices: number;
  };
};
type QuoteDetails = {
  quote: Row;
  organization?: Organization | null;
  versions: Row[];
  events: Row[];
  approvals: Row[];
  conversion?: Row | null;
};
type ContractDetails = {
  contract: Row;
  organization?: Organization | null;
  versions: Row[];
  resources: Row[];
  availableProfessionals: Array<{ id: string; name: string }>;
  availableLocations: Array<{ id: string; name: string }>;
  amendments: Row[];
  events: Row[];
  invoices: Row[];
  payments: Row[];
  adjustments: Row[];
};
type Tab =
  | 'overview'
  | 'catalog'
  | 'quotes'
  | 'contracts'
  | 'organizations'
  | 'billing'
  | 'audit';

const tabs: Array<{ id: Tab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Visão geral', icon: Activity },
  { id: 'catalog', label: 'Catálogo', icon: Layers3 },
  { id: 'quotes', label: 'Propostas', icon: FileText },
  { id: 'contracts', label: 'Contratos', icon: ShieldCheck },
  { id: 'organizations', label: 'Organizações', icon: Building2 },
  { id: 'billing', label: 'Faturação', icon: Wallet },
  { id: 'audit', label: 'Auditoria', icon: CheckCircle2 },
];
const money = (cents: number | undefined) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(
    (Number(cents) || 0) / 100,
  );
const date = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(
        new Date(value),
      )
    : '—';
const card = 'silentra-panel';
const field =
  'h-11 min-w-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]';
const primary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:opacity-50';

function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
}) {
  return <StatItem label={label} value={value} note={note} />;
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="silentra-empty">
      <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-[var(--text-secondary)]">
        {detail}
      </p>
    </div>
  );
}
function DataTable({
  headers,
  children,
  empty,
}: {
  headers: string[];
  children: ReactNode;
  empty: boolean;
}) {
  if (empty)
    return (
      <Empty
        title="Sem registos para apresentar"
        detail="Quando existirem dados comerciais reais que correspondam aos filtros, serão apresentados aqui."
      />
    );
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)]">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-[#191919] text-sm text-[var(--text-secondary)]">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-4 py-3 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export default function EnterprisePricingConsole() {
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [selectedOrganization, setSelectedOrganization] = useState('');
  const [catalogName, setCatalogName] = useState('Catálogo Enterprise');
  const [componentKey, setComponentKey] = useState('base');
  const [componentName, setComponentName] = useState('Plano base');
  const [componentCategory, setComponentCategory] = useState('base');
  const [componentInterval, setComponentInterval] = useState('month');
  const [componentPrice, setComponentPrice] = useState('0');
  const [componentIncluded, setComponentIncluded] = useState('0');
  const [componentMin, setComponentMin] = useState('0');
  const [componentMax, setComponentMax] = useState('');
  const [componentTax, setComponentTax] = useState('0');
  const [discountName, setDiscountName] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('1000');
  const [annualDiscount, setAnnualDiscount] = useState('0');
  const [minimumRecurring, setMinimumRecurring] = useState('0');
  const [ruleKey, setRuleKey] = useState('custom_rule');
  const [ruleJson, setRuleJson] = useState('{}');
  const [actionBusy, setActionBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [quoteDetails, setQuoteDetails] = useState<QuoteDetails | null>(null);
  const [quoteShareUrl, setQuoteShareUrl] = useState('');
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [contractDetails, setContractDetails] =
    useState<ContractDetails | null>(null);
  const [contractBusy, setContractBusy] = useState(false);
  const [contractLocations, setContractLocations] = useState('1');
  const [contractProfessionals, setContractProfessionals] = useState('1');
  const [contractReason, setContractReason] = useState('');
  const [resourceType, setResourceType] = useState<'professional' | 'location'>(
    'professional',
  );
  const [resourceId, setResourceId] = useState('');
  const [resourceBillable, setResourceBillable] = useState(true);
  const [resourceIncluded, setResourceIncluded] = useState(false);
  const [invoiceReference, setInvoiceReference] = useState('');
  const [invoiceSubtotal, setInvoiceSubtotal] = useState('');
  const [invoiceDiscount, setInvoiceDiscount] = useState('0');
  const [invoiceTax, setInvoiceTax] = useState('0');
  const [invoicePaid, setInvoicePaid] = useState('0');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('succeeded');
  const [adjustmentType, setAdjustmentType] = useState('credit');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [adjustmentReference, setAdjustmentReference] = useState('');
  const [quotePreview, setQuotePreview] = useState<{
    totalCents: number;
    monthlyRecurringCents: number;
    annualRecurringCents: number;
    lines: Array<{ name: string; quantity: number; totalCents: number }>;
  } | null>(null);
  const [revisionLocations, setRevisionLocations] = useState('1');
  const [revisionProfessionals, setRevisionProfessionals] = useState('1');
  const [revisionInterval, setRevisionInterval] = useState('month');
  const [revisionTerms, setRevisionTerms] = useState('');
  const [revisionCustomPrices, setRevisionCustomPrices] = useState<
    Array<{ componentId: string; unitAmountCents: number }>
  >([]);
  const [quoteOrganization, setQuoteOrganization] = useState('');
  const [quoteRecipient, setQuoteRecipient] = useState('');
  const [quoteEmail, setQuoteEmail] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [quoteDuration, setQuoteDuration] = useState('');
  const [quoteLocations, setQuoteLocations] = useState('1');
  const [quoteProfessionals, setQuoteProfessionals] = useState('1');
  const [quoteInterval, setQuoteInterval] = useState('month');
  const [quoteTerms, setQuoteTerms] = useState('');
  const [quoteExtraId, setQuoteExtraId] = useState('');
  const [quoteExtraQuantity, setQuoteExtraQuantity] = useState('1');
  const [quoteExtras, setQuoteExtras] = useState<
    Array<{ componentId: string; quantity: number }>
  >([]);
  const [quoteDiscountCodes, setQuoteDiscountCodes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (organizationId) params.set('organizationId', organizationId);
      if (from) params.set('from', new Date(from + 'T00:00:00').toISOString());
      if (to) params.set('to', new Date(to + 'T23:59:59.999').toISOString());
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/overview?' + params.toString(),
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as Payload & { error?: string };
      if (!response.ok || !payload.metrics)
        throw new Error(
          payload.error || 'Não foi possível carregar a área comercial.',
        );
      setData(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, from, to]);

  useEffect(() => {
    void load();
  }, [load]);
  const normalized = search.trim().toLowerCase();
  const matches = (row: Row) =>
    !normalized ||
    [
      row.organization?.name,
      row.name,
      row.recipient_name,
      row.recipient_email,
      row.status,
      row.reference,
      row.external_reference,
      row.event_type,
      row.label,
      row.reason,
      row.contract_number,
      row.quote_number,
    ].some((value) =>
      String(value ?? '')
        .toLowerCase()
        .includes(normalized),
    );
  const metrics = data?.metrics;
  const quoteApprovalsReady = quoteDetails
    ? quoteDetails.approvals
        .filter(
          (approval) =>
            approval.version_id === quoteDetails.quote.current_version_id,
        )
        .every((approval) => approval.status === 'approved')
    : false;
  const quoteCatalog = data?.catalogs.find(
    (catalog) =>
      catalog.barbershop_id === quoteOrganization &&
      catalog.status === 'active',
  );
  const quotePublishedVersion = data?.versions.find(
    (version) =>
      version.catalog_id === quoteCatalog?.id && version.status === 'published',
  );
  const revisionCurrentVersion = quoteDetails?.versions.find(
    (version) => version.id === quoteDetails.quote.current_version_id,
  );
  const revisionSnapshot = (revisionCurrentVersion?.snapshot ?? {}) as Record<
    string,
    unknown
  >;
  const revisionSourceVersionId =
    typeof revisionSnapshot.catalogVersionId === 'string'
      ? revisionSnapshot.catalogVersionId
      : '';
  const revisionSourceComponents =
    data?.components.filter(
      (component) =>
        component.catalog_version_id === revisionSourceVersionId &&
        component.active,
    ) ?? [];
  const revisionLatestPublished = data?.versions
    .filter(
      (version) =>
        version.catalog_id === quoteDetails?.quote.catalog_id &&
        version.status === 'published',
    )
    .sort(
      (a, b) => Number(b.version_number ?? 0) - Number(a.version_number ?? 0),
    )[0];
  const revisionLatestComponents =
    data?.components.filter(
      (component) =>
        component.catalog_version_id === revisionLatestPublished?.id &&
        component.active,
    ) ?? [];
  const revisionEditableComponents = revisionSourceComponents.filter(
    (component) =>
      revisionLatestComponents.some(
        (item) => item.component_key === component.component_key,
      ),
  );
  const quoteExtraComponents =
    data?.components.filter(
      (component) =>
        component.catalog_version_id === quotePublishedVersion?.id &&
        component.active &&
        !['base', 'locations', 'professionals'].includes(
          String(component.category),
        ),
    ) ?? [];
  const openContract = async (contractId: string) => {
    setContractBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/contracts/' + contractId,
        { cache: 'no-store' },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'Não foi possível abrir o contrato.');
      setContractDetails(result as ContractDetails);
      setContractLocations(String(result.contract?.locations_contracted ?? 1));
      setContractProfessionals(
        String(result.contract?.professionals_contracted ?? 1),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao abrir contrato.');
    } finally {
      setContractBusy(false);
    }
  };
  const mutateContract = async (
    endpoint: string,
    body: Record<string, unknown>,
    confirmation: string,
  ) => {
    if (!contractDetails || !window.confirm(confirmation)) return;
    const contract = contractDetails.contract;
    setContractBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        '/api/enterprise/contracts/' + contract.id + '/' + endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            barbershopId: contract.barbershop_id,
            ...body,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'A operação contratual falhou.');
      setNotice('Operação contratual guardada.');
      await openContract(contract.id);
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'A operação contratual falhou.',
      );
    } finally {
      setContractBusy(false);
    }
  };
  const openQuote = async (quoteId: string) => {
    setQuoteShareUrl('');
    setQuoteBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/quotes/' + quoteId,
        { cache: 'no-store' },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'Não foi possível abrir a proposta.');
      setQuoteDetails(result as QuoteDetails);
      const currentVersion =
        (result.versions ?? []).find(
          (version: Row) => version.id === result.quote?.current_version_id,
        ) ?? result.versions?.[0];
      const snapshot = currentVersion?.snapshot ?? {};
      setRevisionLocations(String(snapshot.locations ?? 1));
      setRevisionProfessionals(String(snapshot.professionals ?? 1));
      setRevisionInterval(String(snapshot.interval ?? 'month'));
      setRevisionTerms(String(snapshot.customerTerms ?? ''));
      setRevisionCustomPrices(
        Array.isArray(snapshot.customPrices)
          ? (snapshot.customPrices.filter(
              (item: unknown) =>
                item &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).componentId ===
                  'string' &&
                Number.isSafeInteger(
                  (item as Record<string, unknown>).unitAmountCents,
                ),
            ) as Array<{ componentId: string; unitAmountCents: number }>)
          : [],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao abrir proposta.');
    } finally {
      setQuoteBusy(false);
    }
  };
  const createQuote = async (action: 'create' | 'preview' = 'create') => {
    setQuoteBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/quotes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            organizationId: quoteOrganization,
            recipientName: quoteRecipient,
            recipientEmail: quoteEmail,
            validUntil: quoteValidUntil
              ? new Date(quoteValidUntil + 'T23:59:59').toISOString()
              : '',
            contractDurationMonths: quoteDuration
              ? Number(quoteDuration)
              : null,
            locations: Number(quoteLocations),
            professionals: Number(quoteProfessionals),
            interval: quoteInterval,
            extras: quoteExtras,
            discountCodes: quoteDiscountCodes
              .split(',')
              .map((code) => code.trim())
              .filter(Boolean),
            customerTerms: quoteTerms,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'Não foi possível criar a proposta.');
      if (action === 'preview') {
        setQuotePreview(result.pricing);
        setNotice('Pré-visualização calculada no servidor.');
        return;
      }
      setQuotePreview(null);
      setNotice('Proposta criada com cálculo de preços no servidor.');
      setQuoteRecipient('');
      setQuoteEmail('');
      setQuoteTerms('');
      setQuoteExtras([]);
      setQuoteDiscountCodes('');
      await load();
      if (result.quote?.quote_id) await openQuote(result.quote.quote_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao criar proposta.');
    } finally {
      setQuoteBusy(false);
    }
  };
  const actOnQuote = async (
    action: string,
    approvalId?: string,
    extra: Record<string, unknown> = {},
  ) => {
    if (!quoteDetails) return;
    if (
      action === 'send' &&
      !window.confirm('Enviar a proposta por email e gerar um link seguro?')
    )
      return;
    if (
      action === 'approve' &&
      !window.confirm('Aprovar esta condição comercial?')
    )
      return;
    if (
      action === 'cancel' &&
      !window.confirm('Cancelar esta proposta? O link público será revogado.')
    )
      return;
    if (
      action === 'prepare_conversion' &&
      !window.confirm(
        'Preparar a conversão desta proposta aceite num contrato?',
      )
    )
      return;
    setQuoteBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/quotes/' +
          quoteDetails.quote.id,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, approvalId, ...extra }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'A operação falhou.');
      const sentUrl = action === 'send' ? String(result.url || '') : '';
      if (action === 'send')
        setNotice(
          result.emailSent
            ? 'Proposta enviada por email.'
            : 'Link seguro criado; o envio de email não foi confirmado.',
        );
      else setNotice('Operação da proposta concluída.');
      await openQuote(quoteDetails.quote.id);
      if (sentUrl) setQuoteShareUrl(sentUrl);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'A operação falhou.');
    } finally {
      setQuoteBusy(false);
    }
  };
  const mutateContractResource = async (
    type: 'professional' | 'location',
    id: string,
    status: 'active' | 'inactive' | 'temporarily_disabled',
    billable: boolean,
    included: boolean,
  ) => {
    if (!contractDetails || !id) return;
    const label = type === 'professional' ? 'profissional' : 'localização';
    if (
      !window.confirm(
        `${status === 'active' ? 'Ativar' : status === 'temporarily_disabled' ? 'Desativar temporariamente' : 'Desativar'} este ${label} no contrato?`,
      )
    )
      return;
    const contract = contractDetails.contract;
    setContractBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        '/api/enterprise/contracts/' + contract.id + '/resources',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            barbershopId: contract.barbershop_id,
            resourceType: type,
            resourceId: id,
            status,
            billable,
            includedInMinimum: type === 'professional' && included,
            includedInContract: type === 'location' && included,
            effectiveFrom: new Date().toISOString(),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || 'Não foi possível atualizar o recurso.',
        );
      setNotice('Recurso contratual atualizado.');
      setResourceId('');
      await openContract(contract.id);
      await load();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Não foi possível atualizar o recurso.',
      );
    } finally {
      setContractBusy(false);
    }
  };
  const orgId =
    selectedOrganization || organizationId || data?.organizations[0]?.id || '';
  const orgCatalog =
    data?.catalogs.find(
      (row) => row.barbershop_id === orgId && row.status === 'active',
    ) ?? data?.catalogs.find((row) => row.barbershop_id === orgId);
  const orgVersions =
    data?.versions.filter((row) => row.catalog_id === orgCatalog?.id) ?? [];
  const activeVersion =
    orgVersions.find((row) => row.status === 'draft') ?? orgVersions[0];
  const latestPublishedVersion = orgVersions.find(
    (row) => row.status === 'published',
  );
  const publishedComponents =
    data?.components.filter(
      (row) => row.catalog_version_id === latestPublishedVersion?.id,
    ) ?? [];
  const versionComponents =
    data?.components.filter(
      (row) => row.catalog_version_id === activeVersion?.id,
    ) ?? [];
  const versionDiscounts =
    data?.discounts.filter(
      (row) => row.catalog_version_id === activeVersion?.id,
    ) ?? [];
  const mutateCatalog = async (
    action: string,
    extra: Record<string, unknown> = {},
  ) => {
    if (!orgId) return;
    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        '/api/silentra-admin/enterprise-pricing/catalog',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            organizationId: orgId,
            ...(orgCatalog ? { catalogId: orgCatalog.id } : {}),
            ...(activeVersion ? { versionId: activeVersion.id } : {}),
            ...extra,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || 'A operação comercial falhou.');
      setNotice('Alteração comercial guardada.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'A operação falhou.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#101010] px-3 py-5 text-[var(--text-primary)] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1680px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/silentra-admin"
              className="flex size-10 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]"
              aria-label="Voltar à Silentra Admin"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <div>
              <h1 className="silentra-page-title">Enterprise Pricing</h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Catálogo, propostas, contratos e faturação num único espaço.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[#202020] px-3 py-2 text-sm text-[var(--text-primary)]">
              <ShieldCheck className="size-3.5" /> Administração protegida
            </span>
            <button
              className={primary}
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw
                className={'size-4 ' + (loading ? 'animate-spin' : '')}
              />{' '}
              Atualizar
            </button>
          </div>
        </header>

        <section className="silentra-panel grid gap-3 sm:grid-cols-[minmax(180px,1fr)_170px_170px_auto] sm:items-end">
          <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
            Organização
            <select
              className={field}
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
            >
              <option value="">Todas as organizações</option>
              {(data?.organizations ?? []).map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
            Desde
            <input
              className={field}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
            Até
            <input
              className={field}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            className="h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-4 text-sm text-[var(--text-primary)] hover:bg-[#202020]"
            onClick={() => {
              setOrganizationId('');
              setFrom('');
              setTo('');
            }}
          >
            Limpar filtros
          </button>
        </section>

        <nav
          aria-label="Gestão comercial Enterprise"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={
                  'flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border px-3 text-sm font-medium transition ' +
                  (tab === item.id
                    ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
                    : 'border-[var(--border-subtle)] bg-[#191919] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
                }
              >
                <Icon className="size-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {error && (
          <div role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
            {error}
          </div>
        )}
        {loading && !data ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className={card + ' h-28 animate-pulse bg-[#191919]'}
              />
            ))}
          </div>
        ) : null}
        {!loading && !error && !data ? (
          <Empty
            title="Não foi possível carregar os dados"
            detail="Atualiza a página para tentar novamente."
          />
        ) : null}

        {data && tab === 'overview' && (
          <div className="space-y-5">
            <div className="silentra-stats">
              <Metric
                label="MRR Enterprise"
                value={money(metrics!.mrrCents)}
                note="Equivalente mensal dos contratos ativos"
                icon={CircleDollarSign}
              />
              <Metric
                label="ARR Enterprise"
                value={money(metrics!.arrCents)}
                note="MRR contratado × 12"
                icon={CalendarClock}
              />
              <Metric
                label="Receita recorrente contratada"
                value={money(metrics!.contractedRecurringCents)}
                note="Valor do ciclo de cobrança contratado, mensal ou anual"
                icon={Layers3}
              />
              <Metric
                label="Receita faturada"
                value={money(metrics!.invoicedCents)}
                note="Faturas manuais registadas no período"
                icon={FileText}
              />
              <Metric
                label="Receita recebida"
                value={money(metrics!.receivedCents)}
                note="Pagamentos confirmados, líquidos de reembolsos"
                icon={Wallet}
              />
              <Metric
                label="Ticket médio"
                value={money(metrics!.averageTicketCents)}
                note="Média mensal por contrato ativo"
                icon={CircleDollarSign}
              />
              <Metric
                label="Desconto médio"
                value={money(metrics!.averageDiscountCents)}
                note="Média por contrato ativo"
                icon={CreditCard}
              />
              <Metric
                label="Propostas pendentes"
                value={String(metrics!.pendingQuotes)}
                note="Em preparação, aprovação ou negociação"
                icon={FileText}
              />
              <Metric
                label="Taxa de conversão"
                value={(metrics!.conversionRateBps / 100).toFixed(1) + '%'}
                note="Propostas aceites ou convertidas / total"
                icon={CheckCircle2}
              />
              <Metric
                label="Contratos ativos"
                value={String(metrics!.activeContracts)}
                note="Estado contratual ativo"
                icon={ShieldCheck}
              />
              <Metric
                label="Renovações próximas"
                value={String(metrics!.upcomingRenewals)}
                note="Nos próximos 30 dias"
                icon={CalendarClock}
              />
              <Metric
                label="Pagamentos falhados"
                value={String(metrics!.failedPayments)}
                note="Registos no ledger manual"
                icon={Activity}
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <section className={card}>
                <h2 className="font-semibold">Separação financeira</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                  O valor contratado representa a obrigação recorrente dos
                  contratos ativos. O valor faturado vem das faturas externas
                  registadas. O valor recebido considera apenas pagamentos
                  confirmados e deduz reembolsos.
                </p>
              </section>
              <section className={card}>
                <h2 className="font-semibold">Atenção operacional</h2>
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  <span className="rounded-full bg-[#202020] px-3 py-2 text-[#FCD58A]">
                    {metrics!.overdueInvoices} faturas vencidas
                  </span>
                  <span className="rounded-full bg-[#202020] px-3 py-2 text-[var(--text-primary)]">
                    {metrics!.upcomingRenewals} renovações em 30 dias
                  </span>
                  <span className="rounded-full bg-[#202020] px-3 py-2 text-[var(--text-primary)]">
                    {metrics!.failedPayments} pagamentos falhados
                  </span>
                </div>
              </section>
            </div>
          </div>
        )}

        {data && tab === 'catalog' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Gestão do catálogo</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Cria catálogos, gere rascunhos e publica versões comerciais.
              </p>
            </div>
            <div className={card + ' grid gap-3 sm:grid-cols-3 sm:items-end'}>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Organização
                <select
                  className={field}
                  value={orgId}
                  onChange={(e) => setSelectedOrganization(e.target.value)}
                >
                  {data.organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Nome do catálogo
                <input
                  className={field}
                  value={orgCatalog?.name ?? catalogName}
                  onChange={(e) => setCatalogName(e.target.value)}
                  disabled={Boolean(orgCatalog)}
                />
              </label>
              {!orgCatalog ? (
                <button
                  className={primary}
                  disabled={actionBusy || !orgId}
                  onClick={() =>
                    void mutateCatalog('create_catalog', { name: catalogName })
                  }
                >
                  Criar catálogo
                </button>
              ) : (
                <button
                  className={primary}
                  disabled={
                    actionBusy ||
                    !activeVersion ||
                    activeVersion.status === 'draft'
                  }
                  onClick={() => void mutateCatalog('create_version')}
                >
                  Criar nova versão
                </button>
              )}
              {orgCatalog && (
                <div className="sm:col-span-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-[var(--text-secondary)]">
                    Catálogo: {orgCatalog.status}
                  </span>
                  <button
                    className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    disabled={actionBusy}
                    onClick={() =>
                      void mutateCatalog('set_catalog_status', {
                        status:
                          orgCatalog.status === 'active'
                            ? 'inactive'
                            : 'active',
                      })
                    }
                  >
                    {orgCatalog.status === 'active'
                      ? 'Desativar catálogo'
                      : 'Ativar catálogo'}
                  </button>
                </div>
              )}
            </div>
            {orgCatalog && activeVersion && (
              <div className={card + ' space-y-4'}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">
                      Componentes · v{activeVersion.version_number}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {activeVersion.status === 'draft'
                        ? 'Rascunho editável'
                        : 'Versão publicada e imutável'}
                    </p>
                  </div>
                  {activeVersion.status === 'draft' && (
                    <button
                      className={primary}
                      disabled={actionBusy}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Publicar esta versão? Os preços ficam imutáveis.',
                          )
                        )
                          void mutateCatalog('publish_version');
                      }}
                    >
                      Publicar versão
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Chave
                    <input
                      className={field}
                      value={componentKey}
                      onChange={(e) => setComponentKey(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Nome
                    <input
                      className={field}
                      value={componentName}
                      onChange={(e) => setComponentName(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Categoria
                    <select
                      className={field}
                      value={componentCategory}
                      onChange={(e) => setComponentCategory(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    >
                      {[
                        'base',
                        'locations',
                        'professionals',
                        'websites',
                        'integrations',
                        'support',
                        'implementation',
                        'customizations',
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Periodicidade
                    <select
                      className={field}
                      value={componentInterval}
                      onChange={(e) => setComponentInterval(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    >
                      {['month', 'year', 'one_time'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Preço (€)
                    <input
                      className={field}
                      type="number"
                      min="0"
                      step="0.01"
                      value={componentPrice}
                      onChange={(e) => setComponentPrice(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Quantidade incluída
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="500"
                      value={componentIncluded}
                      onChange={(e) => setComponentIncluded(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Mínimo faturável
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="500"
                      value={componentMin}
                      onChange={(e) => setComponentMin(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Máximo (opcional)
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="500"
                      value={componentMax}
                      onChange={(e) => setComponentMax(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Taxa IVA (bps)
                    <input
                      className={field}
                      type="number"
                      min="0"
                      max="100000"
                      value={componentTax}
                      onChange={(e) => setComponentTax(e.target.value)}
                      disabled={activeVersion.status !== 'draft'}
                    />
                  </label>
                </div>
                {activeVersion.status === 'draft' && (
                  <button
                    className={primary}
                    disabled={actionBusy}
                    onClick={() =>
                      void mutateCatalog('save_component', {
                        component: {
                          component_key: componentKey,
                          name: componentName,
                          category: componentCategory,
                          interval: componentInterval,
                          unit_amount_cents: Math.round(
                            Number(componentPrice.replace(',', '.')) * 100,
                          ),
                          included_quantity: Number(componentIncluded),
                          min_quantity: Number(componentMin),
                          max_quantity:
                            componentMax === '' ? null : Number(componentMax),
                          tax_rate_bps: Number(componentTax),
                          active: true,
                        },
                      })
                    }
                  >
                    Guardar componente
                  </button>
                )}
                <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 lg:grid-cols-2">
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold">
                      Desconto / promoção
                    </h4>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Nome
                      <input
                        className={field}
                        value={discountName}
                        onChange={(e) => setDiscountName(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Código opcional
                      <input
                        className={field}
                        value={discountCode}
                        onChange={(e) =>
                          setDiscountCode(e.target.value.toUpperCase())
                        }
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        className={field}
                        value={discountType}
                        onChange={(e) => setDiscountType(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      >
                        <option value="percentage">Percentagem (bps)</option>
                        <option value="fixed">Valor fixo (cêntimos)</option>
                      </select>
                      <input
                        className={field}
                        type="number"
                        min="0"
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </div>
                    {activeVersion.status === 'draft' && (
                      <button
                        className={primary}
                        disabled={actionBusy || discountName.trim().length < 2}
                        onClick={() =>
                          void mutateCatalog('save_discount', {
                            discount: {
                              name: discountName,
                              code: discountCode || null,
                              discount_type: discountType,
                              value: Number(discountValue),
                              scope: 'global',
                              priority: 100,
                              combinable: false,
                              active: true,
                            },
                          })
                        }
                      >
                        Guardar desconto
                      </button>
                    )}
                    {versionDiscounts.map((item) => (
                      <p
                        key={item.id}
                        className="silentra-tile text-sm text-[var(--text-primary)]"
                      >
                        {item.name} · {item.code || 'sem código'} ·{' '}
                        {item.discount_type === 'percentage'
                          ? (Number(item.value) / 100).toFixed(2) + '%'
                          : money(Number(item.value))}
                      </p>
                    ))}
                  </div>
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold">
                      Regras e periodicidade
                    </h4>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Desconto anual (bps)
                      <input
                        className={field}
                        type="number"
                        min="0"
                        max="10000"
                        value={annualDiscount}
                        onChange={(e) => setAnnualDiscount(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Mínimo recorrente (€)
                      <input
                        className={field}
                        type="number"
                        min="0"
                        step="0.01"
                        value={minimumRecurring}
                        onChange={(e) => setMinimumRecurring(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    {activeVersion.status === 'draft' && (
                      <button
                        className={primary}
                        disabled={actionBusy}
                        onClick={() =>
                          void mutateCatalog('save_version_settings', {
                            annualDiscountBps: Number(annualDiscount),
                            minimumRecurringCents: Math.round(
                              Number(minimumRecurring.replace(',', '.')) * 100,
                            ),
                          })
                        }
                      >
                        Guardar condições
                      </button>
                    )}
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Chave da regra
                      <input
                        className={field}
                        value={ruleKey}
                        onChange={(e) => setRuleKey(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Valor JSON
                      <textarea
                        className="min-h-20 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-sm text-[var(--text-primary)]"
                        value={ruleJson}
                        onChange={(e) => setRuleJson(e.target.value)}
                        disabled={activeVersion.status !== 'draft'}
                      />
                    </label>
                    {activeVersion.status === 'draft' && (
                      <button
                        className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                        disabled={actionBusy}
                        onClick={() => {
                          try {
                            const value = JSON.parse(ruleJson);
                            void mutateCatalog('save_rule', {
                              ruleKey,
                              ruleValue: value,
                            });
                          } catch {
                            setError('A regra tem de conter JSON válido.');
                          }
                        }}
                      >
                        Guardar regra
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">
                    Componentes configurados
                  </h4>
                  {versionComponents.length ? (
                    versionComponents.map((item) => (
                      <div
                        key={item.id}
                        className="silentra-tile flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {item.name}{' '}
                            <span className="text-sm text-[var(--text-secondary)]">
                              {item.component_key}
                            </span>
                          </p>
                          <p className="text-sm text-[var(--text-secondary)]">
                            {item.category} · {item.interval} ·{' '}
                            {item.active ? 'Ativo' : 'Arquivado'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {money(item.unit_amount_cents)}
                          </span>
                          {activeVersion.status === 'draft' && (
                            <button
                              className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 py-1 text-sm text-[var(--text-secondary)]"
                              disabled={actionBusy}
                              onClick={() =>
                                void mutateCatalog('set_component_status', {
                                  componentId: item.id,
                                  status: !item.active,
                                })
                              }
                            >
                              {item.active ? 'Arquivar' : 'Reativar'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty
                      title="Sem componentes"
                      detail="Adiciona os componentes base, localizações e profissionais antes de publicar."
                    />
                  )}
                </div>
                {activeVersion.status === 'draft' && latestPublishedVersion && (
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold">
                      Comparação com a versão publicada v
                      {latestPublishedVersion.version_number}
                    </h4>
                    <div className="mt-2 space-y-2">
                      {versionComponents.map((item) => {
                        const previous = publishedComponents.find(
                          (component) =>
                            component.component_key === item.component_key,
                        );
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm"
                          >
                            <span className="text-[var(--text-primary)]">
                              {item.name}
                            </span>
                            <span className="text-[var(--text-secondary)]">
                              {previous
                                ? money(previous.unit_amount_cents)
                                : 'Novo'}{' '}
                              → {money(item.unit_amount_cents)}
                            </span>
                          </div>
                        );
                      })}
                      {publishedComponents
                        .filter(
                          (item) =>
                            !versionComponents.some(
                              (current) =>
                                current.component_key === item.component_key,
                            ),
                        )
                        .map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                          >
                            <span>{item.name}</span>
                            <span>
                              Removido · {money(item.unit_amount_cents)}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {!orgCatalog && (
              <Empty
                title="Sem catálogo"
                detail="Cria um catálogo para esta organização e começa a configurar os preços."
              />
            )}
            {notice && (
              <p
                role="status"
                className="silentra-tile text-sm text-[var(--text-primary)]"
              >
                {notice}
              </p>
            )}
          </section>
        )}
        {data && tab === 'quotes' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Propostas Enterprise</h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Estados, destinatários e validade das propostas.
                </p>
              </div>
              <span className="text-sm text-[var(--text-secondary)]">
                {data.quotes.length} propostas
              </span>
            </div>
            <div className={card + ' grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
              <div className="sm:col-span-2 lg:col-span-4">
                <h3 className="font-semibold">Nova proposta</h3>
                <p className="text-sm text-[var(--text-secondary)]">
                  O preço é recalculado no servidor com a versão publicada do
                  catálogo da organização.
                </p>
              </div>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Organização
                <select
                  className={field}
                  value={quoteOrganization}
                  onChange={(e) => {
                    setQuoteOrganization(e.target.value);
                    setQuoteExtras([]);
                    setQuoteDiscountCodes('');
                  }}
                >
                  <option value="">Selecionar organização…</option>
                  {data.organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Nome do destinatário
                <input
                  className={field}
                  value={quoteRecipient}
                  onChange={(e) => setQuoteRecipient(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Email
                <input
                  className={field}
                  type="email"
                  value={quoteEmail}
                  onChange={(e) => setQuoteEmail(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Validade
                <input
                  className={field}
                  type="date"
                  value={quoteValidUntil}
                  onChange={(e) => setQuoteValidUntil(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Duração (meses, opcional)
                <input
                  className={field}
                  type="number"
                  min="1"
                  max="120"
                  value={quoteDuration}
                  onChange={(e) => setQuoteDuration(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Localizações
                <input
                  className={field}
                  type="number"
                  min="1"
                  max="500"
                  value={quoteLocations}
                  onChange={(e) => setQuoteLocations(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Profissionais
                <input
                  className={field}
                  type="number"
                  min="1"
                  max="500"
                  value={quoteProfessionals}
                  onChange={(e) => setQuoteProfessionals(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                Periodicidade
                <select
                  className={field}
                  value={quoteInterval}
                  onChange={(e) => setQuoteInterval(e.target.value)}
                >
                  <option value="month">Mensal</option>
                  <option value="year">Anual</option>
                </select>
              </label>
              <div className="sm:col-span-2 lg:col-span-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_100px_auto]">
                <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                  Extras do catálogo
                  <select
                    className={field}
                    value={quoteExtraId}
                    onChange={(e) => setQuoteExtraId(e.target.value)}
                  >
                    <option value="">Selecionar extra…</option>
                    {quoteExtraComponents.map((component) => (
                      <option key={component.id} value={component.id}>
                        {component.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                  Quantidade
                  <input
                    className={field}
                    type="number"
                    min="1"
                    max="500"
                    value={quoteExtraQuantity}
                    onChange={(e) => setQuoteExtraQuantity(e.target.value)}
                  />
                </label>
                <button
                  className="self-end rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  disabled={
                    !quoteExtraId ||
                    quoteExtras.some(
                      (extra) => extra.componentId === quoteExtraId,
                    )
                  }
                  onClick={() => {
                    setQuoteExtras((current) => [
                      ...current,
                      {
                        componentId: quoteExtraId,
                        quantity: Number(quoteExtraQuantity),
                      },
                    ]);
                    setQuoteExtraId('');
                  }}
                >
                  Adicionar extra
                </button>
              </div>
              {quoteExtras.length > 0 && (
                <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-2">
                  {quoteExtras.map((extra) => (
                    <button
                      key={extra.componentId}
                      type="button"
                      onClick={() =>
                        setQuoteExtras((current) =>
                          current.filter(
                            (item) => item.componentId !== extra.componentId,
                          ),
                        )
                      }
                      className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      Remover ·{' '}
                      {
                        quoteExtraComponents.find(
                          (component) => component.id === extra.componentId,
                        )?.name
                      }{' '}
                      × {extra.quantity}
                    </button>
                  ))}
                </div>
              )}
              <label className="grid gap-1 text-sm text-[var(--text-secondary)] sm:col-span-2 lg:col-span-4">
                Códigos promocionais (separados por vírgula)
                <input
                  className={field}
                  value={quoteDiscountCodes}
                  onChange={(e) => setQuoteDiscountCodes(e.target.value)}
                  placeholder="FUNDADOR, PARCEIRO…"
                />
              </label>
              <label className="grid gap-1 text-sm text-[var(--text-secondary)] sm:col-span-2 lg:col-span-3">
                Condições comerciais
                <textarea
                  className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-sm text-[var(--text-primary)]"
                  value={quoteTerms}
                  onChange={(e) => setQuoteTerms(e.target.value)}
                  maxLength={10000}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)]"
                  disabled={
                    quoteBusy ||
                    !quoteOrganization ||
                    quoteRecipient.trim().length < 2 ||
                    !quoteEmail.includes('@') ||
                    !quoteValidUntil
                  }
                  onClick={() => void createQuote('preview')}
                >
                  Pré-visualizar preço
                </button>
                <button
                  className={primary}
                  disabled={
                    quoteBusy ||
                    !quoteOrganization ||
                    quoteRecipient.trim().length < 2 ||
                    !quoteEmail.includes('@') ||
                    !quoteValidUntil
                  }
                  onClick={() => void createQuote('create')}
                >
                  {quoteBusy ? 'A processar…' : 'Criar proposta'}
                </button>
              </div>
            </div>
            {quotePreview && (
              <div className={card + ' space-y-3'}>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Pré-visualização · cálculo server-side
                    </p>
                    <p className="mt-1 text-2xl font-semibold text-[var(--text-primary)]">
                      {money(quotePreview.totalCents)}
                    </p>
                  </div>
                  <div className="text-right text-sm text-[var(--text-secondary)]">
                    <p>
                      {money(quotePreview.monthlyRecurringCents)} / mês
                      equivalente
                    </p>
                    <p>{money(quotePreview.annualRecurringCents)} / ano</p>
                  </div>
                </div>
                {quotePreview.lines.map((line, index) => (
                  <p
                    key={line.name + index}
                    className="flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                  >
                    <span>
                      {line.name} × {line.quantity}
                    </span>
                    <span>{money(line.totalCents)}</span>
                  </p>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <Search className="size-4 text-[var(--text-secondary)]" />
              <input
                className={field + ' w-full max-w-sm'}
                placeholder="Pesquisar propostas…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {quoteDetails && (
              <section className={card + ' space-y-4'}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-[var(--text-primary)]">
                      {quoteDetails.organization?.name ?? 'Organização'}
                    </p>
                    <h3 className="text-lg font-semibold">
                      Proposta #{quoteDetails.quote.quote_number}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {quoteDetails.quote.recipient_name} ·{' '}
                      {quoteDetails.quote.recipient_email} ·{' '}
                      {quoteDetails.quote.status}
                    </p>
                  </div>
                  <button
                    className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    onClick={() => setQuoteDetails(null)}
                  >
                    Fechar detalhe
                  </button>
                </div>
                {[
                  'draft',
                  'pending_approval',
                  'sent',
                  'viewed',
                  'negotiating',
                ].includes(String(quoteDetails.quote.status)) && (
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold">Criar nova versão</h4>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      A versão atual fica preservada. Os preços são recalculados
                      com o catálogo publicado mais recente.
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Localizações
                        <input
                          className={field}
                          type="number"
                          min="1"
                          max="500"
                          value={revisionLocations}
                          onChange={(e) => setRevisionLocations(e.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Profissionais
                        <input
                          className={field}
                          type="number"
                          min="1"
                          max="500"
                          value={revisionProfessionals}
                          onChange={(e) =>
                            setRevisionProfessionals(e.target.value)
                          }
                        />
                      </label>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Periodicidade
                        <select
                          className={field}
                          value={revisionInterval}
                          onChange={(e) => setRevisionInterval(e.target.value)}
                        >
                          <option value="month">Mensal</option>
                          <option value="year">Anual</option>
                        </select>
                      </label>
                    </div>
                    <label className="mt-2 grid gap-1 text-sm text-[var(--text-secondary)]">
                      Condições comerciais
                      <textarea
                        className="min-h-16 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-sm text-[var(--text-primary)]"
                        value={revisionTerms}
                        onChange={(e) => setRevisionTerms(e.target.value)}
                        maxLength={10000}
                      />
                    </label>
                    <div className="silentra-tile mt-3">
                      <h5 className="text-sm font-semibold text-[var(--text-primary)]">
                        Preços personalizados por componente
                      </h5>
                      <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                        Define um preço unitário especial para esta proposta.
                        Deixa vazio para manter o preço do catálogo publicado. A
                        nova versão será recalculada no servidor.
                      </p>
                      {revisionEditableComponents.length ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {revisionEditableComponents.map((component) => {
                            const latest = revisionLatestComponents.find(
                              (item) =>
                                item.component_key === component.component_key,
                            );
                            const override = revisionCustomPrices.find(
                              (item) => item.componentId === component.id,
                            );
                            const displayCents =
                              override?.unitAmountCents ??
                              Number(
                                latest?.unit_amount_cents ??
                                  component.unit_amount_cents ??
                                  0,
                              );
                            return (
                              <label
                                key={component.id}
                                className="grid min-w-0 gap-1 text-sm text-[var(--text-secondary)]"
                              >
                                <span className="truncate">
                                  {component.name ?? component.component_key} ·{' '}
                                  {component.category ?? 'componente'}
                                </span>
                                <span className="relative">
                                  <input
                                    className={field + ' w-full'}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={
                                      override
                                        ? (
                                            override.unitAmountCents / 100
                                          ).toFixed(2)
                                        : displayCents
                                          ? (displayCents / 100).toFixed(2)
                                          : ''
                                    }
                                    placeholder="Preço de catálogo"
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      setRevisionCustomPrices((current) => {
                                        const rest = current.filter(
                                          (item) =>
                                            item.componentId !== component.id,
                                        );
                                        if (!raw.trim()) return rest;
                                        const amount = Number(
                                          raw.replace(',', '.'),
                                        );
                                        if (
                                          !Number.isFinite(amount) ||
                                          amount < 0 ||
                                          amount > 1000000
                                        )
                                          return current;
                                        return [
                                          ...rest,
                                          {
                                            componentId: component.id,
                                            unitAmountCents: Math.round(
                                              amount * 100,
                                            ),
                                          },
                                        ];
                                      });
                                    }}
                                  />
                                  <span className="pointer-events-none absolute right-3 top-2.5 text-sm text-[var(--text-secondary)]">
                                    EUR
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-[var(--text-secondary)]">
                          Não foram encontrados componentes na versão de origem
                          desta proposta.
                        </p>
                      )}
                    </div>
                    <button
                      className={primary + ' mt-3'}
                      disabled={quoteBusy}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Criar uma nova versão da proposta com estes dados e preços personalizados?',
                          )
                        )
                          void actOnQuote('create_version', undefined, {
                            locations: Number(revisionLocations),
                            professionals: Number(revisionProfessionals),
                            interval: revisionInterval,
                            customerTerms: revisionTerms,
                            customPrices: revisionCustomPrices,
                          });
                      }}
                    >
                      Recalcular e criar versão
                    </button>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">
                      Versões
                    </h4>
                    {quoteDetails.versions.map((v) => (
                      <p
                        key={v.id}
                        className="silentra-tile mb-1 text-sm text-[var(--text-primary)]"
                      >
                        v{v.version_number} · {money(v.total_cents)} ·{' '}
                        {v.interval}
                      </p>
                    ))}
                  </div>
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">
                      Aprovações
                    </h4>
                    {quoteDetails.approvals.length ? (
                      quoteDetails.approvals.map((approval) => (
                        <div
                          key={approval.id}
                          className="silentra-tile mb-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-sm text-[var(--text-primary)]">
                            {approval.rule_key} · {approval.actual_value} /{' '}
                            {approval.threshold} · {approval.status}
                          </span>
                          {approval.status === 'pending' && (
                            <span className="flex gap-1">
                              <button
                                className="rounded-[var(--silentra-radius-control)] bg-primary px-2 py-1 text-sm font-semibold text-[#101010]"
                                disabled={quoteBusy}
                                onClick={() =>
                                  void actOnQuote('approve', approval.id)
                                }
                              >
                                Aprovar
                              </button>
                              <button
                                className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 py-1 text-sm text-[#FDA4A4]"
                                disabled={quoteBusy}
                                onClick={() => {
                                  if (
                                    window.confirm('Rejeitar esta aprovação?')
                                  )
                                    void actOnQuote('reject', approval.id);
                                }}
                              >
                                Rejeitar
                              </button>
                            </span>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-[var(--text-secondary)]">
                        Sem aprovações pendentes.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {quoteApprovalsReady &&
                    (['draft', 'negotiating'].includes(
                      String(quoteDetails.quote.status),
                    ) ||
                      (['sent', 'viewed'].includes(
                        String(quoteDetails.quote.status),
                      ) &&
                        (!quoteDetails.quote.public_token_expires_at ||
                          Boolean(quoteDetails.quote.public_token_revoked_at) ||
                          new Date(
                            quoteDetails.quote.public_token_expires_at,
                          ).getTime() <= Date.now()))) && (
                      <button
                        className={primary}
                        disabled={quoteBusy}
                        onClick={() => void actOnQuote('send')}
                      >
                        Enviar proposta
                      </button>
                    )}
                  {[
                    'draft',
                    'pending_approval',
                    'sent',
                    'viewed',
                    'negotiating',
                  ].includes(String(quoteDetails.quote.status)) && (
                    <button
                      className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[#FDA4A4]"
                      disabled={quoteBusy}
                      onClick={() => void actOnQuote('cancel')}
                    >
                      Cancelar proposta
                    </button>
                  )}
                  {['sent', 'viewed'].includes(
                    String(quoteDetails.quote.status),
                  ) && (
                    <button
                      className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[#FCD58A]"
                      disabled={quoteBusy}
                      onClick={() => void actOnQuote('set_negotiating')}
                    >
                      Iniciar negociação
                    </button>
                  )}
                  {quoteDetails.quote.status === 'accepted' && (
                    <button
                      className={primary}
                      disabled={quoteBusy}
                      onClick={() => void actOnQuote('prepare_conversion')}
                    >
                      Preparar conversão em contrato
                    </button>
                  )}
                </div>
                {quoteShareUrl && (
                  <div className="silentra-tile">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Link seguro da proposta
                    </p>
                    <a
                      className="mt-1 block break-all text-sm text-[var(--text-primary)] underline"
                      href={quoteShareUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {quoteShareUrl}
                    </a>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Partilha apenas com o destinatário indicado. O link expira
                      automaticamente.
                    </p>
                  </div>
                )}
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">
                    Histórico
                  </h4>
                  {quoteDetails.events.slice(0, 8).map((event) => (
                    <p
                      key={event.id}
                      className="border-t border-[var(--border-subtle)] py-2 text-sm text-[var(--text-secondary)]"
                    >
                      {event.event_type} · {date(event.created_at)}
                    </p>
                  ))}
                </div>
              </section>
            )}
            <DataTable
              headers={[
                'Proposta',
                'Organização',
                'Destinatário',
                'Estado',
                'Validade',
                'Criada',
              ]}
              empty={!data.quotes.filter(matches).length}
            >
              <>
                {data.quotes.filter(matches).map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3">
                      <button
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--text-primary)]"
                        onClick={() => void openQuote(row.id)}
                      >
                        #{row.quote_number} · Detalhes
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.organization?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.recipient_name}
                      <span className="block text-sm text-[var(--text-secondary)]">
                        {row.recipient_email}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.status}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {date(row.valid_until)}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {date(row.created_at)}
                    </td>
                  </tr>
                ))}
              </>
            </DataTable>
          </section>
        )}

        {data && tab === 'contracts' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Contratos</h2>
                {contractBusy && (
                  <span className="text-sm text-[var(--text-secondary)]">
                    A carregar detalhe…
                  </span>
                )}
                <p className="text-sm text-[var(--text-secondary)]">
                  Termos atuais e recursos faturáveis.
                </p>
              </div>
              <Link href="/silentra-admin/enterprise" className={primary}>
                Abrir gestão de contratos
              </Link>
            </div>
            {contractDetails && (
              <section className={card + ' space-y-4'}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-[var(--text-primary)]">
                      {contractDetails.organization?.name ?? 'Organização'}
                    </p>
                    <h3 className="text-lg font-semibold">
                      Contrato #{contractDetails.contract.contract_number}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {contractDetails.contract.status} ·{' '}
                      {date(contractDetails.contract.starts_at)} —{' '}
                      {date(contractDetails.contract.ends_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link href="/silentra-admin/enterprise" className={primary}>
                      Abrir gestão operacional
                    </Link>
                    <button
                      className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      onClick={() => setContractDetails(null)}
                    >
                      Fechar
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <div className="silentra-tile">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Recorrência
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {money(contractDetails.contract.recurring_amount_cents)} /{' '}
                      {contractDetails.contract.billing_interval === 'year'
                        ? 'ano'
                        : 'mês'}
                    </p>
                  </div>
                  <div className="silentra-tile">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Equivalente mensal
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {money(contractDetails.contract.monthly_equivalent_cents)}
                    </p>
                  </div>
                  <div className="silentra-tile">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Desconto
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {money(contractDetails.contract.discount_amount_cents)}
                    </p>
                  </div>
                  <div className="silentra-tile">
                    <p className="text-sm text-[var(--text-secondary)]">
                      Último pagamento
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {contractDetails.contract.last_payment_status}
                    </p>
                  </div>
                </div>
                <div className="silentra-tile space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold">
                      Gestão individual de recursos
                    </h4>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Associa profissionais e localizações reais da organização
                      ao contrato, altera o estado e define se são faturáveis ou
                      incluídos no mínimo contratado.
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Tipo
                      <select
                        className={field}
                        value={resourceType}
                        onChange={(e) => {
                          setResourceType(
                            e.target.value as 'professional' | 'location',
                          );
                          setResourceId('');
                          setResourceIncluded(false);
                        }}
                      >
                        <option value="professional">Profissional</option>
                        <option value="location">Localização</option>
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)] sm:col-span-2">
                      Recurso
                      <select
                        className={field}
                        value={resourceId}
                        onChange={(e) => setResourceId(e.target.value)}
                      >
                        <option value="">Selecionar…</option>
                        {(resourceType === 'professional'
                          ? contractDetails.availableProfessionals
                          : contractDetails.availableLocations
                        ).map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 self-end rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={resourceBillable}
                        onChange={(e) => setResourceBillable(e.target.checked)}
                      />
                      Faturável
                    </label>
                    <label className="flex items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={resourceIncluded}
                        onChange={(e) => setResourceIncluded(e.target.checked)}
                      />
                      {resourceType === 'professional'
                        ? 'Incluído no mínimo de profissionais'
                        : 'Incluído no contrato de localizações'}
                    </label>
                    <button
                      className={primary + ' sm:col-span-2'}
                      disabled={contractBusy || !resourceId}
                      onClick={() =>
                        void mutateContractResource(
                          resourceType,
                          resourceId,
                          'active',
                          resourceBillable,
                          resourceIncluded,
                        )
                      }
                    >
                      Associar ao contrato
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {contractDetails.resources.map((resource) => {
                      const type =
                        resource.resource_type === 'location'
                          ? 'location'
                          : 'professional';
                      const id = String(
                        type === 'location'
                          ? (resource.location_id ?? '')
                          : (resource.professional_id ?? ''),
                      );
                      const name =
                        (type === 'location'
                          ? contractDetails.availableLocations
                          : contractDetails.availableProfessionals
                        ).find((item) => item.id === id)?.name ??
                        (id || 'Recurso sem identificação');
                      return (
                        <div
                          key={resource.id}
                          className="silentra-tile flex min-w-0 items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {name}
                            </p>
                            <p className="mt-1 text-sm text-[var(--text-secondary)]">
                              {type === 'professional'
                                ? 'Profissional'
                                : 'Localização'}{' '}
                              · {resource.status} ·{' '}
                              {resource.billable
                                ? 'Faturável'
                                : 'Não faturável'}
                            </p>
                          </div>
                          {resource.status === 'active' ? (
                            <button
                              className="shrink-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 py-1.5 text-sm text-[#FDA4A4]"
                              disabled={contractBusy || !id}
                              onClick={() =>
                                void mutateContractResource(
                                  type,
                                  id,
                                  'inactive',
                                  Boolean(resource.billable),
                                  Boolean(
                                    type === 'professional'
                                      ? resource.included_in_minimum
                                      : resource.included_in_contract,
                                  ),
                                )
                              }
                            >
                              Desativar
                            </button>
                          ) : (
                            <button
                              className="shrink-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-2 py-1.5 text-sm text-[var(--text-primary)]"
                              disabled={contractBusy || !id}
                              onClick={() =>
                                void mutateContractResource(
                                  type,
                                  id,
                                  'active',
                                  Boolean(resource.billable),
                                  Boolean(
                                    type === 'professional'
                                      ? resource.included_in_minimum
                                      : resource.included_in_contract,
                                  ),
                                )
                              }
                            >
                              Reativar
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Recursos contratados
                    </h4>
                    {contractDetails.resources.length ? (
                      contractDetails.resources.map((resource) => (
                        <p
                          key={resource.id}
                          className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                        >
                          {resource.resource_type} ·{' '}
                          {resource.professional_id ||
                            resource.location_id ||
                            '—'}{' '}
                          · {resource.status} ·{' '}
                          {resource.billable ? 'Faturável' : 'Não faturável'}
                        </p>
                      ))
                    ) : (
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        Sem recursos individuais associados.
                      </p>
                    )}
                  </div>
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Versões e adendas
                    </h4>
                    {contractDetails.versions.map((version) => (
                      <p
                        key={version.id}
                        className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                      >
                        v{version.version_number} ·{' '}
                        {money(version.recurring_amount_cents)} ·{' '}
                        {version.source} · {date(version.effective_at)}
                      </p>
                    ))}
                    {contractDetails.amendments.map((amendment) => (
                      <p
                        key={amendment.id}
                        className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                      >
                        {amendment.amendment_type} · {amendment.status} ·
                        impacto {money(amendment.financial_impact_cents)} ·{' '}
                        {amendment.reason}
                      </p>
                    ))}
                  </div>
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Faturas
                    </h4>
                    {contractDetails.invoices.length ? (
                      contractDetails.invoices.map((invoice) => (
                        <p
                          key={invoice.id}
                          className="mt-2 flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                        >
                          <span>
                            {invoice.invoice_number ||
                              invoice.external_reference}{' '}
                            · {invoice.status}
                          </span>
                          <span>
                            {money(invoice.total_cents)} · em dívida{' '}
                            {money(invoice.amount_remaining_cents)}
                          </span>
                        </p>
                      ))
                    ) : (
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        Sem faturas.
                      </p>
                    )}
                  </div>
                  <div className="silentra-tile">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Pagamentos e ajustes
                    </h4>
                    {contractDetails.payments.map((payment) => (
                      <p
                        key={payment.id}
                        className="mt-2 flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                      >
                        <span>
                          {payment.status} ·{' '}
                          {payment.reference || 'sem referência'}
                        </span>
                        <span>{money(payment.amount_cents)}</span>
                      </p>
                    ))}
                    {contractDetails.adjustments.map((adjustment) => (
                      <p
                        key={adjustment.id}
                        className="mt-2 flex justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                      >
                        <span>
                          {adjustment.adjustment_type} · {adjustment.reason}
                        </span>
                        <span>{money(adjustment.amount_cents)}</span>
                      </p>
                    ))}
                  </div>
                </div>
                <div className="silentra-tile space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold">
                      Operações contratuais
                    </h4>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Alterações com validação server-side e chave de
                      idempotência.
                    </p>
                  </div>
                  <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                    Motivo da alteração
                    <textarea
                      className="min-h-16 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] p-3 text-sm text-[var(--text-primary)]"
                      value={contractReason}
                      onChange={(e) => setContractReason(e.target.value)}
                      maxLength={2000}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['suspend', 'reactivate', 'renew', 'cancel'].map(
                      (action) => (
                        <button
                          key={action}
                          className={
                            'rounded-[var(--silentra-radius-control)] border px-3 py-2 text-sm ' +
                            (action === 'cancel'
                              ? 'border-[var(--border-subtle)] text-[#FDA4A4]'
                              : 'border-[var(--border-subtle)] text-[var(--text-primary)]')
                          }
                          disabled={
                            contractBusy ||
                            !contractReason.trim() ||
                            ['cancelled', 'expired'].includes(
                              String(contractDetails.contract.status),
                            )
                          }
                          onClick={() =>
                            void mutateContract(
                              'actions',
                              {
                                action,
                                reason: contractReason,
                                effectiveAt: new Date().toISOString(),
                              },
                              'Confirmas a operação ' +
                                action +
                                ' neste contrato?',
                            )
                          }
                        >
                          {action === 'suspend'
                            ? 'Suspender'
                            : action === 'reactivate'
                              ? 'Reativar'
                              : action === 'renew'
                                ? 'Renovar'
                                : 'Cancelar contrato'}
                        </button>
                      ),
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Localizações
                      <input
                        className={field}
                        type="number"
                        min="1"
                        max="500"
                        value={contractLocations}
                        onChange={(e) => setContractLocations(e.target.value)}
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                      Profissionais
                      <input
                        className={field}
                        type="number"
                        min="1"
                        max="500"
                        value={contractProfessionals}
                        onChange={(e) =>
                          setContractProfessionals(e.target.value)
                        }
                      />
                    </label>
                    <button
                      className="self-end rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      disabled={contractBusy || !contractReason.trim()}
                      onClick={() =>
                        void mutateContract(
                          'amendments',
                          {
                            locations: Number(contractLocations),
                            professionals: Number(contractProfessionals),
                            interval: contractDetails.contract.billing_interval,
                            reason: contractReason,
                            effectiveAt: new Date().toISOString(),
                          },
                          'Aplicar esta alteração aos recursos faturáveis?',
                        )
                      }
                    >
                      Aplicar adenda
                    </button>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="silentra-tile space-y-2">
                      <h5 className="text-sm font-semibold text-[var(--text-primary)]">
                        Registar fatura manual
                      </h5>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Referência
                        <input
                          className={field}
                          value={invoiceReference}
                          onChange={(e) => setInvoiceReference(e.target.value)}
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Subtotal (€)
                          <input
                            className={field}
                            type="number"
                            min="0"
                            step="0.01"
                            value={invoiceSubtotal}
                            onChange={(e) => setInvoiceSubtotal(e.target.value)}
                          />
                        </label>
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Desconto (€)
                          <input
                            className={field}
                            type="number"
                            min="0"
                            step="0.01"
                            value={invoiceDiscount}
                            onChange={(e) => setInvoiceDiscount(e.target.value)}
                          />
                        </label>
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          IVA (€)
                          <input
                            className={field}
                            type="number"
                            min="0"
                            step="0.01"
                            value={invoiceTax}
                            onChange={(e) => setInvoiceTax(e.target.value)}
                          />
                        </label>
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Recebido (€)
                          <input
                            className={field}
                            type="number"
                            min="0"
                            step="0.01"
                            value={invoicePaid}
                            onChange={(e) => setInvoicePaid(e.target.value)}
                          />
                        </label>
                      </div>
                      <button
                        className={primary}
                        disabled={
                          contractBusy ||
                          invoiceReference.trim().length < 2 ||
                          !invoiceSubtotal
                        }
                        onClick={() => {
                          const cents = (value: string) =>
                            Math.round(Number(value.replace(',', '.')) * 100);
                          const subtotalCents = cents(invoiceSubtotal),
                            discountCents = cents(invoiceDiscount),
                            taxCents = cents(invoiceTax),
                            totalCents =
                              subtotalCents - discountCents + taxCents;
                          void mutateContract(
                            'invoices',
                            {
                              reference: invoiceReference,
                              subtotalCents,
                              discountCents,
                              taxCents,
                              totalCents,
                              amountPaidCents: cents(invoicePaid),
                              status:
                                cents(invoicePaid) === totalCents
                                  ? 'paid'
                                  : 'open',
                            },
                            'Registar esta fatura manual?',
                          );
                        }}
                      >
                        Guardar fatura
                      </button>
                    </div>
                    <div className="silentra-tile space-y-2">
                      <h5 className="text-sm font-semibold text-[var(--text-primary)]">
                        Registar pagamento manual
                      </h5>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Valor (€)
                        <input
                          className={field}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={paymentAmount}
                          onChange={(e) => setPaymentAmount(e.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Referência
                        <input
                          className={field}
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Estado
                        <select
                          className={field}
                          value={paymentStatus}
                          onChange={(e) => setPaymentStatus(e.target.value)}
                        >
                          <option value="succeeded">Recebido</option>
                          <option value="pending">Pendente</option>
                          <option value="failed">Falhado</option>
                        </select>
                      </label>
                      <button
                        className={primary}
                        disabled={
                          contractBusy ||
                          !paymentAmount ||
                          paymentReference.trim().length < 2
                        }
                        onClick={() =>
                          void mutateContract(
                            'payments',
                            {
                              amountCents: Math.round(
                                Number(paymentAmount.replace(',', '.')) * 100,
                              ),
                              status: paymentStatus,
                              reference: paymentReference,
                            },
                            'Registar este movimento de pagamento manual?',
                          )
                        }
                      >
                        Guardar pagamento
                      </button>
                    </div>
                    <div className="silentra-tile space-y-2 lg:col-span-2">
                      <h5 className="text-sm font-semibold text-[var(--text-primary)]">
                        Ajuste financeiro
                      </h5>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Tipo
                          <select
                            className={field}
                            value={adjustmentType}
                            onChange={(e) => setAdjustmentType(e.target.value)}
                          >
                            <option value="credit">Crédito</option>
                            <option value="debit">Débito</option>
                            <option value="discount">Desconto</option>
                            <option value="tax_correction">
                              Correção de IVA
                            </option>
                            <option value="refund">
                              Registo de reembolso (ajuste)
                            </option>
                          </select>
                        </label>
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Valor (€)
                          <input
                            className={field}
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={adjustmentAmount}
                            onChange={(e) =>
                              setAdjustmentAmount(e.target.value)
                            }
                          />
                        </label>
                        <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                          Referência
                          <input
                            className={field}
                            value={adjustmentReference}
                            onChange={(e) =>
                              setAdjustmentReference(e.target.value)
                            }
                          />
                        </label>
                      </div>
                      <label className="grid gap-1 text-sm text-[var(--text-secondary)]">
                        Motivo
                        <input
                          className={field}
                          value={adjustmentReason}
                          onChange={(e) => setAdjustmentReason(e.target.value)}
                        />
                      </label>
                      <button
                        className={primary}
                        disabled={
                          contractBusy ||
                          !adjustmentAmount ||
                          adjustmentReason.trim().length < 3
                        }
                        onClick={() =>
                          void mutateContract(
                            'adjustments',
                            {
                              type: adjustmentType,
                              amountCents: Math.round(
                                Number(adjustmentAmount.replace(',', '.')) *
                                  100,
                              ),
                              reason: adjustmentReason,
                              reference: adjustmentReference || null,
                              effectiveAt: new Date().toISOString(),
                            },
                            'Registar este ajuste financeiro?',
                          )
                        }
                      >
                        Guardar ajuste
                      </button>
                    </div>
                  </div>
                </div>
                <div className="silentra-tile">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    Histórico
                  </h4>
                  {contractDetails.events.slice(0, 8).map((event) => (
                    <p
                      key={event.id}
                      className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-sm text-[var(--text-secondary)]"
                    >
                      {event.event_type} · {date(event.created_at)}
                    </p>
                  ))}
                </div>
              </section>
            )}
            <DataTable
              headers={[
                'Contrato',
                'Organização',
                'Estado',
                'Profissionais',
                'Localizações',
                'Recorrência',
                'Renovação',
              ]}
              empty={!data.contracts.length}
            >
              <>
                {data.contracts.filter(matches).map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3">
                      <button
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--text-primary)]"
                        onClick={() => void openContract(row.id)}
                      >
                        #{row.contract_number} · Detalhes
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.organization?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.status}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.professionals_contracted}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.locations_contracted}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-primary)]">
                      {money(row.recurring_amount_cents)} /{' '}
                      {row.billing_interval === 'year' ? 'ano' : 'mês'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {date(row.renews_at)}
                    </td>
                  </tr>
                ))}
              </>
            </DataTable>
          </section>
        )}

        {data && tab === 'organizations' && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Organizações</h2>
            <DataTable
              headers={[
                'Organização',
                'Catálogos',
                'Propostas',
                'Contratos',
                'Plano comercial',
              ]}
              empty={!data.organizations.length}
            >
              <>
                {data.organizations
                  .filter((org) => !organizationId || org.id === organizationId)
                  .filter(
                    (org) =>
                      !normalized ||
                      org.name.toLowerCase().includes(normalized),
                  )
                  .map((org) => (
                    <tr key={org.id}>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {org.name}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {
                          data.catalogs.filter(
                            (row) => row.barbershop_id === org.id,
                          ).length
                        }
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {
                          data.quotes.filter(
                            (row) => row.barbershop_id === org.id,
                          ).length
                        }
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {
                          data.contracts.filter(
                            (row) => row.barbershop_id === org.id,
                          ).length
                        }
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {data.contracts.find(
                          (row) =>
                            row.barbershop_id === org.id &&
                            row.status === 'active',
                        )
                          ? 'Enterprise ativo'
                          : 'Sem contrato ativo'}
                      </td>
                    </tr>
                  ))}
              </>
            </DataTable>
          </section>
        )}

        {data && tab === 'billing' && (
          <section className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Faturação manual</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Faturas e movimentos de recebimento. Não existe sincronização
                Stripe nesta área.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Faturas
              </h3>
              <DataTable
                headers={[
                  'Referência',
                  'Organização',
                  'Estado',
                  'Total',
                  'Recebido',
                  'Em dívida',
                  'Vencimento',
                ]}
                empty={!data.invoices.length}
              >
                <>
                  {data.invoices.filter(matches).map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        {row.invoice_number || row.external_reference}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.organization?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.status}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        {money(row.total_cents)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        {money(row.amount_paid_cents)}
                      </td>
                      <td className="px-4 py-3 text-[#FCD58A]">
                        {money(row.amount_remaining_cents)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {date(row.due_at)}
                      </td>
                    </tr>
                  ))}
                </>
              </DataTable>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Pagamentos
              </h3>
              <DataTable
                headers={[
                  'Organização',
                  'Estado',
                  'Valor',
                  'Reembolso',
                  'Referência',
                  'Data',
                ]}
                empty={!data.payments.length}
              >
                <>
                  {data.payments.filter(matches).map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.organization?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.status}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        {money(row.amount_cents)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {money(row.amount_refunded_cents)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.reference || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {date(row.paid_at || row.created_at)}
                      </td>
                    </tr>
                  ))}
                </>
              </DataTable>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Ajustes financeiros
              </h3>
              <DataTable
                headers={[
                  'Organização',
                  'Tipo',
                  'Valor',
                  'Motivo',
                  'Referência',
                  'Data',
                ]}
                empty={!data.adjustments.length}
              >
                <>
                  {data.adjustments.filter(matches).map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.organization?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.adjustment_type}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        {money(row.amount_cents)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.reason}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {row.reference || '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {date(row.created_at)}
                      </td>
                    </tr>
                  ))}
                </>
              </DataTable>
            </div>
          </section>
        )}

        {data && tab === 'audit' && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Auditoria comercial</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Eventos contratuais, propostas, adendas e ajustes financeiros, por
              ordem cronológica.
            </p>
            <DataTable
              headers={['Evento', 'Tipo', 'Organização', 'Detalhe', 'Data']}
              empty={!data.audit.length}
            >
              <>
                {data.audit.filter(matches).map((row) => (
                  <tr key={row.id + row.entity}>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      {row.label}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.entity}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {row.organization?.name ?? '—'}
                    </td>
                    <td className="max-w-[360px] truncate px-4 py-3 text-[var(--text-secondary)]">
                      {row.reason || row.message || row.event_type || '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {date(row.created_at)}
                    </td>
                  </tr>
                ))}
              </>
            </DataTable>
          </section>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-sm text-[var(--text-secondary)]">
          <span>Dados carregados em {date(data?.generatedAt)}</span>
          <span>Valores em EUR · sem dados demonstrativos</span>
        </footer>
      </div>
    </main>
  );
}
