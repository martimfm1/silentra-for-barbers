import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';
import { hashLoyaltyToken, generateLoyaltyToken } from '@/lib/loyalty/session';
import { loyaltyAuthFailure, resolveLoyaltyAuth } from '@/lib/loyalty/auth';
import { sendLoyaltyRedemptionEmail } from '@/lib/email/loyalty';
import { requireTenantAuthorization } from '@/lib/security/tenant-guard';
import { getLoyaltyTenantBySlug } from '@/lib/loyalty/public-tenant';
import { encryptRedemptionSecret } from '@/lib/loyalty/redemption-secret';
import { randomInt } from 'node:crypto';

export const runtime = 'nodejs';
const REDEMPTION_TTL_MS = 60 * 60 * 1000;

function generateHumanCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let i = 0; i < 8; i += 1) {
    value += alphabet[randomInt(alphabet.length)];
  }
  return value;
}

function errorResponse(
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
) {
  return NextResponse.json(
    { error: message, ...extra },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  if (!request.headers.get('authorization')) {
    try {
      assertSameOrigin(request);
    } catch {
      return errorResponse('A origem do pedido não pôde ser validada.', 403);
    }
  }
  const requestId = crypto.randomUUID();
  let tenantId: string | null = null;
  let rewardIdForLog: string | null = null;
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['slug', 'rewardId'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const rewardId = typeof body.rewardId === 'string' ? body.rewardId : '';
    rewardIdForLog = rewardId || null;

    console.info('[LOYALTY_REDEEM] request', { requestId, slug, rewardId });
    if (!slug || !rewardId)
      return errorResponse('Recompensa inválida.', 400, { requestId });

    const tenant = await getLoyaltyTenantBySlug(slug);
    tenantId = tenant?.barbershopId ?? null;
    if (!tenant)
      return errorResponse('Fidelização indisponível.', 404, { requestId });
    await requireTenantAuthorization({
      barbershopId: tenant.barbershopId,
      allowPublicTenant: true,
    });

    const identity = await resolveLoyaltyAuth(request, tenant.barbershopId);
    if (
      identity.status !== 'authenticated' &&
      identity.status !== 'legacy_authenticated'
    ) {
      const failure = loyaltyAuthFailure(identity);
      return errorResponse(failure.body.error, failure.status, {
        requestId,
        code: failure.body.code,
      });
    }
    const memberIdentity = identity.member;
    if (!memberIdentity || memberIdentity.status !== 'active') {
      return errorResponse('Não tens uma adesão ativa nesta barbearia.', 409, {
        requestId,
      });
    }

    const admin = createAdminClient();
    const [
      { data: enabledSettings, error: settingsError },
      { data: barbershop, error: barbershopError },
    ] = await Promise.all([
      admin
        .from('loyalty_settings')
        .select('enabled')
        .eq('barbershop_id', tenant.barbershopId)
        .maybeSingle(),
      admin
        .from('barbershops')
        .select('name')
        .eq('id', tenant.barbershopId)
        .maybeSingle(),
    ]);
    if (settingsError || barbershopError)
      return errorResponse('Não foi possível validar a fidelização.', 503, {
        requestId,
      });
    if (enabledSettings?.enabled !== true)
      return errorResponse(
        'A fidelização está desativada nesta barbearia.',
        409,
        { requestId },
      );
    if (!barbershop?.name)
      return errorResponse('Não foi possível identificar a barbearia.', 503, {
        requestId,
      });

    const { error: expiryError } = await admin.rpc(
      'expire_loyalty_redemptions',
    );
    if (expiryError) {
      console.error('[LOYALTY_REDEEM_EXPIRY_ERROR]', {
        requestId,
        code: expiryError.code ?? 'UNKNOWN',
      });
      return errorResponse(
        'Não foi possível atualizar os resgates da fidelização.',
        503,
        { requestId },
      );
    }

    const { data: member, error: memberError } = await admin
      .from('loyalty_members')
      .select('id, email, name, points_balance, status')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('id', memberIdentity.id)
      .eq('status', 'active')
      .maybeSingle();
    if (memberError || !member)
      return errorResponse(
        memberError
          ? 'Não foi possível carregar a adesão.'
          : 'Não tens uma adesão ativa nesta barbearia.',
        memberError ? 503 : 409,
        { requestId },
      );

    const { data: reward, error: rewardLookupError } = await admin
      .from('loyalty_rewards')
      .select(
        'id, name, description, points_cost, reward_type, reward_value, active',
      )
      .eq('id', rewardId)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('active', true)
      .maybeSingle();
    if (rewardLookupError)
      return errorResponse('Não foi possível carregar a recompensa.', 503, {
        requestId,
      });
    if (!reward)
      return errorResponse('Esta recompensa já não está disponível.', 404, {
        requestId,
      });
    if (member.points_balance < reward.points_cost)
      return errorResponse(
        'Ainda não tens pontos suficientes para esta recompensa.',
        409,
        { requestId },
      );

    const token = generateLoyaltyToken();
    const code = generateHumanCode();
    const tokenHash = hashLoyaltyToken(token);
    const codeHash = hashLoyaltyToken(code);
    const tokenEncrypted = encryptRedemptionSecret(token);
    const codeEncrypted = encryptRedemptionSecret(code);
    const expiresAt = new Date(Date.now() + REDEMPTION_TTL_MS).toISOString();

    const { data: redemption, error } = await admin.rpc(
      'redeem_loyalty_reward',
      {
        p_member_id: member.id,
        p_reward_id: reward.id,
        p_token_hash: tokenHash,
        p_code_hash: codeHash,
        p_token_encrypted: tokenEncrypted,
        p_code_encrypted: codeEncrypted,
        p_expires_at: expiresAt,
      },
    );
    if (error) {
      console.error('[LOYALTY_REDEEM] rpc_failed', {
        requestId,
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      const map: Record<string, [string, number]> = {
        LOYALTY_INSUFFICIENT_POINTS: [
          'Ainda não tens pontos suficientes para esta recompensa.',
          409,
        ],
        LOYALTY_REWARD_NOT_FOUND: [
          'Esta recompensa já não está disponível.',
          404,
        ],
        LOYALTY_MEMBER_NOT_FOUND: ['Adesão inválida ou expirada.', 401],
        LOYALTY_ACTIVE_REDEMPTION_EXISTS: [
          'Já tens uma recompensa reservada. Utiliza-a antes de criar outro resgate.',
          409,
        ],
        LOYALTY_REDEMPTION_INVALID: [
          'Não foi possível validar os dados do resgate.',
          400,
        ],
      };
      const mapped = map[error.message];
      return mapped
        ? errorResponse(mapped[0], mapped[1], { requestId })
        : errorResponse('Não foi possível resgatar a recompensa.', 503, {
            requestId,
          });
    }

    const result = Array.isArray(redemption) ? redemption[0] : redemption;
    if (!result?.redemption_id)
      return errorResponse('Não foi possível criar o resgate.', 503, {
        requestId,
      });

    let emailSent = false;
    try {
      await sendLoyaltyRedemptionEmail({
        email: member.email,
        customerName: member.name,
        barbershopId: tenant.barbershopId,
        barbershopName: barbershop.name,
        rewardName: reward.name,
        rewardDescription: reward.description,
        pointsCost: Number(result.points_cost),
        remainingPoints: Number(result.points_balance),
        code,
        qrPayload: token,
        expiresAt,
      });
      emailSent = true;
    } catch (emailError) {
      console.error('[LOYALTY_REDEEM] email_failed', {
        requestId,
        errorName:
          emailError instanceof Error ? emailError.name : 'UnknownError',
      });
    }

    return NextResponse.json(
      {
        success: true,
        emailSent,
        redemption: {
          id: result.redemption_id,
          pointsCost: result.points_cost,
          pointsBalance: result.points_balance,
          code,
          token,
          qrPayload: token,
          expiresAt,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[LOYALTY_REDEEM] unexpected_error', {
      requestId,
      tenantId,
      rewardId: rewardIdForLog,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });
    return errorResponse('Não foi possível processar o resgate.', 503, {
      requestId,
    });
  }
}

export const POST = withApiObservability(
  '/api/loyalty/redeem',
  POST__unobserved,
);
