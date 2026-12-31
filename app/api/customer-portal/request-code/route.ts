import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import {
  isCustomerAuthProfile,
  normalizePortalEmail,
} from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  createAuthAccountCreationIntent,
  revokeAuthAccountCreationIntent,
  AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY,
} from '@/lib/auth/account-creation-intent';
import { isResendEmailConfigured } from '@/lib/email/resend';
import {
  CustomerPortalEmailError,
  sendCustomerPortalCodeEmail,
} from '@/lib/email/customer-booking-portal';

const REQUEST_LIMIT = 5;
const REQUEST_WINDOW_SECONDS = 10 * 60;
const IP_REQUEST_LIMIT = 10;
const EMAIL_COOLDOWN_SECONDS = 60;
const AUTH_OTP_PATTERN = /^\d{8}$/;

function throttledResponse(message: string, retryAfterSeconds: number) {
  return NextResponse.json(
    { success: false, code: 'OTP_REQUEST_THROTTLED', error: message },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store',
        'Retry-After': String(retryAfterSeconds),
      },
    },
  );
}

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

    // Check the cooldown first so repeated requests during the 60-second
    // wait do not consume the longer email/IP quotas.
    const cooldownAllowed = await consumePublicRateLimit(
      request,
      'customer-portal-request-cooldown',
      email,
      1,
      EMAIL_COOLDOWN_SECONDS,
      false,
    );
    if (!cooldownAllowed) {
      return throttledResponse(
        'Já pediste um código recentemente. Aguarda um minuto antes de voltar a tentar.',
        EMAIL_COOLDOWN_SECONDS,
      );
    }

    const emailAllowed = await consumePublicRateLimit(
      request,
      'customer-portal-request-email',
      email,
      REQUEST_LIMIT,
      REQUEST_WINDOW_SECONDS,
      false,
    );
    if (!emailAllowed) {
      return throttledResponse(
        'Atingiste o limite de pedidos. Tenta novamente dentro de 10 minutos.',
        REQUEST_WINDOW_SECONDS,
      );
    }

    const ipAllowed = await consumePublicRateLimit(
      request,
      'customer-portal-request-ip',
      'all',
      IP_REQUEST_LIMIT,
      REQUEST_WINDOW_SECONDS,
      true,
    );
    if (!ipAllowed) {
      return throttledResponse(
        'Foram feitos demasiados pedidos a partir deste dispositivo. Tenta novamente dentro de 10 minutos.',
        REQUEST_WINDOW_SECONDS,
      );
    }

    // Ensure portal identities are already confirmed before requesting an OTP.
    // Otherwise Supabase routes brand-new/unconfirmed users through the signup
    // confirmation template (a link) instead of the passwordless OTP template.
    const admin = createAdminClient();
    let customerIntentToken: string;
    try {
      customerIntentToken = await createAuthAccountCreationIntent(admin, 'client');
    } catch (intentError) {
      console.error('[CUSTOMER_PORTAL_ACCOUNT_INTENT_CREATE_FAILED]', {
        reason: intentError instanceof Error ? intentError.message : 'UNKNOWN',
      });
      return NextResponse.json(
        { success: false, error: 'Não foi possível preparar a conta. Tenta novamente mais tarde.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data: createdIdentity, error: createUserError } =
      await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          account_origin: 'customer_portal',
          [AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY]: customerIntentToken,
        },
      });
    let authUserId = createdIdentity.user?.id ?? null;

    if (createUserError) {
      try {
        await revokeAuthAccountCreationIntent(admin, customerIntentToken);
      } catch (cleanupError) {
        console.error('[CUSTOMER_PORTAL_ACCOUNT_INTENT_REVOKE_FAILED]', {
          reason: cleanupError instanceof Error ? cleanupError.message : 'UNKNOWN',
        });
      }
      const { data: users, error: usersError } =
        await admin.auth.admin.listUsers({
          page: 1,
          perPage: 1000,
        });
      const existingUser = usersError
        ? null
        : users.users.find(
            (user) => user.email?.trim().toLowerCase() === email,
          );

      if (!existingUser) {
        console.warn('[CUSTOMER_PORTAL_AUTH_IDENTITY_PREPARE_FAILED]', {
          code: createUserError.code,
        });
        return genericResponse;
      }
      authUserId = existingUser.id;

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

    // Do not issue customer OTPs to professional identities. A distinct
    // role boundary prevents /my-bookings from becoming an alternate /login.
    if (!authUserId || !(await isCustomerAuthProfile(authUserId))) {
      return genericResponse;
    }

    if (!isResendEmailConfigured()) {
      console.error('[CUSTOMER_PORTAL_CODE_EMAIL_CONFIGURATION_MISSING]');
      return NextResponse.json(
        {
          success: false,
          error:
            'Não foi possível enviar o código. Tenta novamente mais tarde.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Generate the same Auth-owned magic-link OTP used by the passing portal E2E.
    // Send it through Resend so the portal never uses the signup/recovery email flow.
    const { data: generated, error: generateError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });
    const code = generated?.properties?.email_otp;
    if (
      generateError ||
      typeof code !== 'string' ||
      !AUTH_OTP_PATTERN.test(code)
    ) {
      const properties = generated?.properties;
      console.error('[CUSTOMER_PORTAL_AUTH_OTP_GENERATION_FAILED]', {
        errorCode: generateError?.code ?? null,
        generated: Boolean(generated),
        propertyKeys: Object.keys(properties ?? {})
          .sort()
          .join(','),
        verificationType: properties?.verification_type ?? null,
        emailOtpType: typeof properties?.email_otp,
        emailOtpLength:
          typeof properties?.email_otp === 'string'
            ? properties.email_otp.length
            : 0,
      });
      return NextResponse.json(
        {
          success: false,
          error:
            'Não foi possível enviar o código. Tenta novamente mais tarde.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    try {
      const delivery = await sendCustomerPortalCodeEmail(email, code);
      console.info('[CUSTOMER_PORTAL_CODE_EMAIL_SENT]', {
        provider: 'resend',
        messageId: delivery.messageId,
        otpLength: code.length,
      });
    } catch (emailError) {
      console.error('[CUSTOMER_PORTAL_CODE_EMAIL_DELIVERY_FAILED]', {
        status:
          emailError instanceof CustomerPortalEmailError
            ? (emailError.status ?? 0)
            : 0,
      });
      return NextResponse.json(
        {
          success: false,
          error:
            'Não foi possível enviar o código. Tenta novamente mais tarde.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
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
