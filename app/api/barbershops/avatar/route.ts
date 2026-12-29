import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

async function PATCH__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, ['owner', 'admin']);
  if (!tenant.ok)
    return NextResponse.json(
      {
        error:
          tenant.status === 401
            ? 'Sessão inválida.'
            : 'Sem permissão para alterar o avatar.',
      },
      { status: tenant.status },
    );

  const bodyResult = await readJsonObject(request, {
    maxBytes: 4 * 1024,
    allowedKeys: ['avatarUrl'],
  });
  if (!bodyResult.ok) return bodyResult.response;
  const avatarUrl =
    typeof bodyResult.value.avatarUrl === 'string'
      ? bodyResult.value.avatarUrl.trim()
      : '';
  const expectedPath = `/storage/v1/object/public/avatar/${tenant.barbershopId}/avatar.webp`;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(avatarUrl);
  } catch {
    return NextResponse.json(
      { error: 'O endereço do avatar é inválido.' },
      { status: 400 },
    );
  }
  if (parsedUrl.pathname !== expectedPath)
    return NextResponse.json(
      { error: 'O endereço do avatar não pertence à tua barbearia.' },
      { status: 400 },
    );

  const { data: updatedBarbershop, error } = await tenant.admin
    .from('barbershops')
    .update({ avatar_url: avatarUrl })
    .eq('id', tenant.barbershopId)
    .select('id')
    .maybeSingle();
  if (error || !updatedBarbershop) {
    console.error('[BARBERSHOP_AVATAR_UPDATE_FAIL]', error?.code ?? 'UNKNOWN');
    return NextResponse.json(
      { error: 'Não foi possível guardar o avatar.' },
      { status: 500 },
    );
  }
  return NextResponse.json({ success: true, avatarUrl });
}

export const PATCH = withApiObservability(
  '/api/barbershops/avatar',
  PATCH__unobserved,
);
