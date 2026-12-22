import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { moduleErrorResponse } from '@/services/modules/authorization';
import {
  requireCommissionContext,
  scopedCommissionLocations,
} from '@/lib/commissions/server';

export const runtime = 'nodejs';

type CommissionExportRow = {
  created_at: string;
  professionals: { name: string } | null;
  locations: { name: string } | null;
  pos_transaction_items: { description: string } | null;
  rule_snapshot: { ruleName?: string } | null;
  gross_amount: number;
  gross_discount: number;
  commission_amount: number;
  status: string;
  transaction_id: string | null;
};
type AdjustmentExportRow = {
  created_at: string;
  professionals: { name: string } | null;
  locations: { name: string } | null;
  reason: string;
  amount: number;
  status: string;
  transaction_id: string | null;
  commission_id: string | null;
  id: string;
};

function csvCell(value: unknown) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+@\\-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, scope } =
      await requireCommissionContext(request);
    const params = new URL(request.url).searchParams;
    const validDate = (value: string | null): value is string => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(value + 'T00:00:00.000Z');
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    };
    const fromParam = params.get('from');
    const toParam = params.get('to');
    if (
      (fromParam && !validDate(fromParam)) ||
      (toParam && !validDate(toParam))
    ) {
      return NextResponse.json(
        { error: 'Invalid date range' },
        { status: 400 },
      );
    }
    const from =
      fromParam ??
      new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
    const to = toParam ?? new Date().toISOString().slice(0, 10);
    const rangeDays =
      (Date.parse(to + 'T00:00:00.000Z') -
        Date.parse(from + 'T00:00:00.000Z')) /
      86_400_000;
    if (from > to || rangeDays > 366)
      return NextResponse.json(
        { error: 'Invalid date range' },
        { status: 400 },
      );
    const requestedIds = (params.get('locationIds') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    if (requestedIds.some((id) => !UUID_PATTERN.test(id))) {
      return NextResponse.json(
        { error: 'Location identifier is invalid' },
        { status: 400 },
      );
    }
    const professionalId = params.get('professionalId');
    if (professionalId && !UUID_PATTERN.test(professionalId)) {
      return NextResponse.json(
        { error: 'Professional identifier is invalid' },
        { status: 400 },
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
          { status: 404 },
        );
    }
    const visibleIds = scopedCommissionLocations(scope, requestedIds);
    if (
      requestedIds.length &&
      (visibleIds?.length ?? 0) !== new Set(requestedIds).size
    ) {
      return NextResponse.json(
        { error: 'You do not have access to one or more locations' },
        { status: 403 },
      );
    }
    if (scope.hasLocations && !scope.isOwner && !visibleIds?.length) {
      return new NextResponse(
        '\uFEFFTipo,Data,Profissional,Localização,Descrição,Valor base,Desconto,Comissão,Estado,Método\n',
        {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              'attachment; filename="silentra-comissoes-vazio.csv"',
            'Cache-Control': 'private, no-store',
          },
        },
      );
    }
    let commissionQuery = admin
      .from('commissions')
      .select(
        '*,professionals(name),locations(name),pos_transaction_items(description)',
      )
      .eq('barbershop_id', barbershopId)
      .gte('created_at', from + 'T00:00:00.000Z')
      .lte('created_at', to + 'T23:59:59.999Z')
      .order('created_at', { ascending: true })
      .limit(5000);
    let adjustmentQuery = admin
      .from('commission_adjustments')
      .select('*,professionals(name),locations(name)')
      .eq('barbershop_id', barbershopId)
      .gte('created_at', from + 'T00:00:00.000Z')
      .lte('created_at', to + 'T23:59:59.999Z')
      .order('created_at', { ascending: true })
      .limit(5000);
    if (visibleIds) {
      commissionQuery = commissionQuery.in('location_id', visibleIds);
      adjustmentQuery = adjustmentQuery.in('location_id', visibleIds);
    }
    if (professionalId) {
      commissionQuery = commissionQuery.eq('professional_id', professionalId);
      adjustmentQuery = adjustmentQuery.eq('professional_id', professionalId);
    }
    const [commissions, adjustments] = await Promise.all([
      commissionQuery,
      adjustmentQuery,
    ]);
    if (commissions.error) throw commissions.error;
    if (adjustments.error) throw adjustments.error;
    const commissionRows = (commissions.data ??
      []) as unknown as CommissionExportRow[];
    const adjustmentRows = (adjustments.data ??
      []) as unknown as AdjustmentExportRow[];
    const rows = [
      [
        'Tipo',
        'Data',
        'Profissional',
        'Localização',
        'Descrição',
        'Valor bruto',
        'Desconto',
        'Comissão',
        'Estado',
        'Referência',
      ],
      ...commissionRows.map((item) => [
        'Comissão',
        item.created_at,
        item.professionals?.name,
        item.locations?.name,
        item.pos_transaction_items?.description ??
          item.rule_snapshot?.ruleName ??
          'Venda POS',
        item.gross_amount,
        item.gross_discount,
        item.commission_amount,
        item.status,
        item.transaction_id,
      ]),
      ...adjustmentRows.map((item) => [
        'Ajuste',
        item.created_at,
        item.professionals?.name,
        item.locations?.name,
        item.reason,
        '',
        '',
        item.amount,
        item.status,
        item.transaction_id ?? item.commission_id ?? item.id,
      ]),
    ];
    const csv =
      '\uFEFF' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition':
          'attachment; filename="silentra-comissoes-' +
          from +
          '-' +
          to +
          '.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to export commission report' },
      { status: 500 },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/commissions/export',
  GET__unobserved,
);
