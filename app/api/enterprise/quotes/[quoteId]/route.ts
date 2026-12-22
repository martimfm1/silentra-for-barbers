import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
export const runtime = 'nodejs';
async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> },
) {
  try {
    const { quoteId } = await params;
    const { admin, barbershopId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select('*')
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    if (!quote)
      return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
    const [versions, events, approvals] = await Promise.all([
      admin
        .from('enterprise_quote_versions')
        .select('*')
        .eq('quote_id', quoteId)
        .eq('barbershop_id', barbershopId)
        .order('version_number', { ascending: false }),
      admin
        .from('enterprise_quote_events')
        .select('*')
        .eq('quote_id', quoteId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false })
        .limit(100),
      admin
        .from('enterprise_quote_approvals')
        .select('*')
        .eq('quote_id', quoteId)
        .eq('barbershop_id', barbershopId)
        .order('created_at', { ascending: false }),
    ]);
    if (versions.error || events.error || approvals.error)
      throw versions.error ?? events.error ?? approvals.error;
    return NextResponse.json(
      {
        quote,
        versions: versions.data ?? [],
        events: events.data ?? [],
        approvals: approvals.data ?? [],
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load quote details' },
      { status: 500 },
    );
  }
}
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
      maxBytes: 2048,
      allowedKeys: ['action'],
    });
    if (!parsed.ok) return parsed.response;
    if (parsed.value.action !== 'cancel')
      return NextResponse.json(
        { error: 'Unsupported quote action' },
        { status: 400 },
      );
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .update({
        status: 'cancelled',
        public_token_hash: null,
        public_token_revoked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .in('status', [
        'draft',
        'pending_approval',
        'sent',
        'viewed',
        'negotiating',
      ])
      .select('id,current_version_id')
      .maybeSingle();
    if (error) throw error;
    if (!quote)
      return NextResponse.json(
        { error: 'Quote cannot be cancelled' },
        { status: 409 },
      );
    await admin
      .from('enterprise_quote_events')
      .insert({
        quote_id: quoteId,
        barbershop_id: barbershopId,
        version_id: quote.current_version_id,
        actor_type: 'seller',
        actor_id: userId,
        event_type: 'cancelled',
      });
    return NextResponse.json({ success: true, status: 'cancelled' });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update quote' },
      { status: 500 },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/quotes/[quoteId]',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/quotes/[quoteId]',
  POST__unobserved,
);
