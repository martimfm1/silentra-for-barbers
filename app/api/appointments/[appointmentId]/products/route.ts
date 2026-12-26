import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import { resolveAccessPlanForUser } from '@/services/billing/plan-access.guard';
import { recordAppointmentActivity } from '@/lib/appointments/activity';

const ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

type RouteContext = {
  params: Promise<{ appointmentId: string }>;
};

async function PATCH__unobserved(request: Request, context: RouteContext) {
  try {
    const { appointmentId } = await context.params;
    if (!UUID_PATTERN.test(appointmentId)) {
      return NextResponse.json(
        { success: false, error: 'Identificador de marcação inválido.' },
        { status: 400 },
      );
    }

    const tenant = await requireTenantAuthorization(request, ROLES);
    if (!tenant.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            tenant.status === 401
              ? 'Não autorizado.'
              : 'Sem permissão para editar produtos deste atendimento.',
        },
        { status: tenant.status },
      );
    }

    const { admin, barbershopId } = tenant;
    if (tenant.role !== 'owner') {
      const { data: grant, error: grantError } = await admin
        .from('barbershop_member_permissions')
        .select('permissions')
        .eq('barbershop_id', barbershopId)
        .eq('user_id', tenant.userId)
        .maybeSingle();

      if (grantError) {
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar as permissões da agenda.',
          },
          { status: 503 },
        );
      }

      let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
      if (!grant) {
        const { data: legacyGrant, error: legacyError } = await admin
          .from('staff_permissions')
          .select('allowed')
          .eq('barbershop_id', barbershopId)
          .eq('user_id', tenant.userId)
          .in('permission', ['agenda', 'appointments'])
          .eq('allowed', true)
          .limit(1)
          .maybeSingle();

        if (legacyError) {
          return NextResponse.json(
            {
              success: false,
              error: 'Não foi possível validar as permissões da agenda.',
            },
            { status: 503 },
          );
        }
        allowed = legacyGrant?.allowed === true;
      }

      if (!allowed) {
        return NextResponse.json(
          {
            success: false,
            error: 'Sem permissão para editar produtos deste atendimento.',
          },
          { status: 403 },
        );
      }
    }

    const plan = await resolveAccessPlanForUser(tenant.userId);
    if (!await hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments')) {
      return NextResponse.json(
        {
          success: false,
          error: 'A agenda não está incluída no plano desta barbearia.',
        },
        { status: 403 },
      );
    }

    const bodyResult = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: ['items'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const rawItems = bodyResult.value.items;
    if (!Array.isArray(rawItems) || rawItems.length > 25) {
      return NextResponse.json(
        { success: false, error: 'Adiciona entre 0 e 25 produtos.' },
        { status: 400 },
      );
    }

    const items: Array<{
      name: string;
      quantity: number;
      unit_price: number;
      total_price: number;
    }> = [];

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return NextResponse.json(
          { success: false, error: 'Um dos produtos não é válido.' },
          { status: 400 },
        );
      }
      const item = rawItem as Record<string, unknown>;
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      const quantity =
        typeof item.quantity === 'number' ? item.quantity : Number.NaN;
      const unitPrice =
        typeof item.unit_price === 'number' ? item.unit_price : Number.NaN;

      if (
        name.length < 1 ||
        name.length > 160 ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > 10000 ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        unitPrice > 1_000_000
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Verifica o nome, a quantidade e o preço de cada produto.',
          },
          { status: 400 },
        );
      }

      const normalizedQuantity = Math.round(quantity * 1000) / 1000;
      const normalizedUnitPrice = Math.round(unitPrice * 100) / 100;
      const totalPrice =
        Math.round(normalizedQuantity * normalizedUnitPrice * 100) / 100;
      if (!Number.isSafeInteger(Math.round(totalPrice * 100))) {
        return NextResponse.json(
          {
            success: false,
            error: 'O total dos produtos é demasiado elevado.',
          },
          { status: 400 },
        );
      }

      items.push({
        name,
        quantity: normalizedQuantity,
        unit_price: normalizedUnitPrice,
        total_price: totalPrice,
      });
    }

    const valueProducts =
      Math.round(items.reduce((sum, item) => sum + item.total_price, 0) * 100) /
      100;
    if (valueProducts > 99_999_999.99) {
      return NextResponse.json(
        {
          success: false,
          error: 'O total dos produtos excede o limite permitido.',
        },
        { status: 400 },
      );
    }

    const descriptionProducts = items
      .map((item) => {
        const quantity = Number.isInteger(item.quantity)
          ? String(item.quantity)
          : String(item.quantity).replace('.', ',');
        return (
          quantity +
          ' × ' +
          item.name +
          ' · ' +
          item.unit_price.toFixed(2) +
          ' €/un'
        );
      })
      .join('\n');

    const { data: appointment, error: appointmentError } = await admin
      .from('appointments')
      .select('id,status')
      .eq('id', appointmentId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();

    if (appointmentError) {
      return NextResponse.json(
        { success: false, error: 'Não foi possível consultar o atendimento.' },
        { status: 503 },
      );
    }
    if (!appointment) {
      return NextResponse.json(
        { success: false, error: 'Marcação não encontrada.' },
        { status: 404 },
      );
    }
    if (appointment.status !== 'completed') {
      return NextResponse.json(
        {
          success: false,
          error: 'Só podes editar produtos de atendimentos concluídos.',
        },
        { status: 409 },
      );
    }

    const { data: updated, error: updateError } = await admin
      .from('appointments')
      .update({
        products_sold: items,
        value_products: valueProducts,
        description_products: descriptionProducts,
      })
      .eq('id', appointmentId)
      .eq('barbershop_id', barbershopId)
      .eq('status', 'completed')
      .select('id,products_sold,value_products,description_products')
      .maybeSingle();

    if (updateError) {
      console.error(
        '[APPOINTMENT_PRODUCTS_UPDATE_ERROR]',
        updateError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível guardar os produtos vendidos.',
        },
        { status: 500 },
      );
    }
    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error:
            'O atendimento foi alterado. Atualiza a agenda e tenta novamente.',
        },
        { status: 409 },
      );
    }

    await recordAppointmentActivity(admin, {
      barbershopId,
      appointmentId,
      event: 'corrected',
      actorType: 'staff',
      actorId: tenant.userId,
      metadata: {
        productsUpdated: true,
        productsCount: items.length,
        productsTotal: valueProducts,
      },
    });

    return NextResponse.json(
      { success: true, appointment: updated },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[APPOINTMENT_PRODUCTS_UPDATE_UNEXPECTED_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        success: false,
        error: 'Erro interno ao guardar os produtos vendidos.',
      },
      { status: 500 },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/appointments/[appointmentId]/products',
  PATCH__unobserved,
);
