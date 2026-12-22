import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { withApiObservability } from '@/lib/observability/api';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { sendEmail } from '@/lib/notifications';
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
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select(
        'id,status,current_version_id,valid_until,recipient_email,public_token_hash,public_token_expires_at,public_token_revoked_at',
      )
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    if (!quote)
      return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
    const expiredLink =
      !quote.public_token_hash ||
      Boolean(quote.public_token_revoked_at) ||
      !quote.public_token_expires_at ||
      new Date(quote.public_token_expires_at).getTime() <= Date.now();
    const canResend = ['sent', 'viewed'].includes(quote.status) && expiredLink;
    if (!['draft', 'negotiating'].includes(quote.status) && !canResend)
      return NextResponse.json(
        { error: 'Quote cannot be sent from its current state' },
        { status: 409 },
      );
    if (
      !quote.current_version_id ||
      new Date(quote.valid_until).getTime() <= Date.now()
    )
      return NextResponse.json(
        { error: 'Quote has expired or has no version' },
        { status: 409 },
      );
    const { data: approvals, error: approvalError } = await admin
      .from('enterprise_quote_approvals')
      .select('id,status')
      .eq('quote_id', quoteId)
      .eq('version_id', quote.current_version_id);
    if (approvalError) throw approvalError;
    if ((approvals ?? []).some((a) => a.status !== 'approved'))
      return NextResponse.json(
        { error: 'Quote requires approval before sending' },
        { status: 409 },
      );
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(
      Math.min(
        Date.now() + 14 * 24 * 60 * 60 * 1000,
        new Date(quote.valid_until).getTime(),
      ),
    ).toISOString();
    const { data: updated, error: updateError } = await admin
      .from('enterprise_quotes')
      .update({
        status: 'sent',
        public_token_hash: tokenHash,
        public_token_expires_at: expiresAt,
        public_token_revoked_at: null,
        last_viewed_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', quoteId)
      .eq('barbershop_id', barbershopId)
      .in('status', ['draft', 'negotiating', 'sent', 'viewed'])
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated)
      return NextResponse.json(
        { error: 'Quote was already changed' },
        { status: 409 },
      );
    const publicUrl = `${new URL(request.url).origin}/enterprise/quote/${token}`;
    const { data: event, error: eventError } = await admin
      .from('enterprise_quote_events')
      .insert({
        quote_id: quoteId,
        barbershop_id: barbershopId,
        version_id: quote.current_version_id,
        actor_type: 'seller',
        actor_id: userId,
        event_type: 'sent',
        metadata: {
          tokenExpiresAt: expiresAt,
          emailSent: false,
          emailPending: true,
        },
      })
      .select('id')
      .single();
    if (eventError) throw eventError;
    let emailSent = false;
    let emailError: string | null = null;
    try {
      const delivery = await sendEmail(
        { email: quote.recipient_email },
        {
          subject: 'Proposta comercial Enterprise — Silentra for Barbers',
          body: `Foi preparada uma proposta comercial Enterprise para si. Consulte os preços e condições através deste link seguro: ${publicUrl}\n\nO link é pessoal e tem validade limitada.\nSilentra for Barbers`,
          html: `<div style="font-family:Arial,sans-serif;background:#090b0a;color:#f4f4f5;padding:32px"><div style="max-width:560px;margin:auto;background:#111713;border:1px solid #26352d;border-radius:20px;padding:32px"><p style="color:#6ee7b7;font-weight:bold;letter-spacing:3px">SILENTRA FOR BARBERS</p><h1 style="font-size:24px">A sua proposta Enterprise está pronta</h1><p style="color:#a1a1aa;line-height:1.6">Consulte a composição, os preços e as condições comerciais da proposta através do botão abaixo.</p><p style="margin:28px 0"><a href="${publicUrl}" style="background:#6ee7b7;color:#052e24;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Consultar proposta</a></p><p style="font-size:12px;color:#71717a">Este link é pessoal, seguro e tem validade limitada. Se não estava à espera desta proposta, pode ignorar este email.</p></div></div>`,
          senderName: 'Silentra for Barbers',
          senderPurpose: 'transactional',
        },
      );
      emailSent = delivery.success;
      if (!delivery.success) emailError = delivery.error;
    } catch (deliveryFailure) {
      emailError =
        deliveryFailure instanceof Error
          ? deliveryFailure.message
          : 'Email delivery failed';
    }
    const { error: auditUpdateError } = await admin
      .from('enterprise_quote_events')
      .update({
        metadata: {
          tokenExpiresAt: expiresAt,
          emailSent,
          emailPending: false,
          emailError,
        },
      })
      .eq('id', event.id);
    if (auditUpdateError)
      console.error(
        '[ENTERPRISE_QUOTE_EMAIL_AUDIT_ERROR]',
        auditUpdateError.code ?? 'UNKNOWN',
      );
    return NextResponse.json(
      {
        url: publicUrl,
        expiresAt,
        recipientEmail: quote.recipient_email,
        emailSent,
        emailError,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to send Enterprise quote' },
      { status: 500 },
    );
  }
}
export const POST = withApiObservability(
  '/api/enterprise/quotes/[quoteId]/send',
  POST__unobserved,
);
