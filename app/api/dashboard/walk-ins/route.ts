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
  waiting: ['called', 'cancelled', 'no_show'],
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

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, STAFF_ROLES);
  if (!tenant.ok) {
    return jsonError(
      tenant.status === 401 ? 'Não autenticado.' : 'Sem permissão para consultar a fila.',
      tenant.status,
    );
  }

  const { data, error } = await tenant.admin
    .from('walk_in_queue')
    .select('id, customer_name, customer_phone, customer_email, status, source, checked_in_at, called_at, started_at, service_id, professional_id, services(name), professionals(name)')
    .eq('barbershop_id', tenant.barbershopId)
    .in('status', [...ACTIVE_STATUSES])
    .order('checked_in_at', { ascending: true })
    .limit(100);

  if (error) {
    return jsonError('Não foi possível carregar a fila de atendimento.', 503);
  }

  return NextResponse.json(
    { entries: data ?? [] },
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

export const GET = withApiObservability(GET__unobserved);
export const PATCH = withApiObservability(PATCH__unobserved);
