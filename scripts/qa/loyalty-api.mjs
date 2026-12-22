import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const migrationDirectory = path.join(root, 'supabase/migrations');
const migrationName = fs
  .readdirSync(migrationDirectory)
  .filter((name) => /^\d+_fix_loyalty_redemption_api\.sql$/.test(name))
  .sort()
  .at(-1);

const checks = [
  {
    file: 'app/api/customer-portal/loyalty/route.ts',
    markers: [
      "admin.rpc('expire_loyalty_redemptions')",
      'if (expiryError)',
      'shopError',
      'publicShopError',
      'rewardsError',
      'Cache-Control',
    ],
  },
  {
    file: 'app/api/silentra-admin/loyalty/points/route.ts',
    markers: [
      "allowedKeys: ['email', 'points', 'reason']",
      'maxBytes: 4 * 1024',
    ],
  },
  {
    file: 'lib/loyalty/session.ts',
    markers: ['if (error) throw error;', 'LOYALTY_SESSION_TOUCH_FAILED'],
  },
  {
    file: 'app/api/loyalty/route.ts',
    markers: [
      'currentSettings',
      "typeof body.enabled === 'boolean'",
      'currentSettings?.points_per_euro ?? 1',
      'moduleErrorResponse',
    ],
  },
  {
    file: 'app/api/loyalty/validate/route.ts',
    markers: [
      "allowedKeys: ['identifier']",
      '/^[a-f0-9]{64}$/i.test(rawIdentifier)',
      '/^[A-HJ-NP-Z2-9]{8}$/i.test(rawIdentifier)',
      'hashLoyaltyToken(identifier)',
    ],
  },
  {
    file: 'app/dashboard/loyalty/validate/page.tsx',
    markers: [
      'extractRedemptionToken',
      'body: JSON.stringify({ identifier: clean })',
      "void validate(token, 'qr')",
      'maxLength={8}',
      "t('loyaltyValidation.invalidQr')",
    ],
  },
  {
    file: 'app/dashboard/loyalty/page.tsx',
    markers: [
      'validateShortcutDescription',
      'pointsShortcutDescription',
      'rewardsManagementDescription',
      'activeRewards.map',
      'inactiveRewards.map',
    ],
  },
  {
    file: 'app/dashboard/loyalty/points/page.tsx',
    markers: [
      'href="/dashboard/loyalty/validate"',
      'earningHint',
      'EarningRulesCard',
    ],
  },
  {
    file: 'app/api/loyalty/rewards/route.ts',
    markers: [
      'moduleErrorResponse',
      "typeof activeValue !== 'boolean'",
      'Invalid reward value',
    ],
  },
  {
    file: 'app/api/loyalty/earning-rules/route.ts',
    markers: ['moduleErrorResponse', 'serviceError', 'Regra não encontrada.'],
  },
  {
    file: 'app/api/loyalty/redemption/qr/route.ts',
    markers: ['redemptionError', "'Cache-Control': 'private, no-store'"],
  },
  {
    file: 'app/api/loyalty/me/route.ts',
    markers: [
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      '{ authenticated: false }',
      'needsEnrollment',
      "from('loyalty_member_transactions')",
      'transactionsError',
    ],
  },
  {
    file: 'app/api/loyalty/overview/route.ts',
    markers: [
      "requireModuleContext('loyalty', 'loyalty')",
      "admin.rpc('expire_loyalty_redemptions')",
      'pendingRedemptions',
      'recentActivity',
      "'Cache-Control': 'private, no-store'",
    ],
  },
  {
    file: 'components/dashboard/loyalty/loyalty-overview.tsx',
    markers: [
      'topMembers',
      'recentActivity',
      'pendingRedemptions',
      'Clientes com mais pontos',
      'Atividade recente',
    ],
  },
  {
    file: 'app/barbershops/[slug]/loyalty/loyalty-store.tsx',
    markers: [
      'transactions',
      '/api/customer-portal/request-code',
      '/api/customer-portal/verify-code',
      '/api/loyalty/join',
      'data.mfaRequired',
      'O teu progresso',
      'Movimentos de pontos',
      'aria-valuenow={progress}',
    ],
  },
  {
    file: 'app/api/loyalty/redeem/route.ts',
    markers: [
      "allowedKeys: ['slug', 'rewardId']",
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      'encryptRedemptionSecret(token)',
      "admin.rpc('expire_loyalty_redemptions')",
      'LOYALTY_REDEEM_EXPIRY_ERROR',
      'p_token_encrypted: tokenEncrypted',
      'p_code_encrypted: codeEncrypted',
      'LOYALTY_ACTIVE_REDEMPTION_EXISTS',
      'const tokenHash = hashLoyaltyToken(token);',
      'const codeHash = hashLoyaltyToken(code);',
      'p_code_hash: codeHash',
      'Cache-Control',
    ],
  },
  {
    file: 'app/api/loyalty/me/route.ts',
    markers: [
      "admin.rpc('expire_loyalty_redemptions')",
      'if (expiryError)',
      'barbershopError',
      'Cache-Control',
    ],
  },
  {
    file: 'app/api/loyalty/redemption/recover/route.ts',
    markers: [
      "admin.rpc('expire_loyalty_redemptions')",
      'if (expiryError)',
      'rewardError',
      'settingsError',
      'decryptRedemptionSecret',
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      'identity.member.id',
    ],
  },
  {
    file: 'lib/loyalty/auth.ts',
    markers: [
      'getCustomerAuthContext(request)',
      "auth.nextLevel === 'aal2' && auth.currentLevel !== 'aal2'",
      'linkCustomerAuthIdentity(auth.userId, auth.email)',
      'admin.rpc(',
      "'link_loyalty_members_to_auth_identity'",
      'getLoyaltySession(barbershopId)',
      "request.headers.has('authorization')",
      "'get_legacy_loyalty_member'",
      "status: 'legacy_authenticated'",
      'LOYALTY_IDENTITY_CONFLICT',
    ],
  },
  {
    file: 'app/api/loyalty/join/route.ts',
    markers: [
      'assertSameOrigin(request)',
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      'identity.admin.rpc(',
      "'join_loyalty_program_for_auth_user'",
      'p_auth_user_id: identity.auth.userId',
      'joinedMember.auth_user_id !== identity.auth.userId',
      'LOYALTY_IDENTITY_CONFLICT',
    ],
  },
  {
    file: 'app/api/loyalty/leave/route.ts',
    markers: [
      'assertSameOrigin(request)',
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      "admin.rpc('leave_loyalty_program'",
    ],
  },
  {
    file: 'app/api/loyalty/verify-code/route.ts',
    markers: [
      "allowedKeys: ['slug', 'email', 'code', 'name']",
      'verificationError',
      "'consume_loyalty_verification'",
      "'is_legacy_loyalty_identity_available'",
      'legacyIdentityAvailable !== true',
      'CUSTOMER_AUTH_REQUIRED',
      "'join_loyalty_program'",
      'previousSessionsError',
    ],
  },
  {
    file: '.env.example',
    markers: ['LOYALTY_REDEMPTION_SECRET='],
  },
  {
    file: 'scripts/qa/env-check.mjs',
    markers: [
      "'LOYALTY_REDEMPTION_SECRET'",
      "name === 'LOYALTY_REDEMPTION_SECRET'",
    ],
  },
  {
    file: 'app/api/loyalty/me/route.ts',
    markers: ["identity.status !== 'legacy_authenticated'", 'customerEmail'],
  },
  {
    file: 'app/api/loyalty/join/route.ts',
    markers: [
      "identity.status === 'legacy_authenticated'",
      'alreadyEnrolled: identity.member.status',
    ],
  },
  {
    file: 'app/api/loyalty/leave/route.ts',
    markers: ["identity.status !== 'legacy_authenticated'"],
  },
  {
    file: 'app/api/loyalty/redeem/route.ts',
    markers: ["identity.status !== 'legacy_authenticated'"],
  },
  {
    file: 'app/api/loyalty/redemption/recover/route.ts',
    markers: ["identity.status !== 'legacy_authenticated'"],
  },
];

const failures = [];
const earningMigrationName = fs
  .readdirSync(migrationDirectory)
  .filter((name) => /^\d+_loyalty_unified_points_earning\.sql$/.test(name))
  .sort()
  .at(-1);
if (!earningMigrationName) {
  failures.push('Missing loyalty unified points earning migration');
} else {
  const earningMigration = fs.readFileSync(
    path.join(migrationDirectory, earningMigrationName),
    'utf8',
  );
  const earningMarkers = [
    "if new.status <> 'completed' or old.status = 'completed'",
    'v_rule.points',
    'v_settings.points_per_euro',
    'floor(greatest(coalesce(v_service_price, 0), 0)',
    'public.loyalty_member_transactions',
    'reference_id = new.id',
    'unique_violation',
    'public.sync_loyalty_legacy_account(v_member.id)',
  ];
  for (const marker of earningMarkers) {
    if (!earningMigration.includes(marker)) {
      failures.push(`${earningMigrationName}: missing ${marker}`);
    }
  }
}
for (const check of checks) {
  const source = fs.readFileSync(path.join(root, check.file), 'utf8');
  for (const marker of check.markers) {
    if (!source.includes(marker)) {
      failures.push(`${check.file}: missing ${marker}`);
    }
  }
}

const loyaltyMemberAuthMigration = fs.readFileSync(
  path.join(
    migrationDirectory,
    '20261129235500_customer_loyalty_auth_identity.sql',
  ),
  'utf8',
);
for (const marker of [
  'ADD COLUMN IF NOT EXISTS auth_user_id uuid',
  'REFERENCES auth.users(id)',
  'FROM public.customer_account_emails',
  'member.auth_user_id IS NULL',
  'loyalty_members_one_active_auth_user_uidx',
  'join_loyalty_program_for_auth_user',
  'pg_advisory_xact_lock',
  'LOYALTY_EMAIL_NOT_VERIFIED',
  'link_loyalty_members_to_auth_identity',
  'is_legacy_loyalty_identity_available',
  'get_legacy_loyalty_member',
  'member.auth_user_id IS NULL',
  'auth.users AS auth_user',
  'public.users AS linked_profile',
  'public.loyalty_members AS linked_member',
  'lower(pg_catalog.btrim(member.email))',
  'private.attach_loyalty_member_auth_identity',
  'loyalty_members_attach_auth_identity',
]) {
  if (!loyaltyMemberAuthMigration.includes(marker)) {
    failures.push(
      `20261129235500_customer_loyalty_auth_identity.sql: missing ${marker}`,
    );
  }
}

// Legacy sessions may remain temporarily for old app versions, but none of
// the sensitive web APIs may accept them as proof of identity.
for (const file of [
  'app/api/loyalty/me/route.ts',
  'app/api/loyalty/leave/route.ts',
  'app/api/loyalty/redeem/route.ts',
  'app/api/loyalty/redemption/recover/route.ts',
]) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  if (/getLoyaltySession|loyalty_sessions/.test(source)) {
    failures.push(
      `${file}: protected loyalty route still trusts legacy loyalty sessions`,
    );
  }
}

if (!migrationName) {
  failures.push('Missing fix_loyalty_redemption_api migration');
} else {
  const migration = fs.readFileSync(
    path.join(migrationDirectory, migrationName),
    'utf8',
  );
  const migrationMarkers = [
    'drop function if exists public.redeem_loyalty_reward',
    'p_token_encrypted text',
    'p_code_encrypted text',
    'for update',
    'LOYALTY_ACTIVE_REDEMPTION_EXISTS',
    "set search_path = ''",
    'revoke all on function public.redeem_loyalty_reward',
    'to service_role;',
    "notify pgrst, 'reload schema'",
  ];
  for (const marker of migrationMarkers) {
    if (!migration.includes(marker)) {
      failures.push(`${migrationName}: missing ${marker}`);
    }
  }
}

const loyaltyValidationPage = fs.readFileSync(
  path.join(root, 'app/dashboard/loyalty/validate/page.tsx'),
  'utf8',
);
if (loyaltyValidationPage.includes('setIdentifier(value)')) {
  failures.push(
    'app/dashboard/loyalty/validate/page.tsx: scanned QR tokens must not be placed in the manual redemption-code input.',
  );
}
if (loyaltyValidationPage.includes('body: JSON.stringify({ slug, identifier')) {
  failures.push(
    'app/dashboard/loyalty/validate/page.tsx: the validation API must not receive an unsupported public slug field.',
  );
}

if (failures.length) {
  console.error('Loyalty API contract failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Loyalty API contract passed.');
