import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  requireTenantAuthorization,
  tenantAuthorizationResponse,
} from '@/lib/security/tenant-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RECOMMENDATION_KEYS = new Set([
  'online-booking',
  'reminders',
  'customer-contacts',
  'share-page',
  'service-menu',
  'auto-confirm',
  'marketplace',
  'team-capacity',
]);

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

async function GET__unobserved() {
  try {
    const tenant = await requireTenantAuthorization();
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('barbershop_growth_recommendation_completions')
      .select('recommendation_key')
      .eq('barbershop_id', tenant.barbershopId);

    if (error) {
      console.error('[GROWTH_RECOMMENDATIONS_READ]', {
        code: error.code ?? 'UNKNOWN',
      });
      return jsonError('Não foi possível carregar as recomendações.', 503);
    }

    return NextResponse.json(
      {
        data: {
          completedKeys: (data ?? []).map((row) => row.recommendation_key),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = tenantAuthorizationResponse(error);
    if (response) return response;
    console.error('[GROWTH_RECOMMENDATIONS_READ]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível carregar as recomendações.', 500);
  }
}

async function POST__unobserved(request: Request) {
  try {
    const bodyResult = await readJsonObject(request, {
      maxBytes: 1024,
      allowedKeys: ['key'],
    });
    if (!bodyResult.ok) return bodyResult.response;

    const key =
      typeof bodyResult.value.key === 'string' ? bodyResult.value.key : '';
    if (!RECOMMENDATION_KEYS.has(key)) {
      return jsonError('Recomendação inválida.', 400);
    }

    const tenant = await requireTenantAuthorization();
    const admin = createAdminClient();
    const { error } = await admin
      .from('barbershop_growth_recommendation_completions')
      .upsert(
        {
          barbershop_id: tenant.barbershopId,
          recommendation_key: key,
          completed_by: tenant.userId,
        },
        {
          onConflict: 'barbershop_id,recommendation_key',
          ignoreDuplicates: true,
        },
      );

    if (error) {
      console.error('[GROWTH_RECOMMENDATIONS_COMPLETE]', {
        code: error.code ?? 'UNKNOWN',
      });
      return jsonError('Não foi possível concluir a recomendação.', 503);
    }

    return NextResponse.json(
      { success: true, data: { key } },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = tenantAuthorizationResponse(error);
    if (response) return response;
    console.error('[GROWTH_RECOMMENDATIONS_COMPLETE]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError('Não foi possível concluir a recomendação.', 500);
  }
}

export const GET = withApiObservability(
  '/api/dashboard/growth-recommendations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/dashboard/growth-recommendations',
  POST__unobserved,
);
