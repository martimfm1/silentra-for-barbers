import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import {
  isProfessionalAccountRole,
  isProfessionalInviteRedirect,
} from '@/lib/auth/account-type';
import { sanitizeInviteRedirect } from '@/lib/auth/email-confirmation';

const LOGIN_RATE_WINDOW_SECONDS = 15 * 60;
const LOGIN_EMAIL_LIMIT = 5;
const LOGIN_IP_LIMIT = 30;

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['email', 'password', 'captchaToken', 'redirect'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const email =
      'email' in body && typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';
    const password =
      'password' in body && typeof body.password === 'string'
        ? body.password
        : '';

    if (!email || !password || email.length > 254 || password.length > 128) {
      return NextResponse.json(
        { error: 'Email e palavra-passe são obrigatórios.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const [emailAllowed, ipAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'barber-login-email',
        email,
        LOGIN_EMAIL_LIMIT,
        LOGIN_RATE_WINDOW_SECONDS,
        false,
      ),
      consumePublicRateLimit(
        request,
        'barber-login-ip',
        'all',
        LOGIN_IP_LIMIT,
        LOGIN_RATE_WINDOW_SECONDS,
        true,
      ),
    ]);

    if (!emailAllowed || !ipAllowed) {
      return NextResponse.json(
        { code: 'LOGIN_RATE_LIMITED' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(LOGIN_RATE_WINDOW_SECONDS),
          },
        },
      );
    }

    const supabase = await createClient();
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email,
        password,
        options: {
          captchaToken:
            typeof body.captchaToken === 'string'
              ? body.captchaToken
              : undefined,
        },
      });

    if (authError || !authData.user || !authData.session) {
      // Keep unknown accounts and incorrect passwords indistinguishable.
      if (authError?.code === 'email_not_confirmed') {
        return NextResponse.json(
          { code: 'EMAIL_NOT_CONFIRMED' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      return NextResponse.json(
        { code: 'INVALID_CREDENTIALS' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, name_complete, barbershop_id, role')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError) {
      console.error('[LOGIN_PROFILE_ERROR]', profileError.message);
      return NextResponse.json(
        { error: 'Não foi possível carregar o perfil da conta.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const isProfessionalAccount = Boolean(
      profile && isProfessionalAccountRole(profile.role),
    );
    const safeProfessionalRedirect = sanitizeInviteRedirect(body.redirect);
    const isInvitedCustomer =
      profile?.role === 'client' &&
      isProfessionalInviteRedirect(safeProfessionalRedirect);

    if (!isProfessionalAccount && !isInvitedCustomer) {
      const { error: signOutError } = await supabase.auth.signOut({
        scope: 'local',
      });
      if (signOutError) {
        console.error('[LOGIN_REJECTED_ACCOUNT_SIGNOUT_FAILED]', {
          code: signOutError.code ?? 'UNKNOWN',
        });
      }
      return NextResponse.json(
        { code: 'PROFESSIONAL_ACCOUNT_REQUIRED' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data: assurance, error: assuranceError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) {
      console.error(
        '[LOGIN_MFA_ASSURANCE_ERROR]',
        assuranceError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          error:
            'Não foi possível validar a segurança desta sessão. Tenta novamente.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const mfaRequired =
      assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2';

    return NextResponse.json(
      {
        success: true,
        mfaRequired,
        // The browser login handler synchronizes its Supabase client from this
        // response before navigating. Tokens are only returned after successful
        // authentication and this response is explicitly non-cacheable.
        session: {
          access_token: authData.session.access_token,
          refresh_token: authData.session.refresh_token,
        },
        user: profile
          ? {
              ...profile,
              barbershopId: profile.barbershop_id ?? null,
              email: authData.user.email ?? null,
            }
          : {
              id: authData.user.id,
              name_complete:
                typeof authData.user.user_metadata?.name_complete === 'string'
                  ? authData.user.user_metadata.name_complete
                  : null,
              barbershop_id: null,
              barbershopId: null,
              role: null,
              email: authData.user.email ?? null,
            },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[LOGIN_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Ocorreu um erro interno no início de sessão.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability('/api/auth/login', POST__unobserved);
