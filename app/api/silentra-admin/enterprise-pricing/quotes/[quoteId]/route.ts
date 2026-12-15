import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

async function GET__unobserved(_request: Request, { params }: { params: Promise<{ quoteId: string }> }) {
  try {
    const { admin } = await requirePlatformAdmin();
    const { quoteId } = await params;
    if (!UUID.test(quoteId)) return json({ error: 'Proposta inválida.' }, 400);
    const { data: quote, error } = await admin.from('enterprise_quotes').select('*').eq('id', quoteId).maybeSingle();
    if (error) throw error;
    if (!quote) return json({ error: 'Proposta não encontrada.' }, 404);
    const [organization, versions, events, approvals, conversion] = await Promise.all([
      admin.from('barbershops').select('id,name,slug').eq('id', quote.barbershop_id).maybeSingle(),
      admin.from('enterprise_quote_versions').select('*').eq('quote_id', quoteId).eq('barbershop_id', quote.barbershop_id).order('version_number', { ascending: false }),
      admin.from('enterprise_quote_events').select('*').eq('quote_id', quoteId).eq('barbershop_id', quote.barbershop_id).order('created_at', { ascending: false }).limit(100),
      admin.from('enterprise_quote_approvals').select('*').eq('quote_id', quoteId).eq('barbershop_id', quote.barbershop_id).order('created_at', { ascending: false }),
      admin.from('enterprise_quote_conversion_intents').select('*').eq('quote_id', quoteId).maybeSingle(),
    ]);
    const failed = [organization, versions, events, approvals, conversion].find((item) => item.error);
    if (failed?.error) throw failed.error;
    return json({ quote, organization: organization.data, versions: versions.data ?? [], events: events.data ?? [], approvals: approvals.data ?? [], conversion: conversion.data });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    if (error instanceof Error && error.name === 'BillingError') return json({ error: 'Invalid request origin' }, 403);
    return json({ error: 'Não foi possível carregar os detalhes da proposta.' }, 500);
  }
}

async function POST__unobserved(request: Request, { params }: { params: Promise<{ quoteId: string }> }) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const { quoteId } = await params;
    if (!UUID.test(quoteId)) return json({ error: 'Proposta inválida.' }, 400);
    const parsed = await readJsonObject(request, { maxBytes: 4096, allowedKeys: ['action', 'approvalId', 'note'] });
    if (!parsed.ok) return parsed.response;
    const action = parsed.value.action;
    const note = typeof parsed.value.note === 'string' ? parsed.value.note.trim().slice(0, 1000) : '';
    const { data: quote, error: quoteError } = await admin.from('enterprise_quotes').select('*').eq('id', quoteId).maybeSingle();
    if (quoteError) throw quoteError;
    if (!quote) return json({ error: 'Proposta não encontrada.' }, 404);

    if (action === 'approve' || action === 'reject') {
      const approvalId = typeof parsed.value.approvalId === 'string' ? parsed.value.approvalId : '';
      if (!UUID.test(approvalId)) return json({ error: 'Aprovação inválida.' }, 400);
      const status = action === 'approve' ? 'approved' : 'rejected';
      const { data: approval, error } = await admin.from('enterprise_quote_approvals').update({
        status, decided_by: user.id, decision_note: note, decided_at: new Date().toISOString(),
      }).eq('id', approvalId).eq('quote_id', quoteId).eq('barbershop_id', quote.barbershop_id)
        .eq('status', 'pending').select('*').maybeSingle();
      if (error) throw error;
      if (!approval) return json({ error: 'Esta aprovação já foi decidida ou não pertence à proposta.' }, 409);
      const { data: allApprovals, error: approvalsError } = await admin.from('enterprise_quote_approvals')
        .select('status').eq('quote_id', quoteId).eq('version_id', approval.version_id).eq('barbershop_id', quote.barbershop_id);
      if (approvalsError) throw approvalsError;
      const rejected = (allApprovals ?? []).some((item) => item.status === 'rejected');
      const pending = (allApprovals ?? []).some((item) => item.status === 'pending');
      if (rejected || !pending) {
        const { error: updateError } = await admin.from('enterprise_quotes').update({
          status: 'draft', updated_at: new Date().toISOString(),
        }).eq('id', quoteId).eq('barbershop_id', quote.barbershop_id).eq('status', 'pending_approval');
        if (updateError) throw updateError;
      }
      const eventType = action === 'approve' ? 'approved' : 'approval_rejected';
      const { error: eventError } = await admin.from('enterprise_quote_events').insert({
        quote_id: quoteId, barbershop_id: quote.barbershop_id, version_id: approval.version_id,
        actor_type: 'seller', actor_id: user.id, event_type: eventType,
        message: note || null, metadata: { approvalId, ruleKey: approval.rule_key, decision: status, source: 'silentra_admin' },
      });
      if (eventError) throw eventError;
      return json({ success: true, approval, status: rejected || !pending ? 'draft' : quote.status });
    }

    if (action === 'set_negotiating') {
      const { data, error } = await admin.from('enterprise_quotes').update({
        status: 'negotiating', updated_at: new Date().toISOString(),
      }).eq('id', quoteId).eq('barbershop_id', quote.barbershop_id).in('status', ['sent','viewed'])
        .select('id,current_version_id').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Só é possível iniciar negociação numa proposta enviada ou consultada.' }, 409);
      const { error: eventError } = await admin.from('enterprise_quote_events').insert({
        quote_id: quoteId, barbershop_id: quote.barbershop_id, version_id: data.current_version_id,
        actor_type: 'seller', actor_id: user.id, event_type: 'counterproposal_requested',
        message: note || null, metadata: { source: 'silentra_admin' },
      });
      if (eventError) throw eventError;
      return json({ success: true, status: 'negotiating' });
    }

    if (action === 'cancel') {
      const { data, error } = await admin.from('enterprise_quotes').update({
        status: 'cancelled', public_token_hash: null, public_token_revoked_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', quoteId).eq('barbershop_id', quote.barbershop_id)
        .in('status', ['draft','pending_approval','sent','viewed','negotiating']).select('id,current_version_id').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'A proposta já não pode ser cancelada.' }, 409);
      const { error: eventError } = await admin.from('enterprise_quote_events').insert({
        quote_id: quoteId, barbershop_id: quote.barbershop_id, version_id: data.current_version_id,
        actor_type: 'seller', actor_id: user.id, event_type: 'cancelled',
        message: note || null, metadata: { source: 'silentra_admin' },
      });
      if (eventError) throw eventError;
      return json({ success: true, status: 'cancelled' });
    }

    if (action === 'prepare_conversion') {
      const { data, error } = await admin.rpc('prepare_enterprise_quote_conversion', {
        p_quote_id: quoteId, p_barbershop_id: quote.barbershop_id, p_user_id: user.id,
      });
      if (error) throw error;
      if (!data?.ok) return json({ error: data?.code === 'QUOTE_NOT_ACCEPTED' ? 'Só é possível preparar a conversão de uma proposta aceite.' : 'Não foi possível preparar a conversão.' }, 409);
      return json({ success: true, conversion: data.intent, created: data.created });
    }

    return json({ error: 'Ação não suportada.' }, 400);
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return json({ error: 'Not found' }, 404);
    return json({ error: 'Não foi possível executar a operação na proposta.' }, 500);
  }
}

export const GET = withApiObservability('/api/silentra-admin/enterprise-pricing/quotes/[quoteId]', GET__unobserved);
export const POST = withApiObservability('/api/silentra-admin/enterprise-pricing/quotes/[quoteId]', POST__unobserved);
