import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ clientId: string }> };

async function GET__unobserved(req: Request, { params }: Params) {
  try {
    const tenant = await requireModuleContext('clients', 'clients', req);
    if (tenant.scopeType === 'locations') {
      return NextResponse.json(
        {
          error: 'Insights globais indisponíveis para acessos por localização.',
        },
        { status: 403 },
      );
    }
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await tenant.admin
      .from('users')
      .select('id')
      .eq('id', clientId)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('role', 'client')
      .maybeSingle();
    if (clientError) {
      console.error(
        '[CRM_CLIENT_INSIGHTS_CLIENT_LOOKUP_FAILED]',
        clientError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar o cliente.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (!client) {
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data, error } = await tenant.admin.rpc('get_client_crm_insights', {
      p_barbershop_id: tenant.barbershopId,
      p_client_id: clientId,
    });
    if (error || !data) {
      console.error(
        '[CRM_CLIENT_INSIGHTS_FAILED]',
        error?.code ?? 'EMPTY_RESULT',
      );
      return NextResponse.json(
        { error: 'Não foi possível calcular os padrões de visita.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { insights: data },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_CLIENT_INSIGHTS_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível carregar os padrões deste cliente.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/crm/clients/[clientId]/insights',
  GET__unobserved,
);
