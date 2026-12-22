import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';
export const runtime = 'nodejs';
const clean = (v: unknown, n: number) =>
  typeof v === 'string' ? v.trim().slice(0, n) : '';
async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> },
) {
  try {
    const { quoteId } = await params;
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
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
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select('id,status,catalog_id,current_version_id,valid_until')
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    if (!quote)
      return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
    if (
      ['accepted', 'rejected', 'expired', 'cancelled', 'converted'].includes(
        quote.status,
      )
    )
      return NextResponse.json({ error: 'Quote is locked' }, { status: 409 });
    const { data: current, error: currentError } = await admin
      .from('enterprise_quote_versions')
      .select('snapshot')
      .eq('id', quote.current_version_id)
      .eq('quote_id', quoteId)
      .maybeSingle();
    if (currentError) throw currentError;
    const previous = (current?.snapshot ?? {}) as Record<string, unknown>;
    const b = parsed.value;
    const recipientName = clean(b.recipientName ?? previous.recipientName, 160);
    const recipientEmail = clean(
      b.recipientEmail ?? previous.recipientEmail,
      254,
    ).toLowerCase();
    const validUntil = new Date(
      typeof b.validUntil === 'string'
        ? b.validUntil
        : typeof previous.validUntil === 'string'
          ? previous.validUntil
          : quote.valid_until,
    );
    const durationValue =
      b.contractDurationMonths === undefined
        ? previous.contractDurationMonths
        : b.contractDurationMonths;
    const duration =
      durationValue === null || typeof durationValue === 'number'
        ? durationValue
        : null;
    const locationsValue = b.locations ?? previous.locations;
    const professionalsValue = b.professionals ?? previous.professionals;
    const locations =
      typeof locationsValue === 'number' ? locationsValue : Number.NaN;
    const professionals =
      typeof professionalsValue === 'number' ? professionalsValue : Number.NaN;
    const interval = b.interval ?? previous.interval;
    const extrasValue = b.extras ?? previous.extras ?? [];
    const discountCodesValue = b.discountCodes ?? previous.discountCodes ?? [];
    const customPricesValue = b.customPrices ?? previous.customPrices ?? [];
    const extras = Array.isArray(extrasValue)
      ? (extrasValue as Array<{ componentId: string; quantity: number }>)
      : [];
    const discountCodes = Array.isArray(discountCodesValue)
      ? (discountCodesValue as string[])
      : [];
    const customPrices = Array.isArray(customPricesValue)
      ? (customPricesValue as Array<{
          componentId: string;
          unitAmountCents: number;
        }>)
      : [];
    const customerTerms = clean(
      b.customerTerms ?? previous.customerTerms,
      10000,
    );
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
      !Array.isArray(extrasValue) ||
      extras.length > 50 ||
      !discountCodes.every((code) => typeof code === 'string') ||
      discountCodes.length > 20 ||
      !Array.isArray(customPricesValue) ||
      customPrices.length > 50 ||
      extras.some(
        (item) =>
          !item ||
          typeof item.componentId !== 'string' ||
          !Number.isInteger(item.quantity),
      ) ||
      customPrices.some(
        (item) =>
          !item ||
          typeof item.componentId !== 'string' ||
          !Number.isSafeInteger(item.unitAmountCents),
      )
    ) {
      return NextResponse.json(
        { error: 'Invalid revised quote details' },
        { status: 400 },
      );
    }
    const catalogVersionId = previous.catalogVersionId;
    if (typeof catalogVersionId !== 'string')
      return NextResponse.json(
        { error: 'Pricing catalog version missing from quote snapshot' },
        { status: 409 },
      );
    const [componentResult, discountResult, ruleResult, catalogVersionResult] =
      await Promise.all([
        admin
          .from('enterprise_pricing_components')
          .select('*')
          .eq('catalog_version_id', catalogVersionId)
          .eq('barbershop_id', barbershopId)
          .eq('active', true),
        admin
          .from('enterprise_pricing_discounts')
          .select('*')
          .eq('catalog_version_id', catalogVersionId)
          .eq('barbershop_id', barbershopId)
          .eq('active', true),
        admin
          .from('enterprise_quote_approval_rules')
          .select('*')
          .eq('barbershop_id', barbershopId)
          .eq('active', true),
        admin
          .from('enterprise_pricing_catalog_versions')
          .select('annual_discount_bps,minimum_recurring_cents')
          .eq('id', catalogVersionId)
          .eq('barbershop_id', barbershopId)
          .maybeSingle(),
      ]);
    if (
      componentResult.error ||
      discountResult.error ||
      ruleResult.error ||
      catalogVersionResult.error
    )
      throw (
        componentResult.error ??
        discountResult.error ??
        ruleResult.error ??
        catalogVersionResult.error
      );
    if (!catalogVersionResult.data)
      return NextResponse.json(
        { error: 'Pricing catalog version not found' },
        { status: 409 },
      );
    const components = componentResult.data ?? [],
      overrides = new Map<string, number>();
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
    const pricing = calculateEnterprisePrice({
      catalogVersionId,
      components: components.map((c) =>
        overrides.has(c.id)
          ? { ...c, unit_amount_cents: overrides.get(c.id) }
          : c,
      ) as never,
      discounts: (discountResult.data ?? []) as never,
      input: { locations, professionals, interval, extras, discountCodes },
      annualDiscountBps: catalogVersionResult.data.annual_discount_bps,
      minimumRecurringCents: Number(
        catalogVersionResult.data.minimum_recurring_cents,
      ),
    });
    const discountBps = pricing.subtotalCents
      ? Math.round((pricing.discountCents * 10000) / pricing.subtotalCents)
      : 0;
    const approvals: Array<{
      rule_key: string;
      threshold: number;
      actual_value: number;
    }> = [];
    for (const rule of ruleResult.data ?? []) {
      const actual =
        rule.rule_key === 'discount_bps'
          ? discountBps
          : rule.rule_key === 'minimum_recurring_cents'
            ? pricing.monthlyRecurringCents
            : rule.rule_key === 'special_terms'
              ? customerTerms
                ? 1
                : 0
              : overrides.size
                ? 1
                : 0;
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
      ...previous,
      catalogVersionId,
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
      customerTerms,
    };
    const { data, error: rpcError } = await admin.rpc(
      'create_enterprise_quote_version_atomic',
      {
        p_quote_id: quoteId,
        p_barbershop_id: barbershopId,
        p_expected_current_version_id: quote.current_version_id,
        p_user_id: userId,
        p_source: 'seller',
        p_snapshot: snapshot,
        p_pricing_result: pricing,
        p_conditions: customerTerms,
        p_approvals: approvals,
      },
    );
    if (rpcError) throw rpcError;
    if (!data?.ok)
      return NextResponse.json(
        { error: data?.code ?? 'VERSION_CREATION_FAILED' },
        { status: 409 },
      );
    const { error: updateError } = await admin
      .from('enterprise_quotes')
      .update({
        recipient_name: recipientName,
        recipient_email: recipientEmail,
        valid_until: validUntil.toISOString(),
        contract_duration_months: duration,
        internal_notes:
          typeof b.internalNotes === 'string'
            ? clean(b.internalNotes, 5000)
            : undefined,
        customer_terms: customerTerms,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId);
    if (updateError) throw updateError;
    return NextResponse.json(
      { version: data, pricing },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create quote revision' },
      { status: 500 },
    );
  }
}
export const POST = withApiObservability(
  '/api/enterprise/quotes/[quoteId]/versions',
  POST__unobserved,
);
