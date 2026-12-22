import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { moduleErrorResponse } from '@/services/modules/authorization';
import {
  requireCommissionContext,
  scopedCommissionLocations,
} from '@/lib/commissions/server';

export const runtime = 'nodejs';
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function emptyMetrics() {
  return {
    overview: {
      posRevenue: 0,
      grossAmount: 0,
      discountAmount: 0,
      commissionAmount: 0,
      pending: 0,
      approved: 0,
      paid: 0,
      netRevenue: 0,
    },
    professionals: [],
    locations: [],
    monthly: [],
  };
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, scope } =
      await requireCommissionContext(request);
    const params = new URL(request.url).searchParams;
    const isDateOnly = (value: string | null): value is string => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(value + 'T00:00:00.000Z');
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    };
    const today = new Date().toISOString().slice(0, 10);
    const fromParam = params.get('from');
    const toParam = params.get('to');
    if (
      (fromParam && !isDateOnly(fromParam)) ||
      (toParam && !isDateOnly(toParam))
    ) {
      return NextResponse.json(
        { error: 'Invalid commission date range' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }
    const to = toParam ?? today;
    const from =
      fromParam ??
      new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
    const rangeDays =
      (Date.parse(to + 'T00:00:00.000Z') -
        Date.parse(from + 'T00:00:00.000Z')) /
      86_400_000;
    if (from > to || rangeDays > 366) {
      return NextResponse.json(
        { error: 'Commission date range must be between 1 and 367 days' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }

    const requestedIds = (params.get('locationIds') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    if (requestedIds.some((id) => !UUID_PATTERN.test(id))) {
      return NextResponse.json(
        { error: 'Location identifier is invalid' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }
    const visibleIds = scopedCommissionLocations(scope, requestedIds);
    if (
      requestedIds.length &&
      (visibleIds?.length ?? 0) !== new Set(requestedIds).size
    ) {
      return NextResponse.json(
        { error: 'You do not have access to one or more locations' },
        { status: 403, headers: PRIVATE_HEADERS },
      );
    }
    const professionalId = params.get('professionalId');
    if (professionalId && !UUID_PATTERN.test(professionalId)) {
      return NextResponse.json(
        { error: 'Professional identifier is invalid' },
        { status: 400, headers: PRIVATE_HEADERS },
      );
    }
    if (professionalId) {
      const { data: professional, error } = await admin
        .from('professionals')
        .select('id')
        .eq('id', professionalId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (error) throw error;
      if (!professional)
        return NextResponse.json(
          { error: 'Professional not found' },
          { status: 404, headers: PRIVATE_HEADERS },
        );
    }

    if (scope.hasLocations && !scope.isOwner && visibleIds?.length === 0) {
      return NextResponse.json(
        {
          metrics: emptyMetrics(),
          commissions: [],
          adjustments: [],
          periods: [],
          auditEvents: [],
          filters: {
            from,
            to,
            locationIds: [],
            professionalId: professionalId || null,
          },
        },
        { headers: PRIVATE_HEADERS },
      );
    }

    const metricArgs = {
      p_barbershop_id: barbershopId,
      p_from: from,
      p_to: to,
      p_location_ids: visibleIds,
      p_professional_id: professionalId || null,
    };
    const [
      metricsResult,
      commissionResult,
      adjustmentResult,
      periodResult,
      auditResult,
    ] = await Promise.all([
      admin.rpc('get_commission_dashboard_metrics', metricArgs),
      (() => {
        let query = admin
          .from('commissions')
          .select(
            '*,professionals(name),locations(name),pos_transactions(created_at,total,status),pos_transaction_items(description,quantity,unit_price)',
          )
          .eq('barbershop_id', barbershopId)
          .gte('created_at', from + 'T00:00:00.000Z')
          .lte('created_at', to + 'T23:59:59.999Z')
          .order('created_at', { ascending: false })
          .limit(500);
        if (visibleIds) query = query.in('location_id', visibleIds);
        if (professionalId) query = query.eq('professional_id', professionalId);
        return query;
      })(),
      (() => {
        let query = admin
          .from('commission_adjustments')
          .select('*,professionals(name),locations(name)')
          .eq('barbershop_id', barbershopId)
          .gte('created_at', from + 'T00:00:00.000Z')
          .lte('created_at', to + 'T23:59:59.999Z')
          .order('created_at', { ascending: false })
          .limit(500);
        if (visibleIds) query = query.in('location_id', visibleIds);
        if (professionalId) query = query.eq('professional_id', professionalId);
        return query;
      })(),
      (() => {
        let query = admin
          .from('commission_periods')
          .select('*,professionals(name),locations(name)')
          .eq('barbershop_id', barbershopId)
          .gte('period_end', from)
          .lte('period_start', to)
          .order('period_start', { ascending: false })
          .limit(100);
        if (visibleIds) query = query.in('location_id', visibleIds);
        if (professionalId) query = query.eq('professional_id', professionalId);
        return query;
      })(),
      admin
        .from('commission_audit_events')
        .select(
          'id,actor_id,entity_type,entity_id,action,before_data,after_data,created_at',
        )
        .eq('barbershop_id', barbershopId)
        .gte('created_at', from + 'T00:00:00.000Z')
        .lte('created_at', to + 'T23:59:59.999Z')
        .order('created_at', { ascending: false })
        .limit(250),
    ]);
    if (metricsResult.error) throw metricsResult.error;
    if (commissionResult.error) throw commissionResult.error;
    if (adjustmentResult.error) throw adjustmentResult.error;
    if (periodResult.error) throw periodResult.error;
    if (auditResult.error) throw auditResult.error;
    const auditEvents = (auditResult.data ?? []).filter((event) => {
      const snapshot = (event.after_data ?? event.before_data ?? {}) as Record<
        string,
        unknown
      >;
      if (professionalId && snapshot.professional_id !== professionalId)
        return false;
      if (scope.isOwner || !scope.hasLocations) return true;
      const locationId =
        typeof snapshot.location_id === 'string' ? snapshot.location_id : null;
      return (
        locationId !== null && scope.historicalLocationIds.includes(locationId)
      );
    });
    return NextResponse.json(
      {
        metrics: metricsResult.data ?? emptyMetrics(),
        commissions: commissionResult.data ?? [],
        adjustments: adjustmentResult.data ?? [],
        periods: periodResult.data ?? [],
        auditEvents,
        filters: {
          from,
          to,
          locationIds: visibleIds,
          professionalId: professionalId || null,
        },
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load commissions' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/commissions',
  GET__unobserved,
);
