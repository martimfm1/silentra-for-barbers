import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculateEnterprisePrice, type EnterprisePricingComponent } from '@/lib/billing/enterprise-pricing-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function GET__unobserved() {
  try {
    const barbershopId = process.env.SILENTRA_ENTERPRISE_PRICING_BARBERSHOP_ID?.trim();
    if (!barbershopId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(barbershopId)) {
      return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } });
    }

    const admin = createAdminClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const { data: catalog, error: catalogError } = await admin.from('enterprise_pricing_catalogs')
      .select('id,name').eq('barbershop_id', barbershopId).eq('status', 'active').maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog) return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'public, max-age=60' } });

    const { data: version, error: versionError } = await admin.from('enterprise_pricing_catalog_versions')
      .select('id,annual_discount_bps,minimum_recurring_cents')
      .eq('catalog_id', catalog.id).eq('barbershop_id', barbershopId).eq('status', 'published')
      .lte('valid_from', nowIso).or(`valid_until.is.null,valid_until.gt.${nowIso}`)
      .order('version_number', { ascending: false }).limit(1).maybeSingle();
    if (versionError) throw versionError;
    if (!version) return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'public, max-age=60' } });

    const { data: rows, error: componentsError } = await admin.from('enterprise_pricing_components')
      .select('id,component_key,name,category,interval,unit_amount_cents,included_quantity,min_quantity,max_quantity,tax_rate_bps,active')
      .eq('catalog_version_id', version.id).eq('barbershop_id', barbershopId).eq('active', true)
      .lte('valid_from', nowIso).or(`valid_until.is.null,valid_until.gt.${nowIso}`);
    if (componentsError) throw componentsError;

    const components = (rows ?? []).map((row) => ({
      ...row,
      unit_amount_cents: Number(row.unit_amount_cents),
      included_quantity: Number(row.included_quantity),
      min_quantity: Number(row.min_quantity),
      max_quantity: row.max_quantity === null ? null : Number(row.max_quantity),
      tax_rate_bps: Number(row.tax_rate_bps),
    })) as EnterprisePricingComponent[];
    const pricing = calculateEnterprisePrice({
      catalogVersionId: version.id,
      components,
      discounts: [],
      annualDiscountBps: 0,
      minimumRecurringCents: Number(version.minimum_recurring_cents ?? 0),
      input: { locations: 1, professionals: 1, interval: 'month', extras: [], discountCodes: [], now },
    });

    return NextResponse.json({
      available: true,
      currency: pricing.currency,
      fromMonthlyCents: pricing.monthlyRecurringCents,
      baseline: { locations: 1, professionals: 1 },
    }, { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return NextResponse.json({ available: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export const GET = withApiObservability('/api/public/enterprise-pricing', GET__unobserved);
