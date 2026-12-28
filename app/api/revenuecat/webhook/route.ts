import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { constantTimeSecretMatch } from '@/lib/security/secret-comparison';
import { readJsonObject } from '@/lib/security/request-validation';
import { PaymentModeService } from '@/services/billing/payment-mode.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RevenueCatEvent = {
  id?: unknown;
  type?: unknown;
  app_user_id?: unknown;
  original_app_user_id?: unknown;
  product_id?: unknown;
  store?: unknown;
  environment?: unknown;
  event_timestamp_ms?: unknown;
  expiration_at_ms?: unknown;
  entitlement_ids?: unknown;
};

function boundedString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= max
    ? normalized
    : null;
}

function safeTimestamp(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0
    ? value
    : null;
}

async function POST__unobserved(request: Request) {
  const expectedSecret = process.env.REVENUECAT_WEBHOOK_AUTH_TOKEN;
  const authorization = request.headers.get('authorization');
  const suppliedSecret = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null;

  if (!constantTimeSecretMatch(suppliedSecret, expectedSecret)) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const body = await readJsonObject(request, {
    allowedKeys: ['event'],
    maxBytes: 32 * 1024,
  });
  if (!body.ok) return body.response;

  const event =
    body.value.event &&
    typeof body.value.event === 'object' &&
    !Array.isArray(body.value.event)
      ? (body.value.event as RevenueCatEvent)
      : null;

  const eventId = boundedString(event?.id, 255);
  const eventType = boundedString(event?.type, 80);
  const store = boundedString(event?.store, 40)?.toUpperCase() ?? null;
  const environment =
    boundedString(event?.environment, 40)?.toUpperCase() ?? null;

  if (!event || !eventId || !eventType || store !== 'STRIPE' || !environment) {
    return NextResponse.json(
      { error: 'Invalid RevenueCat Stripe event.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const entitlementIds = Array.isArray(event.entitlement_ids)
    ? event.entitlement_ids
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 255)
        .slice(0, 50)
    : [];

  let paymentMode: 'MANUAL' | 'STRIPE';
  try {
    paymentMode = await PaymentModeService.getPaymentMode();
  } catch {
    return NextResponse.json(
      { error: 'Billing mode unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Stripe webhooks remain the financial source of truth. RevenueCat events
  // are persisted as an idempotent audit mirror and never grant access while
  // the platform is in MANUAL mode.
  const processingStatus =
    paymentMode === 'MANUAL' ? 'ignored_manual_mode' : 'audit_only';

  const { data, error } = await createAdminClient()
    .from('revenuecat_webhook_events')
    .upsert(
      {
        event_id: eventId,
        event_type: eventType,
        app_user_id: boundedString(event.app_user_id, 255),
        original_app_user_id: boundedString(event.original_app_user_id, 255),
        product_id: boundedString(event.product_id, 255),
        store,
        environment,
        event_timestamp_ms: safeTimestamp(event.event_timestamp_ms),
        expiration_at_ms: safeTimestamp(event.expiration_at_ms),
        entitlement_ids: entitlementIds,
        processing_status: processingStatus,
      },
      { onConflict: 'event_id', ignoreDuplicates: true },
    )
    .select('event_id')
    .maybeSingle();

  if (error) {
    console.error('[REVENUECAT_WEBHOOK_STORE_FAILED]', error.code ?? 'UNKNOWN');
    return NextResponse.json(
      { error: 'Could not store RevenueCat event.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      received: true,
      duplicate: !data,
      processingStatus,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const POST = withApiObservability(
  '/api/revenuecat/webhook',
  POST__unobserved,
);
