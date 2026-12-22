import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';

export const runtime = 'nodejs';

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        {
          error: 'Only the organization owner can simulate Enterprise pricing',
        },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: [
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
    const body = parsed.value;
    const locations =
      typeof body.locations === 'number' ? body.locations : Number.NaN;
    const professionals =
      typeof body.professionals === 'number' ? body.professionals : Number.NaN;
    const interval = body.interval;
    const extras = body.extras;
    const discountCodes = body.discountCodes ?? [];
    const customPrices = body.customPrices ?? [];
    const requestedVersionId =
      typeof body.catalogVersionId === 'string' ? body.catalogVersionId : null;
    if (
      typeof locations !== 'number' ||
      !Number.isSafeInteger(locations) ||
      typeof professionals !== 'number' ||
      !Number.isSafeInteger(professionals) ||
      (interval !== 'month' && interval !== 'year') ||
      !Array.isArray(extras) ||
      !Array.isArray(discountCodes) ||
      discountCodes.length > 20 ||
      !Array.isArray(customPrices) ||
      customPrices.length > 50 ||
      discountCodes.some((code) => typeof code !== 'string' || code.length > 40)
    ) {
      return NextResponse.json(
        { error: 'Invalid pricing simulation input' },
        { status: 400 },
      );
    }
    if (
      extras.length > 50 ||
      extras.some(
        (extra) =>
          !extra ||
          typeof extra !== 'object' ||
          typeof extra.componentId !== 'string' ||
          !Number.isInteger(extra.quantity) ||
          extra.quantity < 0 ||
          extra.quantity > 500,
      )
    ) {
      return NextResponse.json(
        { error: 'Invalid pricing extras' },
        { status: 400 },
      );
    }
    const now = new Date().toISOString();
    let versionQuery = admin
      .from('enterprise_pricing_catalog_versions')
      .select('id,catalog_id,annual_discount_bps,minimum_recurring_cents')
      .eq('barbershop_id', barbershopId)
      .in(
        'status',
        requestedVersionId ? ['published', 'archived'] : ['published'],
      );
    if (requestedVersionId)
      versionQuery = versionQuery.eq('id', requestedVersionId);
    else
      versionQuery = versionQuery
        .lte('valid_from', now)
        .or(`valid_until.is.null,valid_until.gt.${now}`)
        .order('version_number', { ascending: false })
        .limit(1);
    const { data: version, error: versionError } =
      await versionQuery.maybeSingle();
    if (versionError) throw versionError;
    if (!version)
      return NextResponse.json(
        { error: 'No published Enterprise pricing version is available' },
        { status: 409 },
      );
    const { data: catalog, error: catalogError } = await admin
      .from('enterprise_pricing_catalogs')
      .select('id')
      .eq('id', version.catalog_id)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog)
      return NextResponse.json(
        { error: 'Enterprise pricing is not configured' },
        { status: 409 },
      );
    let componentQuery = admin
      .from('enterprise_pricing_components')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .eq('catalog_version_id', version.id)
      .eq('active', true);
    if (!requestedVersionId)
      componentQuery = componentQuery
        .lte('valid_from', now)
        .or(`valid_until.is.null,valid_until.gt.${now}`);
    const [componentResult, discountResult] = await Promise.all([
      componentQuery,
      admin
        .from('enterprise_pricing_discounts')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .eq('catalog_version_id', version.id)
        .eq('active', true),
    ]);
    if (componentResult.error || discountResult.error)
      throw componentResult.error ?? discountResult.error;
    const overrides = new Map<string, number>();
    for (const item of customPrices) {
      if (
        !item ||
        typeof item.componentId !== 'string' ||
        !Number.isSafeInteger(item.unitAmountCents) ||
        item.unitAmountCents < 0 ||
        item.unitAmountCents > 100000000 ||
        overrides.has(item.componentId) ||
        !(componentResult.data ?? []).some(
          (component) => component.id === item.componentId,
        )
      ) {
        return NextResponse.json(
          { error: 'Invalid custom pricing override' },
          { status: 400 },
        );
      }
      overrides.set(item.componentId, item.unitAmountCents);
    }
    const pricingComponents = (componentResult.data ?? []).map((component) =>
      overrides.has(component.id)
        ? { ...component, unit_amount_cents: overrides.get(component.id) }
        : component,
    );
    const simulation = calculateEnterprisePrice({
      catalogVersionId: version.id,
      components: pricingComponents as never,
      discounts: (discountResult.data ?? []) as never,
      input: { locations, professionals, interval, extras, discountCodes },
      annualDiscountBps: version.annual_discount_bps,
      minimumRecurringCents: Number(version.minimum_recurring_cents),
    });
    const { error: auditError } = await admin
      .from('enterprise_pricing_audit_logs')
      .insert({
        barbershop_id: barbershopId,
        catalog_id: catalog.id,
        catalog_version_id: version.id,
        actor_id: userId,
        action: 'simulation.created',
        details: {
          locations,
          professionals,
          interval,
          extraCount: extras.length,
          discountCount: discountCodes.length,
          customPriceCount: customPrices.length,
          totalCents: simulation.totalCents,
        },
      });
    if (auditError) throw auditError;
    return NextResponse.json(
      { simulation },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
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
      'INVALID_ANNUAL_DISCOUNT',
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
      { error: 'Unable to simulate Enterprise pricing' },
      { status: 500 },
    );
  }
}
export const POST = withApiObservability(
  '/api/enterprise/pricing/simulate',
  POST__unobserved,
);
