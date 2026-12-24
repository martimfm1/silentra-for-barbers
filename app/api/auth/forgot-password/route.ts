import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthCallbackUrl } from '@/lib/auth/email-confirmation';
import { sendBrevoEmail } from '@/lib/email/brevo';
import { verifyHCaptchaToken } from '@/lib/security/hcaptcha';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';

function isValidRecoveryEmail(email: string) {
  if (!email || email.length > 254) return false;

  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@') || at === email.length - 1) {
    return false;
  }

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !domain.includes('.') ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..')
  ) {
    return false;
  }

  for (const character of email) {
    const code = character.charCodeAt(0);
    if (
      code <= 32 ||
      code === 127 ||
      character === '<' ||
      character === '>' ||
      character === '"'
    ) {
      return false;
    }
  }

  const labels = domain.split('.');
  return labels.every(
    (label) =>
      label.length > 0 && !label.startsWith('-') && !label.endsWith('-'),
  );
}

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function genericSuccessResponse() {
  return NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['email', 'captchaToken'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const rawEmail = body.email;
    const email =
      typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';

    const [ipAllowed, emailAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'auth-recovery-ip',
        'all',
        20,
        15 * 60,
      ),
      email
        ? consumePublicRateLimit(
            request,
            'auth-recovery-email',
            email,
            3,
            60 * 60,
            false,
          )
        : Promise.resolve(true),
    ]);
    if (!ipAllowed || !emailAllowed) {
      return genericSuccessResponse();
    }

    const captchaFailure = await verifyHCaptchaToken(body.captchaToken);
    if (captchaFailure) return captchaFailure;

    // Do not reveal whether an account exists for a given email address.
    if (!isValidRecoveryEmail(email)) return genericSuccessResponse();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey || !process.env.BREVO_API_KEY) {
      console.error(
        '[AUTH_RECOVERY_CONFIG_ERROR] Missing required server configuration.',
      );
      return NextResponse.json(
        {
          error:
            'O serviÃ§o de recuperaÃ§Ã£o estÃ¡ temporariamente indisponÃ­vel.',
        },
        { status: 503 },
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email,
    });

    if (error) {
      console.warn('[AUTH_RECOVERY_LINK_REJECTED]', {
        code: error.code,
        status: error.status,
      });
      return genericSuccessResponse();
    }

    const recoveryTokenHash = data.properties.hashed_token;
    if (!recoveryTokenHash) {
      console.error('[AUTH_RECOVERY_TOKEN_MISSING]');
      return genericSuccessResponse();
    }

    // admin.generateLink creates a token-hash link, not a PKCE auth code.
    // Verify that token in our SSR callback so the recovery session is stored
    // in the same HttpOnly Supabase cookies used by the reset-password route.
    const recoveryUrl = new URL(getAuthCallbackUrl(request));
    recoveryUrl.searchParams.set('token_hash', recoveryTokenHash);
    recoveryUrl.searchParams.set('type', 'recovery');
    recoveryUrl.searchParams.set('next', '/reset-password');

    const delivery = await sendBrevoEmail({
      to: email,
      subject: 'Redefinir a tua palavra-passe',
      textContent: `Recebemos um pedido para alterar a tua palavra-passe. Abre este link para continuar: ${recoveryUrl.toString()} Se não solicitaste esta alteração, ignora este email.`,
      htmlContent: `<div style="background:#09090b;color:#f4f4f5;padding:32px;font-family:sans-serif;border-radius:12px;max-width:480px;margin:0 auto"><h2>Redefinir palavra-passe</h2><p style="color:#a1a1aa;font-size:14px">Recebemos um pedido para alterar a tua palavra-passe. Clica no botão abaixo para prosseguir:</p><a href="${escapeHtmlAttribute(recoveryUrl.toString())}" style="background:#fff;color:#09090b;padding:12px 24px;border-radius:99px;font-weight:bold;text-decoration:none;display:inline-block;margin:16px 0;font-size:13px">Redefinir palavra-passe</a><p style="color:#71717a;font-size:12px;margin-bottom:0">Se não solicitaste esta alteração, podes ignorar este email.</p></div>`,
      senderPurpose: 'transactional',
      senderName: 'Silentra',
    });

    if (!delivery.success) {
      console.error('[AUTH_RECOVERY_EMAIL_REJECTED]', {
        errorCode: delivery.errorCode,
      });
      return NextResponse.json(
        {
          error:
            'Não foi possível enviar o email de recuperação. Tenta novamente.',
        },
        { status: 502 },
      );
    }

    return genericSuccessResponse();
  } catch (error) {
    console.error(
      '[AUTH_RECOVERY_ERROR]',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Ocorreu um erro interno ao processar o pedido.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/auth/forgot-password',
  POST__unobserved,
);
