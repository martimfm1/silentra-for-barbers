import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { moduleErrorResponse } from '@/services/modules/authorization';
import {
  requireCommissionContext,
  canReadCommissionLocation,
} from '@/lib/commissions/server';
import { canAccessLocation } from '@/services/modules/location-authorization';

export const runtime = 'nodejs';
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
const VALID_TYPES = ['all', 'service', 'product'] as const;
const VALID_CALCULATIONS = ['percentage', 'fixed'] as const;

function optionalId(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  return typeof value === 'string' && UUID_PATTERN.test(value)
    ? value
    : undefined;
}

function normalizeRule(
  value: Record<string, unknown>,
  previous?: Record<string, unknown>,
) {
  const merged = { ...(previous ?? {}), ...value };
  const locationId = optionalId(merged.locationId);
  const professionalId = optionalId(merged.professionalId);
  const serviceId = optionalId(merged.serviceId);
  const productId = optionalId(merged.productId);
  const name = typeof merged.name === 'string' ? merged.name.trim() : '';
  const itemType =
    typeof merged.itemType === 'string' ? merged.itemType : 'all';
  const calculationType =
    typeof merged.calculationType === 'string' ? merged.calculationType : '';
  const priority = merged.priority === undefined ? 0 : merged.priority;
  const percentage =
    merged.percentage === null || merged.percentage === undefined
      ? null
      : Number(merged.percentage);
  const fixedAmount =
    merged.fixedAmount === null || merged.fixedAmount === undefined
      ? null
      : Number(merged.fixedAmount);
  const effectiveFrom = merged.effectiveFrom ?? new Date().toISOString();
  const effectiveUntil = merged.effectiveUntil ?? null;
  const active = merged.active === undefined ? true : merged.active;
  const notes =
    merged.notes === undefined || merged.notes === null
      ? null
      : String(merged.notes).trim();

  if (
    locationId === undefined ||
    professionalId === undefined ||
    serviceId === undefined ||
    productId === undefined ||
    name.length < 2 ||
    name.length > 100 ||
    !VALID_TYPES.includes(itemType as (typeof VALID_TYPES)[number]) ||
    !VALID_CALCULATIONS.includes(
      calculationType as (typeof VALID_CALCULATIONS)[number],
    ) ||
    !Number.isInteger(priority) ||
    Number(priority) < -10000 ||
    Number(priority) > 10000 ||
    typeof active !== 'boolean' ||
    (notes && notes.length > 500) ||
    typeof effectiveFrom !== 'string' ||
    Number.isNaN(Date.parse(effectiveFrom)) ||
    (effectiveUntil !== null &&
      (typeof effectiveUntil !== 'string' ||
        Number.isNaN(Date.parse(effectiveUntil)) ||
        Date.parse(effectiveUntil) <= Date.parse(effectiveFrom))) ||
    (itemType === 'all' && (serviceId || productId)) ||
    (itemType === 'service' && productId) ||
    (itemType === 'product' && serviceId) ||
    (calculationType === 'percentage' &&
      (!Number.isFinite(percentage) ||
        percentage! < 0 ||
        percentage! > 100 ||
        fixedAmount !== null)) ||
    (calculationType === 'fixed' &&
      (!Number.isFinite(fixedAmount) ||
        fixedAmount! < 0 ||
        percentage !== null))
  )
    return null;

  return {
    name,
    location_id: locationId,
    professional_id: professionalId,
    item_type: itemType,
    service_id: serviceId,
    product_id: productId,
    calculation_type: calculationType,
    percentage,
    fixed_amount: fixedAmount,
    priority: Number(priority),
    effective_from: new Date(effectiveFrom).toISOString(),
    effective_until: effectiveUntil
      ? new Date(String(effectiveUntil)).toISOString()
      : null,
    active,
    notes,
  };
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, scope } =
      await requireCommissionContext(request);
    const { data, error } = await admin
      .from('commission_rules')
      .select('*,locations(name),professionals(name)')
      .eq('barbershop_id', barbershopId)
      .order('priority', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(250);
    if (error) throw error;
    const rules = (data ?? []).filter((rule) =>
      canReadCommissionLocation(scope, rule.location_id),
    );
    return NextResponse.json({ rules }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load commission rules' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, scope } =
      await requireCommissionContext(request, 'commission_rules');
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'name',
        'locationId',
        'professionalId',
        'itemType',
        'serviceId',
        'productId',
        'calculationType',
        'percentage',
        'fixedAmount',
        'priority',
        'effectiveFrom',
        'effectiveUntil',
        'active',
        'notes',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const rule = normalizeRule(parsed.value);
    if (!rule)
      return NextResponse.json(
        { error: 'Invalid commission rule' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    if (scope.hasLocations && !scope.isOwner && !rule.location_id) {
      return NextResponse.json(
        { error: 'Only organisation owners can create global rules' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    if (
      rule.location_id &&
      (rule.active
        ? !canAccessLocation(scope, rule.location_id)
        : !canReadCommissionLocation(scope, rule.location_id))
    ) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    const { data, error } = await admin
      .from('commission_rules')
      .insert({
        ...rule,
        barbershop_id: barbershopId,
        created_by: userId,
        updated_by: userId,
      })
      .select('*,locations(name),professionals(name)')
      .single();
    if (error) {
      if (
        /COMMISSION_RULE_|foreign key|check constraint/i.test(error.message)
      ) {
        return NextResponse.json(
          { error: 'Rule scope or calculation is not valid for this location' },
          { status: 400, headers: PRIVATE_HEADERS },
        );
      }
      throw error;
    }
    return NextResponse.json(
      { rule: data },
      { status: 201, headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create commission rule' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, scope } =
      await requireCommissionContext(request, 'commission_rules');
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'ruleId',
        'name',
        'locationId',
        'professionalId',
        'itemType',
        'serviceId',
        'productId',
        'calculationType',
        'percentage',
        'fixedAmount',
        'priority',
        'effectiveFrom',
        'effectiveUntil',
        'active',
        'notes',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const ruleId =
      typeof parsed.value.ruleId === 'string' ? parsed.value.ruleId : '';
    if (!UUID_PATTERN.test(ruleId))
      return NextResponse.json(
        { error: 'Invalid rule identifier' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    const { data: existing, error: existingError } = await admin
      .from('commission_rules')
      .select('*')
      .eq('id', ruleId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing || !canReadCommissionLocation(scope, existing.location_id)) {
      return NextResponse.json(
        { error: 'Commission rule not found' },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }
    const rule = normalizeRule(parsed.value, {
      name: existing.name,
      locationId: existing.location_id,
      professionalId: existing.professional_id,
      itemType: existing.item_type,
      serviceId: existing.service_id,
      productId: existing.product_id,
      calculationType: existing.calculation_type,
      percentage: existing.percentage,
      fixedAmount: existing.fixed_amount,
      priority: existing.priority,
      effectiveFrom: existing.effective_from,
      effectiveUntil: existing.effective_until,
      active: existing.active,
      notes: existing.notes,
    });
    if (!rule)
      return NextResponse.json(
        { error: 'Invalid commission rule' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    if (scope.hasLocations && !scope.isOwner && !rule.location_id) {
      return NextResponse.json(
        { error: 'Only organisation owners can set global rules' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    if (
      rule.location_id &&
      (rule.active
        ? !canAccessLocation(scope, rule.location_id)
        : !canReadCommissionLocation(scope, rule.location_id))
    ) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    const { data, error } = await admin
      .from('commission_rules')
      .update({ ...rule, updated_by: userId })
      .eq('id', ruleId)
      .eq('barbershop_id', barbershopId)
      .select('*,locations(name),professionals(name)')
      .single();
    if (error) {
      if (
        /COMMISSION_RULE_|foreign key|check constraint/i.test(error.message)
      ) {
        return NextResponse.json(
          { error: 'Rule scope or calculation is not valid for this location' },
          { status: 400, headers: PRIVATE_HEADERS },
        );
      }
      throw error;
    }
    return NextResponse.json({ rule: data }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update commission rule' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/commissions/rules',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/commissions/rules',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/enterprise/commissions/rules',
  PATCH__unobserved,
);
