import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import { isValidTimeZone } from '@/lib/bookings/time-zone';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';

export const runtime = 'nodejs';

async function contextFor(barbershopId: string) {
  if (!UUID_PATTERN.test(barbershopId))
    return {
      response: NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      ),
    };
  try {
    const context = await requireModuleContext('multi_location', 'team');
    if (context.barbershopId !== barbershopId)
      return {
        response: NextResponse.json(
          { error: 'Acesso negado.' },
          { status: 403 },
        ),
      };
    return context;
  } catch (error) {
    const response = moduleErrorResponse(error);
    return {
      response:
        response ??
        NextResponse.json({ error: 'Erro interno.' }, { status: 500 }),
    };
  }
}

async function GET__unobserved(
  _request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  const { barbershopId } = await params;
  const context = await contextFor(barbershopId);
  if ('response' in context) return context.response;
  const scope = await resolveLocationAccessScope(
    context.admin,
    barbershopId,
    context.userId,
    context.role,
  );
  let query = context.admin
    .from('locations')
    .select('*')
    .eq('parent_barbershop_id', barbershopId);
  if (context.role !== 'owner') {
    if (scope.historicalLocationIds.length === 0)
      return NextResponse.json({ data: [] });
    query = query.in('id', scope.historicalLocationIds);
  }
  const { data, error } = await query.order('created_at', { ascending: true });
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível carregar as localizações.' },
      { status: 500 },
    );
  return NextResponse.json({ data: data ?? [] });
}

async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  const { barbershopId } = await params;
  const context = await contextFor(barbershopId);
  if ('response' in context) return context.response;
  if (context.role !== 'owner')
    return NextResponse.json(
      { error: 'Apenas o proprietário pode criar localizações.' },
      { status: 403 },
    );
  const parsed = await readJsonObject(request, {
    maxBytes: 8 * 1024,
    allowedKeys: [
      'name',
      'slug',
      'phone',
      'address',
      'timezone',
      'weekly_schedule',
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
      'closed_days',
      'minimum_booking_notice_minutes',
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'mbway_enabled',
      'mbway_phone',
      'public_visibility',
      'booking_enabled',
      'is_default',
    ],
  });
  if (!parsed.ok) return parsed.response;
  const body = parsed.value;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const slug =
    typeof body.slug === 'string'
      ? body.slug.trim().toLowerCase()
      : name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
  const timezone =
    typeof body.timezone === 'string' && body.timezone.trim()
      ? body.timezone.trim()
      : 'Europe/Lisbon';
  if (!name || name.length > 120 || !/^[a-z0-9-]{1,120}$/.test(slug)) {
    return NextResponse.json(
      { error: 'Nome ou slug inválido.' },
      { status: 400 },
    );
  }
  if (!isValidTimeZone(timezone)) {
    return NextResponse.json(
      { error: 'Fuso horário IANA inválido.' },
      { status: 400 },
    );
  }
  for (const field of [
    'opening_time',
    'closing_time',
    'lunch_start',
    'lunch_end',
  ] as const) {
    const value = body[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
    ) {
      return NextResponse.json(
        { error: `Hora local inválida: ${field}` },
        { status: 400 },
      );
    }
  }
  const minimumNotice = body.minimum_booking_notice_minutes ?? 0;
  if (
    typeof minimumNotice !== 'number' ||
    !Number.isInteger(minimumNotice) ||
    minimumNotice < 0 ||
    minimumNotice > 43200
  ) {
    return NextResponse.json(
      { error: 'Antecedência mínima inválida.' },
      { status: 400 },
    );
  }
  if (
    body.weekly_schedule !== undefined &&
    body.weekly_schedule !== null &&
    (typeof body.weekly_schedule !== 'object' ||
      Array.isArray(body.weekly_schedule))
  ) {
    return NextResponse.json(
      { error: 'O horário semanal tem de ser um objeto.' },
      { status: 400 },
    );
  }
  for (const field of [
    'auto_confirm_bookings',
    'auto_confirm_manual_bookings',
    'mbway_enabled',
    'public_visibility',
    'booking_enabled',
    'is_default',
  ] as const) {
    if (body[field] !== undefined && typeof body[field] !== 'boolean') {
      return NextResponse.json(
        { error: `Campo inválido: ${field}` },
        { status: 400 },
      );
    }
  }
  const payload: Record<string, unknown> = {
    name,
    slug,
    timezone,
    phone: body.phone ?? null,
    address: body.address ?? null,
    weekly_schedule: body.weekly_schedule ?? null,
    opening_time: body.opening_time ?? null,
    closing_time: body.closing_time ?? null,
    lunch_start: body.lunch_start ?? null,
    lunch_end: body.lunch_end ?? null,
    closed_days: body.closed_days ?? null,
    minimum_booking_notice_minutes: minimumNotice,
    auto_confirm_bookings: body.auto_confirm_bookings ?? false,
    auto_confirm_manual_bookings: body.auto_confirm_manual_bookings ?? true,
    mbway_enabled: body.mbway_enabled ?? false,
    mbway_phone: body.mbway_phone ?? null,
    public_visibility: body.public_visibility ?? true,
    booking_enabled: body.booking_enabled ?? true,
    is_default: body.is_default ?? false,
  };
  const { data, error } = await (context.admin as any).rpc(
    'create_location_atomic',
    {
      p_parent_barbershop_id: barbershopId,
      p_payload: payload,
    },
  );
  if (error?.code === '23505')
    return NextResponse.json({ error: 'Slug já existe.' }, { status: 409 });
  if (error?.code === '42501')
    return NextResponse.json(
      { error: 'É necessário o plano Enterprise.' },
      { status: 403 },
    );
  if (error?.code === '22023')
    return NextResponse.json(
      { error: 'Dados da localização inválidos.' },
      { status: 400 },
    );
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível criar a localização.' },
      { status: 500 },
    );
  return NextResponse.json({ data }, { status: 201 });
}
async function PATCH__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  const { barbershopId } = await params;
  const context = await contextFor(barbershopId);
  if ('response' in context) return context.response;
  const parsed = await readJsonObject(request, {
    maxBytes: 8 * 1024,
    allowedKeys: [
      'id',
      'name',
      'slug',
      'phone',
      'address',
      'timezone',
      'weekly_schedule',
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
      'closed_days',
      'minimum_booking_notice_minutes',
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'mbway_enabled',
      'mbway_phone',
      'public_visibility',
      'booking_enabled',
      'is_default',
      'active',
    ],
  });
  if (!parsed.ok) return parsed.response;
  const body = parsed.value;
  const id = typeof body.id === 'string' ? body.id : '';
  if (!UUID_PATTERN.test(id))
    return NextResponse.json(
      { error: 'Localização inválida.' },
      { status: 400 },
    );
  const scope = await resolveLocationAccessScope(
    context.admin,
    barbershopId,
    context.userId,
    context.role,
  );
  if (context.role !== 'owner' && !canAccessLocation(scope, id))
    return NextResponse.json(
      { error: 'Sem acesso a esta localização.' },
      { status: 403 },
    );
  const updates: Record<string, unknown> = {};
  for (const key of [
    'name',
    'slug',
    'phone',
    'address',
    'timezone',
    'weekly_schedule',
    'opening_time',
    'closing_time',
    'lunch_start',
    'lunch_end',
    'closed_days',
    'minimum_booking_notice_minutes',
    'auto_confirm_bookings',
    'auto_confirm_manual_bookings',
    'mbway_enabled',
    'mbway_phone',
    'public_visibility',
    'booking_enabled',
    'is_default',
    'active',
  ] as const) {
    if (body[key] !== undefined) updates[key] = body[key];
  }
  if (
    context.role !== 'owner' &&
    ('active' in updates || 'is_default' in updates)
  )
    return NextResponse.json(
      {
        error:
          'Apenas o proprietário pode arquivar localizações ou alterar a unidade predefinida.',
      },
      { status: 403 },
    );
  if (Object.keys(updates).length === 0)
    return NextResponse.json(
      { error: 'Não foram indicadas alterações.' },
      { status: 400 },
    );
  if (
    typeof updates.timezone === 'string' &&
    !isValidTimeZone(updates.timezone)
  )
    return NextResponse.json(
      { error: 'Fuso horário IANA inválido.' },
      { status: 400 },
    );
  for (const field of [
    'opening_time',
    'closing_time',
    'lunch_start',
    'lunch_end',
  ] as const) {
    const value = updates[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
    ) {
      return NextResponse.json(
        { error: `Hora local inválida: ${field}` },
        { status: 400 },
      );
    }
  }
  if (
    updates.minimum_booking_notice_minutes !== undefined &&
    (typeof updates.minimum_booking_notice_minutes !== 'number' ||
      !Number.isInteger(updates.minimum_booking_notice_minutes) ||
      updates.minimum_booking_notice_minutes < 0 ||
      updates.minimum_booking_notice_minutes > 43200)
  ) {
    return NextResponse.json(
      { error: 'Antecedência mínima inválida.' },
      { status: 400 },
    );
  }
  for (const field of [
    'active',
    'auto_confirm_bookings',
    'auto_confirm_manual_bookings',
    'mbway_enabled',
    'public_visibility',
    'booking_enabled',
    'is_default',
  ] as const) {
    if (updates[field] !== undefined && typeof updates[field] !== 'boolean') {
      return NextResponse.json(
        { error: `Campo inválido: ${field}` },
        { status: 400 },
      );
    }
  }
  if (
    updates.weekly_schedule !== undefined &&
    updates.weekly_schedule !== null &&
    (typeof updates.weekly_schedule !== 'object' ||
      Array.isArray(updates.weekly_schedule))
  ) {
    return NextResponse.json(
      { error: 'O horário semanal tem de ser um objeto.' },
      { status: 400 },
    );
  }
  const { data, error } = await (context.admin as any).rpc(
    'update_location_atomic',
    {
      p_parent_barbershop_id: barbershopId,
      p_location_id: id,
      p_payload: updates,
    },
  );
  if (error?.code === '23505')
    return NextResponse.json({ error: 'Slug já existe.' }, { status: 409 });
  if (error?.code === 'P0002')
    return NextResponse.json(
      { error: 'Localização não encontrada.' },
      { status: 404 },
    );
  if (error?.code === '22023')
    return NextResponse.json(
      {
        error: 'Não foi possível atualizar: verifica os dados da localização.',
      },
      { status: 400 },
    );
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível atualizar a localização.' },
      { status: 500 },
    );
  return NextResponse.json({ data });
}
async function DELETE__unobserved(
  request: Request,
  { params }: { params: Promise<{ barbershopId: string }> },
) {
  const { barbershopId } = await params;
  const context = await contextFor(barbershopId);
  if ('response' in context) return context.response;
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!UUID_PATTERN.test(id))
    return NextResponse.json(
      { error: 'Localização inválida.' },
      { status: 400 },
    );
  if (context.role !== 'owner')
    return NextResponse.json(
      { error: 'Apenas o proprietário pode arquivar localizações.' },
      { status: 403 },
    );
  const { data, error } = await context.admin.rpc('update_location_atomic', {
    p_parent_barbershop_id: barbershopId,
    p_location_id: id,
    p_payload: { active: false },
  });
  if (error?.code === 'P0002')
    return NextResponse.json(
      { error: 'Localização não encontrada.' },
      { status: 404 },
    );
  if (error?.code === '22023')
    return NextResponse.json(
      { error: 'Não é possível arquivar a última localização ativa.' },
      { status: 409 },
    );
  if (error)
    return NextResponse.json(
      { error: 'Não foi possível arquivar a localização.' },
      { status: 500 },
    );
  return NextResponse.json({ success: true, data });
}

export const GET = withApiObservability(
  '/api/barbershops/[barbershopId]/locations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/barbershops/[barbershopId]/locations',
  POST__unobserved,
);
export const PATCH = withApiObservability(
  '/api/barbershops/[barbershopId]/locations',
  PATCH__unobserved,
);
export const DELETE = withApiObservability(
  '/api/barbershops/[barbershopId]/locations',
  DELETE__unobserved,
);
