import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

type EnterpriseBookingSessionClaims = {
  v: 1;
  integrationId: string;
  shopId: string;
  allowlistHash: string;
  expiresAt: number;
  nonce: string;
};

function getSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('Enterprise booking session secret is unavailable.');
  return secret;
}

export function createEnterpriseBookingSessionToken(input: {
  integrationId: string;
  shopId: string;
  allowedOrigins: string[];
  ttlSeconds?: number;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const ttlSeconds = Math.max(60, Math.min(3600, input.ttlSeconds ?? 1800));
  const claims: EnterpriseBookingSessionClaims = {
    v: 1,
    integrationId: input.integrationId,
    shopId: input.shopId,
    allowlistHash: createHash('sha256')
      .update([...new Set(input.allowedOrigins)].sort().join('\n'))
      .digest('hex'),
    expiresAt: now + ttlSeconds,
    nonce: randomBytes(16).toString('base64url'),
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

/**
 * Same-origin GET requests may omit the Origin header. Prefer Origin when
 * present; otherwise accept only browser metadata or a same-origin Referer.
 */
export function getEnterpriseBookingRequestOrigin(
  request: Request,
): string | null {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  if (origin) return origin;
  if (request.headers.get('sec-fetch-site') === 'same-origin')
    return expectedOrigin;
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin ? expectedOrigin : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function verifyEnterpriseBookingSessionToken(input: {
  token: string | null | undefined;
  integrationId: string;
  shopId: string;
  allowedOrigins: unknown;
  requestOrigin: string | null;
  expectedRequestOrigin: string;
}): boolean {
  if (typeof input.token !== 'string' || input.token.length > 2048)
    return false;
  const [payload, signature, extra] = input.token.split('.');
  if (!payload || !signature || extra !== undefined) return false;
  let expected: Buffer;
  try {
    expected = Buffer.from(
      createHmac('sha256', getSecret()).update(payload).digest('base64url'),
    );
  } catch {
    return false;
  }
  const supplied = Buffer.from(signature);
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return false;
  try {
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as Partial<EnterpriseBookingSessionClaims>;
    const now = Math.floor(Date.now() / 1000);
    const allowedOrigins = Array.isArray(input.allowedOrigins)
      ? input.allowedOrigins
      : [];
    return (
      claims.v === 1 &&
      claims.integrationId === input.integrationId &&
      claims.shopId === input.shopId &&
      input.requestOrigin !== null &&
      input.requestOrigin === input.expectedRequestOrigin &&
      typeof claims.allowlistHash === 'string' &&
      claims.allowlistHash ===
        createHash('sha256')
          .update(
            allowedOrigins
              .filter((origin): origin is string => typeof origin === 'string')
              .sort()
              .join('\n'),
          )
          .digest('hex') &&
      typeof claims.expiresAt === 'number' &&
      claims.expiresAt >= now &&
      claims.expiresAt <= now + 3600 &&
      typeof claims.nonce === 'string' &&
      claims.nonce.length >= 16
    );
  } catch {
    return false;
  }
}
