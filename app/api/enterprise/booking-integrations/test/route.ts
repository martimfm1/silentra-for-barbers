import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { getPublicProfileById } from '@/lib/barbershops/public-profile';
import { moduleErrorResponse, requireModuleContext } from '@/services/modules/authorization';

export const runtime = 'nodejs';
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan, role } = await requireModuleContext('multi_location', 'team', request);
    if (plan !== 'enterprise') return NextResponse.json({ success: false, code: 'ENTERPRISE_PLAN_REQUIRED', error: 'Enterprise plan required.' }, { status: 403, headers: PRIVATE_HEADERS });
    if (!['owner', 'admin'].includes(role)) return NextResponse.json({ success: false, code: 'FORBIDDEN', error: 'Organization owner or admin required.' }, { status: 403, headers: PRIVATE_HEADERS });
    const parsed = await readJsonObject(request, { maxBytes: 2 * 1024, allowedKeys: ['integrationId'] });
    if (!parsed.ok) return parsed.response;
    const integrationId = parsed.value.integrationId;
    if (typeof integrationId !== 'string' || !UUID_PATTERN.test(integrationId)) return NextResponse.json({ success: false, code: 'INVALID_INTEGRATION_ID', error: 'Invalid integration ID.' }, { status: 400, headers: PRIVATE_HEADERS });
    const { data: integration, error } = await admin.from('booking_integrations')
      .select('id,shop_id,allowed_origins,location_ids,active')
      .eq('id', integrationId).eq('barbershop_id', barbershopId).maybeSingle();
    if (error) throw error;
    if (!integration) return NextResponse.json({ success: false, code: 'INTEGRATION_NOT_FOUND', error: 'Integration not found.' }, { status: 404, headers: PRIVATE_HEADERS });
    const profile = await getPublicProfileById(barbershopId);
    const originsValid = Array.isArray(integration.allowed_origins) && integration.allowed_origins.length > 0 && integration.allowed_origins.every((origin: unknown) => {
      if (typeof origin !== 'string') return false;
      try { const parsedOrigin = new URL(origin); return parsedOrigin.protocol === 'https:' && parsedOrigin.origin === origin; } catch { return false; }
    });
    let locationsValid = true;
    if (Array.isArray(integration.location_ids) && integration.location_ids.length > 0) {
      const { data: locations, error: locationsError } = await admin.from('locations').select('id')
        .eq('parent_barbershop_id', barbershopId).eq('active', true).in('id', integration.location_ids);
      if (locationsError) throw locationsError;
      locationsValid = (locations ?? []).length === integration.location_ids.length;
    }
    const checks = [
      { id: 'plan', ok: plan === 'enterprise' && profile?.plan === 'enterprise', message: 'Enterprise entitlement active' },
      { id: 'profile', ok: Boolean(profile && profile.id === integration.shop_id && profile.public_profile_enabled), message: 'Public booking profile available' },
      { id: 'origins', ok: originsValid, message: 'HTTPS origin allowlist valid' },
      { id: 'locations', ok: locationsValid, message: 'Configured locations active and belong to this organization' },
      { id: 'integration', ok: integration.active === true, message: 'Integration enabled' },
    ];
    const ready = checks.every((check) => check.ok);
    await admin.from('booking_integration_events').insert({
      integration_id: integration.id,
      event_type: 'integration.updated',
      outcome: ready ? 'success' : 'warning',
      error_code: ready ? null : 'CONFIGURATION_CHECK_FAILED',
      metadata: { action: 'configuration_test', passed: checks.filter((check) => check.ok).length, total: checks.length },
    });
    return NextResponse.json({ success: ready, ready, checks }, { status: 200, headers: PRIVATE_HEADERS });
  } catch (error) {
    return moduleErrorResponse(error) ?? NextResponse.json({ success: false, code: 'INTERNAL_ERROR', error: 'Unable to test integration configuration.' }, { status: 500, headers: PRIVATE_HEADERS });
  }
}

export const POST = withApiObservability('/api/enterprise/booking-integrations/test', POST__unobserved);
