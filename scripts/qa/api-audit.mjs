import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('app/api');
const publicRoutePatterns = [
  /\/health\/route\.ts$/,
  // Public read-only database connectivity probe for the independent status monitor.
  /\/health\/database\/route\.ts$/,
  /\/public\/status\/route\.ts$/,
  // Deliberately public, read-only global maintenance notice for the platform banner.
  /\/maintenance-notice\/route\.ts$/,
  /\/shops\/route\.ts$/,
  /\/shops\/\[id\]\/.*route\.ts$/,
  /\/bookings\/route\.ts$/,
  /\/customer-portal\//,
  /\/auth\//,
  /\/reviews\//,
  /\/address\/search\/route\.ts$/,
  /\/marketplace\/products\/route\.ts$/,
  /\/cron\//,
  /\/stripe\/webhook\/route\.ts$/,
  /\/stripe\/prices\/route\.ts$/,
  /\/silentra-admin\//,
];

const aliasRoutes = [
  {
    pattern: /\/onboarding\/join\/route\.ts$/,
    requiredMarkers: [
      "export { POST } from '@/app/api/onboarding/join-v2/route'",
    ],
  },
];

const requiredGuards = [
  'requireModuleContext',
  'requireCommissionContext',
  'requireTenantAuthorization',
  'getCurrentUser',
  'requirePlatformAdmin',
  'createClient',
];

const specializedGuards = [
  {
    pattern: /\/bookings\/customer-profile\/route\.ts$/,
    markers: [
      'lookup_public_booking_customer',
      'verifyLookupToken',
      'consume_public_rate_limit',
      'UUID_PATTERN',
      'EMAIL_PATTERN',
    ],
  },
  {
    pattern: /\/calendar\/appointments\/\[appointmentId\]\/route\.ts$/,
    markers: ['verifyCalendarToken'],
  },
  {
    pattern: /\/calendar\/feed\/route\.ts$/,
    markers: [
      'verifyBarbershopCalendarFeedToken',
      'calendar_feed_enabled',
      'calendar_feed_version',
      ".eq('barbershop_id', payload.barbershopId)",
    ],
  },
  {
    pattern: /\/marketing\/unsubscribe\/route\.ts$/,
    markers: [
      'verifyMarketingUnsubscribeToken',
      'createAdminClient',
      ".eq('barbershop_id', payload.barbershopId)",
      ".eq('email', payload.email)",
    ],
  },
  {
    pattern: /\/loyalty\/redemption\/qr\/route\.ts$/,
    markers: ['hashLoyaltyToken'],
  },
  {
    pattern: /\/webhooks\/resend\/route\.ts$/,
    markers: ['handleResendWebhook'],
  },
  {
    pattern: /\/check-in\/\[token\]\/route\.ts$/,
    markers: [
      'TOKEN_PATTERN',
      'barbershop_checkin_qr',
      'consumePublicRateLimit',
      "'walk-in-checkin'",
      ".eq('barbershop_id', resolved.barbershop.id)",
      "status: 'waiting'",
      'Cache-Control',
    ],
  },

  {
    pattern: /\/pwa\/icon-preference\/route\.ts$/,
    markers: [
      'resolvePwaBrandAccess(request)',
      'assertSameOrigin(request)',
      'normalizePwaBrand',
      'httpOnly: true',
      'private, no-store',
    ],
  },
  {
    pattern: /\/pwa\/manifest\/route\.ts$/,
    markers: [
      'resolvePwaBrandAccess(request)',
      'normalizePwaBrand',
      "Vary: 'Cookie'",
      'private, no-store, max-age=0',
    ],
  },
  {
    // Public special-hour request creation: service-role access is constrained
    // by tenant ownership, feature opt-in, service/professional assignments,
    // strict payload validation and an IP/shop rate limit.
    pattern: /\\/special-hour-requests\\/route\\.ts$/,
    markers: [
      'createAdminClient',
      'consume_public_rate_limit',
      'RATE_LIMIT_SECRET',
      'shop.barbershop_id',
      ".eq('barbershop_id',shop.barbershop_id)",
      'allow_special_hour_requests',
      'UUID_PATTERN',
      'withApiObservability',
    ],
  },
  {
    // Public confirmation uses a one-time SHA-256 token, IP rate limit and
    // a service-only atomic RPC; it does not trust a client-supplied tenant ID.
    pattern: /\\/special-hour-requests\\/confirm\\/route\\.ts$/,
    markers: [
      'createAdminClient',
      'consume_public_rate_limit',
      "createHash('sha256')",
      'confirm_special_hour_request_atomic',
      'TOKEN_PATTERN',
      'withApiObservability',
    ],
  },
];

const routeSecurityChecks = [
  {
    // RevenueCat sends server-to-server events authenticated by the configured
    // bearer token. Events are idempotently persisted and never grant access
    // while billing remains in MANUAL mode.
    pattern: /\/revenuecat\/webhook\/route\.ts$/,
    markers: [
      'constantTimeSecretMatch(suppliedSecret, expectedSecret)',
      "authorization?.startsWith('Bearer ')",
      'readJsonObject(request',
      'PaymentModeService.getPaymentMode()',
      ".from('revenuecat_webhook_events')",
      "{ onConflict: 'event_id', ignoreDuplicates: true }",
      "paymentMode === 'MANUAL' ? 'ignored_manual_mode' : 'audit_only'",
    ],
  },
  {
    // Public starting-price lookup: deliberately unauthenticated, but bound to
    // the configured Silentra-owned catalog and served read-only.
    pattern: /\/public\/enterprise-pricing\/route\.ts$/,
    markers: [
      'quote_only',
      'available: false',
      'Cache-Control',
      'X-Content-Type-Options',
    ],
  },
  {
    // Public plan catalogue: deliberately unauthenticated and read-only.
    // The service-role lookup must expose active, public, non-archived plans only.
    pattern: /\/public\/plan-catalog\/route\.ts$/,
    markers: [
      'createAdminClient',
      ".eq('is_public', true)",
      ".eq('is_active', true)",
      ".is('archived_at', null)",
      "'Cache-Control': 'public, max-age=60, stale-while-revalidate=300'",
    ],
  },
  {
    // Public lead form: honeypot, bounded payload, validation and independent
    // IP/email rate limits are the intentional public-route protections.
    pattern: /\/public\/enterprise-quote-requests\/route\.ts$/,
    markers: [
      'readJsonObject',
      'maxBytes: 8 * 1024',
      'consumePublicRateLimit',
      "'enterprise_quote_request_ip'",
      "'enterprise_quote_request_email'",
      'EMAIL.test(email)',
      'allowedServices',
      'Cache-Control',
    ],
  },
  {
    pattern: /\/public\/enterprise-quotes\/\[token\]\/route\.ts$/,
    markers: [
      'consumePublicRateLimit',
      'createAdminClient',
      "createHash('sha256')",
      'public_token_hash',
      'public_token_expires_at',
      'public_token_revoked_at',
      'accept_enterprise_quote_atomic',
      'current_version_id',
      'email !== quote.recipient_email.toLowerCase()',
    ],
  },
  {
    pattern:
      /\/api\/v1\/booking-integrations\/\[publicKey\]\/availability\/route\.ts$/,
    markers: [
      'createAdminClient',
      "from('booking_integrations')",
      ".eq('active', true)",
      'consumePublicRateLimit',
      'getSharedBookingAvailability',
      'normalizeVersionedBookingResponse',
    ],
  },
  {
    pattern:
      /\/api\/v1\/booking-integrations\/\[publicKey\]\/waitlist\/route\.ts$/,
    markers: [
      'createAdminClient',
      "from('booking_integrations')",
      ".eq('active', true)",
      'joinSharedWaitlist',
      'normalizeVersionedBookingResponse',
    ],
  },

  {
    pattern: /\/api\/changelog\/route\.ts$/,
    markers: [
      'createAdminClient',
      ".eq('status', 'published')",
      ".lte('published_at'",
      '.limit(60)',
      's-maxage=60',
    ],
  },
  {
    pattern: /\/growth\/attribution\/route\.ts$/,
    markers: [
      'sameOrigin(request)',
      'consentAllowsMarketing(request)',
      'normalizeTouch(input.firstTouch)',
      'normalizeTouch(input.lastTouch)',
      'consumePublicRateLimit',
      'GROWTH_ATTRIBUTION_RATE_LIMIT = 20',
      'status: 429',
      'Cache-Control',
    ],
  },
  {
    pattern: /\/shops\/route\.ts$/,
    markers: [
      'barbershops!inner',
      ".eq('barbershops.is_public_in_directory', true)",
      'relation?.is_public_in_directory !== true',
      "'Cache-Control': 'no-store, max-age=0'",
    ],
  },
  {
    pattern: /\/sentry-example-api\/route\.ts$/,
    markers: [
      "process.env.NODE_ENV !== 'development'",
      "process.env.NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV !== 'true'",
      'status: 404',
    ],
  },
  {
    pattern: /\/public\/reviews\/route\.ts$/,
    markers: [
      'consumePublicRateLimit',
      'UUID_PATTERN.test(shopId)',
      "'public-review-submit'",
      'REVIEW_RATE_LIMIT = 5',
      'database.rpc(',
      "'submit_public_review_with_token'",
      'reviewToken',
      "createHash('sha256')",
      'status: 429',
      'Retry-After',
    ],
  },
  {
    pattern: /\/marketplace\/orders\/track\/route\.ts$/,
    markers: [
      'consumePublicRateLimit',
      "'marketplace-order-track'",
      'hashMarketplaceTrackingToken',
      'tracking_token_hash',
      "from('marketplace_order_tracking_tokens')",
      'revoked_at',
      'expires_at',
      'marketplace_order_events',
      'Referrer-Policy',
      'Cache-Control',
    ],
  },
  {
    pattern: /\/marketplace\/products\/route\.ts$/,
    markers: [
      'MAX_QUERY_LENGTH = 80',
      'consumePublicRateLimit',
      "'marketplace-products'",
      'CATALOG_RATE_LIMIT = 120',
      'status: 429',
      'UUID_PATTERN.test(shopId)',
      'normalizeSearchQuery(rawQuery)',
      'if (!SORT_MODES.includes(rawSort as SortMode))',
      'barbershops!inner',
      ".eq('barbershops.is_public_in_directory', true)",
      ".eq('barbershops.marketplace_sales_mode', 'physical_and_online')",
    ],
  },
  {
    pattern: /\/v1\/public\/barbershops\/\[slug\]\/route\.ts$/,
    markers: [
      'consumePublicRateLimit',
      'isValidPublicProfileSlug',
      'Access-Control-Allow-Origin',
      'if-none-match',
      'barbershop_landing_pages',
      "profile.plan === 'enterprise'",
    ],
  },
];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.name === 'route.ts' || entry.name === 'route.tsx')
      files.push(full);
  }
  return files;
}

const routes = walk(root);
const failures = [];

for (const file of routes) {
  const relative = path.relative(process.cwd(), file).replaceAll(path.sep, '/');
  const source = fs.readFileSync(file, 'utf8');

  const routeSecurityCheck = routeSecurityChecks.find(({ pattern }) =>
    pattern.test(relative),
  );
  if (routeSecurityCheck) {
    const missingMarkers = routeSecurityCheck.markers.filter(
      (marker) => !source.includes(marker),
    );
    if (missingMarkers.length) {
      failures.push(
        `${relative}: missing public-route hardening markers: ${missingMarkers.join(', ')}`,
      );
    }
    continue;
  }

  if (publicRoutePatterns.some((pattern) => pattern.test(relative))) continue;

  const aliasRoute = aliasRoutes.find(({ pattern }) => pattern.test(relative));
  if (aliasRoute) {
    if (aliasRoute.requiredMarkers.every((marker) => source.includes(marker))) {
      continue;
    }
    failures.push(
      `${relative}: legacy alias is not linked to the canonical guarded implementation`,
    );
    continue;
  }

  if (requiredGuards.some((guard) => source.includes(guard))) continue;

  const specializedGuard = specializedGuards.find(({ pattern }) =>
    pattern.test(relative),
  );
  if (
    specializedGuard &&
    specializedGuard.markers.every((marker) => source.includes(marker))
  ) {
    continue;
  }

  failures.push(
    `${relative}: missing a recognizable server-side auth/tenant guard`,
  );
}

if (failures.length) {
  console.error('API audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`API audit passed: ${routes.length} route handlers reviewed.`);
