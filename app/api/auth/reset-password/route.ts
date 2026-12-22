import { withApiObservability } from '@/lib/observability/api';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from '@/lib/security/password-policy';
import { revokeCustomerPortalSessionsForAuthUser } from '@/lib/customer-booking-portal';

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['password'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const password = bodyResult.value.password;

    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 128 ||
      !isStrongPassword(password)
    ) {
      return NextResponse.json(
        { error: PASSWORD_POLICY_MESSAGE },
        { status: 400 },
      );
    }

    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options),
              );
            } catch {
              // Cookies are persisted by the active Route Handler response.
            }
          },
        },
      },
    );

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: 'A sessão de recuperação é inválida ou expirou.' },
        { status: 401 },
      );
    }

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      console.warn('[AUTH_PASSWORD_UPDATE_REJECTED]', {
        code: error.code,
        status: error.status,
      });
      return NextResponse.json(
        {
          error:
            'Não foi possível atualizar a palavra-passe. Solicita um novo link e tenta novamente.',
        },
        { status: 400 },
      );
    }

    try {
      await revokeCustomerPortalSessionsForAuthUser(user.id);
    } catch (revokeError) {
      console.error(
        '[CUSTOMER_PORTAL_SESSION_REVOKE_AFTER_RECOVERY_ERROR]',
        revokeError instanceof Error ? revokeError.name : 'unknown',
      );
      return NextResponse.json(
        {
          error:
            'A palavra-passe foi atualizada, mas não foi possível terminar as outras sessões. Contacta o suporte.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[AUTH_PASSWORD_UPDATE_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Ocorreu um erro interno ao redefinir a palavra-passe.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/auth/reset-password',
  POST__unobserved,
);
