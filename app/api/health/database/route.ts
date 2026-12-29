import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function GET__unobserved() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        ok: false,
        service: 'silentra-for-barbers-database',
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  }

  try {
    const endpoint = new URL('/rest/v1/barbershops', supabaseUrl);
    endpoint.searchParams.set('select', 'id');
    endpoint.searchParams.set('limit', '1');

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });

    const healthy = response.ok;

    return NextResponse.json(
      {
        ok: healthy,
        service: 'silentra-for-barbers-database',
        status: healthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
      },
      {
        status: healthy ? 200 : 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        service: 'silentra-for-barbers-database',
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  }
}

export const GET = withApiObservability(
  '/api/health/database',
  GET__unobserved,
);
