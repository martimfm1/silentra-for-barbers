import { NextResponse } from 'next/server';
import { normalizeVersionedBookingResponse } from '@/lib/bookings/versioned-api-response';
import { createAdminClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/security/request-validation';
import { POST as joinSharedWaitlist } from '@/app/api/shops/[id]/waitlist/route';

export const runtime = 'nodejs';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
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
  const parsed = await readJsonObject(request, {
    maxBytes: 8 * 1024,
    allowedKeys: [
      'serviceId',
      'professionalId',
      'locationId',
      'date',
      'preferredTimeStart',
      'preferredTimeEnd',
      'customerName',
      'customerEmail',
      'customerPhone',
      'consent',
    ],
  });
  if (!parsed.ok) return normalizeVersionedBookingResponse(parsed.response);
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
  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.delete('content-length');
  forwardedHeaders.delete('host');
  const forwarded = new Request(request.url, {
    method: 'POST',
    headers: forwardedHeaders,
    body: JSON.stringify({ ...parsed.value, integrationKey: publicKey }),
  });
  return normalizeVersionedBookingResponse(
    await joinSharedWaitlist(forwarded, {
      params: Promise.resolve({ id: integration.shop_id }),
    }),
  );
}
