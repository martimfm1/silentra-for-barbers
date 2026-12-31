import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server';
import {
  isCustomerAuthProfile,
  normalizePortalEmail,
} from '@/lib/customer-booking-portal';

const VERIFY_EMAIL_LIMIT = 5;
const VERIFY_IP_LIMIT = 30;
const VERIFY_WINDOW_SECONDS = 10 * 60;

function invalidCode(status = 401) {
  return NextResponse.json(
    { success: false, error: 'Código inválido ou expirado.' },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['email', 'code', 'clientPlatform'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const email = normalizePortalEmail(bodyResult.value.email);
    const code =
      typeof bodyResult.value.code === 'string'
        ? bodyResult.value.code.trim()
        : '';
    const clientPlatform = bodyResult.value.clientPlatform ?? 'web';

    if (clientPlatform !== 'web' && clientPlatform !== 'mobile') {
      return NextResponse.json(
        { success: false, error: 'Plataforma de cliente inválida.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (!email || !/^\d{8}$/.test(code)) return invalidCode();

    const [emailAllowed, ipAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'customer-portal-verify-email',
        email,
        VERIFY_EMAIL_LIMIT,
        VERIFY_WINDOW_SECONDS,
        false,
      ),
      consumePublicRateLimit(
        request,
        'customer-portal-verify-ip',
        'all',
        VERIFY_IP_LIMIT,
        VERIFY_WINDOW_SECONDS,
        true,
      ),
    ]);

    if (!emailAllowed || !ipAllowed) {
      return NextResponse.json(
        { success: false, error: 'Código inválido ou expirado.' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(VERIFY_WINDOW_SECONDS),
          },
        },
      );
    }

    if (clientPlatform === 'mobile') {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anonKey) {
        return NextResponse.json(
          {
            success: false,
            error: 'Autenticação temporariamente indisponível.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      const supabase = createSupabaseClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'magiclink',
      });
      if (error || !data.session || !data.user) return invalidCode();
      if (!(await isCustomerAuthProfile(data.user.id))) {
        await supabase.auth.signOut({ scope: 'local' });
        return invalidCode();
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (sessionError) return invalidCode();

      const { data: assurance, error: assuranceError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) {
        console.error(
          '[CUSTOMER_PORTAL_MFA_ASSURANCE_ERROR]',
          assuranceError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          {
            success: false,
            error: 'Não foi possível validar a segurança da sessão.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      return NextResponse.json(
        {
          success: true,
          email: data.user.email ?? email,
          mfaRequired:
            assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2',
          session: {
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
          },
        },
        { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'magiclink',
    });
    if (error || !data.user) return invalidCode();
    if (!(await isCustomerAuthProfile(data.user.id))) {
      await supabase.auth.signOut({ scope: 'local' });
      return invalidCode();
    }

    const { data: assurance, error: assuranceError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) {
      console.error(
        '[CUSTOMER_PORTAL_MFA_ASSURANCE_ERROR]',
        assuranceError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          success: false,
          error: 'Não foi possível validar a segurança da sessão.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      {
        success: true,
        email: data.user.email ?? email,
        mfaRequired:
          assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2',
      },
      { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
    );
  } catch (error) {
    console.error(
      '[CUSTOMER_PORTAL_VERIFY_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível verificar o código.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/customer-portal/verify-code',
  POST__unobserved,
);
