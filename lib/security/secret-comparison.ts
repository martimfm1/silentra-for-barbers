import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Compare application secrets without leaking the matching prefix through
 * early-exit string comparison. Missing configuration always fails closed.
 */
export function constantTimeSecretMatch(
  supplied: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!supplied || !expected) return false;

  const suppliedBytes = Buffer.from(supplied, 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');

  return (
    suppliedBytes.length === expectedBytes.length &&
    timingSafeEqual(suppliedBytes, expectedBytes)
  );
}

/**
 * Accept the documented cron authentication headers while comparing each
 * candidate in constant time. Never trust a secret supplied in query params.
 */
export function hasValidCronSecret(
  request: Request,
  expected: string | null | undefined,
): boolean {
  const secret = expected?.trim();
  if (!secret) return false;

  const authorization = request.headers.get('authorization');
  const bearer = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null;
  const headerSecret = request.headers.get('x-cron-secret');

  const bearerMatches = constantTimeSecretMatch(bearer, secret);
  const headerMatches = constantTimeSecretMatch(headerSecret, secret);

  return bearerMatches || headerMatches;
}

const SIGNED_CRON_MAX_SKEW_SECONDS = 300;

/**
 * Accept a scheduler call signed with the shared secret, so the secret itself
 * never travels or rests in the database's HTTP queue. The signature covers the
 * timestamp and the job name, so it cannot be reused for another job or later.
 */
export function hasValidSignedCronRequest(
  request: Request,
  expected: string | null | undefined,
  job: string,
): boolean {
  const secret = expected?.trim();
  if (!secret) return false;

  const timestamp = request.headers.get('x-cron-timestamp') ?? '';
  const signature = request.headers.get('x-cron-signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature))
    return false;
  if (
    Math.abs(Date.now() / 1000 - Number(timestamp)) >
    SIGNED_CRON_MAX_SKEW_SECONDS
  )
    return false;

  return constantTimeSecretMatch(
    signature,
    createHmac('sha256', secret).update(`${timestamp}:${job}`).digest('hex'),
  );
}
