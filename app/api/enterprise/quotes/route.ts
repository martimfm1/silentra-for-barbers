import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';

export const runtime = 'nodejs';
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const { data, error } = await admin
      .from('enterprise_quotes')
      .select(
        'id,quote_number,status,recipient_name,recipient_email,valid_until,contract_duration_months,created_at,updated_at,current_version_id,enterprise_quote_versions!enterprise_quotes_current_version_id_fkey(id,version_number,total_cents,interval,created_at)',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    const versionIds = (data ?? [])
      .map((q) => q.current_version_id)
      .filter((id): id is string => typeof id === 'string');
    const { data: approvals, error: approvalError } = versionIds.length
      ? await admin
          .from('enterprise_quote_approvals')
          .select('id,quote_id,version_id,status,rule_key')
          .eq('barbershop_id', barbershopId)
          .in('version_id', versionIds)
      : { data: [], error: null };
    if (approvalError) throw approvalError;
    const quotes = (data ?? []).map((q) => ({
      ...q,
      enterprise_quote_approvals: (approvals ?? []).filter(
        (a) => a.quote_id === q.id && a.version_id === q.current_version_id,
      ),
    }));
    return NextResponse.json(
      { quotes },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load Enterprise quotes' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Only the organization owner can create quotes' },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 48 * 1024,
      allowedKeys: [
        'recipientName',
        'recipientEmail',
        'validUntil',
        'contractDurationMonths',
        'internalNotes',
        'customerTerms',
        'locations',
        'professionals',
        'interval',
        'extras',
        'discountCodes',
        'customPrices',
        'catalogVersionId',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const b = parsed.value;
    const recipientName = clean(b.recipientName, 160),
      recipientEmail = clean(b.recipientEmail, 254).toLowerCase();
    const validUntil =
      typeof b.validUntil === 'string'
        ? new Date(b.validUntil)
        : new Date(Number.NaN);
    const durationValue =
      b.contractDurationMonths === undefined ? null : b.contractDurationMonths;
    const duration =
      durationValue === null || typeof durationValue === 'number'
        ? durationValue
        : Number.NaN;
    const locations =
      typeof b.locations === 'number' ? b.locations : Number.NaN;
    const professionals =
      typeof b.professionals === 'number' ? b.professionals : Number.NaN;
    const interval = b.interval;
    const extras = b.extras,
      discountCodes = b.discountCodes ?? [],
      customPrices = b.customPrices ?? [];
    if (
      recipientName.length < 2 ||
      !/^\S+@\S+\.\S+$/.test(recipientEmail) ||
      Number.isNaN(validUntil.getTime()) ||
      validUntil.getTime() <= Date.now() ||
      (duration !== null &&
        (!Number.isInteger(duration) || duration < 1 || duration > 120)) ||
      !Number.isInteger(locations) ||
      !Number.isInteger(professionals) ||
      (interval !== 'month' && interval !== 'year') ||
      !Array.isArray(extras) ||
      extras.length > 50 ||
      !Array.isArray(discountCodes) ||
      discountCodes.length > 20 ||
      !Array.isArray(customPrices) ||
      customPrices.length > 50
    ) {
      return NextResponse.json(
        { error: 'Invalid quote details' },
        { status: 400 },
      );
    }
    const { data: catalog, error: catalogError } = await admin
      .from('enterprise_pricing_catalogs')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .eq('status', 'active')
      .maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog)
      return NextResponse.json(
        { error: 'No active Enterprise pricing catalog' },
        { status: 409 },
      );
    const now = new Date().toISOString();
    const { data: version, error: versionError } = await admin
      .from('enterprise_pricing_catalog_versions')
      .select('id,annual_discount_bps,minimum_recurring_cents')
      .eq('catalog_id', catalog.id)
      .eq('barbershop_id', barbershopId)
      .eq('status', 'published')
      .lte('valid_from', now)
      .or(`valid_until.is.null,valid_until.gt.${now}`)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version)
      return NextResponse.json(
        { error: 'No published pricing version' },
        { status: 409 },
      );
    const [componentResult, discountResult, ruleResult] = await Promise.all([
      admin
        .from('enterprise_pricing_components')
        .select('*')
        .eq('catalog_version_id', version.id)
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .lte('valid_from', now)
        .or(`valid_until.is.null,valid_until.gt.${now}`),
      admin
        .from('enterprise_pricing_discounts')
        .select('*')
        .eq('catalog_version_id', version.id)
        .eq('barbershop_id', barbershopId)
        .eq('active', true),
      admin
        .from('enterprise_quote_approval_rules')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .eq('active', true),
    ]);
    if (componentResult.error || discountResult.error || ruleResult.error)
      throw componentResult.error ?? discountResult.error ?? ruleResult.error;
    const components = componentResult.data ?? [];
    const overrides = new Map<string, number>();
    for (const item of customPrices) {
      if (
        !item ||
        typeof item.componentId !== 'string' ||
        !Number.isSafeInteger(item.unitAmountCents) ||
        item.unitAmountCents < 0 ||
        item.unitAmountCents > 100000000 ||
        overrides.has(item.componentId)
      )
        return NextResponse.json(
          { error: 'Invalid custom component price' },
          { status: 400 },
        );
      if (!components.some((c) => c.id === item.componentId))
        return NextResponse.json(
          { error: 'Unknown custom component' },
          { status: 400 },
        );
      overrides.set(item.componentId, item.unitAmountCents);
    }
    const pricedComponents = components.map((c) =>
      overrides.has(c.id)
        ? { ...c, unit_amount_cents: overrides.get(c.id) }
        : c,
    );
    const pricing = calculateEnterprisePrice({
      catalogVersionId: version.id,
      components: pricedComponents as never,
      discounts: (discountResult.data ?? []) as never,
      input: { locations, professionals, interval, extras, discountCodes },
      annualDiscountBps: version.annual_discount_bps,
      minimumRecurringCents: Number(version.minimum_recurring_cents),
    });
    const subtotal = pricing.subtotalCents;
    const discountBps =
      subtotal > 0 ? Math.round((pricing.discountCents * 10000) / subtotal) : 0;
    const approvals: Array<{
      rule_key: string;
      threshold: number;
      actual_value: number;
    }> = [];
    for (const rule of ruleResult.data ?? []) {
      let actual = 0;
      if (rule.rule_key === 'discount_bps') actual = discountBps;
      else if (rule.rule_key === 'minimum_recurring_cents')
        actual = pricing.monthlyRecurringCents;
      else if (rule.rule_key === 'special_terms')
        actual = clean(b.customerTerms, 10000).length > 0 ? 1 : 0;
      else if (rule.rule_key === 'custom_component')
        actual = overrides.size > 0 ? 1 : 0;
      if (
        (rule.rule_key === 'minimum_recurring_cents' &&
          actual < Number(rule.threshold)) ||
        (rule.rule_key !== 'minimum_recurring_cents' &&
          actual > Number(rule.threshold))
      )
        approvals.push({
          rule_key: rule.rule_key,
          threshold: Number(rule.threshold),
          actual_value: actual,
        });
    }
    const snapshot = {
      catalogVersionId: version.id,
      locations,
      professionals,
      interval,
      extras,
      discountCodes,
      customPrices: [...overrides.entries()].map(
        ([componentId, unitAmountCents]) => ({ componentId, unitAmountCents }),
      ),
      components: pricing.lines,
      discounts: pricing.discounts,
      recipientName,
      recipientEmail,
      contractDurationMonths: duration,
      validUntil: validUntil.toISOString(),
      customerTerms: clean(b.customerTerms, 10000),
    };
    const { data, error } = await admin.rpc('create_enterprise_quote_atomic', {
      p_barbershop_id: barbershopId,
      p_catalog_id: catalog.id,
      p_user_id: userId,
      p_recipient_name: recipientName,
      p_recipient_email: recipientEmail,
      p_valid_until: validUntil.toISOString(),
      p_contract_duration_months: duration,
      p_internal_notes: clean(b.internalNotes, 5000),
      p_customer_terms: clean(b.customerTerms, 10000),
      p_snapshot: snapshot,
      p_pricing_result: pricing,
      p_approvals: approvals,
    });
    if (error) throw error;
    return NextResponse.json(
      { quote: data, pricing },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    const message = error instanceof Error ? error.message : '';
    const clientErrors = new Set([
      'INVALID_LOCATIONS_QUANTITY',
      'INVALID_PROFESSIONALS_QUANTITY',
      'AT_LEAST_ONE_LOCATION_REQUIRED',
      'AT_LEAST_ONE_PROFESSIONAL_REQUIRED',
      'INVALID_INTERVAL',
      'BASE_COMPONENT_NOT_CONFIGURED',
      'LOCATION_COMPONENT_NOT_CONFIGURED',
      'PROFESSIONAL_COMPONENT_NOT_CONFIGURED',
      'INVALID_EXTRA_COMPONENT',
      'DUPLICATE_EXTRA_COMPONENT',
      'COMPONENT_QUANTITY_OUT_OF_RANGE',
      'INVALID_UNIT_AMOUNT',
      'INVALID_LINE_AMOUNT',
      'INVALID_TAX_RATE',
      'INVALID_OR_EXPIRED_DISCOUNT',
      'INVALID_DISCOUNT_VALUE',
      'DISCOUNTS_NOT_COMPATIBLE',
      'DISCOUNT_MINIMUM_NOT_MET',
      'MINIMUM_CONTRACT_VALUE_NOT_MET',
    ]);
    if (clientErrors.has(message))
      return NextResponse.json({ error: message }, { status: 400 });
    return NextResponse.json(
      { error: 'Unable to create Enterprise quote' },
      { status: 500 },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/quotes',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/quotes',
  POST__unobserved,
);
