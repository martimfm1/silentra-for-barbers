import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import {
  createCustomerPortalSession,
  getCustomerAuthContext,
  getPortalSession,
  setPortalCookie,
} from '@/lib/customer-booking-portal';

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
          error:
            'Conclui a verificação de dois fatores para aceder à tua conta.',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const portal = await createCustomerPortalSession(
      auth.userId,
      auth.email,
      auth.currentLevel === 'aal2' ? 'aal2' : 'aal1',
    );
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

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session) {
    return NextResponse.json(
      { success: false, authenticated: false },
      { status: 401, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
    );
  }

  return NextResponse.json(
    { success: true, authenticated: true },
    { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/session',
  GET__unobserved,
);


