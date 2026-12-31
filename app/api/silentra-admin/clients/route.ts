import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function denyCustomerDirectory__unobserved() {
  try {
    await requirePlatformAdmin();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Not found' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      ok: false,
      error:
        'A consulta e edição de dados pessoais de clientes está desativada no Silentra Admin.',
    },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}

// Customer-level PII is intentionally unavailable to the platform admin.
// Keep the routes as explicit denials so stale clients cannot read or mutate it.
export const GET = withApiObservability(
  '/api/silentra-admin/clients',
  denyCustomerDirectory__unobserved,
);
export const PATCH = withApiObservability(
  '/api/silentra-admin/clients',
  denyCustomerDirectory__unobserved,
);
