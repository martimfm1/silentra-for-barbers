import { createDecipheriv, createHash } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export type PublicCustomerProfile = {
  id: string;
  birthDate: string | null;
};

export type PublicBookingCustomerLookupTokenPayload = {
  shopId: string;
  barbershopId: string;
  customerId: string;
  expiresAt: number;
};

function getLookupTokenSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('RATE_LIMIT_SECRET is not configured securely.');
  }
  return secret;
}

export function verifyPublicBookingCustomerLookupToken(
  token: string,
): PublicBookingCustomerLookupTokenPayload | null {
  const [encodedIv, encodedTag, encodedPayload, extra] = token.split('.');
  if (!encodedIv || !encodedTag || !encodedPayload || extra !== undefined || token.length > 2048) {
    return null;
  }

  try {
    const iv = Buffer.from(encodedIv, 'base64url');
    const authTag = Buffer.from(encodedTag, 'base64url');
    const encrypted = Buffer.from(encodedPayload, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) return null;

    const key = createHash('sha256').update(getLookupTokenSecret()).digest();
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const payload = JSON.parse(decrypted.toString('utf8')) as Partial<PublicBookingCustomerLookupTokenPayload>;

    if (
      typeof payload.shopId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.shopId) ||
      typeof payload.barbershopId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.barbershopId) ||
      typeof payload.customerId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.customerId) ||
      typeof payload.expiresAt !== 'number' ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return payload as PublicBookingCustomerLookupTokenPayload;
  } catch {
    return null;
  }
}

export function normalizePublicBookingPhone(value: string): string {
  let digits = value.replace(/\\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('351') && digits.length === 12) digits = digits.slice(3);
  return digits;
}

export async function findPublicBookingCustomer(input: {
  barbershopId: string;
  email: string;
  phone: string;
}): Promise<PublicCustomerProfile | null> {
  const admin = createAdminClient();
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedPhone = normalizePublicBookingPhone(input.phone);

  if (!normalizedEmail || normalizedPhone.length < 7) return null;

  const { data, error } = await admin
    .from('users')
    .select('id,birth_date,num_phone')
    .eq('barbershop_id', input.barbershopId)
    .eq('role', 'client')
    .eq('email', normalizedEmail)
    .limit(20);

  if (error) throw error;

  const match = (data ?? []).find(
    (user) => normalizePublicBookingPhone(String(user.num_phone ?? '')) === normalizedPhone,
  );

  if (!match) return null;
  return { id: match.id, birthDate: match.birth_date ?? null };
}

export async function findPublicBookingCustomerByPhone(input: {
  barbershopId: string;
  phone: string;
}): Promise<PublicCustomerProfile | null> {
  const normalizedPhone = normalizePublicBookingPhone(input.phone);
  if (normalizedPhone.length < 7) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('users')
    .select('id,birth_date,num_phone')
    .eq('barbershop_id', input.barbershopId)
    .eq('role', 'client')
    .limit(100);

  if (error) throw error;

  const matches = (data ?? []).filter(
    (user) => normalizePublicBookingPhone(String(user.num_phone ?? '')) === normalizedPhone,
  );

  // Ambiguous phone numbers must never silently select another customer's record.
  if (matches.length !== 1) return null;
  return { id: matches[0].id, birthDate: matches[0].birth_date ?? null };
}
