import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { assertWithinLimit } from '@/lib/billing/entitlements';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    const { data, error } = await admin
      .from('locations')
      .select('*')
      .eq('parent_barbershop_id', barbershopId)
      .order('name');
    if (error) throw error;
    return NextResponse.json({ locations: data ?? [] }, { headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load locations' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['name', 'slug', 'phone', 'address'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    if (
      (body.phone !== undefined &&
        body.phone !== null &&
        (typeof body.phone !== 'string' || body.phone.length > 40)) ||
      (body.address !== undefined &&
        body.address !== null &&
        (typeof body.address !== 'string' || body.address.length > 500))
    )
      return NextResponse.json(
        { error: 'Invalid location fields' },
        { status: 400 },
      );
    if (name.length < 1 || name.length > 120 || !/^[a-z0-9-]+$/.test(slug))
      return NextResponse.json({ error: 'Invalid location' }, { status: 400 });
    const { count, error: countError } = await admin
      .from('locations')
      .select('id', { count: 'exact', head: true })
      .eq('parent_barbershop_id', barbershopId);
    if (countError) throw countError;
    try {
      assertWithinLimit(plan, 'locations', count ?? 0);
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : 'Location limit reached',
          code: 'LIMIT_REACHED',
        },
        { status: 403 },
      );
    }
    const { data, error } = await admin
      .from('locations')
      .insert({
        parent_barbershop_id: barbershopId,
        name,
        slug,
        phone: typeof body?.phone === 'string' ? body.phone.slice(0, 40) : null,
        address:
          typeof body?.address === 'string' ? body.address.slice(0, 500) : null,
      })
      .select('*')
      .single();
    if (error?.code === '23505')
      return NextResponse.json(
        { error: 'Location slug already exists' },
        { status: 409 },
      );
    if (error) throw error;
    return NextResponse.json({ location: data }, { status: 201, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create location' },
      { status: 500 },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['locationId', 'name', 'slug', 'phone', 'address', 'active'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const locationId = typeof body.locationId === 'string' ? body.locationId : '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(locationId)) {
      return NextResponse.json({ error: 'Invalid location identifier' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 1 || body.name.trim().length > 120) {
        return NextResponse.json({ error: 'Invalid location name' }, { status: 400 });
      }
      updates.name = body.name.trim();
    }
    if (body.slug !== undefined) {
      if (typeof body.slug !== 'string' || !/^[a-z0-9-]{1,120}$/.test(body.slug.trim().toLowerCase())) {
        return NextResponse.json({ error: 'Invalid location slug' }, { status: 400 });
      }
      updates.slug = body.slug.trim().toLowerCase();
    }
    if (body.phone !== undefined) {
      if (body.phone !== null && (typeof body.phone !== 'string' || body.phone.length > 40)) {
        return NextResponse.json({ error: 'Invalid location phone' }, { status: 400 });
      }
      updates.phone = typeof body.phone === 'string' ? body.phone.trim() || null : null;
    }
    if (body.address !== undefined) {
      if (body.address !== null && (typeof body.address !== 'string' || body.address.length > 500)) {
        return NextResponse.json({ error: 'Invalid location address' }, { status: 400 });
      }
      updates.address = typeof body.address === 'string' ? body.address.trim() || null : null;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        return NextResponse.json({ error: 'Invalid location status' }, { status: 400 });
      }
      updates.active = body.active;
    }
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No location changes provided' }, { status: 400 });
    }

    const { data, error } = await admin
      .from('locations')
      .update(updates)
      .eq('id', locationId)
      .eq('parent_barbershop_id', barbershopId)
      .select('*')
      .maybeSingle();
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'Location slug already exists' }, { status: 409 });
    }
    if (error?.code === 'P0001' || /open pos cash session/i.test(error?.message ?? '')) {
      return NextResponse.json({ error: 'Close the open cash register before deactivating this location', code: 'LOCATION_HAS_OPEN_CASH_SESSION' }, { status: 409 });
    }
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Location not found' }, { status: 404 });
    return NextResponse.json({ location: data }, { headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Unable to update location' }, { status: 500 });
  }
}

export const GET = withApiObservability(
  '/api/enterprise/locations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/locations',
  POST__unobserved,
);

export const PATCH = withApiObservability(
  '/api/enterprise/locations',
  PATCH__unobserved,
);
