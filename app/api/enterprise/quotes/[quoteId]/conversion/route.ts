import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
export const runtime = 'nodejs';
async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> },
) {
  try {
    const { quoteId } = await params;
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const { data, error } = await admin.rpc(
      'prepare_enterprise_quote_conversion',
      {
        p_quote_id: quoteId,
        p_barbershop_id: barbershopId,
        p_user_id: userId,
      },
    );
    if (error) throw error;
    if (!data?.ok)
      return NextResponse.json(
        { error: data?.code ?? 'CONVERSION_NOT_READY' },
        { status: data?.code === 'NOT_FOUND' ? 404 : 409 },
      );
    return NextResponse.json(
      {
        intent: data.intent,
        created: data.created,
        contractCreation: 'ready_for_integration',
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to prepare contract conversion' },
      { status: 500 },
    );
  }
}
export const POST = withApiObservability(
  '/api/enterprise/quotes/[quoteId]/conversion',
  POST__unobserved,
);
