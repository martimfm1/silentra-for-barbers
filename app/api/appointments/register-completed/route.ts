import { withApiObservability } from '@/lib/observability/api';
import { recordAppointmentActivity } from '@/lib/appointments/activity';
import { NextResponse } from 'next/server';
import { isValidDate, UUID_PATTERN } from '@/lib/validation';
import { hasBarbershopPlanFeature } from '@/lib/billing/runtime-plan-features';
import { resolveAccessPlanForUser } from '@/services/billing/plan-access.guard';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const APPOINTMENT_WRITE_ROLES = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
] as const;

const PAYMENT_METHODS = new Set(['cash', 'mbway', 'card']);
const CUSTOMER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

function oneMonthBefore(date: Date) {
  const result = new Date(date);
  const preferredDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - 1);
  const lastDayOfPreviousMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(preferredDay, lastDayOfPreviousMonth));
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: [
        'clientId',
        'clientName',
        'clientPhone',
        'clientEmail',
        'serviceId',
        'professionalId',
        'date_hour',
        'paymentMethod',
        'valueProducts',
        'descriptionProducts',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const tenant = await requireTenantAuthorization(
      request,
      APPOINTMENT_WRITE_ROLES,
    );
    if (!tenant.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            tenant.status === 401
              ? 'Não autenticado.'
              : 'Sem permissão para registar atendimentos.',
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
            error: 'Sem permissão para registar atendimentos.',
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

    const serviceId = typeof body.serviceId === 'string' ? body.serviceId : '';
    const professionalId =
      typeof body.professionalId === 'string' ? body.professionalId : '';
    const clientId =
      typeof body.clientId === 'string' && body.clientId ? body.clientId : null;
    const rawDateHour =
      typeof body.date_hour === 'string' ? body.date_hour.trim() : '';
    const paymentMethod =
      typeof body.paymentMethod === 'string'
        ? body.paymentMethod.trim().toLowerCase()
        : '';
    const clientName =
      typeof body.clientName === 'string'
        ? body.clientName.trim().slice(0, 120)
        : '';
    const clientPhone =
      typeof body.clientPhone === 'string'
        ? body.clientPhone.trim().slice(0, 40)
        : '';
    const clientEmail =
      typeof body.clientEmail === 'string'
        ? body.clientEmail.trim().toLowerCase().slice(0, 254)
        : '';
    const descriptionProducts =
      typeof body.descriptionProducts === 'string'
        ? body.descriptionProducts.trim().slice(0, 500)
        : '';
    const rawValue =
      body.valueProducts === undefined || body.valueProducts === ''
        ? 0
        : typeof body.valueProducts === 'number' ||
            typeof body.valueProducts === 'string'
          ? Number(body.valueProducts)
          : Number.NaN;

    if (
      !UUID_PATTERN.test(serviceId) ||
      !UUID_PATTERN.test(professionalId) ||
      (clientId !== null && !UUID_PATTERN.test(clientId))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Seleciona um serviço, barbeiro e cliente válidos.',
        },
        { status: 400 },
      );
    }

    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(rawDateHour)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'A data e hora do atendimento são inválidas.',
        },
        { status: 400 },
      );
    }
    const dateHour = new Date(rawDateHour);
    if (
      Number.isNaN(dateHour.getTime()) ||
      !isValidDate(rawDateHour.slice(0, 10))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Só podes registar atendimentos cuja data e hora já passaram.',
        },
        { status: 400 },
      );
    }

    if (dateHour < oneMonthBefore(new Date())) {
      return NextResponse.json(
        {
          success: false,
          error: 'Só podes registar atendimentos do último mês.',
        },
        { status: 400 },
      );
    }

    if (!PAYMENT_METHODS.has(paymentMethod)) {
      return NextResponse.json(
        { success: false, error: 'Seleciona um método de pagamento válido.' },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(rawValue) ||
      rawValue < 0 ||
      rawValue > 100000 ||
      !Number.isSafeInteger(Math.round(rawValue * 100))
    ) {
      return NextResponse.json(
        { success: false, error: 'O valor dos produtos extra não é válido.' },
        { status: 400 },
      );
    }

    if (clientEmail && !CUSTOMER_EMAIL_PATTERN.test(clientEmail)) {
      return NextResponse.json(
        { success: false, error: 'O email do cliente não é válido.' },
        { status: 400 },
      );
    }

    if (!clientId && (!clientName || !clientPhone)) {
      return NextResponse.json(
        { success: false, error: 'Indica o nome e o telemóvel do cliente.' },
        { status: 400 },
      );
    }

    const { data: service, error: serviceError } = await admin
      .from('services')
      .select('id,duration,buffer_minutes')
      .eq('id', serviceId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (serviceError || !service) {
      return NextResponse.json(
        {
          success: false,
          error: 'O serviço selecionado não pertence a esta barbearia.',
        },
        { status: 404 },
      );
    }

    const durationMinutes = Math.min(
      Math.max(Math.round(Number(service.duration ?? 30)), 1),
      1440,
    );
    if (dateHour.getTime() + durationMinutes * 60_000 > Date.now()) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Só podes registar atendimentos cuja duração completa já tenha terminado.',
        },
        { status: 400 },
      );
    }

    const { data: professional, error: professionalError } = await admin
      .from('professionals')
      .select('id,buffer_minutes')
      .eq('id', professionalId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (professionalError || !professional) {
      return NextResponse.json(
        {
          success: false,
          error: 'O barbeiro selecionado não pertence a esta barbearia.',
        },
        { status: 404 },
      );
    }

    let resolvedClientId: string | null = null;
    let resolvedClientName = clientName;
    let resolvedClientPhone = clientPhone;
    let resolvedClientEmail = clientEmail || null;
    let manualBirthDate: string | null = null;

    if (clientId) {
      const { data: client, error: clientError } = await admin
        .from('users')
        .select('id,name_complete,num_phone,email,birth_date')
        .eq('id', clientId)
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .maybeSingle();
      if (clientError || !client) {
        return NextResponse.json(
          {
            success: false,
            error: 'O cliente selecionado não pertence a esta barbearia.',
          },
          { status: 404 },
        );
      }
      resolvedClientId = client.id;
      resolvedClientName = String(client.name_complete ?? '')
        .trim()
        .slice(0, 120);
      resolvedClientPhone = String(client.num_phone ?? '')
        .trim()
        .slice(0, 40);
      resolvedClientEmail =
        String(client.email ?? '')
          .trim()
          .toLowerCase() || null;
      manualBirthDate = client.birth_date ?? null;
    }

    const serviceBufferMinutes = Math.min(
      Math.max(Math.round(Number(service.buffer_minutes ?? 0)), 0),
      120,
    );
    const bufferMinutes =
      professional.buffer_minutes == null
        ? serviceBufferMinutes
        : Math.min(
            Math.max(Math.round(Number(professional.buffer_minutes) || 0), 0),
            120,
          );

    const { data: appointment, error: insertError } = await admin
      .from('appointments')
      .insert({
        barbershop_id: barbershopId,
        client_id: resolvedClientId,
        service_id: serviceId,
        professional_id: professionalId,
        date_hour: dateHour.toISOString(),
        status: 'completed',
        manual_name: resolvedClientName || null,
        manual_phone: resolvedClientPhone || null,
        manual_email: resolvedClientEmail,
        manual_birth_date: manualBirthDate,
        duration_minutes: durationMinutes,
        buffer_minutes: bufferMinutes,
        payment_method: paymentMethod,
        value_products: Math.round(rawValue * 100) / 100,
        description_products: descriptionProducts || null,
      })
      .select('id,status,date_hour,client_id')
      .single();

    if (insertError || !appointment) {
      console.error('[HISTORICAL_APPOINTMENT_INSERT_ERROR]', {
        code: insertError?.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { success: false, error: 'Não foi possível guardar o atendimento.' },
        { status: 500 },
      );
    }

    await recordAppointmentActivity(admin, {
      barbershopId,
      appointmentId: appointment.id,
      event: 'created',
      actorType: 'staff',
      actorId: tenant.userId,
      metadata: {
        newStatus: 'completed',
        origin: 'historical_manual_entry',
      },
    });
    await recordAppointmentActivity(admin, {
      barbershopId,
      appointmentId: appointment.id,
      event: 'completed',
      actorType: 'staff',
      actorId: tenant.userId,
      metadata: {
        previousStatus: 'not_registered',
        newStatus: 'completed',
        origin: 'historical_manual_entry',
      },
    });

    return NextResponse.json(
      { success: true, appointment },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[HISTORICAL_APPOINTMENT_CREATE_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Erro interno ao registar o atendimento.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/appointments/register-completed',
  POST__unobserved,
);
