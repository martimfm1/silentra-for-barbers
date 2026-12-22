import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';
import { getCustomerAuthContext } from '@/lib/customer-booking-portal';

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
    const auth = await getCustomerAuthContext(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          error: 'Sessão de autenticação inválida ou expirada.',
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (auth.nextLevel === 'aal2' && auth.currentLevel !== 'aal2') {
      return NextResponse.json(
        {
          success: false,
          code: 'MFA_REQUIRED',
          error: 'Confirma o segundo fator antes de continuar.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from('booking_portal_sessions')
      .delete()
      .eq('auth_user_id', auth.userId);
    if (error) throw error;

    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[CUSTOMER_PORTAL_SESSION_REVOKE_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      {
        success: false,
        error: 'Não foi possível terminar as outras sessões do portal.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/customer-portal/security/revoke-sessions',
  POST__unobserved,
);
