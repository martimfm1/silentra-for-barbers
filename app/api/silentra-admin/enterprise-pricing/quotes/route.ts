import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 48 * 1024,
      allowedKeys: [
        'action',
        'organizationId',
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
      ],
    });
    if (!parsed.ok) return parsed.response;
    const b = parsed.value;
    const organizationId =
      typeof b.organizationId === 'string' ? b.organizationId : '';
    const recipientName = clean(b.recipientName, 160);
    const recipientEmail = clean(b.recipientEmail, 254).toLowerCase();
    const validUntil =
      typeof b.validUntil === 'string'
        ? new Date(b.validUntil)
        : new Date(Number.NaN);
    const duration =
      b.contractDurationMonths === undefined ||
      b.contractDurationMonths === null
        ? null
        : Number(b.contractDurationMonths);
    const locations = Number(b.locations);
    const professionals = Number(b.professionals);
    const interval = b.interval;
    const extras = b.extras ?? [];
    const discountCodes = b.discountCodes ?? [];
    if (
      !UUID.test(organizationId) ||
      recipientName.length < 2 ||
      !/^\S+@\S+\.\S+$/.test(recipientEmail) ||
      Number.isNaN(validUntil.getTime()) ||
      validUntil.getTime() <= Date.now() ||
      (duration !== null &&
        (!Number.isInteger(duration) || duration < 1 || duration > 120)) ||
      !Number.isInteger(locations) ||
      locations < 1 ||
      locations > 500 ||
      !Number.isInteger(professionals) ||
      professionals < 1 ||
      professionals > 500 ||
      (interval !== 'month' && interval !== 'year') ||
      !Array.isArray(extras) ||
      extras.length > 50 ||
      !Array.isArray(discountCodes) ||
      discountCodes.length > 20 ||
      discountCodes.some((code) => typeof code !== 'string' || code.length > 40)
    ) {
      return json(
        {
          error:
            'Verifica a organização, destinatário, validade e recursos da proposta.',
        },
        400,
      );
    }
    const now = new Date().toISOString();
    const { data: catalog, error: catalogError } = await admin
      .from('enterprise_pricing_catalogs')
      .select('id')
      .eq('barbershop_id', organizationId)
      .eq('status', 'active')
      .maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog)
      return json(
        {
          error: 'Esta organização ainda não tem um catálogo Enterprise ativo.',
        },
        409,
      );
    const { data: version, error: versionError } = await admin
      .from('enterprise_pricing_catalog_versions')
      .select('id,annual_discount_bps,minimum_recurring_cents')
      .eq('catalog_id', catalog.id)
      .eq('barbershop_id', organizationId)
      .eq('status', 'published')
      .lte('valid_from', now)
      .or('valid_until.is.null,valid_until.gt.' + now)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version)
      return json(
        { error: 'Não existe uma versão publicada e válida do catálogo.' },
        409,
      );
    const [componentResult, discountResult, ruleResult] = await Promise.all([
      admin
        .from('enterprise_pricing_components')
        .select('*')
        .eq('catalog_version_id', version.id)
        .eq('barbershop_id', organizationId)
        .eq('active', true)
        .lte('valid_from', now)
        .or('valid_until.is.null,valid_until.gt.' + now),
      admin
        .from('enterprise_pricing_discounts')
        .select('*')
        .eq('catalog_version_id', version.id)
        .eq('barbershop_id', organizationId)
        .eq('active', true),
      admin
        .from('enterprise_quote_approval_rules')
        .select('*')
        .eq('barbershop_id', organizationId)
        .eq('active', true),
    ]);
    if (componentResult.error || discountResult.error || ruleResult.error)
      throw componentResult.error ?? discountResult.error ?? ruleResult.error;
    const pricing = calculateEnterprisePrice({
      catalogVersionId: version.id,
      components: (componentResult.data ?? []) as never,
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
      if (
        (rule.rule_key === 'minimum_recurring_cents' &&
          actual < Number(rule.threshold)) ||
        (rule.rule_key !== 'minimum_recurring_cents' &&
          actual > Number(rule.threshold))
      ) {
        approvals.push({
          rule_key: rule.rule_key,
          threshold: Number(rule.threshold),
          actual_value: actual,
        });
      }
    }
    const customerTerms = clean(b.customerTerms, 10000);
    if (b.action === 'preview')
      return json({ pricing, approvalsRequired: approvals }, 200);
    if (b.action !== undefined && b.action !== 'create')
      return json({ error: 'Ação de proposta inválida.' }, 400);
    const snapshot = {
      catalogVersionId: version.id,
      locations,
      professionals,
      interval,
      extras,
      discountCodes,
      customPrices: [],
      components: pricing.lines,
      discounts: pricing.discounts,
      recipientName,
      recipientEmail,
      contractDurationMonths: duration,
      validUntil: validUntil.toISOString(),
      customerTerms,
    };
    const { data, error } = await admin.rpc('create_enterprise_quote_atomic', {
      p_barbershop_id: organizationId,
      p_catalog_id: catalog.id,
      p_user_id: user.id,
      p_recipient_name: recipientName,
      p_recipient_email: recipientEmail,
      p_valid_until: validUntil.toISOString(),
      p_contract_duration_months: duration,
      p_internal_notes: clean(b.internalNotes, 5000),
      p_customer_terms: customerTerms,
      p_snapshot: snapshot,
      p_pricing_result: pricing,
      p_approvals: approvals,
    });
    if (error) throw error;
    return json({ quote: data, pricing }, 201);
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    if (error instanceof Error && error.name === 'BillingError')
      return json({ error: 'Invalid request origin' }, 403);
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
      return json(
        {
          error:
            'A configuração de preços não permite criar esta proposta: ' +
            message,
        },
        400,
      );
    return json(
      { error: 'Não foi possível criar a proposta Enterprise.' },
      500,
    );
  }
}
export const POST = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/quotes',
  POST__unobserved,
);
