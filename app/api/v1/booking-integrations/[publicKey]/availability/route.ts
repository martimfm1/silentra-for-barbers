import { NextResponse } from 'next/server';
import { normalizeVersionedBookingResponse } from '@/lib/bookings/versioned-api-response';
import { createAdminClient } from '@/lib/supabase/admin';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { GET as getSharedBookingAvailability } from '@/app/api/shops/[id]/booking-data/route';

export const runtime = 'nodejs';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ publicKey: string }> },
) {
  const { publicKey } = await params;
  if (!UUID_PATTERN.test(publicKey))
    return NextResponse.json(
      {
        success: false,
        code: 'INTEGRATION_NOT_FOUND',
        error: 'Integration not found.',
      },
      { status: 404 },
    );
  const admin = createAdminClient();
  const { data: integration, error } = await admin
    .from('booking_integrations')
    .select('shop_id')
    .eq('public_key', publicKey)
    .eq('active', true)
    .maybeSingle();
  if (error || !integration)
    return NextResponse.json(
      {
        success: false,
        code: 'INTEGRATION_NOT_FOUND',
        error: 'Integration not found.',
      },
      { status: 404 },
    );
  try {
    const allowed = await consumePublicRateLimit(
      request,
      'enterprise-booking-availability-v1',
      publicKey,
      120,
      600,
    );
    if (!allowed)
      return NextResponse.json(
        {
          success: false,
          code: 'RATE_LIMITED',
          error: 'Too many availability requests.',
        },
        {
          status: 429,
          headers: { 'Retry-After': '600', 'Cache-Control': 'no-store' },
        },
      );
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'RATE_LIMIT_UNAVAILABLE',
        error: 'Booking availability is temporarily unavailable.',
      },
      { status: 503 },
    );
  }
  const url = new URL(request.url);
  url.searchParams.set('integrationKey', publicKey);
  const forwarded = new Request(url, {
    method: 'GET',
    headers: request.headers,
  });
  return normalizeVersionedBookingResponse(
    await getSharedBookingAvailability(forwarded, {
      params: Promise.resolve({ id: integration.shop_id }),
    }),
  );
}
