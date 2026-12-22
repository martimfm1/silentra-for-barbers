import { NextResponse } from 'next/server';

const STATUS_CODES: Record<number, string> = {
  400: 'INVALID_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'RESOURCE_NOT_FOUND',
  409: 'BOOKING_CONFLICT',
  410: 'RESOURCE_EXPIRED',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

export async function normalizeVersionedBookingResponse(
  response: Response,
): Promise<Response> {
  const payload = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const headers = new Headers();
  for (const name of [
    'cache-control',
    'retry-after',
    'x-content-type-options',
  ]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('Cache-Control', headers.get('Cache-Control') ?? 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');

  if (!response.ok) {
    return NextResponse.json(
      {
        success: false,
        code:
          typeof payload.code === 'string'
            ? payload.code
            : (STATUS_CODES[response.status] ?? 'REQUEST_FAILED'),
        error:
          typeof payload.error === 'string'
            ? payload.error
            : 'The booking request could not be completed.',
      },
      { status: response.status, headers },
    );
  }
  return NextResponse.json(
    { success: true, ...payload },
    { status: response.status, headers },
  );
}
