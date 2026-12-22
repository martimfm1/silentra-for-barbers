import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Enterprise pricing is quote-only. Never expose catalogue values or amounts publicly.
async function GET__unobserved() {
  return NextResponse.json(
    { available: false, mode: 'quote_only' },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}

export const GET = withApiObservability(
  '/api/public/enterprise-pricing',
  GET__unobserved,
);
