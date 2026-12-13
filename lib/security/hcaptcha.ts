import { NextResponse } from 'next/server';

export async function verifyHCaptchaToken(
  token: unknown,
  request: Request,
): Promise<NextResponse | null> {
  const secret = process.env.HCAPTCHA_SECRET_KEY;
  if (!secret) {
    console.error('[HCAPTCHA_CONFIG_ERROR] Missing HCAPTCHA_SECRET_KEY.');
    return NextResponse.json(
      { error: 'A verificação de segurança está temporariamente indisponível.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (typeof token !== 'string' || token.length < 20 || token.length > 8192) {
    return NextResponse.json(
      { error: 'Conclui a verificação hCaptcha antes de continuar.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const body = new URLSearchParams({ secret, response: token });
    const forwardedFor = request.headers.get('x-forwarded-for');
    const clientIp = forwardedFor?.split(',')[0]?.trim();
    if (clientIp) body.set('remoteip', clientIp);

    const response = await fetch('https://api.hcaptcha.com/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const result = (await response.json()) as { success?: boolean };

    if (!response.ok || result.success !== true) {
      return NextResponse.json(
        { error: 'A verificação hCaptcha expirou ou não foi validada. Tenta novamente.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return null;
  } catch (error) {
    console.error('[HCAPTCHA_VERIFY_ERROR]', error instanceof Error ? error.name : 'UNKNOWN');
    return NextResponse.json(
      { error: 'Não foi possível validar o hCaptcha. Tenta novamente.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
