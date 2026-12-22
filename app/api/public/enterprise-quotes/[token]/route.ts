import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  consumePublicRateLimit,
  getClientIp,
} from '@/lib/security/public-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/;
const EMAIL = /^\S+@\S+\.\S+$/;

function publicPricing(value: unknown) {
  const pricing =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  const rawLines = Array.isArray(pricing.lines) ? pricing.lines : [];
  const rawDiscounts = Array.isArray(pricing.discounts)
    ? pricing.discounts
    : [];
  const lines = rawLines.slice(0, 100).map((value) => {
    const line =
      value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : {};
    const amount = (key: string) => {
      const result = Number(line[key] ?? 0);
      return Number.isSafeInteger(result) && result >= 0 ? result : 0;
    };
    return {
      name: String(line.name ?? 'Componente').slice(0, 120),
      category: String(line.category ?? 'extra').slice(0, 40),
      interval: ['month', 'year', 'one_time'].includes(String(line.interval))
        ? (line.interval as 'month' | 'year' | 'one_time')
        : 'month',
      quantity: amount('quantity'),
      unitAmountCents: amount('unitAmountCents'),
      subtotalCents: amount('subtotalCents'),
      discountCents: amount('discountCents'),
      taxCents: amount('taxCents'),
      totalCents: amount('totalCents'),
    };
  });
  const discounts = rawDiscounts.slice(0, 20).map((value) => {
    const discount =
      value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : {};
    const amount = Number(discount.amountCents ?? 0);
    return {
      name: 'Desconto comercial',
      amountCents: Number.isSafeInteger(amount) && amount >= 0 ? amount : 0,
    };
  });
  const amount = (key: string) => {
    const result = Number(pricing[key] ?? 0);
    return Number.isSafeInteger(result) && result >= 0 ? result : 0;
  };
  return {
    currency: 'EUR',
    lines,
    discounts,
    subtotalCents: amount('subtotalCents'),
    discountCents: amount('discountCents'),
    taxCents: amount('taxCents'),
    totalCents: amount('totalCents'),
    monthlyRecurringCents: amount('monthlyRecurringCents'),
    annualRecurringCents: amount('annualRecurringCents'),
    equivalentMonthlyCents: amount('equivalentMonthlyCents'),
    oneTimeCents: amount('oneTimeCents'),
    billedNowCents: amount('billedNowCents'),
  };
}

async function GET__unobserved(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!TOKEN.test(token))
      return json({ error: 'Invalid or expired link' }, 404);
    const tokenHash = hash(token);
    const [tokenAllowed, ipAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'enterprise_quote_view',
        tokenHash,
        30,
        60,
      ),
      consumePublicRateLimit(
        request,
        'enterprise_quote_view_ip',
        'all',
        90,
        60,
      ),
    ]);
    if (!tokenAllowed || !ipAllowed)
      return json({ error: 'Too many requests' }, 429);

    const admin = createAdminClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select(
        'id,quote_number,status,recipient_name,valid_until,contract_duration_months,customer_terms,public_token_expires_at,public_token_revoked_at,last_viewed_at,current_version_id,barbershop_id,public_token_hash',
      )
      .eq('public_token_hash', tokenHash)
      .maybeSingle();
    if (error) throw error;

    const expired = Boolean(
      quote &&
      (Date.parse(quote.valid_until) <= now.getTime() ||
        !quote.public_token_expires_at ||
        Date.parse(quote.public_token_expires_at) <= now.getTime()),
    );
    if (
      quote &&
      expired &&
      ['sent', 'viewed', 'negotiating'].includes(quote.status)
    ) {
      const { error: expireError } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'expired',
          public_token_hash: null,
          public_token_revoked_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quote.id)
        .eq('public_token_hash', tokenHash);
      if (expireError) throw expireError;
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quote.id,
          barbershop_id: quote.barbershop_id,
          version_id: quote.current_version_id,
          actor_type: 'system',
          event_type: 'expired',
        });
      if (eventError) throw eventError;
      return json({ error: 'This proposal link has expired' }, 410);
    }

    if (
      !quote ||
      quote.public_token_revoked_at ||
      !quote.public_token_expires_at ||
      Date.parse(quote.public_token_expires_at) <= now.getTime() ||
      Date.parse(quote.valid_until) <= now.getTime() ||
      !['sent', 'viewed', 'negotiating'].includes(quote.status)
    ) {
      return json({ error: 'This proposal link is no longer available' }, 410);
    }

    const { data: version, error: versionError } = await admin
      .from('enterprise_quote_versions')
      .select(
        'id,version_number,pricing_result,subtotal_cents,discount_cents,tax_cents,total_cents,interval,conditions,created_at',
      )
      .eq('id', quote.current_version_id)
      .eq('quote_id', quote.id)
      .eq('barbershop_id', quote.barbershop_id)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version) return json({ error: 'Proposal version not found' }, 404);

    const { data: shop, error: shopError } = await admin
      .from('barbershops')
      .select('name')
      .eq('id', quote.barbershop_id)
      .maybeSingle();
    if (shopError) throw shopError;

    const firstView = !quote.last_viewed_at;
    if (firstView) {
      const nextStatus = quote.status === 'sent' ? 'viewed' : quote.status;
      const { error: updateError } = await admin
        .from('enterprise_quotes')
        .update({
          status: nextStatus,
          last_viewed_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quote.id)
        .eq('public_token_hash', tokenHash)
        .eq('current_version_id', version.id)
        .in('status', ['sent', 'viewed', 'negotiating']);
      if (updateError) throw updateError;
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quote.id,
          barbershop_id: quote.barbershop_id,
          version_id: version.id,
          actor_type: 'customer',
          event_type: 'viewed',
        });
      if (eventError) throw eventError;
    }

    return json({
      quote: {
        id: quote.id,
        quoteNumber: quote.quote_number,
        status: firstView && quote.status === 'sent' ? 'viewed' : quote.status,
        recipientName: quote.recipient_name,
        validUntil: quote.valid_until,
        contractDurationMonths: quote.contract_duration_months,
        terms: quote.customer_terms,
        organizationName: shop?.name ?? 'Organização',
        version: {
          id: version.id,
          version_number: version.version_number,
          interval: version.interval,
          conditions: version.conditions,
          pricing_result: publicPricing(version.pricing_result),
        },
      },
    });
  } catch {
    return json({ error: 'Unable to load proposal' }, 503);
  }
}

async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!TOKEN.test(token))
      return json({ error: 'Invalid or expired link' }, 404);
    const tokenHash = hash(token);
    const [tokenAllowed, ipAllowed] = await Promise.all([
      consumePublicRateLimit(
        request,
        'enterprise_quote_action',
        tokenHash,
        6,
        15 * 60,
      ),
      consumePublicRateLimit(
        request,
        'enterprise_quote_action_ip',
        'all',
        30,
        15 * 60,
      ),
    ]);
    if (!tokenAllowed || !ipAllowed)
      return json({ error: 'Too many requests' }, 429);

    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'action',
        'name',
        'email',
        'message',
        'consent',
        'versionId',
        'locale',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const action = body.action;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const submittedVersionId =
      typeof body.versionId === 'string' ? body.versionId : '';
    const locale = body.locale === 'en' ? 'en' : 'pt';
    if (
      !['accept', 'reject', 'request_changes'].includes(String(action)) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        submittedVersionId,
      ) ||
      name.length < 2 ||
      name.length > 160 ||
      !EMAIL.test(email) ||
      email.length > 254 ||
      message.length > 3000
    ) {
      return json({ error: 'Invalid response details' }, 400);
    }
    if (action === 'request_changes' && message.length < 5)
      return json({ error: 'Please describe the changes you want' }, 400);
    if (action === 'accept' && body.consent !== true)
      return json({ error: 'Acceptance consent is required' }, 400);

    const admin = createAdminClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select(
        'id,barbershop_id,status,current_version_id,recipient_email,valid_until,public_token_expires_at,public_token_revoked_at',
      )
      .eq('public_token_hash', tokenHash)
      .maybeSingle();
    if (error) throw error;
    if (!quote || quote.public_token_revoked_at)
      return json({ error: 'Invalid or expired link' }, 410);
    if (
      !quote.public_token_expires_at ||
      Date.parse(quote.public_token_expires_at) <= now.getTime()
    ) {
      const { error: expireError } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'expired',
          public_token_hash: null,
          public_token_revoked_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quote.id)
        .eq('public_token_hash', tokenHash);
      if (expireError) throw expireError;
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quote.id,
          barbershop_id: quote.barbershop_id,
          version_id: quote.current_version_id,
          actor_type: 'system',
          event_type: 'expired',
        });
      if (eventError) throw eventError;
      return json({ error: 'Invalid or expired link' }, 410);
    }
    if (email !== quote.recipient_email.toLowerCase())
      return json(
        { error: 'Use the email address to which this proposal was sent' },
        403,
      );
    if (Date.parse(quote.valid_until) <= now.getTime()) {
      const { error: expireError } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'expired',
          public_token_hash: null,
          public_token_revoked_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quote.id)
        .eq('public_token_hash', tokenHash);
      if (expireError) throw expireError;
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quote.id,
          barbershop_id: quote.barbershop_id,
          version_id: quote.current_version_id,
          actor_type: 'system',
          event_type: 'expired',
        });
      if (eventError) throw eventError;
      return json({ error: 'Proposal expired' }, 410);
    }
    if (!['sent', 'viewed', 'negotiating'].includes(quote.status))
      return json({ error: 'Proposal is no longer actionable' }, 409);
    if (quote.current_version_id !== submittedVersionId)
      return json(
        {
          error:
            'This proposal has changed. Reload the page to review the latest version.',
        },
        409,
      );

    if (action === 'accept') {
      const ip = getClientIp(request);
      const metadata = {
        consentVersion: 'enterprise-quote-acceptance-v1',
        consentText:
          locale === 'en'
            ? 'I accept this Enterprise commercial proposal and the terms presented in this version.'
            : 'Aceito esta proposta comercial Enterprise e as condições apresentadas nesta versão.',
        userAgent: (request.headers.get('user-agent') ?? '').slice(0, 500),
        ipHash: ip ? createHash('sha256').update(ip).digest('hex') : null,
        acceptedAt: nowIso,
      };
      const { data, error: acceptError } = await admin.rpc(
        'accept_enterprise_quote_atomic',
        {
          p_quote_id: quote.id,
          p_token_hash: tokenHash,
          p_version_id: submittedVersionId,
          p_name: name,
          p_email: email,
          p_metadata: metadata,
        },
      );
      if (acceptError) throw acceptError;
      if (!data?.ok) {
        const status =
          data?.code === 'INVALID_TOKEN'
            ? 410
            : data?.code === 'NOT_FOUND'
              ? 404
              : data?.code === 'EMAIL_MISMATCH'
                ? 403
                : data?.code === 'EXPIRED'
                  ? 410
                  : 409;
        return json({ error: data?.code ?? 'ACCEPTANCE_FAILED' }, status);
      }
      return json({ success: true, status: 'accepted' });
    }

    if (action === 'reject') {
      const { data: updated, error: updateError } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'rejected',
          public_token_hash: null,
          public_token_revoked_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quote.id)
        .eq('current_version_id', submittedVersionId)
        .eq('public_token_hash', tokenHash)
        .in('status', ['sent', 'viewed', 'negotiating'])
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: 'Proposal has already changed' }, 409);
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quote.id,
          barbershop_id: quote.barbershop_id,
          version_id: submittedVersionId,
          actor_type: 'customer',
          event_type: 'rejected',
          message: message || null,
        });
      if (eventError) throw eventError;
      return json({ success: true, status: 'rejected' });
    }

    const { data: updated, error: updateError } = await admin
      .from('enterprise_quotes')
      .update({
        status: 'negotiating',
        updated_at: nowIso,
      })
      .eq('id', quote.id)
      .eq('current_version_id', submittedVersionId)
      .eq('public_token_hash', tokenHash)
      .in('status', ['sent', 'viewed', 'negotiating'])
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return json({ error: 'Proposal has already changed' }, 409);
    const { error: eventError } = await admin
      .from('enterprise_quote_events')
      .insert({
        quote_id: quote.id,
        barbershop_id: quote.barbershop_id,
        version_id: submittedVersionId,
        actor_type: 'customer',
        event_type: 'counterproposal_requested',
        message,
      });
    if (eventError) throw eventError;
    return json({ success: true, status: 'negotiating' });
  } catch {
    return json({ error: 'Unable to process proposal response' }, 503);
  }
}

export const GET = withApiObservability(
  '/api/public/enterprise-quotes/[token]',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/public/enterprise-quotes/[token]',
  POST__unobserved,
);
