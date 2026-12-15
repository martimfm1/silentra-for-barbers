import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';
import { getStripeClient } from '@/lib/stripe/server';
import { EnterpriseContractStripeService } from '@/services/billing/enterprise-contract-stripe.service';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const jsonEqual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

async function POST__unobserved(request: Request, { params }: { params: Promise<{ contractId: string }> }) {
  try {
    const { contractId } = await params;
    const { admin, barbershopId, userId, role } = await requireModuleContext('multi_location', 'team', request);
    if (role !== 'owner') return NextResponse.json({ error: 'Owner access required' }, { status: 403 });
    const parsed = await readJsonObject(request, {
      maxBytes: 32 * 1024,
      allowedKeys: ['locations', 'professionals', 'interval', 'extras', 'discountCodes', 'customPrices', 'effectiveAt', 'reason', 'catalogVersionId', 'customerTerms'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const { data: contract, error: contractError } = await admin.from('enterprise_contracts')
      .select('*').eq('id', contractId).eq('barbershop_id', barbershopId).maybeSingle();
    if (contractError) throw contractError;
    if (!contract) return NextResponse.json({ error: 'Contract not found' }, { status: 404 });
    if (['cancelled', 'expired'].includes(contract.status)) return NextResponse.json({ error: 'Contract is closed' }, { status: 409 });

    const { data: currentVersion, error: versionError } = await admin.from('enterprise_contract_versions')
      .select('snapshot,pricing_result,recurring_amount_cents,one_time_amount_cents').eq('id', contract.current_version_id).eq('contract_id', contractId).maybeSingle();
    if (versionError) throw versionError;
    if (!currentVersion) return NextResponse.json({ error: 'Current contract version not found' }, { status: 409 });
    const previous = currentVersion.snapshot as Record<string, unknown>;

    const locations = body.locations === undefined ? Number(previous.locations ?? contract.locations_contracted) : typeof body.locations === 'number' ? body.locations : Number.NaN;
    const professionals = body.professionals === undefined ? Number(previous.professionals ?? contract.professionals_contracted) : typeof body.professionals === 'number' ? body.professionals : Number.NaN;
    const interval = body.interval === undefined ? String(previous.interval ?? contract.billing_interval) : typeof body.interval === 'string' ? body.interval : '';
    const extras = body.extras === undefined ? previous.extras ?? [] : body.extras;
    const discountCodes = body.discountCodes === undefined ? previous.discountCodes ?? [] : body.discountCodes;
    const customPrices = body.customPrices === undefined ? previous.customPrices ?? [] : body.customPrices;
    const effectiveAt = typeof body.effectiveAt === 'string' ? new Date(body.effectiveAt) : new Date();
    const reason = clean(body.reason, 2000);
    if (!Number.isInteger(locations) || locations < 1 || locations > 500 ||
      !Number.isInteger(professionals) || professionals < 1 || professionals > 500 ||
      (interval !== 'month' && interval !== 'year') ||
      !Array.isArray(extras) || extras.length > 50 ||
      !Array.isArray(discountCodes) || discountCodes.length > 20 ||
      !Array.isArray(customPrices) || customPrices.length > 50 ||
      Number.isNaN(effectiveAt.getTime()) || effectiveAt.getTime() > Date.now() + 60_000) {
      return NextResponse.json({ error: 'Invalid amendment details. Future-effective changes must be scheduled separately.' }, { status: 400 });
    }

    const { data: catalog, error: catalogError } = await admin.from('enterprise_pricing_catalogs')
      .select('id').eq('barbershop_id', barbershopId).eq('status', 'active').maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog) return NextResponse.json({ error: 'No active Enterprise pricing catalog' }, { status: 409 });
    const now = new Date().toISOString();
    let versionQuery = admin.from('enterprise_pricing_catalog_versions')
      .select('id,annual_discount_bps,minimum_recurring_cents')
      .eq('catalog_id', catalog.id).eq('barbershop_id', barbershopId).eq('status', 'published')
      .lte('valid_from', now).or(`valid_until.is.null,valid_until.gt.${now}`);
    if (typeof body.catalogVersionId === 'string') versionQuery = versionQuery.eq('id', body.catalogVersionId);
    const { data: catalogVersion, error: catalogVersionError } = await versionQuery
      .order('version_number', { ascending: false }).limit(1).maybeSingle();
    if (catalogVersionError) throw catalogVersionError;
    if (!catalogVersion) return NextResponse.json({ error: 'No valid published pricing version' }, { status: 409 });

    const [componentResult, discountResult] = await Promise.all([
      admin.from('enterprise_pricing_components').select('*').eq('catalog_version_id', catalogVersion.id)
        .eq('barbershop_id', barbershopId).eq('active', true).lte('valid_from', now)
        .or(`valid_until.is.null,valid_until.gt.${now}`),
      admin.from('enterprise_pricing_discounts').select('*').eq('catalog_version_id', catalogVersion.id)
        .eq('barbershop_id', barbershopId).eq('active', true),
    ]);
    if (componentResult.error || discountResult.error) throw componentResult.error ?? discountResult.error;

    const components = componentResult.data ?? [];
    const overrides = new Map<string, number>();
    for (const item of customPrices) {
      if (!item || typeof item.componentId !== 'string' || !Number.isSafeInteger(item.unitAmountCents) ||
        item.unitAmountCents < 0 || item.unitAmountCents > 100_000_000 || overrides.has(item.componentId) ||
        !components.some((component) => component.id === item.componentId)) {
        return NextResponse.json({ error: 'Invalid custom component price' }, { status: 400 });
      }
      overrides.set(item.componentId, item.unitAmountCents);
    }
    const pricing = calculateEnterprisePrice({
      catalogVersionId: catalogVersion.id,
      components: components.map((component) => overrides.has(component.id)
        ? { ...component, unit_amount_cents: overrides.get(component.id) }
        : component) as never,
      discounts: (discountResult.data ?? []) as never,
      input: { locations, professionals, interval, extras: extras as never, discountCodes: discountCodes as never },
      annualDiscountBps: catalogVersion.annual_discount_bps,
      minimumRecurringCents: Number(catalogVersion.minimum_recurring_cents),
    });
    const snapshot = {
      ...previous,
      catalogVersionId: catalogVersion.id,
      locations, professionals, interval, extras, discountCodes, customPrices,
      components: pricing.lines,
      discounts: pricing.discounts,
      customerTerms: body.customerTerms === undefined ? clean(previous.customerTerms, 10000) : clean(body.customerTerms, 10000),
      amendmentReason: reason,
    };
    const recurringImpact = Number(pricing.equivalentMonthlyCents ?? pricing.monthlyRecurringCents) - Number(contract.monthly_equivalent_cents ?? 0);
    const oneTimeImpact = Number(pricing.oneTimeCents ?? 0) - Number(currentVersion.one_time_amount_cents ?? 0);
    const impact = recurringImpact + oneTimeImpact;
    const changes = [
      Number(locations) !== Number(contract.locations_contracted) ? 'locations_changed' : null,
      Number(professionals) !== Number(contract.professionals_contracted) ? 'professionals_changed' : null,
      !jsonEqual(extras, previous.extras) ? 'extras_changed' : null,
      interval !== contract.billing_interval ? 'interval_changed' : null,
      !jsonEqual(discountCodes, previous.discountCodes) || !jsonEqual(customPrices, previous.customPrices) ? 'discount_changed' : null,
      !jsonEqual(body.customerTerms, undefined) && !jsonEqual(body.customerTerms, previous.customerTerms) ? 'terms_changed' : null,
    ].filter((value): value is string => value !== null);
    const amendmentType = changes.length === 1 ? changes[0] : 'manual_adjustment';
    const requestKey = request.headers.get('idempotency-key')?.trim() || '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey)) {
      return NextResponse.json({ error: 'A UUID Idempotency-Key header is required for every amendment' }, { status: 400 });
    }
    const versionId = requestKey;
    const isStripeLinked = contract.payment_method === 'stripe' && Boolean(contract.stripe_subscription_id);
    let finalSnapshot = snapshot;
    let finalPricing = pricing;
    let finalEffectiveAt = effectiveAt;
    let finalImpact = impact;
    let finalAmendmentType = amendmentType;
    let operationId: string | null = null;
    let operationKey: string | null = null;

    if (isStripeLinked) {
      const secretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
      if (!secretKey) return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
      if (secretKey.startsWith('sk_live_') && process.env.ENTERPRISE_STRIPE_LIVE_ENABLED !== 'true') {
        return NextResponse.json({ error: 'Enterprise live billing is disabled until explicitly authorized' }, { status: 403 });
      }
      if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
        return NextResponse.json({ error: 'Stripe key mode is not recognized' }, { status: 503 });
      }
      if (Number(pricing.taxCents ?? 0) > 0) {
        return NextResponse.json({ error: 'Tax collection is not configured for Stripe contract changes' }, { status: 409 });
      }
      const requestHash = createHash('sha256').update(JSON.stringify({
        locations, professionals, interval, extras, discountCodes, customPrices,
        effectiveAt: effectiveAt.toISOString(), reason, customerTerms: body.customerTerms ?? null,
        catalogVersionId: body.catalogVersionId ?? null,
      })).digest('hex');
      operationKey = `enterprise-contract-amendment:${contractId}:${requestKey}`;
      const oneTimeDelta = Math.max(0, Number(pricing.oneTimeCents ?? 0) - Number(currentVersion.one_time_amount_cents ?? 0));
      const requestSnapshot = {
        requestHash, versionId, snapshot, pricingResult: pricing, amendmentType,
        effectiveAt: effectiveAt.toISOString(), financialImpactCents: impact,
        reason: reason || 'Contract amendment', oneTimeDelta,
      };
      const { error: operationInsertError } = await admin.from('enterprise_contract_billing_operations').upsert({
        contract_id: contractId, barbershop_id: barbershopId,
        operation_type: 'subscription_update', idempotency_key: operationKey,
        request_snapshot: requestSnapshot, status: 'processing', updated_at: new Date().toISOString(),
      }, { onConflict: 'idempotency_key', ignoreDuplicates: true });
      if (operationInsertError) throw operationInsertError;
      const { data: operation, error: operationReadError } = await admin.from('enterprise_contract_billing_operations')
        .select('*').eq('idempotency_key', operationKey).eq('barbershop_id', barbershopId).single();
      if (operationReadError) throw operationReadError;
      operationId = operation.id;
      const saved = operation.request_snapshot as typeof requestSnapshot;
      if (saved.requestHash !== requestHash) {
        return NextResponse.json({ error: 'Idempotency key was already used with different amendment details' }, { status: 409 });
      }
      if (operation.status === 'succeeded') {
        return NextResponse.json({
          amendment: operation.result_snapshot, pricing: saved.pricingResult,
          financialImpactCents: saved.financialImpactCents, reused: true,
        }, { headers: { 'Cache-Control': 'private, no-store' } });
      }
      finalSnapshot = saved.snapshot;
      finalPricing = saved.pricingResult;
      finalEffectiveAt = new Date(saved.effectiveAt);
      finalImpact = Number(saved.financialImpactCents);
      finalAmendmentType = saved.amendmentType;

      const existingSubscription = await getStripeClient().subscriptions.retrieve(contract.stripe_subscription_id);
      if (existingSubscription.items.data.length !== 1) {
        return NextResponse.json({ error: 'Existing subscription has multiple items. Manual reconciliation is required.' }, { status: 409 });
      }
      const updatedSubscription = await EnterpriseContractStripeService.replaceExistingSubscription({
        subscriptionId: contract.stripe_subscription_id,
        contractId, barbershopId, versionId,
        recurringAmountCents: finalSnapshot.interval === 'year'
          ? Number(finalPricing.annualRecurringCents) : Number(finalPricing.monthlyRecurringCents),
        oneTimeAmountCents: Number(saved.oneTimeDelta ?? 0),
        interval: finalSnapshot.interval as 'month' | 'year',
        idempotencyKey: operationKey,
      });
      const { error: operationUpdateError } = await admin.from('enterprise_contract_billing_operations').update({
        status: 'processing', stripe_object_id: updatedSubscription.id,
        result_snapshot: { kind: 'subscription_update', subscriptionId: updatedSubscription.id, versionId },
        updated_at: new Date().toISOString(),
      }).eq('id', operation.id).eq('barbershop_id', barbershopId);
      if (operationUpdateError) throw operationUpdateError;
    }

    const { data, error } = await admin.rpc('append_enterprise_contract_amendment', {
      p_contract_id: contractId,
      p_barbershop_id: barbershopId,
      p_user_id: userId,
      p_amendment_type: finalAmendmentType,
      p_snapshot: finalSnapshot,
      p_pricing_result: finalPricing,
      p_effective_at: finalEffectiveAt.toISOString(),
      p_financial_impact_cents: finalImpact,
      p_reason: reason || 'Contract amendment',
      p_version_id: versionId,
    });
    if (error) throw error;
    if (!data?.ok) return NextResponse.json({ error: data?.code ?? 'AMENDMENT_FAILED' }, { status: 409 });
    if (operationId && operationKey) {
      const { error: operationCompleteError } = await admin.from('enterprise_contract_billing_operations').update({
        status: 'succeeded',
        result_snapshot: { ...data, versionId, financialImpactCents: finalImpact },
        updated_at: new Date().toISOString(),
      }).eq('id', operationId).eq('barbershop_id', barbershopId);
      if (operationCompleteError) throw operationCompleteError;
    }
    return NextResponse.json({ amendment: data, pricing: finalPricing, financialImpactCents: finalImpact }, {
      status: data.reused ? 200 : 201, headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    const message = error instanceof Error ? error.message : '';
    if (message === 'AMENDMENT_IDEMPOTENCY_PAYLOAD_MISMATCH') return NextResponse.json({ error: message }, { status: 409 });
    const known = new Set([
      'INVALID_LOCATIONS_QUANTITY','INVALID_PROFESSIONALS_QUANTITY','AT_LEAST_ONE_LOCATION_REQUIRED',
      'AT_LEAST_ONE_PROFESSIONAL_REQUIRED','INVALID_INTERVAL','BASE_COMPONENT_NOT_CONFIGURED',
      'LOCATION_COMPONENT_NOT_CONFIGURED','PROFESSIONAL_COMPONENT_NOT_CONFIGURED','INVALID_EXTRA_COMPONENT',
      'DUPLICATE_EXTRA_COMPONENT','COMPONENT_QUANTITY_OUT_OF_RANGE','INVALID_UNIT_AMOUNT','INVALID_LINE_AMOUNT',
      'INVALID_TAX_RATE','INVALID_OR_EXPIRED_DISCOUNT','INVALID_DISCOUNT_VALUE','DISCOUNTS_NOT_COMPATIBLE',
      'DISCOUNT_MINIMUM_NOT_MET','MINIMUM_CONTRACT_VALUE_NOT_MET',
    ]);
    if (known.has(message)) return NextResponse.json({ error: message }, { status: 400 });
    return NextResponse.json({ error: 'Unable to amend Enterprise contract' }, { status: 500 });
  }
}

export const POST = withApiObservability('/api/enterprise/contracts/[contractId]/amendments', POST__unobserved);
