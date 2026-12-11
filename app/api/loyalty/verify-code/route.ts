import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getLoyaltySession,
  generateLoyaltyToken,
  hashLoyaltyToken,
  hashLoyaltyValue,
  loyaltySessionExpiry,
  normalizeLoyaltyEmail,
  setLoyaltyCookie,
} from '@/lib/loyalty/session';
import { requireTenantAuthorization } from '@/lib/security/tenant-guard';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { getLoyaltyTenantBySlug } from '@/lib/loyalty/public-tenant';

export const runtime = 'nodejs';
const VERIFY_RATE_LIMIT = 12;
const VERIFY_RATE_WINDOW_SECONDS = 15 * 60;

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['slug', 'email', 'code', 'name'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const email = normalizeLoyaltyEmail(body.email);
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name =
      typeof body.name === 'string' ? body.name.trim().slice(0, 120) : null;
    if (!slug || !email || !/^\d{6}$/.test(code))
      return NextResponse.json(
        { error: 'Email ou código inválido.' },
        { status: 400 },
      );

    const tenant = await getLoyaltyTenantBySlug(slug);
    if (!tenant)
      return NextResponse.json(
        { error: 'A fidelização não está disponível.' },
        { status: 404 },
      );

    await requireTenantAuthorization({
      barbershopId: tenant.barbershopId,
      allowPublicTenant: true,
    });

    const allowed = await consumePublicRateLimit(
      request,
      'loyalty-otp-verify',
      `${tenant.barbershopId}:${email}`,
      VERIFY_RATE_LIMIT,
      VERIFY_RATE_WINDOW_SECONDS,
    );
    if (!allowed)
      return NextResponse.json(
        { error: 'Demasiadas tentativas. Pede um novo código mais tarde.' },
        { status: 429 },
      );

    const admin = createAdminClient();
    const { data: verification, error: verificationError } = await admin
      .from('loyalty_verifications')
      .select('id')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('email', email)
      .is('consumed_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('requested_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (verificationError) {
      console.error('[LOYALTY_VERIFY_LOOKUP_ERROR]', {
        code: verificationError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível consultar o código. Tenta novamente.' },
        { status: 503 },
      );
    }
    if (!verification)
      return NextResponse.json(
        { error: 'Código inválido ou expirado.' },
        { status: 401 },
      );

    const verificationResult = await admin.rpc('consume_loyalty_verification', {
      p_verification_id: verification.id,
      p_code_hash: hashLoyaltyValue(code),
    });
    if (verificationResult.error)
      return NextResponse.json(
        { error: 'Não foi possível validar o código.' },
        { status: 503 },
      );
    if (verificationResult.data === 'LOYALTY_VERIFICATION_LOCKED')
      return NextResponse.json(
        { error: 'Demasiadas tentativas. Pede um novo código.' },
        { status: 429 },
      );
    if (verificationResult.data !== 'LOYALTY_VERIFICATION_OK')
      return NextResponse.json(
        { error: 'Código inválido ou expirado.' },
        { status: 401 },
      );

    // The legacy email OTP remains available only for addresses that have
    // never been migrated to Supabase Auth. Check after proving mailbox
    // ownership so this endpoint cannot be used to enumerate Auth accounts.
    const { data: legacyIdentityAvailable, error: legacyIdentityError } =
      await admin.rpc('is_legacy_loyalty_identity_available', {
        p_email: email,
      });
    if (legacyIdentityError) {
      console.error('[LOYALTY_VERIFY_LEGACY_IDENTITY_CHECK]', {
        code: legacyIdentityError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível validar a conta. Tenta novamente.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (legacyIdentityAvailable !== true) {
      return NextResponse.json(
        {
          success: false,
          code: 'CUSTOMER_AUTH_REQUIRED',
          error:
            'Esta conta já está ligada ao acesso seguro. Entra através do Portal de cliente para continuar.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { error: joinError } = await admin.rpc('join_loyalty_program', {
      p_barbershop_id: tenant.barbershopId,
      p_email: email,
      p_name: name,
    });
    if (joinError) {
      const codeMap: Record<string, { message: string; status: number }> = {
        LOYALTY_ALREADY_ENROLLED: {
          message:
            'Já tens uma adesão ativa noutra barbearia. Só podes participar num programa de cada vez.',
          status: 409,
        },
        LOYALTY_PROGRAM_UNAVAILABLE: {
          message:
            'O programa de fidelização está temporariamente indisponível.',
          status: 409,
        },
      };
      const mapped = codeMap[joinError.message];
      return mapped
        ? NextResponse.json(
            { error: mapped.message },
            { status: mapped.status },
          )
        : NextResponse.json(
            { error: 'Não foi possível concluir a adesão ao programa.' },
            { status: 503 },
          );
    }

    const { error: previousSessionsError } = await admin
      .from('loyalty_sessions')
      .delete()
      .eq('email', email);
    if (previousSessionsError) {
      console.error('[LOYALTY_VERIFY_SESSION_CLEANUP]', {
        code: previousSessionsError.code ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível atualizar a sessão da fidelização.' },
        { status: 503 },
      );
    }

    const token = generateLoyaltyToken();
    const expiresAt = loyaltySessionExpiry();
    const { error: sessionError } = await admin
      .from('loyalty_sessions')
      .insert({
        barbershop_id: tenant.barbershopId,
        email,
        token_hash: hashLoyaltyToken(token),
        expires_at: expiresAt,
      });
    if (sessionError)
      return NextResponse.json(
        { error: 'Não foi possível iniciar a sessão.' },
        { status: 503 },
      );

    await setLoyaltyCookie(token, expiresAt);
    const session = await getLoyaltySession(tenant.barbershopId);
    return NextResponse.json(
      { success: true, email: session?.email ?? email },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível verificar o código.' },
      { status: 503 },
    );
  }
}

export const POST = withApiObservability(
  '/api/loyalty/verify-code',
  POST__unobserved,
);
