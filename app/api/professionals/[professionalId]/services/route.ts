import { NextResponse } from 'next/server';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';

const ROLES = ['owner', 'admin'] as const;

async function authorize(request: Request, professionalId: string) {
  if (!UUID_PATTERN.test(professionalId)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      ),
    };
  }
  const tenant = await requireTenantAuthorization(request, ROLES);
  if (!tenant.ok) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Sem permissão para gerir serviços da equipa.' },
        { status: tenant.status },
      ),
    };
  }
  const { data: professional, error } = await tenant.admin
    .from('professionals')
    .select('id,accepts_multiple_services')
    .eq('id', professionalId)
    .eq('barbershop_id', tenant.barbershopId)
    .eq('active', true)
    .maybeSingle();
  if (error) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Não foi possível validar o profissional.' },
        { status: 503 },
      ),
    };
  }
  if (!professional) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: 'Profissional não encontrado.' },
        { status: 404 },
      ),
    };
  }
  return {
    ok: true as const,
    admin: tenant.admin,
    barbershopId: tenant.barbershopId,
    professional,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ professionalId: string }> },
) {
  const { professionalId } = await context.params;
  const access = await authorize(request, professionalId);
  if (!access.ok) return access.response;

  const [
    { data: assignments, error: assignmentError },
    { data: services, error: serviceError },
  ] = await Promise.all([
    access.admin
      .from('professional_service_assignments')
      .select('service_id')
      .eq('barbershop_id', access.barbershopId)
      .eq('professional_id', professionalId),
    access.admin
      .from('services')
      .select('id,name,duration,is_active')
      .eq('barbershop_id', access.barbershopId)
      .order('name'),
  ]);
  if (assignmentError || serviceError) {
    return NextResponse.json(
      { error: 'Não foi possível carregar as atribuições de serviços.' },
      { status: 503 },
    );
  }
  const serviceIds = (assignments ?? []).map((item) => item.service_id);
  return NextResponse.json(
    {
      acceptsMultipleServices:
        access.professional.accepts_multiple_services !== false,
      restricted: serviceIds.length > 0,
      serviceIds,
      services: services ?? [],
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ professionalId: string }> },
) {
  const { professionalId } = await context.params;
  const access = await authorize(request, professionalId);
  if (!access.ok) return access.response;

  const body = await readJsonObject(request, {
    maxBytes: 16_384,
    allowedKeys: ['serviceIds', 'acceptsMultipleServices'],
  });
  if (!body.ok) return body.response;
  const rawIds = body.value.serviceIds;
  const acceptsMultipleServices = body.value.acceptsMultipleServices;
  if (typeof acceptsMultipleServices !== 'boolean') {
    return NextResponse.json(
      { error: 'Indica se o profissional aceita vários serviços.' },
      { status: 400 },
    );
  }
  if (
    !Array.isArray(rawIds) ||
    rawIds.length > 500 ||
    rawIds.some((id) => typeof id !== 'string' || !UUID_PATTERN.test(id))
  ) {
    return NextResponse.json(
      { error: 'Seleciona uma lista válida de serviços.' },
      { status: 400 },
    );
  }
  const serviceIds = rawIds as string[];
  if (new Set(serviceIds).size !== serviceIds.length) {
    return NextResponse.json(
      { error: 'Existem serviços repetidos na seleção.' },
      { status: 400 },
    );
  }

  const { data, error } = await access.admin.rpc(
    'replace_professional_service_assignments',
    {
      p_barbershop_id: access.barbershopId,
      p_professional_id: professionalId,
      p_service_ids: serviceIds,
    },
  );
  if (error) {
    const status = error.code === '23514' || error.code === '22023' ? 409 : 503;
    return NextResponse.json(
      {
        error:
          status === 409
            ? 'A seleção já não é válida. Atualiza os serviços e tenta novamente.'
            : 'Não foi possível guardar as atribuições.',
      },
      { status },
    );
  }
  const { error: preferenceError } = await access.admin
    .from('professionals')
    .update({ accepts_multiple_services: acceptsMultipleServices })
    .eq('id', professionalId)
    .eq('barbershop_id', access.barbershopId);
  if (preferenceError)
    return NextResponse.json(
      {
        error:
          'Os serviços foram guardados, mas não foi possível guardar a preferência de vários serviços.',
      },
      { status: 503 },
    );
  return NextResponse.json({ success: true, acceptsMultipleServices, ...data });
}
