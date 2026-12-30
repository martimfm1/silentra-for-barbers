import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@supabase/supabase-js';
import {
  getAuthCallbackUrl,
  sanitizeInviteRedirect,
} from '@/lib/auth/email-confirmation';
import { normalizeText } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import {
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} from '@/lib/security/password-policy';

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'email',
        'name_complete',
        'num_phone',
        'password',
        'redirect',
        'captchaToken',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const email = normalizeText(body.email, 254)?.toLowerCase();
    const name = normalizeText(body.name_complete, 120);
    const phone = normalizeText(body.num_phone, 30);
    const password = body.password;

    if (
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 128 ||
      !name ||
      !phone
    ) {
      return NextResponse.json(
        {
          error:
            'Usa um email válido, uma palavra-passe forte e preenche os restantes campos.',
        },
        { status: 400 },
      );
    }

    const [emailAllowed, ipAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'barber-register-email',
        email,
        5,
        15 * 60,
        false,
      ),
      consumePublicRateLimit(
        request,
        'barber-register-ip',
        'all',
        20,
        15 * 60,
      ),
    ]);
    if (!emailAllowed || !ipAllowed) {
      return NextResponse.json(
        { error: 'Demasiadas tentativas de registo. Tenta novamente mais tarde.' },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(15 * 60),
          },
        },
      );
    }

    // hCaptcha tokens are single-use. Supabase Auth validates this token
    // itself through options.captchaToken below; do not pre-verify it here.
    
    // Enforce the same password policy before forwarding credentials to Auth.
    if (!isStrongPassword(password)) {
      return NextResponse.json(
        { error: PASSWORD_POLICY_MESSAGE },
        { status: 400 },
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error(
        '[REGISTER_CONFIG_ERROR] Missing Supabase public credentials.',
      );
      return NextResponse.json(
        {
          error:
            'O registo está temporariamente indisponível. Tenta novamente mais tarde.',
        },
        { status: 500 },
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const emailRedirectTo = getAuthCallbackUrl(
      request,
      sanitizeInviteRedirect(body.redirect),
    );

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        captchaToken:
          typeof body.captchaToken === 'string' ? body.captchaToken : undefined,
        data: {
          name_complete: name,
          full_name: name,
          num_phone: phone,
          phone,
        },
      },
    });

    if (error) {
      // Do not reveal whether an account already exists. Supabase Auth must
      // remain the authority for account state and enumeration protection.
      console.warn('[REGISTER_REJECTED]', {
        code: error.code,
        status: error.status,
      });

      return NextResponse.json(
        {
          error:
            'Não foi possível criar a conta. Confirma os dados e tenta novamente.',
        },
        { status: 400 },
      );
    }

    if (!data.user) {
      console.error(
        '[REGISTER_ERROR] Supabase did not return a user after signUp.',
      );
      return NextResponse.json(
        { error: 'Não foi possível criar a conta. Tenta novamente.' },
        { status: 500 },
      );
    }

    // Supabase's Auth trigger deliberately creates every new profile as a
    // customer to prevent role escalation through editable Auth metadata.
    // This endpoint is the trusted professional-registration boundary: promote
    // only a provably new identity, and never convert an existing customer.
    const isNewAuthIdentity =
      Boolean(data.session) || (data.user.identities?.length ?? 0) > 0;

    if (isNewAuthIdentity) {
      const admin = createAdminClient();
      const { data: professionalProfile, error: promotionError } = await admin
        .from('users')
        .update({ role: 'owner' })
        .eq('id', data.user.id)
        .eq('role', 'client')
        .is('barbershop_id', null)
        .select('id')
        .maybeSingle();

      if (promotionError || !professionalProfile) {
        const { error: rollbackError } = await admin.auth.admin.deleteUser(
          data.user.id,
        );
        if (rollbackError) {
          console.error('[REGISTER_PROFESSIONAL_ROLLBACK_FAILED]', {
            code: rollbackError.code ?? 'UNKNOWN',
          });
        }
        console.error('[REGISTER_PROFESSIONAL_PROFILE_PROMOTION_FAILED]', {
          code: promotionError?.code ?? 'PROFILE_NOT_FOUND',
        });
        return NextResponse.json(
          {
            error:
              'Não foi possível preparar a conta profissional. Tenta novamente mais tarde.',
          },
          { status: 500, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    // Persist attribution only when the visitor previously granted marketing consent.
    // Attribution is best-effort: a tracking failure must never block account creation.
    try {
      const cookieStore = await cookies();
      const rawAttribution = cookieStore.get('sil_growth_attribution')?.value;
      if (rawAttribution) {
        const attribution = JSON.parse(decodeURIComponent(rawAttribution)) as {
          version?: number;
          anonymous_id?: string;
          first_touch?: Record<string, unknown>;
          last_touch?: Record<string, unknown>;
        };
        const firstTouch = attribution.first_touch;
        const lastTouch = attribution.last_touch;
        const validTouch = (
          touch: Record<string, unknown> | undefined,
        ): touch is Record<string, unknown> =>
          !!touch && typeof touch === 'object' && !Array.isArray(touch);
        if (
          attribution.version === 1 &&
          typeof attribution.anonymous_id === 'string' &&
          /^[0-9a-f-]{36}$/i.test(attribution.anonymous_id) &&
          validTouch(firstTouch) &&
          validTouch(lastTouch)
        ) {
          const admin = createAdminClient();
          const firstCaptured =
            typeof firstTouch.captured_at === 'string'
              ? firstTouch.captured_at
              : null;
          const lastCaptured =
            typeof lastTouch.captured_at === 'string'
              ? lastTouch.captured_at
              : null;
          const { error: attributionError } = await admin
            .from('growth_attributions')
            .upsert(
              {
                user_id: data.user.id,
                anonymous_id: attribution.anonymous_id,
                first_touch: firstTouch,
                last_touch: lastTouch,
                first_landed_at: firstCaptured,
                last_touched_at: lastCaptured,
                converted_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id' },
            );
          if (attributionError) throw attributionError;
        }
      }
    } catch (attributionError) {
      console.error(
        '[GROWTH_ATTRIBUTION_REGISTER_FAILED]',
        attributionError instanceof Error
          ? attributionError.message
          : 'UNKNOWN',
      );
    }

    return NextResponse.json(
      {
        success: true,
        requiresEmailConfirmation: !data.session,
        // Keep the response neutral because Supabase intentionally obfuscates
        // whether an email is already registered when enumeration protection
        // is enabled.
        message: 'REGISTRATION_NEXT_STEPS',
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[REGISTER_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Ocorreu um erro interno no servidor.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/auth/register',
  POST__unobserved,
);
