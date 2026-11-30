import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { normalizePortalEmail } from '@/lib/customer-booking-portal';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

const REQUEST_LIMIT = 3;
const REQUEST_WINDOW_SECONDS = 10 * 60;
const IP_REQUEST_LIMIT = 10;
const EMAIL_COOLDOWN_SECONDS = 60;

async function POST__unobserved(request: Request) {
  const genericResponse = NextResponse.json(
    {
      success: true,
      message:
        'Se o endereço for válido, vais receber um código de confirmação por email.',
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );

  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['email'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const email = normalizePortalEmail(bodyResult.value.email);
    if (!email) return genericResponse;

    const [emailAllowed, ipAllowed, cooldownAllowed] = await Promise.all([
      consumePublicRateLimit(
        request, 'customer-portal-request-email', email,
        REQUEST_LIMIT, REQUEST_WINDOW_SECONDS, false,
      ),
      consumePublicRateLimit(
        request, 'customer-portal-request-ip', 'all',
        IP_REQUEST_LIMIT, REQUEST_WINDOW_SECONDS, true,
      ),
      consumePublicRateLimit(
        request, 'customer-portal-request-cooldown', email,
        1, EMAIL_COOLDOWN_SECONDS, false,
      ),
    ]);

    if (!emailAllowed || !ipAllowed || !cooldownAllowed) return genericResponse;

    // Ensure portal identities are already confirmed before requesting an OTP.
    // Otherwise Supabase routes brand-new/unconfirmed users through the signup
    // confirmation template (a link) instead of the passwordless OTP template.
    const admin = createAdminClient();
    const { error: createUserError } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { account_origin: 'customer_portal' },
    });

    if (createUserError) {
      const { data: users, error: usersError } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const existingUser = usersError
        ? null
        : users.users.find((user) => user.email?.trim().toLowerCase() === email);

      if (!existingUser) {
        console.warn('[CUSTOMER_PORTAL_AUTH_IDENTITY_PREPARE_FAILED]', {
          code: createUserError.code,
        });
        return genericResponse;
      }

      if (
        !existingUser.email_confirmed_at &&
        existingUser.user_metadata?.account_origin !== 'customer_portal'
      ) {
        // Never confirm an unrelated, pre-existing identity from this public flow.
        return genericResponse;
      }

      if (!existingUser.email_confirmed_at) {
        const { error: confirmError } = await admin.auth.admin.updateUserById(
          existingUser.id,
          { email_confirm: true },
        );
        if (confirmError) {
          console.warn('[CUSTOMER_PORTAL_AUTH_IDENTITY_CONFIRM_FAILED]', {
            code: confirmError.code,
          });
          return genericResponse;
        }
      }
    }

    // Supabase Auth owns OTP verification and the resulting MFA-aware session.
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        data: { account_origin: 'customer_portal' },
      },
    });

    if (error) {
      console.warn('[CUSTOMER_PORTAL_AUTH_OTP_REJECTED]', {
        code: error.code,
        status: error.status,
      });
    }

    // Keep responses indistinguishable for unknown, existing and rate-limited emails.
    return genericResponse;
  } catch (error) {
    console.error(
      '[CUSTOMER_PORTAL_REQUEST_CODE_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível processar o pedido.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability(
  '/api/customer-portal/request-code',
  POST__unobserved,
);
