import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createClient } from '@/lib/supabase/server';

async function GET__unobserved(_request: Request) {
  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData.user;

    if (userError || !user) {
      return NextResponse.json(
        { error: 'Não foi possível validar a sessão de autenticação.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const [profileResult, assuranceResult] = await Promise.all([
      supabase
        .from('users')
        .select('id, name_complete, barbershop_id, role')
        .eq('id', user.id)
        .maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);

    if (profileResult.error) {
      console.error(
        '[PASSKEY_SESSION_PROFILE_ERROR]',
        profileResult.error.message,
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar o perfil da conta.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (assuranceResult.error) {
      console.error(
        '[PASSKEY_SESSION_ASSURANCE_ERROR]',
        assuranceResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar a segurança desta sessão.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const profile = profileResult.data;
    const mfaRequired =
      assuranceResult.data.nextLevel === 'aal2' &&
      assuranceResult.data.currentLevel !== 'aal2';

    return NextResponse.json(
      {
        success: true,
        mfaRequired,
        user: profile
          ? {
              id: profile.id,
              name_complete: profile.name_complete,
              barbershopId: profile.barbershop_id ?? null,
              role: profile.role,
              email: user.email ?? null,
            }
          : {
              id: user.id,
              name_complete:
                typeof user.user_metadata?.name_complete === 'string'
                  ? user.user_metadata.name_complete
                  : null,
              barbershopId: null,
              role: null,
              email: user.email ?? null,
            },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[PASSKEY_SESSION_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Ocorreu um erro interno ao validar a sessão.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/auth/passkey/session',
  GET__unobserved,
);
