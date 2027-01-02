import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { isBoundedString, readJsonObject } from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';
import {
  WEEKDAY_KEYS,
  validateWeeklySchedule,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { ok: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isWeeklySchedule(value: unknown): value is WeeklySchedule {
  if (!isRecord(value)) return false;
  return WEEKDAY_KEYS.every((dayKey) => {
    const day = value[dayKey];
    if (!isRecord(day)) return false;
    const validIntervals = (intervals: unknown) =>
      Array.isArray(intervals) &&
      intervals.length <= 8 &&
      intervals.every((interval) => {
        if (!isRecord(interval)) return false;
        return (
          typeof interval.start === 'string' &&
          typeof interval.end === 'string' &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(interval.start) &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(interval.end)
        );
      });
    return (
      typeof day.day_off === 'boolean' &&
      validIntervals(day.work_intervals) &&
      validIntervals(day.break_intervals)
    );
  });
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const barbershopId =
      new URL(request.url).searchParams.get('barbershopId')?.trim() ?? '';
    if (!UUID_RE.test(barbershopId))
      return jsonError('Barbearia inválida.', 400);

    const { data: professionals, error: professionalsError } = await admin
      .from('professionals')
      .select('id,name,active,weekly_schedule,buffer_minutes,accepts_multiple_services')
      .eq('barbershop_id', barbershopId)
      .order('name', { ascending: true });
    if (professionalsError) throw professionalsError;

    const professionalIds = (professionals ?? []).map((item) => item.id);
    let assignments: Array<{ professional_id: string; service_id: string }> = [];
    if (professionalIds.length) {
      const { data, error } = await admin
        .from('professional_service_assignments')
        .select('professional_id,service_id')
        .eq('barbershop_id', barbershopId)
        .in('professional_id', professionalIds);
      if (error) throw error;
      assignments = data ?? [];
    }

    const serviceIdsByProfessional = new Map<string, string[]>();
    for (const assignment of assignments) {
      const current = serviceIdsByProfessional.get(assignment.professional_id) ?? [];
      current.push(assignment.service_id);
      serviceIdsByProfessional.set(assignment.professional_id, current);
    }

    return NextResponse.json(
      {
        ok: true,
        professionals: (professionals ?? []).map((professional) => ({
          id: professional.id,
          name: professional.name,
          active: professional.active !== false,
          weekly_schedule: professional.weekly_schedule,
          buffer_minutes: professional.buffer_minutes,
          accepts_multiple_services:
            professional.accepts_multiple_services !== false,
          service_ids: serviceIdsByProfessional.get(professional.id) ?? [],
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    console.error('[SILENTRA_ADMIN_PROFESSIONALS_READ]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível carregar a equipa.', 500);
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 32 * 1024,
      allowedKeys: [
        'barbershopId',
        'professionalId',
        'name',
        'active',
        'weeklySchedule',
        'bufferMinutes',
        'acceptsMultipleServices',
        'serviceIds',
        'reason',
      ],
    });
    if (!parsed.ok) return parsed.response;

    const value = parsed.value;
    const barbershopId =
      typeof value.barbershopId === 'string' ? value.barbershopId.trim() : '';
    const professionalId =
      typeof value.professionalId === 'string' ? value.professionalId.trim() : '';
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    const active = value.active;
    const weeklySchedule = value.weeklySchedule;
    const bufferMinutes = value.bufferMinutes;
    const acceptsMultipleServices = value.acceptsMultipleServices;
    const serviceIds = value.serviceIds;
    const reason = typeof value.reason === 'string' ? value.reason.trim() : '';

    if (!UUID_RE.test(barbershopId) || !UUID_RE.test(professionalId))
      return jsonError('Barbearia ou profissional inválido.', 400);
    if (!isBoundedString(name, { min: 2, max: 120 }))
      return jsonError('O nome deve ter entre 2 e 120 caracteres.', 400);
    if (typeof active !== 'boolean')
      return jsonError('O estado do profissional não é válido.', 400);
    if (weeklySchedule !== null && !isWeeklySchedule(weeklySchedule))
      return jsonError('O horário semanal tem uma estrutura inválida.', 400);
    const scheduleError =
      weeklySchedule === null
        ? null
        : validateWeeklySchedule(weeklySchedule as WeeklySchedule, 'pt');
    if (scheduleError) return jsonError(scheduleError, 400);
    if (
      bufferMinutes !== null &&
      (!Number.isInteger(bufferMinutes) ||
        (bufferMinutes as number) < 0 ||
        (bufferMinutes as number) > 120)
    )
      return jsonError('O intervalo tem de estar entre 0 e 120 minutos.', 400);
    if (typeof acceptsMultipleServices !== 'boolean')
      return jsonError('A preferência de serviços múltiplos não é válida.', 400);
    if (
      !Array.isArray(serviceIds) ||
      serviceIds.length > 500 ||
      serviceIds.some((id) => typeof id !== 'string' || !UUID_RE.test(id))
    )
      return jsonError('A lista de serviços atribuídos não é válida.', 400);
    if (new Set(serviceIds as string[]).size !== serviceIds.length)
      return jsonError('A seleção contém serviços repetidos.', 400);
    if (!isBoundedString(reason, { min: 8, max: 300 }))
      return jsonError('Indica um motivo com 8 a 300 caracteres.', 400);

    const { data, error } = await admin.rpc(
      'platform_admin_update_barbershop_professional',
      {
        p_barbershop_id: barbershopId,
        p_professional_id: professionalId,
        p_actor_user_id: user.id,
        p_name: name,
        p_active: active,
        p_weekly_schedule: weeklySchedule,
        p_buffer_minutes: bufferMinutes,
        p_accepts_multiple_services: acceptsMultipleServices,
        p_service_ids: serviceIds,
        p_reason: reason,
      },
    );

    if (error) {
      if (error.message.includes('PROFESSIONAL_NOT_FOUND'))
        return jsonError('Profissional não encontrado nesta barbearia.', 404);
      if (error.message.includes('OWNER_MUST_BE_BARBER'))
        return jsonError(
          'O proprietário é sempre barbeiro. Só o próprio pode mudar de função, nos planos Pro, Equipa ou Enterprise.',
          409,
        );
      if (error.message.includes('PROFESSIONAL_LIMIT_REACHED'))
        return jsonError('O plano da barbearia não tem lugares de barbeiro livres.', 409);
      if (
        error.message.includes('INVALID_PROFESSIONAL') ||
        error.message.includes('DUPLICATE_PROFESSIONAL') ||
        error.message.includes('INVALID_ADMIN_REASON')
      )
        return jsonError('Os dados do profissional ou a seleção de serviços não são válidos.', 400);
      console.error('[SILENTRA_ADMIN_PROFESSIONAL_UPDATE]', {
        code: error.code,
        message: error.message,
      });
      return jsonError('Não foi possível guardar o profissional.', 400);
    }

    return NextResponse.json(
      { ok: true, professional: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    const message = error instanceof Error ? error.message : '';
    if (message.includes('CSRF_VALIDATION_FAILED'))
      return jsonError('Pedido de origem não autorizado.', 403);
    console.error('[SILENTRA_ADMIN_PROFESSIONAL_UPDATE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível guardar o profissional.', 500);
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/professionals',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/professionals',
  PATCH__unobserved,
);
