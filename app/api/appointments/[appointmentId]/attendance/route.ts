import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import { resolveAccessPlanForUser } from '@/services/billing/plan-access.guard';

const ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;
const OUTCOMES = new Set(['no_show', 'late_cancelled', 'remove']);

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

async function POST__unobserved(
  request: Request,
  context: { params: Promise<{ appointmentId: string }> },
) {
  try {
    const { appointmentId } = await context.params;
    if (!UUID_PATTERN.test(appointmentId)) {
      return NextResponse.json(
        { success: false, error: 'Identificador de marcação inválido.' },
        { status: 400 },
      );
    }

    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['outcome', 'note'],
    });
    if (!bodyResult.ok) return bodyResult.response;

    const outcome =
      typeof bodyResult.value.outcome === 'string'
        ? bodyResult.value.outcome.trim()
        : '';
    const note =
      typeof bodyResult.value.note === 'string'
        ? bodyResult.value.note.trim()
        : '';
    if (!OUTCOMES.has(outcome)) {
      return NextResponse.json(
        { success: false, error: 'Seleciona uma classificação válida.' },
        { status: 400 },
      );
    }
    if (note.length < 3 || note.length > 500) {
      return NextResponse.json(
        {
          success: false,
          error: 'Indica uma justificação entre 3 e 500 caracteres.',
        },
        { status: 400 },
      );
    }

    const tenant = await requireTenantAuthorization(request, ROLES);
    if (!tenant.ok) {
      return NextResponse.json(
        {
          success: false,
          error: 'Sem autorização para atualizar a assiduidade desta marcação.',
        },
        { status: tenant.status },
      );
    }

    const { admin, barbershopId, userId } = tenant;
    if (tenant.role !== 'owner') {
      const { data: grant, error: grantError } = await admin
        .from('barbershop_member_permissions')
        .select('permissions')
        .eq('barbershop_id', barbershopId)
        .eq('user_id', userId)
        .maybeSingle();
      if (grantError) {
        return NextResponse.json(
          { success: false, error: 'Não foi possível validar as permissões.' },
          { status: 503 },
        );
      }

      let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
      if (!grant) {
        const { data: legacy, error } = await admin
          .from('staff_permissions')
          .select('allowed')
          .eq('barbershop_id', barbershopId)
          .eq('user_id', userId)
          .in('permission', ['agenda', 'appointments'])
          .eq('allowed', true)
          .limit(1)
          .maybeSingle();
        if (error) {
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar as permissões.',
            },
            { status: 503 },
          );
        }
        allowed = legacy?.allowed === true;
      }
      if (!allowed) {
        return NextResponse.json(
          {
            success: false,
            error: 'Sem permissão para alterar a assiduidade das marcações.',
          },
          { status: 403 },
        );
      }
    }

    const plan = await resolveAccessPlanForUser(userId);
    if (!await hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments')) {
      return NextResponse.json(
        {
          success: false,
          error: 'A agenda não está incluída no plano desta barbearia.',
        },
        { status: 403 },
      );
    }

    const { data: actor, error: actorError } = await admin
      .from('users')
      .select('name_complete')
      .eq('id', userId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (actorError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível identificar o membro da equipa.',
        },
        { status: 503 },
      );
    }

    const { data, error } = await admin.rpc(
      'set_appointment_attendance_classification',
      {
        p_barbershop_id: barbershopId,
        p_appointment_id: appointmentId,
        p_actor_id: userId,
        p_actor_name: actor?.name_complete?.trim() || tenant.role,
        p_outcome: outcome,
        p_note: note,
      },
    );

    if (error) {
      const message = error.message ?? '';
      if (message.includes('APPOINTMENT_ATTENDANCE_APPOINTMENT_NOT_FOUND')) {
        return NextResponse.json(
          { success: false, error: 'Marcação não encontrada.' },
          { status: 404 },
        );
      }
      if (
        message.includes('APPOINTMENT_ATTENDANCE_NOT_FOUND') ||
        message.includes('APPOINTMENT_ATTENDANCE_ALREADY_CLASSIFIED') ||
        message.includes('APPOINTMENT_NO_SHOW_NOT_ELIGIBLE') ||
        message.includes('APPOINTMENT_LATE_CANCELLATION_NOT_ELIGIBLE')
      ) {
        return NextResponse.json(
          {
            success: false,
            error: message.includes('APPOINTMENT_NO_SHOW_NOT_ELIGIBLE')
              ? 'Só podes registar uma falta numa marcação confirmada cuja hora já tenha passado.'
              : message.includes('APPOINTMENT_LATE_CANCELLATION_NOT_ELIGIBLE')
                ? 'Só podes classificar como tardio um cancelamento já registado.'
                : message.includes('APPOINTMENT_ATTENDANCE_ALREADY_CLASSIFIED')
                  ? 'Esta marcação já tem uma classificação de assiduidade. Remove-a antes de a alterar.'
                  : 'Esta marcação ainda não tem uma classificação para remover.',
          },
          { status: 409 },
        );
      }
      if (message.includes('APPOINTMENT_ATTENDANCE_INVALID')) {
        return NextResponse.json(
          {
            success: false,
            error: 'Os dados da classificação não são válidos.',
          },
          { status: 400 },
        );
      }
      console.error(
        '[APPOINTMENT_ATTENDANCE_CLASSIFICATION_FAILED]',
        error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível guardar a classificação de assiduidade.',
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        attendance: data?.outcome
          ? {
              outcome: data.outcome,
              note: data.note,
              recordedAt: data.recordedAt,
              recordedByName: data.recordedByName,
            }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[APPOINTMENT_ATTENDANCE_API_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno ao atualizar a assiduidade.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/appointments/[appointmentId]/attendance',
  POST__unobserved,
);
