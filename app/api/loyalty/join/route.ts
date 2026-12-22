import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import { readJsonObject } from '@/lib/security/request-validation';
import { requireTenantAuthorization } from '@/lib/security/tenant-guard';
import { getLoyaltyTenantBySlug } from '@/lib/loyalty/public-tenant';
import { loyaltyAuthFailure, resolveLoyaltyAuth } from '@/lib/loyalty/auth';

export const runtime = 'nodejs';

async function POST__unobserved(request: Request) {
  if (!request.headers.get('authorization')) {
    try {
      assertSameOrigin(request);
    } catch {
      return NextResponse.json(
        { success: false, error: 'A origem do pedido não pôde ser validada.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 2 * 1024,
      allowedKeys: ['slug'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const slug =
      typeof bodyResult.value.slug === 'string'
        ? bodyResult.value.slug.trim().toLowerCase()
        : '';
    if (!slug) {
      return NextResponse.json(
        { success: false, error: 'Barbearia inválida.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const tenant = await getLoyaltyTenantBySlug(slug);
    if (!tenant) {
      return NextResponse.json(
        { success: false, error: 'A fidelização não está disponível.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    await requireTenantAuthorization({
      barbershopId: tenant.barbershopId,
      allowPublicTenant: true,
    });

    const identity = await resolveLoyaltyAuth(request, tenant.barbershopId);
    if (identity.status === 'legacy_authenticated') {
      // Legacy OTP verification already enrolls the member. Keep old clients
      // read-only with respect to enrollment; they cannot claim another tenant.
      return NextResponse.json(
        {
          success: true,
          alreadyEnrolled: identity.member.status === 'active',
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (identity.status !== 'authenticated') {
      const failure = loyaltyAuthFailure(identity);
      return NextResponse.json(failure.body, {
        status: failure.status,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (identity.member?.status === 'active') {
      return NextResponse.json(
        { success: true, alreadyEnrolled: true },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data: otherActiveMemberships, error: activeLookupError } =
      await identity.admin
        .from('loyalty_members')
        .select('id, barbershop_id')
        .eq('auth_user_id', identity.auth.userId)
        .eq('status', 'active');
    if (activeLookupError) throw activeLookupError;
    if (
      otherActiveMemberships?.some(
        (item: { barbershop_id: string }) =>
          item.barbershop_id !== tenant.barbershopId,
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Já tens uma adesão ativa a outro programa de fidelização. Só podes participar num programa de cada vez.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Re-activate the existing member row when possible, preserving its ID,
    // points and transaction history after a verified email change.
    const enrollmentEmail = identity.member?.email ?? identity.auth.email;
    const { data: joined, error: joinError } = await identity.admin.rpc(
      'join_loyalty_program_for_auth_user',
      {
        p_auth_user_id: identity.auth.userId,
        p_barbershop_id: tenant.barbershopId,
        p_email: enrollmentEmail,
        p_name: identity.member?.name ?? null,
      },
    );
    if (joinError) {
      const mapped: Record<string, { message: string; status: number }> = {
        LOYALTY_ALREADY_ENROLLED: {
          message: 'Já tens uma adesão ativa noutro programa de fidelização.',
          status: 409,
        },
        LOYALTY_PROGRAM_UNAVAILABLE: {
          message:
            'O programa de fidelização está temporariamente indisponível.',
          status: 409,
        },
        LOYALTY_IDENTITY_CONFLICT: {
          message:
            'Não foi possível associar este histórico à tua conta com segurança. Contacta a barbearia.',
          status: 409,
        },
        LOYALTY_EMAIL_NOT_VERIFIED: {
          message: 'Confirma o teu email antes de aderir à fidelização.',
          status: 403,
        },
      };
      const failure = mapped[joinError.message];
      return NextResponse.json(
        {
          success: false,
          error: failure?.message ?? 'Não foi possível concluir a adesão.',
        },
        {
          status: failure?.status ?? 503,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }

    const joinedMember = Array.isArray(joined) ? joined[0] : joined;
    if (
      !joinedMember?.id ||
      joinedMember.auth_user_id !== identity.auth.userId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível confirmar a identidade da adesão.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { success: true, alreadyEnrolled: false },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[LOYALTY_JOIN_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível aderir à fidelização.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability('/api/loyalty/join', POST__unobserved);
