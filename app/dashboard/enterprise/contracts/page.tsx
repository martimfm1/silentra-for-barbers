'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, CreditCard, CalendarClock, Plus, ArrowUpRight } from 'lucide-react';

type Contract = {
  id: string;
  contract_number: number;
  quote_id: string;
  status: string;
  payment_method: 'manual' | 'stripe';
  billing_interval: 'month' | 'year';
  recurring_amount_cents: number;
  monthly_equivalent_cents: number;
  locations_contracted: number;
  professionals_contracted: number;
  starts_at: string;
  renews_at: string | null;
  ends_at: string | null;
  last_payment_status: string;
  stripe_status: string | null;
  stripe_subscription_id: string | null;
};

type Metrics = {
  contracts: { total: number; active: number; pendingPayment: number; pastDue: number; suspended: number; cancelled: number };
  mrrCents: number; arrCents: number; invoicedCents: number; receivedCents: number;
  debtCents: number; discountsCents: number; vatCents: number; creditsCents: number;
};

const money = (cents: number, locale: string) => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'pt-PT', {
  style: 'currency', currency: 'EUR',
}).format((Number(cents) || 0) / 100);
const date = (value: string | null, locale: string) => value
  ? new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { dateStyle: 'medium' }).format(new Date(value))
  : '—';

export default function EnterpriseContractsPage() {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const t = (pt: string, english: string) => en ? english : pt;
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [quoteId, setQuoteId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'manual' | 'stripe'>('manual');
  const [locations, setLocations] = useState('1');
  const [professionals, setProfessionals] = useState('1');
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [reason, setReason] = useState('');
  const [resourceType, setResourceType] = useState<'professional' | 'location'>('professional');
  const [resourceId, setResourceId] = useState('');
  const [resourceStatus, setResourceStatus] = useState('active');
  const [billable, setBillable] = useState(true);
  const [included, setIncluded] = useState(false);
  const [manualPaymentAmount, setManualPaymentAmount] = useState('');
  const [manualPaymentReference, setManualPaymentReference] = useState('');
  const [manualPaymentStatus, setManualPaymentStatus] = useState('succeeded');
  const [invoiceReference, setInvoiceReference] = useState('');
  const [invoiceSubtotal, setInvoiceSubtotal] = useState('');
  const [invoiceDiscount, setInvoiceDiscount] = useState('0');
  const [invoiceTax, setInvoiceTax] = useState('0');
  const [invoicePaid, setInvoicePaid] = useState('0');
  const [invoiceStatus, setInvoiceStatus] = useState('open');

  const refresh = useCallback(async (preferredId?: string) => {
    setLoading(true);
    setError('');
    try {
      const [contractsResponse, metricsResponse] = await Promise.all([
        fetch('/api/enterprise/contracts', { cache: 'no-store' }),
        fetch('/api/enterprise/contracts/metrics', { cache: 'no-store' }),
      ]);
      const [contractsData, metricsData] = await Promise.all([contractsResponse.json(), metricsResponse.json()]);
      if (!contractsResponse.ok) throw new Error(contractsData.error || 'Unable to load contracts');
      if (!metricsResponse.ok) throw new Error(metricsData.error || 'Unable to load billing metrics');
      const rows = contractsData.contracts ?? [];
      setContracts(rows);
      setMetrics(metricsData);
      const nextId = preferredId || selectedId || rows[0]?.id || '';
      setSelectedId(nextId);
      if (nextId) {
        const response = await fetch('/api/enterprise/contracts/' + nextId, { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load contract');
        setDetails(data);
      } else setDetails(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Enterprise contracts');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selected = useMemo(() => contracts.find((item) => item.id === selectedId) ?? null, [contracts, selectedId]);

  const perform = async (url: string, method: string, body: Record<string, unknown>, idempotent = false) => {
    setBusy(true); setError('');
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(idempotent ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Operation failed');
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const createContract = async () => {
    const data = await perform('/api/enterprise/contracts', 'POST', {
      quoteId: quoteId.trim(), paymentMethod, startsAt: new Date().toISOString(),
    });
    if (data?.contract?.id) {
      setQuoteId('');
      await refresh(data.contract.id);
    }
  };

  const amend = async () => {
    if (!selected) return;
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/amendments', 'POST', {
      locations: Number(locations), professionals: Number(professionals), interval,
      reason, effectiveAt: new Date().toISOString(),
    }, true);
    if (data) { setReason(''); await refresh(selected.id); }
  };

  const action = async (name: string) => {
    if (!selected) return;
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/actions', 'POST', {
      action: name, reason,
    }, true);
    if (data) await refresh(selected.id);
  };

  const addResource = async () => {
    if (!selected) return;
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/resources', 'POST', {
      resourceType, resourceId: resourceId.trim(), status: resourceStatus, billable,
      includedInMinimum: resourceType === 'professional' ? included : false,
      includedInContract: resourceType === 'location' ? included : false,
      effectiveFrom: new Date().toISOString(),
    });
    if (data) { setResourceId(''); await refresh(selected.id); }
  };

  const addExternalInvoice = async () => {
    if (!selected) return;
    const cents = (value: string) => Math.round(Number(value.replace(',', '.')) * 100);
    const subtotalCents = cents(invoiceSubtotal);
    const discountCents = cents(invoiceDiscount);
    const taxCents = cents(invoiceTax);
    const amountPaidCents = cents(invoicePaid);
    const totalCents = subtotalCents - discountCents + taxCents;
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/invoices', 'POST', {
      reference: invoiceReference.trim(), subtotalCents, discountCents, taxCents, totalCents,
      amountPaidCents, status: invoiceStatus,
    }, true);
    if (data) {
      setInvoiceReference(''); setInvoiceSubtotal(''); setInvoiceDiscount('0'); setInvoiceTax('0'); setInvoicePaid('0');
      await refresh(selected.id);
    }
  };

  const addManualPayment = async () => {
    if (!selected) return;
    const amountCents = Math.round(Number(manualPaymentAmount.replace(',', '.')) * 100);
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/payments', 'POST', {
      amountCents, status: manualPaymentStatus, reference: manualPaymentReference,
      paidAt: new Date().toISOString(),
    }, true);
    if (data) {
      setManualPaymentAmount('');
      setManualPaymentReference('');
      await refresh(selected.id);
    }
  };

  const checkout = async () => {
    if (!selected) return;
    const data = await perform('/api/enterprise/contracts/' + selected.id + '/checkout', 'POST', {}, true);
    if (data?.url) window.location.assign(data.url);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Silentra for Barbers / Enterprise</p>
          <h1 className="text-2xl font-semibold tracking-tight">{t('Contratos e faturação', 'Contracts & billing')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t('Contratos comerciais, alterações, recursos faturáveis e histórico financeiro da organização.', 'Commercial contracts, amendments, billable resources and organization billing history.')}
          </p>
        </div>
        <Button variant="outline" onClick={() => void refresh()} disabled={loading || busy}>
          <RefreshCw className="mr-2 h-4 w-4" /> {t('Atualizar', 'Refresh')}
        </Button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [t('MRR', 'MRR'), metrics ? money(metrics.mrrCents, locale) : '—'],
          [t('ARR', 'ARR'), metrics ? money(metrics.arrCents, locale) : '—'],
          [t('Recebido', 'Received'), metrics ? money(metrics.receivedCents, locale) : '—'],
          [t('Dívida', 'Outstanding'), metrics ? money(metrics.debtCents, locale) : '—'],
        ].map(([label, value]) => (
          <Card key={label} className="border-white/10 bg-zinc-950/60">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.5fr)]">
        <div className="space-y-5">
          <Card className="border-white/10 bg-zinc-950/60">
            <CardHeader><CardTitle className="text-base">{t('Criar contrato a partir de proposta', 'Create contract from quote')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="enterprise-quote-id">{t('ID da proposta aceite', 'Accepted quote ID')}</Label>
                <Input id="enterprise-quote-id" value={quoteId} onChange={(e) => setQuoteId(e.target.value)} placeholder="UUID" />
              </div>
              <div className="space-y-1.5">
                <Label>{t('Método de pagamento', 'Payment method')}</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" size="sm" variant={paymentMethod === 'manual' ? 'default' : 'outline'} onClick={() => setPaymentMethod('manual')}>{t('Manual', 'Manual')}</Button>
                  <Button type="button" size="sm" variant={paymentMethod === 'stripe' ? 'default' : 'outline'} onClick={() => setPaymentMethod('stripe')}>Stripe</Button>
                </div>
              </div>
              <Button className="w-full" onClick={() => void createContract()} disabled={busy || quoteId.trim().length < 20}>
                <Plus className="mr-2 h-4 w-4" /> {t('Criar contrato', 'Create contract')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('Apenas propostas aceites podem ser convertidas. A versão e os preços aceites ficam preservados.', 'Only accepted quotes can be converted. The accepted version and prices are preserved.')}</p>
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-zinc-950/60">
            <CardHeader><CardTitle className="text-base">{t('Contratos', 'Contracts')}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {loading && <p className="text-sm text-muted-foreground">{t('A carregar…', 'Loading…')}</p>}
              {!loading && contracts.length === 0 && <p className="text-sm text-muted-foreground">{t('Ainda não existem contratos Enterprise.', 'No Enterprise contracts yet.')}</p>}
              {contracts.map((contract) => (
                <button key={contract.id} type="button" onClick={() => { setSelectedId(contract.id); void refresh(contract.id); }}
                  className={`w-full rounded-xl border p-3 text-left transition ${selectedId === contract.id ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">#{contract.contract_number}</span>
                    <Badge variant="outline">{contract.status}</Badge>
                  </div>
                  <p className="mt-1 text-sm tabular-nums">{money(contract.recurring_amount_cents, locale)} / {contract.billing_interval === 'year' ? t('ano', 'year') : t('mês', 'month')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{contract.professionals_contracted} {t('profissionais', 'professionals')} · {contract.locations_contracted} {t('localizações', 'locations')}</p>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          {!selected || !details ? (
            <Card className="border-white/10 bg-zinc-950/60"><CardContent className="p-8 text-center text-sm text-muted-foreground">{t('Seleciona um contrato para consultar os detalhes.', 'Select a contract to view its details.')}</CardContent></Card>
          ) : (
            <>
              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><CardTitle className="text-lg">{t('Contrato', 'Contract')} #{selected.contract_number}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{selected.id}</p></div>
                    <Badge variant="outline">{selected.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><p className="text-xs text-muted-foreground">{t('Valor recorrente', 'Recurring amount')}</p><p className="text-xl font-semibold tabular-nums">{money(selected.recurring_amount_cents, locale)}</p></div>
                    <div><p className="text-xs text-muted-foreground">{t('Equivalente mensal', 'Monthly equivalent')}</p><p className="text-xl font-semibold tabular-nums">{money(selected.monthly_equivalent_cents, locale)}</p></div>
                    <div><p className="text-xs text-muted-foreground">{t('Início', 'Start date')}</p><p className="font-medium">{date(selected.starts_at, locale)}</p></div>
                    <div><p className="text-xs text-muted-foreground">{t('Renovação', 'Renewal')}</p><p className="font-medium">{date(selected.renews_at, locale)}</p></div>
                  </div>
                  <Separator className="bg-white/10" />
                  <div className="flex flex-wrap gap-2">
                    {selected.payment_method === 'stripe' && !selected.stripe_subscription_id && (
                      <Button size="sm" onClick={() => void checkout()} disabled={busy}><CreditCard className="mr-2 h-4 w-4" /> {t('Abrir Checkout', 'Open Checkout')}</Button>
                    )}
                    {selected.status === 'active' && <Button size="sm" variant="outline" onClick={() => void action('suspend')} disabled={busy}>{t('Suspender', 'Suspend')}</Button>}
                    {selected.status === 'suspended' && <Button size="sm" variant="outline" onClick={() => void action('reactivate')} disabled={busy}>{t('Reativar', 'Reactivate')}</Button>}
                    {!['cancelled', 'expired'].includes(selected.status) && <Button size="sm" variant="destructive" onClick={() => void action('cancel')} disabled={busy}>{t('Cancelar', 'Cancel')}</Button>}
                    <Button size="sm" variant="outline" onClick={() => void action('renew')} disabled={busy}><CalendarClock className="mr-2 h-4 w-4" /> {t('Renovar', 'Renew')}</Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Alteração contratual', 'Contract amendment')}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5"><Label>{t('Localizações', 'Locations')}</Label><Input type="number" min="1" max="500" value={locations} onChange={(e) => setLocations(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('Profissionais', 'Professionals')}</Label><Input type="number" min="1" max="500" value={professionals} onChange={(e) => setProfessionals(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('Periodicidade', 'Interval')}</Label><select value={interval} onChange={(e) => setInterval(e.target.value as 'month' | 'year')} className="h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm"><option value="month">{t('Mensal', 'Monthly')}</option><option value="year">{t('Anual', 'Yearly')}</option></select></div>
                  </div>
                  <div className="space-y-1.5"><Label>{t('Motivo / condições', 'Reason / terms')}</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Descrição da alteração', 'Describe the change')} /></div>
                  <Button onClick={() => void amend()} disabled={busy}>{t('Registar alteração', 'Record amendment')}</Button>
                  <p className="text-xs text-muted-foreground">{t('A alteração cria uma nova versão imutável e regista o impacto recorrente. As versões anteriores mantêm-se.', 'The amendment creates a new immutable version and records recurring financial impact. Previous versions are retained.')}</p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Profissionais e localizações faturáveis', 'Billable professionals & locations')}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label>{t('Tipo', 'Type')}</Label><select value={resourceType} onChange={(e) => setResourceType(e.target.value as 'professional' | 'location')} className="h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm"><option value="professional">{t('Profissional', 'Professional')}</option><option value="location">{t('Localização', 'Location')}</option></select></div>
                    <div className="space-y-1.5"><Label>{t('ID do recurso', 'Resource ID')}</Label><Input value={resourceId} onChange={(e) => setResourceId(e.target.value)} placeholder="UUID" /></div>
                    <div className="space-y-1.5"><Label>{t('Estado', 'Status')}</Label><select value={resourceStatus} onChange={(e) => setResourceStatus(e.target.value)} className="h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm"><option value="active">{t('Ativo', 'Active')}</option><option value="inactive">{t('Inativo', 'Inactive')}</option><option value="temporarily_disabled">{t('Temporariamente desativado', 'Temporarily disabled')}</option></select></div>
                    <div className="flex flex-wrap items-center gap-4 pt-6 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} />{t('Faturável', 'Billable')}</label><label className="flex items-center gap-2"><input type="checkbox" checked={included} onChange={(e) => setIncluded(e.target.checked)} />{resourceType === 'professional' ? t('Incluído no mínimo', 'Included in minimum') : t('Incluído no contrato', 'Included in contract')}</label></div>
                  </div>
                  <Button variant="outline" onClick={() => void addResource()} disabled={busy || resourceId.trim().length < 20}><Plus className="mr-2 h-4 w-4" />{t('Guardar recurso', 'Save resource')}</Button>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['professionals', 'locations'] as const).map((type) => {
                      const summary = details.resourceSummary?.[type] ?? {};
                      return <div key={type} className="rounded-lg border border-white/10 p-3 text-xs">
                        <p className="mb-2 font-medium">{type === 'professionals' ? t('Profissionais', 'Professionals') : t('Localizações', 'Locations')}</p>
                        <p>{t('Ativos', 'Active')}: {summary.active ?? 0} · {t('Inativos', 'Inactive')}: {summary.inactive ?? 0}</p>
                        <p>{t('Temporários', 'Temporary')}: {summary.temporarilyDisabled ?? 0} · {t('Faturáveis', 'Billable')}: {summary.billable ?? 0}</p>
                        <p>{type === 'professionals' ? t('Incluídos no mínimo', 'Included in minimum') : t('Incluídas no contrato', 'Included in contract')}: {(type === 'professionals' ? summary.includedInMinimum : summary.includedInContract) ?? 0}</p>
                      </div>;
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Registar fatura externa', 'Record external invoice')}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label>{t('Referência da fatura', 'Invoice reference')}</Label><Input value={invoiceReference} onChange={(e) => setInvoiceReference(e.target.value)} placeholder="FT 2026/001" /></div>
                    <div className="space-y-1.5"><Label>{t('Subtotal (€)', 'Subtotal (€)')}</Label><Input inputMode="decimal" value={invoiceSubtotal} onChange={(e) => setInvoiceSubtotal(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('Desconto (€)', 'Discount (€)')}</Label><Input inputMode="decimal" value={invoiceDiscount} onChange={(e) => setInvoiceDiscount(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('IVA (€)', 'VAT (€)')}</Label><Input inputMode="decimal" value={invoiceTax} onChange={(e) => setInvoiceTax(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('Já recebido (€)', 'Already received (€)')}</Label><Input inputMode="decimal" value={invoicePaid} onChange={(e) => setInvoicePaid(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label>{t('Estado', 'Status')}</Label><select value={invoiceStatus} onChange={(e) => setInvoiceStatus(e.target.value)} className="h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm"><option value="open">{t('Em aberto', 'Open')}</option><option value="paid">{t('Paga', 'Paid')}</option><option value="void">{t('Anulada', 'Void')}</option></select></div>
                  </div>
                  <p className="text-sm font-medium tabular-nums">{t('Total calculado', 'Calculated total')}: {money(Math.round((Number(invoiceSubtotal.replace(',', '.')) - Number(invoiceDiscount.replace(',', '.')) + Number(invoiceTax.replace(',', '.'))) * 100), locale)}</p>
                  <Button variant="outline" onClick={() => void addExternalInvoice()} disabled={busy || invoiceReference.trim().length < 2 || Number(invoiceSubtotal.replace(',', '.')) <= 0}>{t('Registar referência externa', 'Record external reference')}</Button>
                  <p className="text-xs text-muted-foreground">{t('Regista uma fatura emitida fora da Silentra. Não cria nem emite documentos fiscais.', 'Records an invoice issued outside Silentra. It does not create or issue tax documents.')}</p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Registar pagamento manual', 'Record manual payment')}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5"><Label>{t('Valor (€)', 'Amount (€)')}</Label><Input inputMode="decimal" value={manualPaymentAmount} onChange={(e) => setManualPaymentAmount(e.target.value)} placeholder="150,00" /></div>
                    <div className="space-y-1.5"><Label>{t('Referência', 'Reference')}</Label><Input value={manualPaymentReference} onChange={(e) => setManualPaymentReference(e.target.value)} placeholder={t('Transferência / comprovativo', 'Transfer / receipt')} /></div>
                    <div className="space-y-1.5"><Label>{t('Estado', 'Status')}</Label><select value={manualPaymentStatus} onChange={(e) => setManualPaymentStatus(e.target.value)} className="h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm"><option value="succeeded">{t('Recebido', 'Received')}</option><option value="pending">{t('Pendente', 'Pending')}</option><option value="failed">{t('Falhado', 'Failed')}</option></select></div>
                  </div>
                  <Button variant="outline" onClick={() => void addManualPayment()} disabled={busy || Number(manualPaymentAmount.replace(',', '.')) <= 0 || manualPaymentReference.trim().length < 2}>{t('Guardar pagamento', 'Save payment')}</Button>
                  <p className="text-xs text-muted-foreground">{t('Regista apenas a referência e o estado do pagamento. Não emite faturas ou documentos fiscais.', 'Records only the payment reference and status. It does not issue invoices or tax documents.')}</p>
                  <div className="space-y-2">
                    {(details.payments ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('Sem pagamentos registados.', 'No payments recorded.')}</p>}
                    {(details.payments ?? []).map((payment: any) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3">
                      <div><p className="text-sm font-medium">{payment.payment_method === 'manual' ? t('Manual', 'Manual') : 'Stripe'} · {payment.status}</p><p className="text-xs text-muted-foreground">{payment.reference || payment.stripe_payment_intent_id || '—'}</p></div>
                      <p className="text-sm font-semibold tabular-nums">{money(payment.amount_cents - payment.amount_refunded_cents, locale)}</p>
                    </div>)}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Versões imutáveis', 'Immutable versions')}</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {(details.versions ?? []).map((version: any) => <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 p-3">
                    <div><p className="text-sm font-medium">v{version.version_number} · {version.source}</p><p className="text-xs text-muted-foreground">{date(version.effective_at, locale)} · {version.billing_interval === 'year' ? t('Anual', 'Yearly') : t('Mensal', 'Monthly')}</p></div>
                    <p className="text-sm font-semibold tabular-nums">{money(version.total_amount_cents, locale)}</p>
                  </div>)}
                  {(details.versions ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('Sem versões disponíveis.', 'No versions available.')}</p>}
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Histórico contratual', 'Contract history')}</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {(details.amendments ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('Sem alterações registadas.', 'No amendments recorded.')}</p>}
                  {(details.amendments ?? []).map((item: any) => <div key={item.id} className="rounded-lg border border-white/10 p-3">
                    <div className="flex flex-wrap justify-between gap-2"><span className="text-sm font-medium">{item.amendment_type}</span><span className="text-xs text-muted-foreground">{date(item.effective_at, locale)}</span></div>
                    <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                    <p className="mt-1 text-xs tabular-nums">{t('Impacto mensal equivalente + diferença única', 'Monthly-equivalent impact + one-time delta')}: {money(item.financial_impact_cents, locale)}</p>
                  </div>)}
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-zinc-950/60">
                <CardHeader><CardTitle className="text-base">{t('Faturas e pagamentos', 'Invoices & payments')}</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {(details.invoices ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('Ainda não existem faturas Stripe reconciliadas.', 'No Stripe invoices have been reconciled yet.')}</p>}
                  {(details.invoices ?? []).map((invoice: any) => <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 p-3">
                    <div><p className="text-sm font-medium">{invoice.invoice_number || invoice.stripe_invoice_id}</p><p className="text-xs text-muted-foreground">{invoice.status} · {date(invoice.period_start, locale)}</p></div>
                    <div className="text-right"><p className="text-sm font-semibold tabular-nums">{money(invoice.total_cents, locale)}</p><p className="text-xs text-muted-foreground">{t('Recebido', 'Received')}: {money(invoice.amount_paid_cents, locale)}</p></div>
                    {invoice.hosted_invoice_url && <a className="text-xs text-emerald-400 hover:underline" href={invoice.hosted_invoice_url} target="_blank" rel="noreferrer">{t('Abrir Stripe', 'Open Stripe')} <ArrowUpRight className="inline h-3 w-3" /></a>}
                  </div>)}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
