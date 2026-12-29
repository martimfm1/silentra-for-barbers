import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { readJsonObject, isBoundedString } from '@/lib/security/request-validation';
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

const SAFE_COLUMNS =
  'id,name,slug,address,phone,opening_time,closing_time,lunch_start,lunch_end,closed_days,weekly_schedule,default_language,allow_online_bookings,is_public_in_directory,auto_reminders,auto_reminders_two_hours,auto_confirm_bookings,auto_confirm_manual_bookings,auto_complete_bookings,customer_reschedule_limit,time_limit_cancellation_hours,minimum_booking_notice_minutes,require_birth_date,periodic_reports_daily_enabled,periodic_reports_weekly_enabled,periodic_reports_monthly_enabled,updated_at';

const TEXT_LIMITS: Record<string, number> = {
  name: 120,
  phone: 40,
  address: 300,
  opening_time: 8,
  closing_time: 8,
  lunch_start: 8,
  lunch_end: 8,
  closed_days: 100,
};

const BOOLEAN_FIELDS = new Set([
  'allow_online_bookings',
  'is_public_in_directory',
  'auto_reminders',
  'auto_reminders_two_hours',
  'auto_confirm_bookings',
  'auto_confirm_manual_bookings',
  'auto_complete_bookings',
  'require_birth_date',
  'periodic_reports_daily_enabled',
  'periodic_reports_weekly_enabled',
  'periodic_reports_monthly_enabled',
]);

const INTEGER_RANGES: Record<string, [number, number]> = {
  customer_reschedule_limit: [0, 10],
  time_limit_cancellation_hours: [0, 720],
  minimum_booking_notice_minutes: [0, 43200],
};

const ALLOWED_FIELDS = new Set([
  ...Object.keys(TEXT_LIMITS),
  ...BOOLEAN_FIELDS,
  ...Object.keys(INTEGER_RANGES),
  'default_language',
  'weekly_schedule',
]);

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
    if (!UUID_RE.test(barbershopId)) return jsonError('Barbearia inválida.', 400);

    // Deliberately return only configuration fields. No owner/member identities,
    // customers, appointment rows, financial records or integration secrets.
    const { data, error } = await admin
      .from('barbershops')
      .select(SAFE_COLUMNS)
      .eq('id', barbershopId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return jsonError('Barbearia não encontrada.', 404);

    return NextResponse.json(
      { ok: true, workspace: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    console.error('[SILENTRA_ADMIN_WORKSPACE_READ]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível carregar as definições da barbearia.', 500);
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 24 * 1024,
      allowedKeys: ['barbershopId', 'changes', 'reason'],
    });
    if (!parsed.ok) return parsed.response;

    const barbershopId =
      typeof parsed.value.barbershopId === 'string'
        ? parsed.value.barbershopId.trim()
        : '';
    const reason =
      typeof parsed.value.reason === 'string' ? parsed.value.reason.trim() : '';
    const changes = parsed.value.changes;

    if (!UUID_RE.test(barbershopId))
      return jsonError('Barbearia inválida.', 400);
    if (!isBoundedString(reason, { min: 8, max: 300 }))
      return jsonError('O motivo deve ter entre 8 e 300 caracteres.', 400);
    if (!isRecord(changes) || Object.keys(changes).length === 0)
      return jsonError('Não existem alterações para guardar.', 400);

    const changeKeys = Object.keys(changes);
    const unsupported = changeKeys.find((key) => !ALLOWED_FIELDS.has(key));
    if (unsupported)
      return jsonError('Uma das opções não pode ser alterada neste espaço.', 400);

    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(changes)) {
      if (key in TEXT_LIMITS) {
        if (typeof value !== 'string' || value.length > TEXT_LIMITS[key])
          return jsonError('Verifica os campos de texto.', 400);
        const normalized = value.trim();
        if (key === 'name' && normalized.length < 2)
          return jsonError('O nome deve ter pelo menos 2 caracteres.', 400);
        if (
          ['opening_time', 'closing_time', 'lunch_start', 'lunch_end'].includes(key) &&
          normalized !== '' &&
          !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(normalized)
        )
          return jsonError('Um dos horários não é válido.', 400);
        patch[key] = normalized || null;
        continue;
      }

      if (BOOLEAN_FIELDS.has(key)) {
        if (typeof value !== 'boolean')
          return jsonError('Uma das opções booleanas não é válida.', 400);
        patch[key] = value;
        continue;
      }

      if (key in INTEGER_RANGES) {
        const [min, max] = INTEGER_RANGES[key];
        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < min ||
          value > max
        )
          return jsonError('Um dos limites numéricos não é válido.', 400);
        patch[key] = value;
        continue;
      }

      if (key === 'default_language') {
        if (value !== 'pt' && value !== 'en')
          return jsonError('O idioma predefinido não é válido.', 400);
        patch[key] = value;
        continue;
      }

      if (key === 'weekly_schedule') {
        if (!isWeeklySchedule(value))
          return jsonError('O horário semanal tem uma estrutura inválida.', 400);
        const scheduleError = validateWeeklySchedule(value, 'pt');
        if (scheduleError) return jsonError(scheduleError, 400);
        patch[key] = value;
      }
    }

    if (patch.auto_reminders_two_hours === true && patch.auto_reminders !== true) {
      const current = await admin
        .from('barbershops')
        .select('auto_reminders')
        .eq('id', barbershopId)
        .maybeSingle();
      if (current.error) throw current.error;
      if (!current.data || current.data.auto_reminders !== true)
        return jsonError('Ativa primeiro os lembretes automáticos.', 400);
    }

    const { error: updateError } = await admin.rpc(
      'platform_admin_update_barbershop_settings',
      {
        p_barbershop_id: barbershopId,
        p_actor_user_id: user.id,
        p_config: patch,
        p_reason: reason,
      },
    );
    if (updateError) {
      if (updateError.message.includes('BARBERSHOP_NOT_FOUND'))
        return jsonError('Barbearia não encontrada.', 404);
      if (updateError.message.includes('AUTO_REMINDERS_REQUIRED'))
        return jsonError('Ativa primeiro os lembretes automáticos.', 400);
      if (updateError.message.includes('INVALID_ADMIN_REASON'))
        return jsonError('O motivo deve ter entre 8 e 300 caracteres.', 400);
      throw updateError;
    }

    const { data, error: readError } = await admin
      .from('barbershops')
      .select(SAFE_COLUMNS)
      .eq('id', barbershopId)
      .maybeSingle();
    if (readError) throw readError;
    if (!data) return jsonError('Barbearia não encontrada.', 404);

    return NextResponse.json(
      { ok: true, workspace: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return jsonError('Not found', 404);
    const message = error instanceof Error ? error.message : '';
    if (message.includes('CSRF_VALIDATION_FAILED'))
      return jsonError('Pedido de origem não autorizado.', 403);
    console.error('[SILENTRA_ADMIN_WORKSPACE_UPDATE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível guardar as definições da barbearia.', 500);
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/barbershop-workspace',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/barbershop-workspace',
  PATCH__unobserved,
);
