import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { normalizePortalEmail } from '@/lib/customer-booking-portal';
import { createClient } from '@/lib/supabase/server';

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

    // Supabase Auth now owns the OTP and session. This replaces the legacy
    // app-managed code table, which could not participate in MFA/AAL checks.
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
