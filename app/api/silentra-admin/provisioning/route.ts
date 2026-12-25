import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';

const TIERS = new Set(['free', 'pro', 'enterprise']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

async function POST__unobserved(request: Request) {
  let invitedUserId: string | null = null;
  let didCreateAuthUser = false;

  try {
    assertSameOrigin(request);
    const { admin, user: actor } = await requirePlatformAdmin();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return json({ error: 'Dados do cliente inválidos.' }, 400);
    const data = body as Record<string, unknown>;

    const ownerName = text(data.ownerName, 120);
    const email = text(data.email, 254).toLowerCase();
    const phone = text(data.phone, 40);
    const barbershopName = text(data.barbershopName, 120);
    const address = text(data.address, 240);
    const city = text(data.city, 100);
    const plan = text(data.plan, 20).toLowerCase();
    const planCatalogId = text(data.planCatalogId, 36);
    const serviceName = text(data.serviceName, 100);
    const servicePrice = data.servicePrice === '' || data.servicePrice == null
      ? null
      : Number(data.servicePrice);
    const serviceDuration = data.serviceDuration === '' || data.serviceDuration == null
      ? 30
      : Number(data.serviceDuration);
    const accountMode = data.accountMode === 'existing' ? 'existing' : 'create';

    if (ownerName.length < 2 || !EMAIL_RE.test(email) || barbershopName.length < 2 || city.length < 2) {
      return json({ error: 'Preenche o nome, email, nome da barbearia e cidade.' }, 400);
    }
    if (!TIERS.has(plan)) return json({ error: 'Escolhe um plano válido.' }, 400);
    if (serviceName && (
      servicePrice === null || !Number.isFinite(servicePrice) || servicePrice < 0 || servicePrice > 10000 ||
      !Number.isInteger(serviceDuration) || serviceDuration < 1 || serviceDuration > 1440
    )) {
      return json({ error: 'O preço e a duração do primeiro serviço são inválidos.' }, 400);
    }
    if (!serviceName && servicePrice !== null) {
      return json({ error: 'Indica também o nome do serviço ou deixa os campos em branco.' }, 400);
    }

    let selectedOfferId: string | null = null;
    if (planCatalogId) {
      const { data: offer, error: offerError } = await admin
        .from('platform_plan_catalog')
        .select('id,tier')
        .eq('id', planCatalogId)
        .eq('tier', plan)
        .eq('is_active', true)
        .is('archived_at', null)
        .maybeSingle();
      if (offerError) throw offerError;
      if (!offer) return json({ error: 'A oferta selecionada não corresponde ao perfil de acesso.' }, 400);
      selectedOfferId = offer.id;
    }

    let ownerUserId: string;
    let invitationSent = false;

    const { data: existingProfile, error: profileError } = await admin
      .from('users')
      .select('id,barbershop_id,email,role')
      .ilike('email', email)
      .maybeSingle();
    if (profileError) throw profileError;

    if (existingProfile) {
      if (accountMode !== 'existing') {
        return json({
          error: 'Já existe uma conta com este email. Seleciona “Associar conta existente” para a ligar à barbearia.',
          code: 'ACCOUNT_ALREADY_EXISTS',
        }, 409);
      }
      if (existingProfile.barbershop_id) {
        return json({
          error: 'Esta conta já está associada a uma barbearia.',
          code: 'ACCOUNT_ALREADY_LINKED',
        }, 409);
      }
      const existingRole = String(existingProfile.role ?? '').toLowerCase();
      if (!['client', 'owner'].includes(existingRole)) {
        return json({
          error: 'Só podes associar uma conta de cliente que ainda não tenha uma barbearia. Contas de equipa e administração não podem ser convertidas.',
          code: 'ACCOUNT_ROLE_NOT_ELIGIBLE',
        }, 409);
      }
      ownerUserId = existingProfile.id;
    } else {
      if (accountMode === 'existing') {
        return json({
          error: 'Não foi encontrada uma conta existente com este email.',
          code: 'ACCOUNT_NOT_FOUND',
        }, 404);
      }

      const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
        data: {
          name_complete: ownerName,
          num_phone: phone || '',
        },
      });
      if (inviteError || !invite.user) {
        const message = inviteError?.message ?? 'Não foi possível criar a conta.';
        if (/already|registered|exists/i.test(message)) {
          return json({
            error: 'Este email já tem conta na autenticação. Pede ao cliente para entrar, ou associa a conta existente depois de o perfil ficar disponível.',
            code: 'ACCOUNT_ALREADY_EXISTS',
          }, 409);
        }
        console.error('[SILENTRA_ADMIN_INVITE_USER]', inviteError);
        return json({ error: 'Não foi possível enviar o convite de acesso.' }, 502);
      }
      ownerUserId = invite.user.id;
      invitedUserId = ownerUserId;
      didCreateAuthUser = true;
      invitationSent = true;
    }

    const { data: provisioned, error: provisionError } = await admin.rpc(
      'platform_admin_create_barbershop_for_owner_with_catalog',
      {
        p_owner_user_id: ownerUserId,
        p_actor_user_id: actor.id,
        p_name: barbershopName,
        p_address: address || null,
        p_city: city,
        p_phone: phone || null,
        p_plan: plan,
        p_service_name: serviceName || null,
        p_service_price: servicePrice,
        p_service_duration: serviceDuration,
        p_owner_name: ownerName,
        p_plan_catalog_id: selectedOfferId,
      },
    );

    if (provisionError || !provisioned) {
      if (didCreateAuthUser && invitedUserId) {
        const { error: deleteError } = await admin.auth.admin.deleteUser(invitedUserId);
        if (deleteError) console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', deleteError);
      }
      const code = provisionError?.message ?? 'PROVISIONING_FAILED';
      if (code === 'OWNER_ALREADY_LINKED')
        return json({ error: 'Esta conta já está associada a uma barbearia.' }, 409);
      if (code === 'OWNER_ROLE_NOT_ELIGIBLE')
        return json({ error: 'Esta conta não é elegível para ser convertida em proprietário.' }, 409);
      console.error('[SILENTRA_ADMIN_PROVISIONING_RPC]', provisionError);
      return json({
        error: didCreateAuthUser
          ? 'A configuração da barbearia falhou. A conta e o convite foram invalidados; podes tentar novamente.'
          : 'Não foi possível associar a conta à barbearia.',
      }, 500);
    }

    return json({
      ok: true,
      ownerUserId,
      barbershopId: provisioned.barbershop_id,
      slug: provisioned.slug,
      plan: provisioned.plan,
      serviceId: provisioned.service_id ?? null,
      invitationSent,
      message: invitationSent
        ? 'Barbearia criada e convite enviado ao proprietário.'
        : 'A conta existente foi associada à nova barbearia.',
    }, 201);
  } catch (error) {
    if (invitedUserId && didCreateAuthUser) {
      try {
        const { error: rollbackError } = await (await import('@/lib/supabase/admin'))
          .createAdminClient().auth.admin.deleteUser(invitedUserId);
        if (rollbackError) console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', rollbackError);
      } catch (rollbackError) {
        console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', rollbackError);
      }
    }
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PROVISIONING]', error);
    return json({ error: 'Não foi possível criar a conta e a barbearia.' }, 500);
  }
}

export const POST = withApiObservability('/api/silentra-admin/provisioning', POST__unobserved);
