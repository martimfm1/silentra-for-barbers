'use client';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';

type Component = {
  id: string;
  catalog_version_id: string;
  component_key: string;
  name: string;
  category: string;
  interval: string;
  unit_amount_cents: number;
  included_quantity: number;
  min_quantity: number;
  max_quantity: number | null;
  active: boolean;
};
type Quote = {
  id: string;
  quote_number: number;
  status: string;
  recipient_name: string;
  recipient_email: string;
  valid_until: string;
  current_version_id: string;
  enterprise_quote_approvals?: Array<{
    id: string;
    status: string;
    rule_key: string;
  }>;
  enterprise_quote_versions?: Array<{
    id: string;
    version_number: number;
    total_cents: number;
    interval: string;
  }>;
};
type HistoryData = {
  quote: { id: string; status: string; recipient_name: string };
  versions: Array<{
    id: string;
    version_number: number;
    source: string;
    total_cents: number;
    interval: string;
    created_at: string;
    conditions: string;
  }>;
  events: Array<{
    id: number;
    event_type: string;
    actor_type: string;
    message: string | null;
    created_at: string;
  }>;
};
type Pricing = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  billedNowCents: number;
  equivalentMonthlyCents: number;
  annualRecurringCents: number;
  oneTimeCents: number;
  lines: Array<{
    name: string;
    quantity: number;
    unitAmountCents: number;
    totalCents: number;
  }>;
};
const money = (n: number) =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(
    n / 100,
  );
const date = (d: string) =>
  new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(new Date(d));
export default function EnterpriseQuotesPage() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const label = (pt: string, english: string) => (en ? english : pt);
  const [components, setComponents] = useState<Component[]>([]),
    [quotes, setQuotes] = useState<Quote[]>([]);
  const [pricingCatalogVersionId, setPricingCatalogVersionId] = useState('');
  const [locations, setLocations] = useState('1'),
    [professionals, setProfessionals] = useState('1'),
    [interval, setInterval] = useState<'month' | 'year'>('month');
  const [recipientName, setRecipientName] = useState(''),
    [recipientEmail, setRecipientEmail] = useState('');
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );
  const [duration, setDuration] = useState('12'),
    [internalNotes, setInternalNotes] = useState(''),
    [terms, setTerms] = useState('');
  const [discountCodes, setDiscountCodes] = useState(''),
    [extras, setExtras] = useState<Record<string, string>>({});
  const [customPrices, setCustomPrices] = useState<Record<string, string>>({});
  const [pricing, setPricing] = useState<Pricing | null>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [ruleKey, setRuleKey] = useState<
    | 'discount_bps'
    | 'minimum_recurring_cents'
    | 'special_terms'
    | 'custom_component'
  >('discount_bps');
  const [ruleThreshold, setRuleThreshold] = useState('1500');
  const formatError = (value: string) =>
    value.replaceAll('_', ' ').toLowerCase();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catalogResponse, quotesResponse] = await Promise.all([
        fetch('/api/enterprise/pricing/catalog', { cache: 'no-store' }),
        fetch('/api/enterprise/quotes', { cache: 'no-store' }),
      ]);
      const catalog = await catalogResponse.json(),
        quoteData = await quotesResponse.json();
      if (!catalogResponse.ok)
        throw new Error(catalog.error || 'Catalog error');
      if (!quotesResponse.ok)
        throw new Error(quoteData.error || 'Quotes error');
      const published = (catalog.versions ?? []).filter(
        (v: { status: string; id: string }) => v.status === 'published',
      );
      const activeVersion = published[0]?.id;
      setPricingCatalogVersionId(activeVersion ?? '');
      setComponents(
        (catalog.components ?? []).filter((c: Component) => c.active),
      );
      setQuotes(quoteData.quotes ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load quotes.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const extraComponents = useMemo(
    () =>
      components.filter(
        (c) =>
          c.catalog_version_id === pricingCatalogVersionId &&
          !['base', 'locations', 'professionals'].includes(c.category),
      ),
    [components, pricingCatalogVersionId],
  );
  const simulationBody = useCallback(
    () => ({
      catalogVersionId: pricingCatalogVersionId,
      locations: Number(locations),
      professionals: Number(professionals),
      interval,
      extras: Object.entries(extras)
        .filter(([, q]) => Number(q) > 0)
        .map(([componentId, q]) => ({ componentId, quantity: Number(q) })),
      discountCodes: discountCodes
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      customPrices: Object.entries(customPrices)
        .filter(
          ([id, v]) => v.trim() !== '' && components.some((c) => c.id === id),
        )
        .map(([componentId, v]) => ({
          componentId,
          unitAmountCents: Math.round(Number(v.replace(',', '.')) * 100),
        })),
    }),
    [
      pricingCatalogVersionId,
      locations,
      professionals,
      interval,
      extras,
      discountCodes,
      customPrices,
      components,
    ],
  );
  useEffect(() => {
    if (
      !components.length ||
      !Number.isInteger(Number(locations)) ||
      !Number.isInteger(Number(professionals))
    )
      return;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/enterprise/pricing/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(simulationBody()),
        });
        const data = await response.json();
        if (response.ok) setPricing(data.simulation);
        else setError(data.error || 'Pricing preview failed');
      } catch {
        setError('Não foi possível calcular a proposta.');
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [
    components,
    pricingCatalogVersionId,
    locations,
    professionals,
    interval,
    extras,
    customPrices,
    discountCodes,
    simulationBody,
  ]);
  const createQuote = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setShareUrl('');
    try {
      const endpoint = editingQuoteId
        ? '/api/enterprise/quotes/' + editingQuoteId + '/versions'
        : '/api/enterprise/quotes';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientName,
          recipientEmail,
          validUntil: new Date(validUntil + 'T23:59:59.000Z').toISOString(),
          contractDurationMonths: duration ? Number(duration) : null,
          internalNotes,
          customerTerms: terms,
          ...simulationBody(),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível criar a proposta.');
      setPricing(data.pricing);
      setEditingQuoteId(null);
      await load();
    } catch (e) {
      setError(
        e instanceof Error ? formatError(e.message) : 'Erro ao criar proposta.',
      );
    } finally {
      setBusy(false);
    }
  };
  const sendQuote = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/quotes/' + id + '/send', {
        method: 'POST',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Send failed');
      setShareUrl(data.url);
      if (!data.emailSent)
        setError(
          data.emailError ||
            label(
              'Email não enviado. Podes copiar o link seguro.',
              'Email was not sent. You can copy the secure link.',
            ),
        );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao enviar proposta.');
    } finally {
      setBusy(false);
    }
  };
  const editQuote = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/quotes/' + id, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to open quote');
      const snapshot = (data.versions?.[0]?.snapshot ?? {}) as Record<
        string,
        unknown
      >;
      setEditingQuoteId(id);
      setPricingCatalogVersionId(
        typeof snapshot.catalogVersionId === 'string'
          ? snapshot.catalogVersionId
          : pricingCatalogVersionId,
      );
      setRecipientName(
        typeof snapshot.recipientName === 'string'
          ? snapshot.recipientName
          : (data.quote.recipient_name ?? ''),
      );
      setRecipientEmail(
        typeof snapshot.recipientEmail === 'string'
          ? snapshot.recipientEmail
          : (data.quote.recipient_email ?? ''),
      );
      setLocations(
        String(typeof snapshot.locations === 'number' ? snapshot.locations : 1),
      );
      setProfessionals(
        String(
          typeof snapshot.professionals === 'number'
            ? snapshot.professionals
            : 1,
        ),
      );
      setInterval(snapshot.interval === 'year' ? 'year' : 'month');
      const savedExtras = Array.isArray(snapshot.extras)
        ? (snapshot.extras as Array<{ componentId: string; quantity: number }>)
        : [];
      const savedPrices = Array.isArray(snapshot.customPrices)
        ? (snapshot.customPrices as Array<{
            componentId: string;
            unitAmountCents: number;
          }>)
        : [];
      setExtras(
        Object.fromEntries(
          savedExtras.map((x) => [x.componentId, String(x.quantity)]),
        ),
      );
      setCustomPrices(
        Object.fromEntries(
          savedPrices.map((x) => [
            x.componentId,
            String(x.unitAmountCents / 100),
          ]),
        ),
      );
      const savedCodes = Array.isArray(snapshot.discountCodes)
        ? snapshot.discountCodes.filter(
            (x): x is string => typeof x === 'string',
          )
        : [];
      setDiscountCodes(savedCodes.join(', '));
      setTerms(
        typeof snapshot.customerTerms === 'string'
          ? snapshot.customerTerms
          : (data.quote.customer_terms ?? ''),
      );
      setInternalNotes(data.quote.internal_notes ?? '');
      setDuration(
        typeof snapshot.contractDurationMonths === 'number'
          ? String(snapshot.contractDurationMonths)
          : '',
      );
      setValidUntil(
        String(
          typeof snapshot.validUntil === 'string'
            ? snapshot.validUntil
            : data.quote.valid_until,
        ).slice(0, 10),
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to edit quote');
    } finally {
      setBusy(false);
    }
  };
  const reviseQuote = async (id: string) => {
    const nextTerms = window.prompt(
      label('Novas condições comerciais', 'Updated commercial terms'),
      terms,
    );
    if (nextTerms === null) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/enterprise/quotes/' + id + '/versions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerTerms: nextTerms }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Revision failed');
      setTerms(nextTerms);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revision failed');
    } finally {
      setBusy(false);
    }
  };
  const saveRule = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/quotes/approval-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleKey,
          threshold: Number(ruleThreshold),
          active: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Rule save failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Rule save failed');
    } finally {
      setBusy(false);
    }
  };
  const decideApproval = async (id: string, approvalId: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/enterprise/quotes/' + id + '/approvals',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId, decision: 'approved' }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Approval failed');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };
  const viewHistory = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/quotes/' + id, {
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'History unavailable');
      setHistory(data as HistoryData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'History unavailable');
    } finally {
      setBusy(false);
    }
  };
  const prepareConversion = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        '/api/enterprise/quotes/' + id + '/conversion',
        { method: 'POST' },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Conversion preparation failed');
      window.alert(
        label(
          'Preparação do contrato criada. A integração de contratos será ligada numa fase seguinte.',
          'Contract preparation created. Contract integration will be connected in a later phase.',
        ),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Conversion preparation failed',
      );
    } finally {
      setBusy(false);
    }
  };
  const cancelQuote = async (id: string) => {
    if (!confirm(label('Cancelar esta proposta?', 'Cancel this proposal?')))
      return;
    setBusy(true);
    try {
      const response = await fetch('/api/enterprise/quotes/' + id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
    }
  };
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 pb-20 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-emerald-400">
            Silentra for Barbers · Enterprise
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-white">
            {label('Propostas comerciais', 'Commercial quotes')}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {label(
              'Cria, negoceia e acompanha propostas personalizadas.',
              'Create, negotiate and track tailored proposals.',
            )}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          {label('Atualizar', 'Refresh')}
        </Button>
      </header>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}
      {shareUrl && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
          <ShieldCheck className="h-5 w-5 text-emerald-300" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-emerald-100">
              {label('Link seguro criado', 'Secure link created')}
            </p>
            <p className="truncate text-xs text-emerald-200/70">{shareUrl}</p>
          </div>
          <Button onClick={() => void copy()} size="sm">
            <Copy className="mr-2 h-4 w-4" />
            Copiar
          </Button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-emerald-200 underline"
          >
            <ExternalLink className="inline h-4 w-4" />
          </a>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,.7fr)]">
        <Card className="border-white/10 bg-zinc-950/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-white">
              <FilePlus2 className="h-5 w-5 text-emerald-300" />
              {editingQuoteId
                ? label('Nova versão da proposta', 'New quote version')
                : label('Construtor de propostas', 'Quote builder')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createQuote} className="space-y-5">
              <div className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-sm text-zinc-300">
                {label(
                  'Organização selecionada automaticamente pela sessão atual.',
                  'Organization selected from the current authenticated session.',
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-zinc-400">
                  {label('Nome do cliente', 'Customer name')}
                  <Input
                    required
                    minLength={2}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="mt-1"
                  />
                </label>
                <label className="text-xs text-zinc-400">
                  Email
                  <Input
                    required
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="mt-1"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-zinc-400">
                  {label('Localizações', 'Locations')}
                  <Input
                    type="number"
                    min="1"
                    max="500"
                    value={locations}
                    onChange={(e) => setLocations(e.target.value)}
                    className="mt-1"
                  />
                </label>
                <label className="text-xs text-zinc-400">
                  {label('Profissionais', 'Professionals')}
                  <Input
                    type="number"
                    min="1"
                    max="500"
                    value={professionals}
                    onChange={(e) => setProfessionals(e.target.value)}
                    className="mt-1"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-zinc-400">
                  {label('Periodicidade', 'Billing interval')}
                  <select
                    value={interval}
                    onChange={(e) =>
                      setInterval(e.target.value as 'month' | 'year')
                    }
                    className="mt-1 h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm text-white"
                  >
                    <option value="month">Mensal</option>
                    <option value="year">Anual</option>
                  </select>
                </label>
                <label className="text-xs text-zinc-400">
                  {label('Validade', 'Valid until')}
                  <Input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="mt-1"
                  />
                </label>
                <label className="text-xs text-zinc-400">
                  {label('Duração (meses)', 'Duration (months)')}
                  <Input
                    type="number"
                    min="1"
                    max="120"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="mt-1"
                  />
                </label>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium text-white">
                  {label('Serviços adicionais', 'Additional services')}
                </p>
                {extraComponents.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    {label(
                      'Sem extras ativos no catálogo publicado.',
                      'No active extras in the published catalog.',
                    )}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {extraComponents.map((c) => (
                      <div
                        key={c.id}
                        className="grid grid-cols-[1fr_90px_110px] items-center gap-2 rounded-xl border border-white/10 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm text-zinc-200">
                            {c.name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {money(c.unit_amount_cents)} · {c.interval}
                          </p>
                        </div>
                        <Input
                          aria-label="Quantidade"
                          type="number"
                          min="0"
                          max={c.max_quantity ?? 500}
                          value={extras[c.id] ?? '0'}
                          onChange={(e) =>
                            setExtras((old) => ({
                              ...old,
                              [c.id]: e.target.value,
                            }))
                          }
                        />
                        <Input
                          aria-label="Preço personalizado em euros"
                          placeholder={label('Preço €', 'Custom €')}
                          value={customPrices[c.id] ?? ''}
                          onChange={(e) =>
                            setCustomPrices((old) => ({
                              ...old,
                              [c.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label className="block text-xs text-zinc-400">
                {label(
                  'Códigos de desconto (separados por vírgula)',
                  'Discount codes (comma-separated)',
                )}
                <Input
                  value={discountCodes}
                  onChange={(e) => setDiscountCodes(e.target.value)}
                  className="mt-1"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                {label(
                  'Condições visíveis ao cliente',
                  'Customer-facing terms',
                )}
                <textarea
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                {label('Notas internas', 'Internal notes')}
                <textarea
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
              </label>
              <Button
                type="submit"
                disabled={
                  busy ||
                  !recipientName.trim() ||
                  !recipientEmail.trim() ||
                  !pricing
                }
                className="w-full"
              >
                {busy ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FilePlus2 className="mr-2 h-4 w-4" />
                )}
                {editingQuoteId
                  ? label('Guardar nova versão', 'Save new version')
                  : label('Criar proposta', 'Create quote')}
              </Button>
            </form>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card className="border-white/10 bg-zinc-950/60">
            <CardHeader>
              <CardTitle className="text-white">
                {label('Simulação em tempo real', 'Live pricing preview')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {pricing ? (
                <>
                  <div className="space-y-2">
                    {pricing.lines.map((line, i) => (
                      <div
                        key={i}
                        className="flex justify-between gap-3 text-sm"
                      >
                        <span className="text-zinc-400">
                          {line.name} × {line.quantity}
                        </span>
                        <span className="tabular-nums text-zinc-200">
                          {money(line.totalCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="my-4 border-t border-white/10" />
                  <div className="flex justify-between text-sm text-zinc-400">
                    <span>Descontos</span>
                    <span>−{money(pricing.discountCents)}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm text-zinc-400">
                    <span>Impostos</span>
                    <span>{money(pricing.taxCents)}</span>
                  </div>
                  <div className="mt-4 flex justify-between text-lg font-semibold text-white">
                    <span>Total</span>
                    <span>{money(pricing.billedNowCents)}</span>
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">
                    Equivalente mensal: {money(pricing.equivalentMonthlyCents)}
                  </p>
                </>
              ) : (
                <p className="text-sm text-zinc-500">
                  {label(
                    'A aguardar cálculo do servidor…',
                    'Waiting for server calculation…',
                  )}
                </p>
              )}
            </CardContent>
          </Card>
          <Card className="border-white/10 bg-zinc-950/60">
            <CardHeader>
              <CardTitle className="text-white">
                {label('Regras de aprovação', 'Approval thresholds')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-zinc-400">
                {label(
                  'Define limites que obrigam a aprovação antes do envio.',
                  'Set thresholds that require approval before sending.',
                )}
              </p>
              <select
                value={ruleKey}
                onChange={(e) => setRuleKey(e.target.value as typeof ruleKey)}
                className="mb-2 h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm text-white"
              >
                <option value="discount_bps">
                  {label(
                    'Desconto máximo (pontos base)',
                    'Discount threshold (basis points)',
                  )}
                </option>
                <option value="minimum_recurring_cents">
                  {label(
                    'Valor recorrente mínimo (cêntimos)',
                    'Minimum recurring amount (cents)',
                  )}
                </option>
                <option value="special_terms">
                  {label('Condições especiais', 'Special terms')}
                </option>
                <option value="custom_component">
                  {label('Preços personalizados', 'Custom component prices')}
                </option>
              </select>
              <Input
                type="number"
                min="0"
                value={ruleThreshold}
                onChange={(e) => setRuleThreshold(e.target.value)}
                className="mb-3"
              />
              <Button size="sm" disabled={busy} onClick={() => void saveRule()}>
                {label('Guardar regra', 'Save rule')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
      {history && (
        <Card className="border-emerald-300/15 bg-zinc-950/70">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-white">
              <span>Histórico · #{history.quote.id.slice(0, 8)}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setHistory(null)}
              >
                Fechar
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <h3 className="mb-2 text-sm font-medium text-zinc-300">Versões</h3>
            <div className="space-y-2">
              {history.versions.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap justify-between gap-2 rounded-lg border border-white/10 p-3 text-sm"
                >
                  <span className="text-zinc-300">
                    v{v.version_number} · {v.source} · {v.interval}
                  </span>
                  <span className="font-medium tabular-nums text-white">
                    {money(v.total_cents)}
                  </span>
                  <span className="w-full text-xs text-zinc-500">
                    {date(v.created_at)}
                  </span>
                </div>
              ))}
            </div>
            <h3 className="mb-2 mt-5 text-sm font-medium text-zinc-300">
              Atividade
            </h3>
            <div className="space-y-2">
              {history.events.map((event) => (
                <div
                  key={event.id}
                  className="rounded-lg border border-white/10 p-3"
                >
                  <p className="text-sm text-zinc-200">
                    {event.event_type.replaceAll('_', ' ')} · {event.actor_type}
                  </p>
                  {event.message && (
                    <p className="mt-1 text-xs text-zinc-400">
                      {event.message}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-zinc-500">
                    {date(event.created_at)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      <Card className="border-white/10 bg-zinc-950/60">
        <CardHeader>
          <CardTitle className="text-white">
            {label('Histórico de propostas', 'Quote history')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-white/5" />
          ) : quotes.length === 0 ? (
            <p className="text-sm text-zinc-500">
              {label('Ainda não existem propostas.', 'No quotes yet.')}
            </p>
          ) : (
            <div className="space-y-2">
              {quotes.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      #{q.quote_number} · {q.recipient_name}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {q.recipient_email} · {date(q.valid_until)}
                    </p>
                  </div>
                  <span className="rounded-full border border-white/10 px-2 py-1 text-xs text-zinc-300">
                    {q.status}
                  </span>
                  {(q.enterprise_quote_approvals ?? []).some(
                    (a) => a.status === 'pending',
                  ) && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void decideApproval(
                          q.id,
                          (q.enterprise_quote_approvals ?? []).find(
                            (a) => a.status === 'pending',
                          )!.id,
                        )
                      }
                    >
                      <Check className="mr-2 h-3.5 w-3.5" />
                      Aprovar
                    </Button>
                  )}
                  {[
                    'draft',
                    'pending_approval',
                    'sent',
                    'viewed',
                    'negotiating',
                  ].includes(q.status) && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void editQuote(q.id)}
                    >
                      Editar
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void viewHistory(q.id)}
                  >
                    Histórico
                  </Button>
                  {q.status === 'accepted' && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void prepareConversion(q.id)}
                    >
                      <Check className="mr-2 h-3.5 w-3.5" />
                      Preparar contrato
                    </Button>
                  )}
                  {['draft', 'negotiating'].includes(q.status) && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void reviseQuote(q.id)}
                    >
                      <FilePlus2 className="mr-2 h-3.5 w-3.5" />
                      Nova versão
                    </Button>
                  )}
                  {['draft', 'negotiating'].includes(q.status) && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void sendQuote(q.id)}
                    >
                      <Send className="mr-2 h-3.5 w-3.5" />
                      Enviar
                    </Button>
                  )}
                  {![
                    'accepted',
                    'rejected',
                    'expired',
                    'cancelled',
                    'converted',
                  ].includes(q.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void cancelQuote(q.id)}
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      Cancelar
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
