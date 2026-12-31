import { createHash, randomBytes } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export const AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY =
  '_silentra_account_creation_token';

export type AuthAccountCreationRole = 'owner' | 'client' | 'barber';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Issues a short-lived, single-use role grant for a new Supabase Auth identity.
 * Only the SHA-256 hash is persisted; the raw token is passed to Auth in
 * server-controlled user metadata and consumed by the auth.users trigger.
 */
export async function createAuthAccountCreationIntent(
  admin: AdminClient,
  role: AuthAccountCreationRole,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const now = new Date();

  const { error: cleanupError } = await admin
    .from('auth_account_creation_intents')
    .delete()
    .lt('expires_at', now.toISOString());

  if (cleanupError) {
    throw new Error('AUTH_ACCOUNT_CREATION_INTENT_CLEANUP_FAILED');
  }

  const { error } = await admin.from('auth_account_creation_intents').insert({
    token_hash: tokenHash,
    role,
    expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
  });

  if (error) {
    throw new Error('AUTH_ACCOUNT_CREATION_INTENT_CREATE_FAILED');
  }

  return token;
}

/** Removes an unused intent after Auth rejected or deduplicated the request. */
export async function revokeAuthAccountCreationIntent(
  admin: AdminClient,
  token: string,
): Promise<void> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { error } = await admin
    .from('auth_account_creation_intents')
    .delete()
    .eq('token_hash', tokenHash);

  if (error) {
    throw new Error('AUTH_ACCOUNT_CREATION_INTENT_REVOKE_FAILED');
  }
}
