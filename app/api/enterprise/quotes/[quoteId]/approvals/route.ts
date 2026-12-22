import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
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
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['approvalId', 'decision', 'note'],
    });
    if (!parsed.ok) return parsed.response;
    const { approvalId, decision, note } = parsed.value;
    if (
      typeof approvalId !== 'string' ||
      (decision !== 'approved' && decision !== 'rejected') ||
      (note !== undefined && typeof note !== 'string')
    )
      return NextResponse.json(
        { error: 'Invalid approval decision' },
        { status: 400 },
      );
    const { data: quote, error: quoteError } = await admin
      .from('enterprise_quotes')
      .select('current_version_id,status')
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (quoteError) throw quoteError;
    if (
      !quote ||
      quote.status !== 'pending_approval' ||
      !quote.current_version_id
    )
      return NextResponse.json(
        { error: 'Quote has no pending approval version' },
        { status: 409 },
      );
    const { data: approval, error } = await admin
      .from('enterprise_quote_approvals')
      .select('id,version_id,status')
      .eq('id', approvalId)
      .eq('quote_id', quoteId)
      .eq('barbershop_id', barbershopId)
      .eq('version_id', quote.current_version_id)
      .maybeSingle();
    if (error) throw error;
    if (!approval || approval.status !== 'pending')
      return NextResponse.json(
        { error: 'Approval not found or already decided' },
        { status: 409 },
      );
    const { data: updated, error: updateError } = await admin
      .from('enterprise_quote_approvals')
      .update({
        status: decision,
        decided_by: userId,
        decision_note: typeof note === 'string' ? note.slice(0, 2000) : null,
        decided_at: new Date().toISOString(),
      })
      .eq('id', approvalId)
      .eq('status', 'pending')
      .select('id,status')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated)
      return NextResponse.json(
        { error: 'Approval was already decided' },
        { status: 409 },
      );
    const { error: eventError } = await admin
      .from('enterprise_quote_events')
      .insert({
        quote_id: quoteId,
        barbershop_id: barbershopId,
        version_id: approval.version_id,
        actor_type: 'seller',
        actor_id: userId,
        event_type: decision === 'approved' ? 'approved' : 'approval_rejected',
        metadata: { approvalId },
      });
    if (eventError) throw eventError;
    if (decision === 'rejected') {
      await admin
        .from('enterprise_quotes')
        .update({ status: 'draft', updated_at: new Date().toISOString() })
        .eq('id', quoteId)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'pending_approval');
    }
    const { data: pending, error: pendingError } = await admin
      .from('enterprise_quote_approvals')
      .select('id')
      .eq('quote_id', quoteId)
      .eq('version_id', approval.version_id)
      .eq('status', 'pending');
    if (pendingError) throw pendingError;
    const readyToSend = decision === 'approved' && (pending ?? []).length === 0;
    if (readyToSend) {
      const { error: statusError } = await admin
        .from('enterprise_quotes')
        .update({ status: 'draft', updated_at: new Date().toISOString() })
        .eq('id', quoteId)
        .eq('barbershop_id', barbershopId)
        .eq('current_version_id', approval.version_id)
        .eq('status', 'pending_approval');
      if (statusError) throw statusError;
    }
    return NextResponse.json({ approval: updated, readyToSend });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to decide quote approval' },
      { status: 500 },
    );
  }
}
export const POST = withApiObservability(
  '/api/enterprise/quotes/[quoteId]/approvals',
  POST__unobserved,
);
