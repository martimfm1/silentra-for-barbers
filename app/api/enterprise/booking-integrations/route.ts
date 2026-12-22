import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function normalizeOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 255) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
function normalizeOrigins(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20)
    return null;
  const origins = value.map(normalizeOrigin);
  if (origins.some((origin) => !origin)) return null;
  const unique = [...new Set(origins as string[])];
  return unique.length === origins.length ? unique : null;
}
function normalizeAppearance(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).some(
      (key) => !['mode', 'accentColor', 'borderRadius'].includes(key),
    )
  )
    return null;
  const mode = input.mode ?? 'auto';
  const accentColor = input.accentColor ?? '#10b981';
  const borderRadius = input.borderRadius ?? '16px';
  if (!['auto', 'light', 'dark'].includes(String(mode))) return null;
  if (typeof accentColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(accentColor))
    return null;
  if (
    typeof borderRadius !== 'string' ||
    !/^(0|[4-9]|1[0-9]|2[0-4])px$/.test(borderRadius)
  )
    return null;
  return { mode, accentColor, borderRadius };
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (plan !== 'enterprise')
      return NextResponse.json(
        { error: 'Enterprise plan required' },
        { status: 403 },
      );
    if (!['owner', 'admin'].includes(role))
      return NextResponse.json(
        { error: 'Organization owner or admin required' },
        { status: 403 },
      );
    const { data, error } = await admin
      .from('booking_integrations')
      .select(
        'id,public_key,name,allowed_origins,location_ids,appearance,active,created_at,updated_at',
      )
      .eq('barbershop_id', barbershopId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    const eventsFor = new URL(request.url).searchParams.get('eventsFor');
    if (eventsFor) {
      if (!UUID_PATTERN.test(eventsFor))
        return NextResponse.json(
          { error: 'Invalid integration ID' },
          { status: 400, headers: PRIVATE_HEADERS },
        );
      const { data: ownedIntegration, error: ownershipError } = await admin
        .from('booking_integrations')
        .select('id')
        .eq('id', eventsFor)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (ownershipError) throw ownershipError;
      if (!ownedIntegration)
        return NextResponse.json(
          { error: 'Integration not found' },
          { status: 404, headers: PRIVATE_HEADERS },
        );
      const { data: events, error: eventsError } = await admin
        .from('booking_integration_events')
        .select(
          'id,event_type,outcome,error_code,location_id,appointment_id,created_at',
        )
        .eq('integration_id', eventsFor)
        .order('created_at', { ascending: false })
        .limit(50);
      if (eventsError) throw eventsError;
      return NextResponse.json(
        { integrations: data ?? [], events: events ?? [] },
        { headers: PRIVATE_HEADERS },
      );
    }
    return NextResponse.json(
      { integrations: data ?? [] },
      { headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    return (
      moduleErrorResponse(error) ??
      NextResponse.json(
        { error: 'Unable to load website integrations' },
        { status: 500 },
      )
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, plan, role } =
      await requireModuleContext('multi_location', 'team', request);
    if (plan !== 'enterprise')
      return NextResponse.json(
        { error: 'Enterprise plan required' },
        { status: 403 },
      );
    if (!['owner', 'admin'].includes(role))
      return NextResponse.json(
        { error: 'Organization owner or admin required' },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['name', 'origins', 'locationIds', 'appearance'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const origins = normalizeOrigins(body.origins);
    const locationIds = body.locationIds === undefined ? [] : body.locationIds;
    const appearance =
      body.appearance === undefined
        ? { mode: 'auto', accentColor: '#10b981', borderRadius: '16px' }
        : normalizeAppearance(body.appearance);
    if (
      name.length < 1 ||
      name.length > 100 ||
      !origins ||
      !Array.isArray(locationIds) ||
      locationIds.length > 100 ||
      locationIds.some(
        (id) => typeof id !== 'string' || !UUID_PATTERN.test(id),
      ) ||
      new Set(locationIds).size !== locationIds.length ||
      !appearance
    ) {
      return NextResponse.json(
        {
          error:
            'Invalid integration configuration. Use exact HTTPS origins and valid location IDs.',
        },
        { status: 400 },
      );
    }
    const { data: shop, error: shopError } = await admin
      .from('shops')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (shopError) throw shopError;
    if (!shop)
      return NextResponse.json(
        { error: 'Public booking profile not found' },
        { status: 409 },
      );
    if (locationIds.length) {
      const { data: locations, error } = await admin
        .from('locations')
        .select('id')
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .in('id', locationIds);
      if (error) throw error;
      if ((locations ?? []).length !== locationIds.length)
        return NextResponse.json(
          {
            error:
              'One or more locations are inactive or belong to another organization',
          },
          { status: 400 },
        );
    }
    const { data, error } = await admin
      .from('booking_integrations')
      .insert({
        barbershop_id: barbershopId,
        shop_id: shop.id,
        name,
        allowed_origins: origins,
        location_ids: locationIds,
        appearance,
        created_by: userId,
      })
      .select(
        'id,public_key,name,allowed_origins,location_ids,appearance,active,created_at',
      )
      .single();
    if (error) throw error;
    await admin
      .from('booking_integration_events')
      .insert({
        integration_id: data.id,
        event_type: 'integration.enabled',
        outcome: 'success',
      });
    return NextResponse.json(
      { integration: data },
      { status: 201, headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    return (
      moduleErrorResponse(error) ??
      NextResponse.json(
        { error: 'Unable to create website integration' },
        { status: 500 },
      )
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (plan !== 'enterprise')
      return NextResponse.json(
        { error: 'Enterprise plan required' },
        { status: 403 },
      );
    if (!['owner', 'admin'].includes(role))
      return NextResponse.json(
        { error: 'Organization owner or admin required' },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'integrationId',
        'name',
        'origins',
        'locationIds',
        'appearance',
        'active',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    if (
      typeof body.integrationId !== 'string' ||
      !UUID_PATTERN.test(body.integrationId)
    )
      return NextResponse.json(
        { error: 'Invalid integration ID' },
        { status: 400 },
      );
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) {
      if (
        typeof body.name !== 'string' ||
        body.name.trim().length < 1 ||
        body.name.trim().length > 100
      )
        return NextResponse.json({ error: 'Invalid name' }, { status: 400 });
      updates.name = body.name.trim();
    }
    if (body.origins !== undefined) {
      const origins = normalizeOrigins(body.origins);
      if (!origins)
        return NextResponse.json(
          {
            error:
              'Origins must be exact HTTPS origins without paths or wildcards',
          },
          { status: 400 },
        );
      updates.allowed_origins = origins;
    }
    if (body.locationIds !== undefined) {
      if (
        !Array.isArray(body.locationIds) ||
        body.locationIds.length > 100 ||
        body.locationIds.some(
          (id) => typeof id !== 'string' || !UUID_PATTERN.test(id),
        ) ||
        new Set(body.locationIds).size !== body.locationIds.length
      )
        return NextResponse.json(
          { error: 'Invalid location IDs' },
          { status: 400 },
        );
      if (body.locationIds.length) {
        const { data: locations, error } = await admin
          .from('locations')
          .select('id')
          .eq('parent_barbershop_id', barbershopId)
          .eq('active', true)
          .in('id', body.locationIds);
        if (error) throw error;
        if ((locations ?? []).length !== body.locationIds.length)
          return NextResponse.json(
            { error: 'Location outside organization or inactive' },
            { status: 400 },
          );
      }
      updates.location_ids = body.locationIds;
    }
    if (body.appearance !== undefined) {
      const appearance = normalizeAppearance(body.appearance);
      if (!appearance)
        return NextResponse.json(
          { error: 'Invalid appearance settings' },
          { status: 400 },
        );
      updates.appearance = appearance;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean')
        return NextResponse.json(
          { error: 'Invalid active state' },
          { status: 400 },
        );
      updates.active = body.active;
    }
    if (!Object.keys(updates).length)
      return NextResponse.json(
        { error: 'No changes provided' },
        { status: 400 },
      );
    updates.updated_at = new Date().toISOString();
    const { data, error } = await admin
      .from('booking_integrations')
      .update(updates)
      .eq('id', body.integrationId)
      .eq('barbershop_id', barbershopId)
      .select(
        'id,public_key,name,allowed_origins,location_ids,appearance,active,updated_at',
      )
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: 'Integration not found' },
        { status: 404 },
      );
    const eventType =
      body.active === false
        ? 'integration.disabled'
        : body.active === true
          ? 'integration.enabled'
          : 'integration.updated';
    await admin
      .from('booking_integration_events')
      .insert({
        integration_id: data.id,
        event_type: eventType,
        outcome: 'success',
        metadata: {
          changedFields: Object.keys(updates).filter(
            (key) => key !== 'updated_at',
          ),
        },
      });
    return NextResponse.json(
      { integration: data },
      { headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    return (
      moduleErrorResponse(error) ??
      NextResponse.json(
        { error: 'Unable to update website integration' },
        { status: 500 },
      )
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/booking-integrations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/booking-integrations',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/enterprise/booking-integrations',
  PATCH__unobserved,
);
