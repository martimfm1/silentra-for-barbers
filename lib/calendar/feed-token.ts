import { createHmac, timingSafeEqual } from 'node:crypto';
import { UUID_PATTERN } from '@/lib/validation';

export type BarbershopCalendarFeedPayload = {
  barbershopId: string;
  version: number;
  userId: string;
};

function getSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('RATE_LIMIT_SECRET is not configured correctly.');
  }
  return secret;
}

function sign(encodedPayload: string): string {
  return createHmac('sha256', getSecret())
    .update(`silentra:barbershop-calendar-feed:${encodedPayload}`)
    .digest('base64url');
}

export function createBarbershopCalendarFeedToken(
  barbershopId: string,
  version: number,
  userId: string,
): string {
  if (
    !UUID_PATTERN.test(barbershopId) ||
    !UUID_PATTERN.test(userId) ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw new Error('Invalid calendar feed token payload.');
  }

  const payload = `${barbershopId}:${version}:${userId}`;
  const encodedPayload = Buffer.from(payload, 'utf8').toString('base64url');
  return `${encodedPayload}.${sign(encodedPayload)}`;
}

function readSignedFields(token: string): string[] | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return null;

  try {
    const expected = Buffer.from(sign(encodedPayload), 'utf8');
    const provided = Buffer.from(providedSignature, 'utf8');
    if (
      expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)
    ) {
      return null;
    }

    const payload = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    return payload.split(':');
  } catch {
    return null;
  }
}

function isValidShopVersion(barbershopId: string, version: number): boolean {
  return (
    UUID_PATTERN.test(barbershopId) &&
    Number.isSafeInteger(version) &&
    version >= 1
  );
}

export function verifyBarbershopCalendarFeedToken(
  token: string,
): BarbershopCalendarFeedPayload | null {
  const fields = readSignedFields(token);
  if (fields?.length !== 3) return null;

  const [barbershopId, rawVersion, userId] = fields;
  const version = Number(rawVersion);
  if (!isValidShopVersion(barbershopId, version) || !UUID_PATTERN.test(userId))
    return null;
  return { barbershopId, version, userId };
}

/**
 * Links issued before they became personal name no user. They no longer open
 * the agenda; the feed only answers them with a reminder to get a new link.
 */
export function verifySharedCalendarFeedToken(
  token: string,
): Omit<BarbershopCalendarFeedPayload, 'userId'> | null {
  const fields = readSignedFields(token);
  if (fields?.length !== 2) return null;

  const [barbershopId, rawVersion] = fields;
  const version = Number(rawVersion);
  return isValidShopVersion(barbershopId, version)
    ? { barbershopId, version }
    : null;
}
