import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  createCustomerPortalSession,
  getCustomerAuthContext,
  setPortalCookie,
} from '@/lib/customer-booking-portal';

async function POST__unobserved(request: Request) {
  try {
    const auth = await getCustomerAuthContext(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Sessão de autenticação inválida ou expirada.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (auth.nextLevel === 'aal2' && auth.currentLevel !== 'aal2') {
      return NextResponse.json(
        {
          success: false,
          code: 'MFA_REQUIRED',
          error: 'Conclui a verificação de dois fatores para aceder à tua conta.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const portal = await createCustomerPortalSession(auth.userId, auth.email);
    const isMobile = Boolean(request.headers.get('authorization'));
    if (!isMobile) await setPortalCookie(portal.token, portal.expiresAt);

    return NextResponse.json(
      {
        success: true,
        email: auth.email,
        ...(isMobile
          ? { sessionToken: portal.token, expiresAt: portal.expiresAt }
          : {}),
      },
      { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
    );
  } catch (error) {
    console.error(
      '[CUSTOMER_PORTAL_SESSION_CREATE_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível iniciar a sessão do portal.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/customer-portal/session',
  POST__unobserved,
);
