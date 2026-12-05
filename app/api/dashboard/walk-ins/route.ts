import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { UUID_PATTERN } from '@/lib/validation';

const STAFF_ROLES = ['owner', 'admin', 'manager', 'barber', 'receptionist', 'staff'] as const;
const ACTIVE_STATUSES = ['waiting', 'called', 'in_service'] as const;
const ALLOWED_STATUSES = ['waiting', 'called', 'in_service', 'completed', 'cancelled', 'no_show'] as const;

type QueueStatus = (typeof ALLOWED_STATUSES)[number];

const TRANSITIONS: Record<QueueStatus, QueueStatus[]> = {
  waiting: ['called', 'cancelled'],
  called: ['waiting', 'in_service', 'cancelled', 'no_show'],
  in_service: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

type AuthorizedTenant = Extract<
  Awaited<ReturnType<typeof requireTenantAuthorization>>,
  { ok: true }
>;

function hasAgendaGrant(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const permissions = value as Record<string, unknown>;
  return permissions.agenda === true || permissions.appointments === true;
}

async function agendaPermissionError(tenant: AuthorizedTenant) {
  if (tenant.role === 'owner' || tenant.role === 'admin') return null;

  const { data: grant, error: grantError } = await tenant.admin
    .from('barbershop_member_permissions')
    .select('permissions')
    .eq('barbershop_id', tenant.barbershopId)
    .eq('user_id', tenant.userId)
    .maybeSingle();
  if (grantError) return jsonError('Não foi possível validar as permissões da agenda.', 503);

  let allowed = grant ? hasAgendaGrant(grant.permissions) : false;
  if (!grant) {
    const { data: legacyGrant, error: legacyError } = await tenant.admin
      .from('staff_permissions')
      .select('allowed')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('user_id', tenant.userId)
      .in('permission', ['agenda', 'appointments'])
      .eq('allowed', true)
      .limit(1)
      .maybeSingle();
    if (legacyError) return jsonError('Não foi possível validar as permissões da agenda.', 503);
    allowed = legacyGrant?.allowed === true;
  }

  return allowed ? null : jsonError('Sem permissão para gerir a fila da agenda.', 403);
}

function getServiceDuration(value: unknown): number | null {
  const service = Array.isArray(value) ? value[0] : value;
  if (!service || typeof service !== 'object') return null;
  const duration = (service as { duration?: unknown }).duration;
  return typeof duration === 'number' && Number.isFinite(duration) && duration > 0
    ? duration
    : null;
}

function estimateWaitMinutes(
  entries: Array<{
    professional_id: string | null;
    status: QueueStatus;
    started_at: string | null;
    services: unknown;
  }>,
  index: number,
  adjustment: number,
): number | null {
  const current = entries[index];
  if (!current.professional_id || current.status === 'in_service') return null;

  let total = 0;
  for (const previous of entries.slice(0, index)) {
    if (!previous.professional_id) return null;
    if (previous.professional_id !== current.professional_id) continue;

    const duration = getServiceDuration(previous.services);
    if (duration === null) return null;

    let remaining = duration;
    if (previous.status === 'in_service') {
      if (!previous.started_at) return null;
      const startedAt = Date.parse(previous.started_at);
      if (!Number.isFinite(startedAt)) return null;
      remaining = Math.max(0, duration - Math.ceil((Date.now() - startedAt) / 60_000));
    }
    total += remaining;
  }

  return Math.max(0, Math.round(total + adjustment));
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, STAFF_ROLES);
  if (!tenant.ok) {
    return jsonError(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão para consultar a fila.',
      tenant.status,
    );
  }
  const permissionError = await agendaPermissionError(tenant);
  if (permissionError) return permissionError;

  const { data, error } = await tenant.admin
    .from('walk_in_queue')
    .select('id, customer_name, customer_phone, customer_email, status, source, checked_in_at, called_at, started_at, service_id, professional_id, services(name, duration), professionals(name)')
    .eq('barbershop_id', tenant.barbershopId)
    .in('status', [...ACTIVE_STATUSES])
    .order('checked_in_at', { ascending: true })
    .limit(100);

  if (error) {
    return jsonError('Não foi possível carregar a fila de atendimento.', 503);
  }

  const { data: qrConfig, error: qrConfigError } = await tenant.admin
    .from('barbershop_checkin_qr')
    .select('wait_time_adjustment_minutes')
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  if (qrConfigError) {
    return jsonError('Não foi possível carregar a configuração da fila.', 503);
  }

  const queueEntries = data ?? [];
  const adjustment = qrConfig?.wait_time_adjustment_minutes ?? 0;
  const entries = queueEntries.map((entry, index) => ({
    ...entry,
    estimated_wait_minutes: estimateWaitMinutes(
      queueEntries as Array<{
        professional_id: string | null;
        status: QueueStatus;
        started_at: string | null;
        services: unknown;
      }>,
      index,
      adjustment,
    ),
  }));

  return NextResponse.json(
    { entries },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function PATCH__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, STAFF_ROLES);
  if (!tenant.ok) {
    return jsonError(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão para gerir a fila.',
      tenant.status,
    );
  }
  const permissionError = await agendaPermissionError(tenant);
  if (permissionError) return permissionError;

  const payload = await readJsonObject(request, {
    maxBytes: 2 * 1024,
    allowedKeys: ['id', 'status', 'professionalId'],
  });
  if (!payload.ok) return payload.response;

  const id = typeof payload.value.id === 'string' ? payload.value.id : '';
  const nextStatus = payload.value.status as QueueStatus | undefined;
  const professionalId =
    typeof payload.value.professionalId === 'string' && payload.value.professionalId
      ? payload.value.professionalId
      : null;

  if (
    !UUID_PATTERN.test(id) ||
    !nextStatus ||
    !ALLOWED_STATUSES.includes(nextStatus) ||
    (payload.value.professionalId !== undefined &&
      payload.value.professionalId !== null &&
      (typeof payload.value.professionalId !== 'string' ||
        !UUID_PATTERN.test(payload.value.professionalId)))
  ) {
    return jsonError('A atualização da fila é inválida.', 400);
  }

  if (professionalId) {
    const { data: professional, error: professionalError } = await tenant.admin
      .from('professionals')
      .select('id')
      .eq('id', professionalId)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('active', true)
      .maybeSingle();
    if (professionalError || !professional) {
      return jsonError('O profissional selecionado não está disponível nesta barbearia.', 400);
    }
  }

  const { data: current, error: currentError } = await tenant.admin
    .from('walk_in_queue')
    .select('id, status')
    .eq('id', id)
    .eq('barbershop_id', tenant.barbershopId)
    .maybeSingle();
  if (currentError || !current) return jsonError('Entrada da fila não encontrada.', 404);

  const currentStatus = current.status as QueueStatus;
  if (!TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    return jsonError('Esta alteração de estado não é permitida.', 409);
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    status: nextStatus,
    updated_at: now,
  };
  if (professionalId) updates.professional_id = professionalId;
  if (nextStatus === 'called') updates.called_at = now;
  if (nextStatus === 'in_service') updates.started_at = now;
  if (nextStatus === 'completed') updates.completed_at = now;
  if (nextStatus === 'cancelled' || nextStatus === 'no_show') updates.cancelled_at = now;

  const { data: updated, error: updateError } = await tenant.admin
    .from('walk_in_queue')
    .update(updates)
    .eq('id', id)
    .eq('barbershop_id', tenant.barbershopId)
    .eq('status', currentStatus)
    .select('id, status, updated_at')
    .maybeSingle();

  if (updateError) return jsonError('Não foi possível atualizar a fila.', 503);
  if (!updated) return jsonError('A entrada foi atualizada por outro membro da equipa. Atualiza a fila.', 409);

  return NextResponse.json(
    { success: true, entry: updated },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/dashboard/walk-ins',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/dashboard/walk-ins',
  PATCH__unobserved,
);
