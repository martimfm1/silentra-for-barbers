import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const baseUrl = process.env.E2E_BASE_URL;

for (const [name, value] of [
  ['NEXT_PUBLIC_SUPABASE_URL', supabaseUrl],
  ['NEXT_PUBLIC_SUPABASE_ANON_KEY', anonKey],
  ['SUPABASE_SERVICE_ROLE_KEY', serviceRoleKey],
  ['E2E_BASE_URL', baseUrl],
]) {
  assert.ok(value, name + ' is required.');
}

const parsedBaseUrl = new URL(baseUrl);
assert.ok(
  ['127.0.0.1', 'localhost', '::1'].includes(parsedBaseUrl.hostname),
  'MFA E2E must only target a loopback application URL.',
);
const parsedSupabaseUrl = new URL(supabaseUrl);
assert.ok(
  ['127.0.0.1', 'localhost', '::1'].includes(parsedSupabaseUrl.hostname),
  'MFA E2E must only target a loopback Supabase URL.',
);

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
async function createAccountCreationToken(role) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { error } = await admin.from('auth_account_creation_intents').insert({
    token_hash: tokenHash,
    role,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  assert.ifError(error);
  return token;
}

const customer = createClient(supabaseUrl, anonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

const runId = randomUUID();
const email = 'mfa-assurance-' + runId + '@e2e.invalid';
const password = 'E2E-' + randomUUID() + '-Aa9!';
let userId = null;

function decodeBase32(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer = 0;
  let bits = 0;
  const bytes = [];

  for (const character of secret.toUpperCase().replace(/=+$/g, '')) {
    const value = alphabet.indexOf(character);
    assert.notEqual(
      value,
      -1,
      'Supabase returned an invalid Base32 TOTP secret.',
    );
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }

  return Buffer.from(bytes);
}

function generateTotp(secret, timestamp = Date.now()) {
  const counter = BigInt(Math.floor(timestamp / 30_000));
  const movingFactor = Buffer.alloc(8);
  movingFactor.writeBigUInt64BE(counter);

  const digest = createHmac('sha1', decodeBase32(secret))
    .update(movingFactor)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    (((digest[offset] & 0x7f) << 24) |
      (digest[offset + 1] << 16) |
      (digest[offset + 2] << 8) |
      digest[offset + 3]) >>>
    0;

  return String(binary % 1_000_000).padStart(6, '0');
}

async function currentSession() {
  const { data, error } = await customer.auth.getSession();
  assert.ifError(error);
  assert.ok(data.session, 'Expected a Supabase Auth session.');
  return data.session;
}

async function createPortalSessionRequest(expectedStatus, expectedCode) {
  const session = await currentSession();
  const response = await fetch(baseUrl + '/api/customer-portal/session', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + session.access_token,
      'x-supabase-refresh-token': session.refresh_token,
      Origin: baseUrl,
      Referer: baseUrl + '/',
    },
  });
  const body = await response.json().catch(() => ({}));

  assert.equal(
    response.status,
    expectedStatus,
    'Customer portal session endpoint returned an unexpected status: ' +
      JSON.stringify(body),
  );
  if (expectedCode) {
    assert.equal(body.code, expectedCode);
  } else {
    assert.equal(body.success, true);
    assert.ok(body.sessionToken);
  }
  return body;
}

async function revokePortalSessionsRequest() {
  const session = await currentSession();
  const response = await fetch(
    baseUrl + '/api/customer-portal/security/revoke-sessions',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        'x-supabase-refresh-token': session.refresh_token,
        Origin: baseUrl,
        Referer: baseUrl + '/',
      },
    },
  );
  const body = await response.json().catch(() => ({}));
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  return body;
}

async function main() {
  const accountCreationToken = await createAccountCreationToken('client');
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        name_complete: 'E2E MFA Assurance ' + runId,
        _silentra_account_creation_token: accountCreationToken,
      },
    });
  assert.ifError(createError);
  assert.ok(created.user?.id, 'Could not create synthetic MFA Auth user.');
  userId = created.user.id;

  const { error: profileError } = await admin.from('users').upsert(
    {
      id: userId,
      name_complete: 'E2E MFA Assurance ' + runId,
      email,
      role: 'client',
      barbershop_id: null,
    },
    { onConflict: 'id' },
  );
  assert.ifError(profileError);

  const { error: signInError } = await customer.auth.signInWithPassword({
    email,
    password,
  });
  assert.ifError(signInError);

  const initialAssurance =
    await customer.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(initialAssurance.error);
  assert.equal(initialAssurance.data.currentLevel, 'aal1');
  assert.equal(initialAssurance.data.nextLevel, 'aal1');

  const { data: enrollment, error: enrollmentError } =
    await customer.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Isolated automated MFA test',
    });
  assert.ifError(enrollmentError);
  assert.ok(enrollment?.id && enrollment.totp?.secret);

  const enrollmentChallenge = await customer.auth.mfa.challenge({
    factorId: enrollment.id,
  });
  assert.ifError(enrollmentChallenge.error);
  assert.ok(enrollmentChallenge.data?.id);

  const enrollmentVerification = await customer.auth.mfa.verify({
    factorId: enrollment.id,
    challengeId: enrollmentChallenge.data.id,
    code: generateTotp(enrollment.totp.secret),
  });
  assert.ifError(enrollmentVerification.error);

  const { data: listedFactors, error: factorListError } =
    await admin.auth.admin.mfa.listFactors({ userId });
  assert.ifError(factorListError);
  assert.ok(
    listedFactors.factors.some(
      (factor) => factor.id === enrollment.id && factor.status === 'verified',
    ),
    'The synthetic user must have a verified TOTP factor before testing AAL1.',
  );

  // A fresh login after TOTP enrollment deliberately returns to AAL1 while
  // nextLevel becomes AAL2. This is the exact state that RLS and private APIs
  // must reject for users with a verified factor.
  const { error: signOutError } = await customer.auth.signOut();
  assert.ifError(signOutError);
  const { error: reSignInError } = await customer.auth.signInWithPassword({
    email,
    password,
  });
  assert.ifError(reSignInError);

  const aal1 = await customer.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(aal1.error);
  assert.equal(aal1.data.currentLevel, 'aal1');
  assert.equal(aal1.data.nextLevel, 'aal2');

  const aal1Rows = await customer.from('users').select('id').eq('id', userId);
  assert.ifError(aal1Rows.error);
  assert.equal(
    (aal1Rows.data ?? []).length,
    0,
    'RLS must hide the customer profile at AAL1 after TOTP has been verified.',
  );

  await createPortalSessionRequest(403, 'MFA_REQUIRED');
  console.log(
    'MFA_E2E_AAL1_BLOCKED ' +
      JSON.stringify({
        currentLevel: aal1.data.currentLevel,
        nextLevel: aal1.data.nextLevel,
        postgrestRows: (aal1Rows.data ?? []).length,
        portalStatus: 403,
      }),
  );

  const challenge = await customer.auth.mfa.challenge({
    factorId: enrollment.id,
  });
  assert.ifError(challenge.error);
  assert.ok(challenge.data?.id);

  const verification = await customer.auth.mfa.verify({
    factorId: enrollment.id,
    challengeId: challenge.data.id,
    code: generateTotp(enrollment.totp.secret),
  });
  assert.ifError(verification.error);

  const aal2 = await customer.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(aal2.error);
  assert.equal(aal2.data.currentLevel, 'aal2');
  assert.equal(aal2.data.nextLevel, 'aal2');

  const aal2Rows = await customer
    .from('users')
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  assert.ifError(aal2Rows.error);
  assert.equal(
    aal2Rows.data?.id,
    userId,
    'RLS must restore the customer own-profile read at AAL2.',
  );

  const portal = await createPortalSessionRequest(200, null);
  const { data: sessions, error: sessionLookupError } = await admin
    .from('booking_portal_sessions')
    .select('id,auth_assurance_level')
    .eq('auth_user_id', userId);
  assert.ifError(sessionLookupError);
  assert.equal(
    (sessions ?? []).length,
    1,
    'AAL2 portal session must exist before revocation.',
  );
  assert.equal(sessions?.[0]?.auth_assurance_level, 'aal2');

  const revokeResult = await revokePortalSessionsRequest();
  const { data: remainingSessions, error: remainingSessionsError } = await admin
    .from('booking_portal_sessions')
    .select('id')
    .eq('auth_user_id', userId);
  assert.ifError(remainingSessionsError);
  assert.equal(
    (remainingSessions ?? []).length,
    0,
    'Customer revocation must remove the identity portal sessions.',
  );

  console.log(
    'MFA_E2E_AAL2_ALLOWED ' +
      JSON.stringify({
        currentLevel: aal2.data.currentLevel,
        nextLevel: aal2.data.nextLevel,
        portalSessionCreated: Boolean(portal.sessionToken),
        portalSessionRows: (sessions ?? []).length,
        portalSessionsRevoked:
          revokeResult.success && (remainingSessions ?? []).length === 0,
      }),
  );
  console.log(
    'MFA_ASSURANCE_E2E_RESULT ' +
      JSON.stringify({
        aal1: 'blocked',
        aal2: 'allowed',
      }),
  );
}

async function cleanup() {
  if (!userId) return;
  const failures = [];

  const { error: portalCleanupError } = await admin
    .from('booking_portal_sessions')
    .delete()
    .eq('auth_user_id', userId);
  if (portalCleanupError) failures.push('booking_portal_sessions');

  const { error: emailCleanupError } = await admin
    .from('customer_account_emails')
    .delete()
    .eq('auth_user_id', userId);
  if (emailCleanupError) failures.push('customer_account_emails');

  const { error: profileCleanupError } = await admin
    .from('users')
    .delete()
    .eq('id', userId);
  if (profileCleanupError) failures.push('users');

  const { error: userCleanupError } = await admin.auth.admin.deleteUser(userId);
  if (userCleanupError) failures.push('auth.users');

  if (failures.length) {
    console.error('MFA_E2E_CLEANUP_FAILED ' + failures.join(','));
    process.exitCode = 1;
  }
}

try {
  await main();
} finally {
  await cleanup();
}
