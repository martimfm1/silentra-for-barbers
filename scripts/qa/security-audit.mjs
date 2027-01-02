import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sourceFiles = execFileSync(
  'git',
  ['ls-files', '*.ts', '*.tsx', '*.js', '*.mjs', '*.sql'],
  { encoding: 'utf8' },
)
  .split(/\r?\n/)
  .map((file) => file.trim())
  .filter(Boolean)
  .filter((file) => !file.startsWith('scripts/qa/'));

const patterns = [
  {
    label: 'service role exposta ao cliente',
    pattern: /NEXT_PUBLIC_[A-Z0-9_]*(SERVICE_ROLE|SECRET)/i,
  },
  {
    label: 'segredo hardcoded',
    pattern:
      /(?:sk_(?:live|test)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+|xkeysib-[A-Za-z0-9-]+|service_role\s*:\s*["'`][^"'`\n]+["'`]|service_role\s*=\s*[^\s#]+)/i,
  },
  {
    label: 'stack trace enviado para resposta HTTP',
    pattern: /NextResponse\.json\([\s\S]{0,220}?(?:stack|error\.stack)/i,
  },
];

// Do not let callers choose rate-limit buckets by forging the leftmost
// X-Forwarded-For value. Route handlers must use the shared, validated IP helper.
const spoofableForwardedForPattern =
  /headers\.get\(['"]x-forwarded-for['"]\)\?\.split\(['"],['"]\)\[0\]/;

const sensitiveIdentifierPattern =
  /(?:userId|barbershopId|customerId|stripeCustomerId|subscriptionId|stripeSubscriptionId|sessionId|email|phone|address)\s*[:=]/i;
const secretIdentifierPattern =
  /(?:secret|service_role|password|token|apiKey|authorization)\s*[:=]/i;

function extractConsoleArguments(source) {
  const results = [];
  const consoleCallPattern = /console\.(?:log|info|warn|error)\s*\(/g;
  let match;

  while ((match = consoleCallPattern.exec(source))) {
    let index = match.index + match[0].length;
    let depth = 1;
    let quote = null;
    let escaped = false;

    for (; index < source.length && depth > 0; index += 1) {
      const char = source[index];
      if (quote) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === quote) quote = null;
        continue;
      }
      if (char === '"' || char === "'" || char === '`') quote = char;
      else if (char === '(') depth += 1;
      else if (char === ')') depth -= 1;
    }
    results.push(source.slice(match.index, index));
  }

  return results;
}

const findings = [];

for (const file of sourceFiles) {
  const source = execFileSync('git', ['show', 'HEAD:' + file], {
    encoding: 'utf8',
  });
  if (spoofableForwardedForPattern.test(source)) {
    findings.push(`spoofable X-Forwarded-For rate-limit key: ${file}`);
  }

  for (const item of patterns) {
    if (item.pattern.test(source)) findings.push(`${item.label}: ${file}`);
  }

  for (const consoleCall of extractConsoleArguments(source)) {
    if (secretIdentifierPattern.test(consoleCall)) {
      findings.push(`console com segredo: ${file}`);
      break;
    }
    if (sensitiveIdentifierPattern.test(consoleCall)) {
      findings.push(`console com identificadores sensíveis: ${file}`);
      break;
    }
  }
}

const requestValidationChecks = [
  {
    file: 'lib/security/request-validation.ts',
    markers: [
      "contentType !== 'application/json'",
      'DEFAULT_MAX_BODY_BYTES',
      'request.body?.getReader()',
      'totalBytes > maxBytes',
      "TextDecoder('utf-8', { fatal: true })",
      'body_too_large',
      'JSON.parse(raw)',
      'Array.isArray(parsed)',
      'unexpected_fields',
      'options.allowedKeys',
    ],
    label: 'Strict server-side JSON envelope validation',
  },
  {
    file: 'app/api/bookings/route.ts',
    markers: [
      'readJsonObject(request',
      'maxBytes: 16 * 1024',
      "'shopId'",
      "'professionalId'",
      'payloadResult.value',
      'create_multi_service_booking_with_quantities_atomic',
      ".eq('barbershop_id', barbershopId)",
    ],
    label: 'Booking request validation and server-side source-of-truth checks',
  },
  {
    file: 'app/api/billing/subscribe/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['plan', 'interval']",
      "body.interval !== undefined && body.interval !== 'month' && body.interval !== 'year'",
      'StripePriceService.resolveVerifiedPrice(plan, interval)',
      'BillingService.assertBillingOwner(user.id)',
      "from('subscriptions')",
    ],
    label: 'Subscription request validation and server-side plan/price checks',
  },
  {
    file: 'app/api/appointments/route.ts',
    markers: [
      'readJsonObject(request',
      "'shopId'",
      "'professionalId'",
      ".eq('barbershop_id', barbershopId)",
      'create_booking_atomic',
      'requireTenantAuthorization(',
      'hasAgendaGrant',
      'resolveAccessPlanForUser',
      "hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments')",
      'getLisbonDayBounds(date)',
      "export const GET = withApiObservability('/api/appointments', GET__unobserved)",
    ],
    label:
      'Authenticated appointment request validation, tenant binding, and mobile agenda read',
  },
  {
    file: 'app/api/appointments/[appointmentId]/complete/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['paymentMethod', 'descriptionProducts', 'valueProducts']",
      "new Set(['cash', 'mbway', 'card'])",
      "'barber'",
      'requireTenantAuthorization(request, COMPLETION_ROLES)',
      'hasAgendaGrant',
      "hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments')",
      ".eq('barbershop_id', barbershopId)",
      ".eq('status', 'scheduled')",
      "'review_submission_tokens'",
      'sendBookingReviewRequestEmail',
      'A marcação já foi alterada',
    ],
    label:
      'Appointment completion supports Bearer/cookie auth, agenda permissions, plan entitlement and tenant scoping',
  },
  {
    file: 'lib/billing/runtime-plan-features.ts',
    markers: [
      'export async function hasBarbershopPlanFeature',
      "rpc('platform_plan_has_feature'",
      'p_barbershop_id: barbershopId',
      'return data === true',
    ],
    label:
      'Barbershop plan feature checks must use the tenant-scoped platform feature catalogue',
  },
  {
    file: 'app/api/appointments/[appointmentId]/confirm/route.ts',
    markers: [
      'requireTenantAuthorization(request, CONFIRM_ROLES)',
      ".eq('barbershop_id', barbershopId)",
      ".eq('status', 'pending')",
      'dispatchAppointmentAutomations',
      'sendBookingConfirmationEmail',
    ],
    label:
      'Appointment confirmation supports Bearer/cookie auth and remains tenant-scoped',
  },
  {
    file: 'app/api/appointments/[appointmentId]/reschedule/route.ts',
    markers: [
      'requireTenantAuthorization(request, ROLES)',
      "allowedKeys: ['date', 'time', 'serviceId', 'professionalId', 'locationId', 'reason']",
      'reason.length < 3',
      "hasBarbershopPlanFeature(tenant.barbershopId, plan, 'appointments')",
      ".eq('barbershop_id', barbershopId)",
      "['pending', 'scheduled']",
      "from('schedule_blocks')",
      'recordAppointmentActivity',
      'sendCustomerAppointmentRescheduledEmail',
      'notificationSent',
      'toZonedDateTimeUtc(date, time, timeZone)',
      'getZonedDayRange(date, timeZone)',
      'new Date(item.date_hour).getTime()',
      'location_services',
      'professional_locations',
      "withApiObservability( '/api/appointments/[appointmentId]/reschedule'",
    ],
    label:
      'Professional appointment rescheduling validates request, permissions, plan, tenant, availability and audit trail',
  },
  {
    file: 'lib/email/appointment-change-notifications.ts',
    markers: [
      "'appointment-update'",
      'sendEmail(',
      'safeSubject(',
    ],
    label:
      'Appointment reschedule email is generated by the shared escaped and bilingual transactional template',
  },
  {
    // email-templates.mts feeds markup to every template and checks the output.
    file: 'lib/email/templates/customer.ts',
    markers: [
      'A tua marcação foi atualizada',
      'Your appointment was updated',
    ],
    label: 'Appointment reschedule email is bilingual',
  },
  {
    file: 'lib/email/design.ts',
    markers: ["replace(/</g, '&lt;')", 'esc(title)'],
    label: 'Email design escapes the values it receives',
  },
  {
    file: 'app/api/auth/register/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['email', 'name_complete', 'num_phone', 'password', 'redirect', 'captchaToken', 'acceptedTerms']",
      'sanitizeInviteRedirect(body.redirect)',
      'password.length < 12',
      'password.length > 128',
      'supabase.auth.signUp',
    ],
    label: 'Registration request validation',
  },
  {
    file: 'app/api/marketplace/orders/track/route.ts',
    markers: [
      "contentType !== 'application/json'",
      'MAX_BODY_BYTES = 512',
      'Object.keys(body).length !== 1',
      "Object.hasOwn(body, 'token')",
      'isMarketplaceTrackingToken(token)',
      'hashMarketplaceTrackingToken(token)',
    ],
    label: 'Private order tracking request envelope and token validation',
  },
  {
    file: 'app/api/auth/register/route.ts',
    markers: [
      'readJsonObject(request',
      "'captchaToken',",
      'consumePublicRateLimit(',
      "captchaToken: typeof body.captchaToken === 'string' ? body.captchaToken : undefined",
      'single-use',
      'sanitizeInviteRedirect(body.redirect)',
      'password.length < 12',
      'password.length > 128',
      'supabase.auth.signUp',
    ],
    label: 'Registration request validation',
  },
  {
    file: 'app/api/auth/forgot-password/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['email', 'captchaToken']",
      'consumePublicRateLimit(',
      'verifyHCaptchaToken(body.captchaToken)',
      'generateLink({',
      'genericSuccessResponse()',
    ],
    label: 'Password recovery uses bounded input, CAPTCHA, rate limits and non-enumerating responses',
  },
  {
    file: 'app/api/auth/login/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['email', 'password', 'captchaToken', 'redirect']",
      'signInWithPassword',
      'sanitizeInviteRedirect(body.redirect)',
    ],
    label: 'Login request validation and safe invitation redirect',
  },
  {
    file: 'app/api/auth/reset-password/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['password']",
      'supabase.auth.getUser()',
      'supabase.auth.updateUser({ password })',
    ],
    label: 'Password reset request validation and authenticated session',
  },
  {
    file: 'app/api/crm/tags/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['name', 'color']",
      ".eq('barbershop_id', barbershopId)",
    ],
    label: 'CRM tag request validation and tenant binding',
  },
  {
    file: 'app/api/enterprise/reports/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['name', 'reportType', 'filters']",
      ".eq('barbershop_id', barbershopId)",
      'REPORT_TYPES.includes',
    ],
    label: 'Enterprise report request validation and tenant binding',
  },
  {
    file: 'app/api/marketplace/orders/[orderId]/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['status']",
      'STATUSES.includes',
      "requireModuleContext('pos', 'pos', request)",
    ],
    label: 'Marketplace order status request validation and tenant binding',
  },
  {
    file: 'app/api/public/reviews/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['barbershopId', 'rating', 'comment', 'website']",
      'submit_public_review_with_token',
      'createHash',
    ],
    label: 'Public review request validation and one-time token RPC',
  },
  {
    file: 'app/api/_silentra-admin/subscription-requests/[requestId]/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['action', 'paymentLink', 'reason']",
      'assertSameOrigin(request)',
      'requirePlatformAdmin()',
    ],
    label: 'Manual billing admin request validation and authorization',
  },
  {
    file: 'app/api/marketing/campaigns/route.ts',
    markers: [
      "body?.triggerType === 'manual'",
      'requireModuleContext(',
      ".eq('barbershop_id', barbershopId)",
      "trigger_type: 'manual'",
    ],
    label: 'Manual marketing campaigns are plan-gated and tenant scoped',
  },
  {
    file: 'app/api/marketing/campaigns/[campaignId]/send/route.ts',
    markers: [
      'requireModuleContext',
      'reserve_marketing_campaign_send',
      'queueManualCampaignRecipients',
      'MARKETING_MONTHLY_QUOTA_REACHED',
    ],
    label: 'Manual campaign delivery authorization and atomic monthly quota',
  },
  {
    file: 'app/api/marketing/unsubscribe/route.ts',
    markers: [
      'verifyMarketingUnsubscribeToken',
      'email_unsubscribed_at: new Date().toISOString()',
      ".eq('barbershop_id', payload.barbershopId)",
    ],
    label: 'Signed tenant-scoped marketing unsubscribe endpoint',
  },
  {
    file: 'app/api/crm/clients/[clientId]/marketing-preference/route.ts',
    markers: [
      'requireModuleContext(',
      'readJsonObject(request',
      'confirmedByCustomer !== true',
      'email_preference_updated_by: context.userId',
      ".eq('barbershop_id', context.barbershopId)",
    ],
    label:
      'Staff marketing preference requires customer confirmation and tenant scope',
  },
  {
    file: 'app/api/barbershops/avatar/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['avatarUrl']",
      'requireTenantAuthorization(request',
      'expectedPath',
      ".eq('id', tenant.barbershopId)",
    ],
    label: 'Avatar update request validation and tenant-scoped storage path',
  },
  {
    file: 'app/api/marketplace/manage/settings/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['marketplaceSalesMode']",
      "requireModuleContext('pos', 'pos')",
      'MODES.includes',
    ],
    label: 'Marketplace settings request validation and tenant authorization',
  },
  {
    file: 'app/api/bookings/customer-profile/route.ts',
    markers: [
      'readJsonObject(request',
      'allowedKeys:',
      "'serviceQuantities'",
      "'bundleId'",
      "'bundlePrice'",
      "'bundleServiceIds'",
      'UUID_PATTERN.test(shopId)',
      'lookup_public_booking_customer',
      'verifyLookupToken',
      'createDecipheriv',
      'consume_public_rate_limit',
    ],
    label: 'Public booking customer profile request validation',
  },
  {
    file: 'app/api/loyalty/validate/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['identifier']",
      'consumePublicRateLimit',
      'validate_loyalty_redemption',
    ],
    label: 'Loyalty redemption validation request envelope and rate limit',
  },
  {
    file: 'app/api/loyalty/earning-rules/route.ts',
    markers: [
      "allowedKeys: ['name', 'serviceId', 'points', 'active']",
      "allowedKeys: ['id', 'name', 'points', 'active', 'serviceId']",
      ".eq('barbershop_id', barbershopId)",
      'uuid(body.serviceId)',
    ],
    label:
      'Loyalty earning rule create/update request validation and tenant binding',
  },
  {
    file: 'app/api/loyalty/rewards/route.ts',
    markers: [
      "allowedKeys: [ 'name', 'description', 'points_cost', 'pointsCost', 'reward_type', 'reward_value', 'active',",
      "allowedKeys: [ 'id', 'name', 'description', 'points_cost', 'pointsCost', 'reward_type', 'reward_value', 'active',",
      ".eq('barbershop_id', barbershopId)",
      'REWARD_TYPES.has',
    ],
    label: 'Loyalty reward create/update request validation and tenant binding',
  },
  {
    file: 'app/api/loyalty/redeem/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['slug', 'rewardId']",
      'getLoyaltyTenantBySlug',
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      'memberIdentity.id',
      'assertSameOrigin(request)',
    ],
    label:
      'Loyalty redemption requires customer Auth, AAL2 and tenant-scoped member identity',
  },
  {
    file: 'lib/loyalty/auth.ts',
    markers: [
      'getCustomerAuthContext(request)',
      "auth.nextLevel === 'aal2' && auth.currentLevel !== 'aal2'",
      'linkCustomerAuthIdentity(auth.userId, auth.email)',
      'admin.rpc(',
      "'link_loyalty_members_to_auth_identity'",
      ".eq('auth_user_id', auth.userId)",
      'LOYALTY_IDENTITY_CONFLICT',
      "from('loyalty_members')",
    ],
    label:
      'Loyalty member access is linked only to verified customer Auth email aliases and enforces AAL2',
  },
  {
    file: 'supabase/migrations/20261129235500_customer_loyalty_auth_identity.sql',
    markers: [
      'loyalty_members_one_active_auth_user_uidx',
      'REVOKE ALL ON FUNCTION public.join_loyalty_program(uuid, text, text)',
      'GRANT EXECUTE ON FUNCTION public.join_loyalty_program(uuid, text, text)',
      'join_loyalty_program_for_auth_user',
      'pg_advisory_xact_lock',
      'LOYALTY_EMAIL_NOT_VERIFIED',
      'private.attach_loyalty_member_auth_identity',
      'loyalty_members_attach_auth_identity',
      'link_loyalty_members_to_auth_identity',
      'normalized current and previous email aliases',
      'is_legacy_loyalty_identity_available',
      'get_legacy_loyalty_member',
      'auth.users AS auth_user',
      'public.users AS linked_profile',
      'public.loyalty_members AS linked_member',
      'member.auth_user_id IS NULL',
    ],
    label:
      'Loyalty membership migration enforces unique Auth identity enrollment and legacy identity linking',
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
    label:
      'Loyalty enrollment requires verified customer Auth identity and tenant checks',
  },
  {
    file: 'app/api/loyalty/redemption/recover/route.ts',
    markers: [
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      'identity.member.id',
      'decryptRedemptionSecret',
    ],
    label: 'Voucher recovery is limited to the exact authenticated member ID',
  },
  {
    file: 'app/api/customer-portal/request-code/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['email']",
      'consumePublicRateLimit',
      'normalizePortalEmail',
      'isCustomerAuthProfile(authUserId)',
    ],
    label: 'Customer portal OTP request validates customer account role and rate limits',
  },
  {
    file: 'app/api/customer-portal/verify-code/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['email', 'code', 'clientPlatform']",
      'normalizePortalEmail',
      "bodyResult.value.clientPlatform ?? 'web'",
      'auth.verifyOtp({',
      'isCustomerAuthProfile(data.user.id)',
      "auth.signOut({ scope: 'local' })",
      'mfaRequired',
      "'Cache-Control': 'no-store'",
    ],
    label:
      'Customer portal OTP verification requires a customer role and checks the MFA assurance level',
  },
  {
    file: 'app/api/customer-portal/appointments/route.ts',
    markers: [
      'async function GET__unobserved(request: Request)',
      'getPortalSession(request)',
      ".in('manual_email', session.emails)",
      ".in('client_id', clientIds)",
      "headers: { 'Cache-Control': 'no-store' }",
    ],
    label:
      'Customer booking history validates authenticated identity and verified email aliases',
  },
  {
    file: 'app/api/customer-portal/appointments/[appointmentId]/route.ts',
    markers: [
      'async function getAuthorizedAppointment( request: Request, appointmentId: string, )',
      'getPortalSession(request)',
      'ownsAppointment',
      'getAuthorizedAppointment( request, appointmentId,',
      ".eq('id', appointment.id)",
      'CUSTOMER_PORTAL_CANCEL_ERROR',
      'readJsonObject(request',
      "allowedKeys: ['date', 'slot', 'serviceId', 'professionalId']",
      'getAvailability(admin, appointment, date, serviceId, professionalId)',
      'getAvailability(admin, appointment, date, nextServiceId, nextProfessionalId)',
      'availableSlots',
      'CUSTOMER_PORTAL_RESCHEDULE_ERROR',
    ],
    label:
      'Customer booking actions accept the session token, verify appointment ownership and validate reschedule payloads',
  },
  {
    file: 'app/api/customer-portal/logout/route.ts',
    markers: [
      'POST__unobserved(request: Request)',
      'getPortalSession(request)',
      ".eq('id', session.id)",
      'clearPortalCookie()',
      "'Cache-Control': 'no-store'",
    ],
    label:
      'Customer portal logout revokes server-side session by validated session ID',
  },
  {
    file: 'app/api/loyalty/request-code/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['slug', 'email']",
      'consumePublicRateLimit',
      'getLoyaltyTenantBySlug',
    ],
    label: 'Loyalty OTP request validation and rate limiting',
  },
  {
    file: 'app/api/loyalty/verify-code/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['slug', 'email', 'code', 'name']",
      'consumePublicRateLimit',
      'getLoyaltyTenantBySlug',
    ],
    label: 'Loyalty OTP verification request validation and rate limiting',
  },
  {
    file: 'app/api/automations/rules/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['name', 'triggerType', 'conditions', 'actions', 'active']",
      'TRIGGERS.includes',
      'actions.length > 10',
      'requireModuleContext',
      ".eq('barbershop_id', barbershopId)",
    ],
    label: 'Automation rule request validation and tenant binding',
  },
  {
    file: 'app/api/barbershops/qr-code/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['slug', 'text']",
      'requireTenantAuthorization(request, QR_MANAGE_ROLES)',
      'planSupportsCustomSlug(plan)',
      'BarbershopStripeService.getEffectivePlan(tenant.userId)',
      'validatePublicProfileSlug(slug)',
    ],
    label: 'QR code settings request validation and tenant binding',
  },
  {
    file: 'app/api/loyalty/leave/route.ts',
    markers: [
      'readJsonObject(request',
      "allowedKeys: ['slug']",
      'getLoyaltyTenantBySlug(slug)',
      'resolveLoyaltyAuth(request, tenant.barbershopId)',
      "admin.rpc('leave_loyalty_program'",
      'identity.member.email',
      'assertSameOrigin(request)',
    ],
    label:
      'Loyalty exit requires customer Auth, AAL2 and the linked member identity',
  },

  {
    file: 'app/api/enterprise/inventory/route.ts',
    markers: [
      'readJsonObject(request',
      "'locationId',",
      'Number.isFinite(unitPrice)',
      ".eq('parent_barbershop_id', barbershopId)",
      ".eq('barbershop_id', barbershopId)",
    ],
    label: 'Inventory input validation and tenant-scoped location binding',
  },
  {
    file: 'app/api/enterprise/locations/route.ts',
    markers: [
      'readJsonObject(request',
      'allowedKeys: [',
      "'timezone',",
      "'weekly_schedule',",
      "'minimum_booking_notice_minutes',",
      "'create_location_atomic'",
      "'update_location_atomic'",
      ".eq('parent_barbershop_id', barbershopId)",
      "assertWithinLimit(plan, 'locations'",
      "requireModuleContext(\n      'multi_location',\n      'team',\n      request",
      'updates.active = body.active',
      "'Cache-Control': 'private, no-store'",
      'LOCATION_HAS_OPEN_CASH_SESSION',
    ],
    label:
      'Enterprise location creation, updates, deactivation guard, tenant binding and quota',
  },
  {
    file: 'app/api/enterprise/commissions/route.ts',
    markers: [
      'requireCommissionContext(request)',
      'scopedCommissionLocations(scope, requestedIds)',
      ".eq('barbershop_id', barbershopId)",
      'get_commission_dashboard_metrics',
      'commission_audit_events',
      'historicalLocationIds.includes(locationId)',
    ],
    label: 'Commission ledger reporting, location scoping and audit access',
  },
  {
    file: 'app/api/enterprise/pos/route.ts',
    markers: [
      'professionalId',
      'optionalUuid(item.professionalId)',
      'normalized.push({',
      "admin.rpc(\n      'create_pos_transaction_with_cash_session_and_payments_atomic'",
    ],
    label: 'POS commission professional attribution and server-side validation',
  },
  {
    file: 'supabase/migrations/20261213033711_commission_pos_attribution.sql',
    markers: [
      'Professional does not belong to this barbershop or is inactive',
      'Professional is not assigned to this sale location',
      "'professional_id', nullif(submitted.item->>'professionalId'",
    ],
    label: 'Database-enforced commission attribution and location integrity',
  },

  {
    file: 'lib/barbershops/public-profile.ts',
    markers: ["return plan === 'pro' || plan === 'enterprise';"],
    label: 'Custom public URLs are available to Pro and Enterprise plans',
  },
  {
    file: 'app/api/barbershops/public-profile/route.ts',
    markers: [
      'readJsonObject(request',
      'maxBytes: 8 * 1024',
      'allowedKeys: [',
      'const canCustomizeSlug = planSupportsCustomSlug(plan);',
      'planSupportsCustomSlug(plan)',
    ],
    label:
      'Public URL changes require server-verified Pro or Enterprise entitlement',
  },
  {
    file: 'app/api/silentra-admin/loyalty/points/route.ts',
    markers: [
      "'admin_grant_loyalty_points_by_email'",
      "error.code === 'P0002'",
      'requirePlatformAdmin()',
    ],
    label: 'Platform-admin loyalty points API uses the protected points RPC',
  },
  {
    file: 'supabase/migrations/20261101190526_fix_admin_loyalty_grant_return_types.sql',
    markers: [
      'v_shop.name::text',
      "set search_path = ''",
      'revoke all on function public.admin_grant_loyalty_points_by_email',
      'grant execute on function public.admin_grant_loyalty_points_by_email',
      'to service_role;',
    ],
    label:
      'Admin loyalty grant RPC returns explicit types and is service-role-only',
  },
  {
    file: 'app/api/loyalty/route.ts',
    markers: [
      'readJsonObject(request',
      "'points_per_euro',",
      "'referralPoints',",
      "typeof body.enabled !== 'boolean'",
      ".eq('barbershop_id', barbershopId)",
    ],
    label: 'Loyalty settings request validation and tenant binding',
  },
];

function markerMatchesSource(source, marker) {
  let pattern = '';
  let quote = '';
  let escaped = false;
  const escape = (character) =>
    '\\.^$*+?()[]{}|'.includes(character) ? '\\' + character : character;

  for (let index = 0; index < marker.length; index += 1) {
    const character = marker[index];

    if (quote) {
      pattern += escape(character);
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = '';
      continue;
    }

    if (character === "'" || character === '"' || character === '\`') {
      quote = character;
      pattern += escape(character);
      continue;
    }

    if (/\s/.test(character)) {
      let nextIndex = index + 1;
      while (nextIndex < marker.length && /\s/.test(marker[nextIndex])) {
        nextIndex += 1;
      }
      const previous = marker[index - 1];
      const next = marker[nextIndex];
      pattern +=
        (previous && /[()[\]{},.:]/.test(previous)) ||
        (next && /[()[\]{},.:]/.test(next))
          ? '\\s*'
          : '\\s+';
      index = nextIndex - 1;
      continue;
    }

    if (character === ',') {
      let nextIndex = index + 1;
      while (nextIndex < marker.length && /\s/.test(marker[nextIndex])) {
        nextIndex += 1;
      }
      if (nextIndex >= marker.length || /[)\]}]/.test(marker[nextIndex] ?? '')) {
        pattern += ',?';
        index = nextIndex - 1;
        continue;
      }
    }

    if (')]}'.includes(character)) pattern += ',?\\s*';
    pattern += escape(character);
    if ('[({:'.includes(character)) pattern += '\\s*';
  }

  return new RegExp(pattern).test(source);
}

for (const check of requestValidationChecks) {
  const source = readFileSync(check.file, 'utf8');
  for (const marker of check.markers) {
    if (!markerMatchesSource(source, marker)) {
      findings.push(`${check.label}: missing guard ${marker} in ${check.file}`);
    }
  }
}

const routeSecurityChecks = [
  {
    file: 'services/billing/plan-access.guard.ts',
    markers: [
      'getAccessPlanForRequest(',
      'getCurrentUser(request)',
      'SubscriptionService.getAccessContextForUser(',
      'permissionKeys,',
    ],
    label:
      'Request-aware plan guard supports mobile Bearer tokens without changing cookie callers',
  },
  {
    file: 'services/modules/authorization.ts',
    markers: [
      'request?: Request',
      'getAccessPlanForRequest(request, acceptedPermissions)',
      'PERMISSION_ALIASES:',
      "clients: ['clients']",
    ],
    label:
      'Module authorization supports request-bound client access and preserved member permissions',
  },
  {
    file: 'app/api/crm/clients/route.ts',
    markers: [
      "requireModuleContext('clients', 'clients', req)",
      ".eq('barbershop_id', tenant.barbershopId)",
      ".eq('role', 'client')",
      "const search = url.searchParams.get('search')?.trim().slice(0, 80)",
      'Cache-Control',
    ],
    label:
      'Mobile client directory requires authenticated tenant, module permission and bounded search',
  },
  {
    file: 'app/api/crm/clients/[clientId]/route.ts',
    markers: [
      "requireModuleContext('clients', 'clients', req)",
      'UUID_PATTERN.test(clientId)',
      ".eq('barbershop_id', t.barbershopId)",
      ".eq('role', 'client')",
      'services(name,price), professionals(name)',
      'Cache-Control',
    ],
    label:
      'Client details and history are tenant-scoped and protected by plan/module permission',
  },

  {
    file: 'lib/marketing/resend-webhook.ts',
    markers: [
      "contentType !== 'application/json'",
      'const maxBodyBytes = 64 * 1024',
      'request.body?.getReader()',
      'totalBytes > maxBodyBytes',
      'reader.cancel()',
      'contentLength > maxBodyBytes',
      'Array.isArray(payload)',
      "errorType: error instanceof Error ? error.name : 'UnknownError'",
    ],
    label:
      'Resend webhook bounded payload parsing and non-sensitive error logging',
  },

  {
    file: 'app/api/stripe/subscription/route.ts',
    markers: [
      'sessionUserId !== userId',
      'expectedCustomerId !== sessionCustomerId',
      'stripeSubscriptionCustomerId !== sessionCustomerId',
      'previousCustomerId !== sessionCustomerId',
    ],
    label: 'Checkout Session ownership binding',
  },
  {
    file: 'lib/auth.ts',
    markers: [
      'createAdminClient().auth.admin.mfa.listFactors({',
      'userId: user.id',
      "factor.status === 'verified'",
      "claimsResult.data?.claims?.aal !== 'aal2'",
      'supabase.auth.mfa.getAuthenticatorAssuranceLevel()',
      "assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2'",
      'if (authHeader !== null)',
      'const bearerMatch =',
      'getRequestHeaders()',
      'await getRequestHeaders()',
      'if (!token) return null',
    ],
    label:
      'Bearer and cookie auth reject MFA-enabled sessions until AAL2 is verified',
  },
  {
    file: 'lib/security/tenant-guard.ts',
    markers: [
      'requireScopedTenantAuthorization(options.request, allowedRoles)',
      'if (options.allowPublicTenant)',
      ".from('barbershops')",
      ".eq('id', barbershopId)",
      'access.barbershopId !== barbershopId',
    ],
    label:
      'Authenticated tenant guard delegates to centralized Enterprise scope authorization and preserves public-tenant mode',
  },
  {
    file: 'app/api/notifications/email/route.ts',
    markers: [
      'getCurrentUser(request)',
      'request,',
      'requireTenantAuthorization({',
    ],
    label:
      'Notification API retains the same MFA-aware request identity through tenant validation',
  },
  {
    file: 'services/billing/api-guard.ts',
    markers: ['getCurrentUser(request)', 'if (!user)'],
    label: 'Plan feature API guard uses the shared MFA-aware identity resolver',
  },
  {
    file: 'lib/internal/platform-admin.ts',
    markers: [
      'getCurrentUser()',
      'SILENTRA_PLATFORM_ADMIN_USER_ID',
      'SILENTRA_PLATFORM_ADMIN_EMAIL',
    ],
    label:
      'Platform admin context uses shared MFA-aware identity resolver and explicit allowlist',
  },
  {
    file: 'services/billing/plan-access.guard.ts',
    markers: ['getCurrentUser(request)', 'const userId = user?.id ?? null'],
    label:
      'Shared plan/module guard delegates cookie and Bearer assurance to the common resolver',
  },
  {
    file: 'services/billing/module-guard.ts',
    markers: [
      'requireModuleFeature(feature: FeatureKey, request?: Request)',
      'getAccessPlanForRequest(request)',
    ],
    label: 'Module feature API guard validates the actual request AAL',
  },
  {
    file: 'app/api/modules/access/route.ts',
    markers: [
      'requireTenantAuthorization({ request })',
      'requireModuleFeature(feature, request)',
      'requireModuleFeature(feature, request);',
    ],
    label: 'Module access API validates cookie and Bearer MFA assurance',
  },
  {
    file: 'app/api/crm/tags/route.ts',
    markers: [
      'async function GET__unobserved(request: Request)',
      'async function POST__unobserved(request: Request)',
      'async function PATCH__unobserved(request: Request)',
      'async function DELETE__unobserved(request: Request)',
      'requireModuleContext(',
      'request,',
    ],
    label:
      'CRM tags API passes request context through the MFA-aware module guard',
  },
  {
    file: 'lib/supabase/proxy.ts',
    markers: [
      'exactMfaProtectedApiRoutes',
      'mfaProtectedApiPrefixes',
      'isMfaProtectedApi',
      'isMarketplaceOrderManagementApi',
      "!pathname.startsWith('/api/marketplace/orders/track')",
      "'/api/stripe/embedded-checkout'",
      "'/api/modules/access'",
      "'/api/support/conversations'",
      "'/api/crm/tags'",
      "'/api/crm/clients'",
      "'/api/analytics'",
      "'/api/appointments'",
      "'/api/stripe/subscription'",
      "'/api/modules/access'",
      "'/api/support/conversations'",
      "'/api/crm/tags'",
      "'/api/crm/clients'",
      "'/api/analytics'",
      "'/api/appointments'",
      "'/api/stripe/subscription'",
      "code: 'MFA_REQUIRED'",
      "code: 'MFA_CHECK_FAILED'",
    ],
    label:
      'Cookie-auth private API routes require AAL2 without blanket-blocking public routes',
  },
  {
    file: 'middleware.ts',
    markers: [
      "'/api/billing/:path*'",
      "'/api/team/:path*'",
      "'/api/appointments/:path*'",
      "'/api/marketplace/orders/:path*'",
      "'/api/stripe/embedded-checkout'",
      "'/api/stripe/cancel'",
      "'/api/onboarding/join'",
    ],
    label:
      'Private API matcher explicitly excludes broad public API and webhook namespaces',
  },
  {
    file: 'supabase/migrations/20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql',
    markers: [
      'private.current_session_meets_mfa_assurance()',
      'SECURITY DEFINER',
      "SET search_path = ''",
      "factor.status::text = 'verified'",
      "auth.jwt() ->> 'aal', '') = 'aal2'",
      'AS RESTRICTIVE',
      'TO authenticated',
      'public.%I',
      "'appointments'",
      "'automation_rules'",
      "'barbershops'",
      "'customers'",
      "'loyalty_accounts'",
      "'marketplace_orders'",
      "'onboarding_drafts'",
      'services/shops are deliberately excluded',
      "'users'",
      "'subscriptions'",
    ],
    label:
      'RLS enforces AAL2 for verified MFA factors only and preserves existing access for other users',
  },
  {
    file: 'app/api/stripe/update-plan/route.ts',
    markers: [
      'getCurrentUser(request)',
      'BillingService.assertBillingOwner(user.id)',
    ],
    label:
      'Stripe plan mutation requires MFA-aware identity and billing ownership',
  },
  {
    file: 'app/api/billing/manual-checkout/route.ts',
    markers: ['getCurrentUser(request)', 'assertSameOrigin(request)'],
    label:
      'Manual checkout requires MFA-aware identity and same-origin validation',
  },
  {
    file: 'app/api/team/members/route.ts',
    markers: [
      'getCurrentUser(request)',
      "supabase.rpc('update_barbershop_member'",
      "supabase.rpc('remove_barbershop_member'",
    ],
    label: 'Team role and membership mutations require MFA-aware identity',
  },
  {
    file: 'app/api/barbershops/public-profile/route.ts',
    markers: [
      'getCurrentUser(request)',
      'BarbershopStripeService.getTenantContext(user.id)',
    ],
    label:
      'Barbershop public profile management requires MFA-aware owner identity',
  },
  {
    file: 'app/api/barbershops/[barbershopId]/professionals/route.ts',
    markers: [
      'getCurrentUser(request)',
      'create_professional_with_plan_quota',
      'canManageProfessionals(',
    ],
    label:
      'Professional creation requires MFA-aware identity, tenant permission and plan quota',
  },
  {
    file: 'app/api/dashboard/custom-website/route.ts',
    markers: ['getOwnerContext(request)', 'getCurrentUser(request)'],
    label: 'Custom website management requires MFA-aware owner identity',
  },
  {
    file: 'app/api/stripe/embedded-checkout/route.ts',
    markers: [
      'getCurrentUser(request)',
      'verifyCheckoutIntent(checkoutToken)',
      'assertSameOrigin(request)',
    ],
    label:
      'Embedded Stripe checkout requires MFA-aware identity and signed checkout intent',
  },
  {
    file: 'app/api/dashboard/customizations/route.ts',
    markers: ['getContext(request)', 'getCurrentUser(request)'],
    label: 'Dashboard customization CRUD requires MFA-aware identity',
  },
  {
    file: 'app/api/dashboard/barbershop-deletion/request-code/route.ts',
    markers: [
      'getCurrentUser(request)',
      'verifyAccountPassword(user.email, password, captchaToken)',
      'sendBarbershopDeletionCodeEmail',
    ],
    label:
      'Barbershop deletion request requires MFA-aware identity, password and email code',
  },
  {
    file: 'app/api/dashboard/barbershop-deletion/request-code/route.ts',
    markers: [
      'getCurrentUser(request)',
      'const passwordValid = await verifyAccountPassword(',
      'sendBarbershopDeletionCodeEmail',
    ],
    label:
      'Barbershop deletion request requires MFA-aware identity, password and email code',
  },
  {
    file: 'app/api/dashboard/barbershop-deletion/confirm/route.ts',
    markers: [
      'getCurrentUser(request)',
      'verifyAccountPassword(user.email, password, captchaToken)',
      'hashBarbershopDeletionCode',
    ],
    label:
      'Barbershop deletion confirmation requires MFA-aware identity, password and email code',
  },
  {
    file: 'app/api/support/conversations/route.ts',
    markers: [
      'getCustomerContext(request)',
      'getCurrentUser(request)',
      "profile.role !== 'owner'",
    ],
    label: 'Support conversations require MFA-aware owner identity',
  },
  {
    file: 'app/api/messages/birthdays/route.ts',
    markers: ['requireModuleContext(', "'marketing',", 'request,'],
    label:
      'Birthday campaign management passes request identity to the MFA-aware module guard',
  },
  {
    file: 'lib/security/public-rate-limit.ts',
    markers: ['isIP(real)', 'filter((value) => isIP(value))', '.at(-1)'],
    label: 'Spoof-resistant client IP rate limiting',
  },
  {
    file: 'lib/security/public-rate-limit.ts',
    markers: [
      "process.env.NODE_ENV === 'development'",
      'consumeInMemoryRateLimit',
      'return consumeInMemoryRateLimit(localKey, limit, windowSeconds);',
      'const admin = createAdminClient();',
      "admin.rpc('consume_public_rate_limit'",
      'getRateLimitSecret()',
    ],
    label:
      'Development-only in-memory fallback preserves persistent production rate limiting',
  },
  {
    file: 'scripts/qa/env-check.mjs',
    markers: [
      "'RATE_LIMIT_SECRET'",
      "name === 'RATE_LIMIT_SECRET' && value.length < 32",
    ],
    label: 'Rate limit secret environment validation',
  },
  {
    file: 'supabase/migrations/20261013141402_grant_public_rate_limit_service_role.sql',
    markers: [
      'public.consume_public_rate_limit(text, integer, integer)',
      'to service_role;',
    ],
    label: 'Public rate-limit RPC service-role permission',
  },
  {
    file: 'app/api/enterprise/commissions/rules/route.ts',
    markers: [
      'readJsonObject(request',
      "requireCommissionContext(request, 'commission_rules')",
      'canReadCommissionLocation',
      'barbershop_id: barbershopId',
      'updated_by: userId',
      "'Invalid commission rule'",
    ],
    label:
      'Commission rule validation, authorisation and tenant/location binding',
  },
  {
    file: 'supabase/migrations/20261013141420_harden_public_security_definer_privileges.sql',
    markers: [
      "'public.create_professional_with_quota(uuid, uuid, text, numeric, boolean)'",
      'REVOKE ALL ON FUNCTION %s FROM public, anon, authenticated',
      'ALTER FUNCTION %s SET search_path = public',
      'pg_catalog.to_regprocedure',
      'Intentional public review-submission RPC',
    ],
    label: 'Public SECURITY DEFINER RPC privilege hardening',
  },
];

const mfaRlsMigration = execFileSync(
  'git',
  [
    'show',
    'HEAD:supabase/migrations/20261202211956_enforce_mfa_assurance_for_authenticated_rls.sql',
  ],
  { encoding: 'utf8' },
);
const protectedTableList =
  mfaRlsMigration.match(
    /protected_tables text\[\] := ARRAY\[([\s\S]*?)\];/,
  )?.[1] ?? '';
const protectedTables = [...protectedTableList.matchAll(/'([^']+)'/g)].map(
  (match) => match[1],
);
if (new Set(protectedTables).size !== protectedTables.length) {
  findings.push('MFA RLS protected table list must not contain duplicates');
}
const requiredPrivateTables = [
  'advanced_report_configs',
  'appointments',
  'automation_rules',
  'automation_runs',
  'barbershop_billing_accounts',
  'barbershop_dashboard_customizations',
  'barbershop_deletion_verifications',
  'barbershop_growth_recommendation_completions',
  'barbershop_invite_codes',
  'barbershop_landing_pages',
  'barbershop_member_permissions',
  'barbershop_period_reports',
  'barbershop_plan_assignments',
  'barbershops',
  'billing_documents',
  'client_notes',
  'client_plan_payments',
  'client_plans',
  'commissions',
  'custom_website_access_grants',
  'custom_website_requests',
  'customer_calendar_feeds',
  'customer_notification_subscriptions',
  'customer_segments',
  'customer_tag_assignments',
  'customer_tags',
  'customers',
  'dashboard_notifications',
  'inventory_movements',
  'inventory_products',
  'location_members',
  'locations',
  'loyalty_accounts',
  'loyalty_redemptions',
  'loyalty_rewards',
  'loyalty_settings',
  'loyalty_transactions',
  'marketing_campaign_recipients',
  'marketing_campaigns',
  'marketing_delivery_events',
  'marketplace_order_events',
  'marketplace_order_items',
  'marketplace_orders',
  'onboarding_drafts',
  'pos_transaction_items',
  'pos_transactions',
  'professionals',
  'schedule_blocks',
  'staff_permissions',
  'subscription_requests',
  'subscriptions',
  'users',
];
const missingPrivateTables = requiredPrivateTables.filter(
  (table) => !protectedTables.includes(table),
);
if (missingPrivateTables.length) {
  findings.push(
    `MFA RLS missing private tenant tables: ${missingPrivateTables.join(', ')}`,
  );
}
for (const publicTable of ['reviews', 'services', 'shops']) {
  if (protectedTables.includes(publicTable)) {
    findings.push(
      `MFA RLS must not block anonymous public discovery: ${publicTable}`,
    );
  }
}
for (const marker of [
  "ARRAY['services', 'shops']",
  'FOR INSERT TO authenticated',
  'FOR UPDATE TO authenticated',
  'FOR DELETE TO authenticated',
]) {
  if (!mfaRlsMigration.includes(marker)) {
    findings.push(
      `MFA RLS must preserve public SELECT while restricting writes: ${marker}`,
    );
  }
}

for (const check of routeSecurityChecks) {
  const source = execFileSync('git', ['show', `HEAD:${check.file}`], {
    encoding: 'utf8',
  });
  for (const marker of check.markers) {
    if (!markerMatchesSource(source, marker)) {
      findings.push(`${check.label}: missing guard ${marker} in ${check.file}`);
    }
  }
}

if (findings.length) {
  console.error('Static security audit failed:');
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(
  `Static security audit passed (${sourceFiles.length} tracked source files checked).`,
);
