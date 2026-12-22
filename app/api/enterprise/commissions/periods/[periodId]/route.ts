import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { moduleErrorResponse } from '@/services/modules/authorization';
import {
  requireCommissionContext,
  canReadCommissionLocation,
} from '@/lib/commissions/server';

export const runtime = 'nodejs';
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
type RouteContext = { params: Promise<{ periodId: string }> };

async function PATCH__unobserved(request: Request, context: RouteContext) {
  try {
    const parsed = await readJsonObject(request, {
      maxBytes: 2 * 1024,
      allowedKeys: ['action'],
    });
    if (!parsed.ok) return parsed.response;
    const action = parsed.value.action;
    if (action !== 'approve' && action !== 'pay') {
      return NextResponse.json(
        { error: 'Invalid commission period action' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }
    const permission =
      action === 'approve' ? 'commission_approve' : 'commission_pay';
    const { admin, barbershopId, userId, scope } =
      await requireCommissionContext(request, permission);
    const { periodId } = await context.params;
    if (!UUID_PATTERN.test(periodId))
      return NextResponse.json(
        { error: 'Invalid period identifier' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    const { data: period, error: periodError } = await admin
      .from('commission_periods')
      .select('id,location_id,status')
      .eq('id', periodId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (periodError) throw periodError;
    if (!period || !canReadCommissionLocation(scope, period.location_id)) {
      return NextResponse.json(
        { error: 'Commission period not found' },
        { status: 404, headers: PRIVATE_HEADERS },
      );
    }
    const { data, error } = await admin.rpc(
      'transition_commission_period_atomic',
      {
        p_period_id: periodId,
        p_barbershop_id: barbershopId,
        p_actor_id: userId,
        p_action: action,
      },
    );
    if (error) {
      if (/COMMISSION_PERIOD_INVALID_TRANSITION/i.test(error.message)) {
        return NextResponse.json(
          { error: 'This period cannot move to the requested state' },
          { status: 409, headers: PRIVATE_HEADERS },
        );
      }
      throw error;
    }
    return NextResponse.json({ period: data }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update commission period' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
export const PATCH = withApiObservability(
  '/api/enterprise/commissions/periods/[periodId]',
  PATCH__unobserved,
);
