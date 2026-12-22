import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { NextResponse } from 'next/server';
import { resolveLocationAccessScope } from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers });

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'inventory',
      'inventory',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0)
      return json({ suppliers: [] });
    const { data, error } = await admin
      .from('inventory_suppliers')
      .select('id,name,email,phone,tax_number,address,notes,active,created_at')
      .eq('barbershop_id', barbershopId)
      .order('name')
      .limit(300);
    if (error) throw error;
    return json({ suppliers: data ?? [] });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to load suppliers' }, 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'inventory',
      'inventory',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0)
      return json({ error: 'No inventory location access' }, 403);
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['name', 'email', 'phone', 'taxNumber', 'address', 'notes'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const optional = (key: string, limit: number) => {
      const value = body[key];
      if (value === undefined || value === null || value === '') return null;
      if (typeof value !== 'string' || value.trim().length > limit)
        return undefined;
      return value.trim();
    };
    const email = optional('email', 254);
    const phone = optional('phone', 40);
    const taxNumber = optional('taxNumber', 40);
    const address = optional('address', 500);
    const notes = optional('notes', 500);
    if (
      name.length < 1 ||
      name.length > 160 ||
      [email, phone, taxNumber, address, notes].includes(undefined)
    ) {
      return json({ error: 'Invalid supplier details' }, 400);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return json({ error: 'Invalid supplier email' }, 400);
    const { data, error } = await admin
      .from('inventory_suppliers')
      .insert({
        barbershop_id: barbershopId,
        name,
        email,
        phone,
        tax_number: taxNumber,
        address,
        notes,
        created_by: userId,
      })
      .select('id,name,email,phone,tax_number,address,notes,active,created_at')
      .single();
    if (error?.code === '23505')
      return json({ error: 'Já existe um fornecedor com esse nome.' }, 409);
    if (error) throw error;
    return json({ supplier: data }, 201);
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to create supplier' }, 500);
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'inventory',
      'inventory',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    if (scope.hasLocations && !scope.isOwner && scope.locationIds.length === 0)
      return json({ error: 'No inventory location access' }, 403);
    const parsed = await readJsonObject(request, {
      maxBytes: 2 * 1024,
      allowedKeys: ['supplierId', 'active'],
    });
    if (!parsed.ok) return parsed.response;
    const supplierId =
      typeof parsed.value.supplierId === 'string'
        ? parsed.value.supplierId
        : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        supplierId,
      ) ||
      typeof parsed.value.active !== 'boolean'
    ) {
      return json({ error: 'Invalid supplier update' }, 400);
    }
    const { data, error } = await admin
      .from('inventory_suppliers')
      .update({
        active: parsed.value.active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', supplierId)
      .eq('barbershop_id', barbershopId)
      .select('id,name,active')
      .maybeSingle();
    if (error) throw error;
    if (!data) return json({ error: 'Supplier not found' }, 404);
    return json({ supplier: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return json({ error: 'Unable to update supplier' }, 500);
  }
}

export const GET = withApiObservability(
  '/api/enterprise/inventory/suppliers',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/inventory/suppliers',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/enterprise/inventory/suppliers',
  PATCH__unobserved,
);
