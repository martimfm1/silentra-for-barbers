import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import { createAdminClient } from '@/lib/supabase/admin';
import { clearLoyaltyCookie } from '@/lib/loyalty/session';
import { loyaltyAuthFailure, resolveLoyaltyAuth } from '@/lib/loyalty/auth';
import { requireTenantAuthorization } from '@/lib/security/tenant-guard';
import { getLoyaltyTenantBySlug } from '@/lib/loyalty/public-tenant';
import { readJsonObject } from '@/lib/security/request-validation';

export const runtime = 'nodejs';

async function POST__unobserved(request: Request) {
  if (!request.headers.get('authorization')) {
    try {
      assertSameOrigin(request);
    } catch {
      return NextResponse.json(
        { error: 'A origem do pedido não pôde ser validada.' },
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
    const body = bodyResult.value;
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    if (!slug)
      return NextResponse.json(
        { error: 'Barbearia inválida.' },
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

    const identity = await resolveLoyaltyAuth(request, tenant.barbershopId);
    if (
      identity.status !== 'authenticated' &&
      identity.status !== 'legacy_authenticated'
    ) {
      const failure = loyaltyAuthFailure(identity);
      return NextResponse.json(failure.body, {
        status: failure.status,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (!identity.member || identity.member.status !== 'active') {
      return NextResponse.json(
        { error: 'Não tens uma adesão ativa nesta barbearia.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('leave_loyalty_program', {
      p_barbershop_id: tenant.barbershopId,
      p_email: identity.member.email,
    });

    if (error) {
      console.error('[LOYALTY_LEAVE_ERROR]', {
        code: error.code ?? 'UNKNOWN',
        message: error.message,
      });
      return NextResponse.json(
        { error: 'Não foi possível sair da fidelização.' },
        { status: 503 },
      );
    }

    if (data !== true)
      return NextResponse.json(
        { error: 'Não tens uma adesão ativa nesta barbearia.' },
        { status: 404 },
      );

    await clearLoyaltyCookie();
    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[LOYALTY_LEAVE_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível sair da fidelização.' },
      { status: 503 },
    );
  }
}

export const POST = withApiObservability(
  '/api/loyalty/leave',
  POST__unobserved,
);
