import { NextRequest, NextResponse } from 'next/server';
import { applyProviderDeliveryEvent } from '@/lib/marketing/delivery';
import { constantTimeSecretMatch } from '@/lib/security/secret-comparison';

const maxBodyBytes = 64 * 1024;
const MAX_CLOCK_SKEW_SECONDS = 5 * 60;

async function readBoundedBody(request: NextRequest): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBodyBytes) {
        await reader.cancel();
        return null;
      }

      chunks.push(value);
    }
  } catch {
    return null;
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(body);
}

function decodeBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function verifySignature(request: NextRequest, rawBody: string) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const id = request.headers.get('svix-id') ?? '';
  const timestamp = request.headers.get('svix-timestamp') ?? '';
  const signatures = request.headers.get('svix-signature') ?? '';
  if (!secret || !id || !timestamp || !signatures) return false;

  const timestampNumber = Number(timestamp);
  if (
    !Number.isSafeInteger(timestampNumber) ||
    Math.abs(Date.now() / 1000 - timestampNumber) > MAX_CLOCK_SKEW_SECONDS
  ) return false;

  try {
    const encodedSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
    const key = await crypto.subtle.importKey(
      'raw',
      decodeBase64(encodedSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signedContent = new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`);
    const digest = await crypto.subtle.sign('HMAC', key, signedContent);
    const expected = btoa(String.fromCharCode(...new Uint8Array(digest)));
    return signatures.split(' ').some((entry) => {
      const [version, signature] = entry.split(',', 2);
      return version === 'v1' && Boolean(signature) && constantTimeSecretMatch(signature, expected);
    });
  } catch {
    return false;
  }
}

function normalizeResendEvent(event: Record<string, unknown>) {
  const type = typeof event.type === 'string' ? event.type.toLowerCase() : '';
  const data = event.data && typeof event.data === 'object' && !Array.isArray(event.data)
    ? event.data as Record<string, unknown>
    : null;
  if (!type.startsWith('email.') || !data) return null;

  const eventMap: Record<string, string> = {
    'email.sent': 'sent',
    'email.delivered': 'delivered',
    'email.delivery_delayed': 'deferred',
    'email.bounced': 'bounce',
    'email.complained': 'complaint',
    'email.opened': 'opened',
    'email.clicked': 'click',
    'email.failed': 'failed',
    'email.suppressed': 'blocked',
  };
  const normalizedType = eventMap[type];
  if (!normalizedType) return null;

  const recipients = Array.isArray(data.to) ? data.to : [data.to];
  const email = recipients.find((value) => typeof value === 'string');
  if (typeof email !== 'string') return null;

  return {
    event: normalizedType,
    messageId: typeof data.email_id === 'string' ? data.email_id : data.id,
    email: email.trim().toLowerCase(),
    timestamp: typeof event.created_at === 'string' ? event.created_at : data.created_at,
  };
}

export async function handleResendWebhook(request: NextRequest) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return NextResponse.json({ ok: false, error: 'Content-Type must be application/json' }, { status: 415 });
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maxBodyBytes) {
    return NextResponse.json({ ok: false, error: 'Payload too large' }, { status: 413 });
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) {
    return NextResponse.json({ ok: false, error: 'Payload too large' }, { status: 413 });
  }
  if (!(await verifySignature(request, rawBody))) {
    console.warn('[RESEND_WEBHOOK] invalid signature');
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ ok: false, error: 'Invalid webhook event' }, { status: 400 });
  }

  const normalized = normalizeResendEvent(payload as Record<string, unknown>);
  if (!normalized) return NextResponse.json({ ok: true, ignored: true });

  try {
    const result = await applyProviderDeliveryEvent({
      channel: 'email',
      payload: normalized,
    });
    return NextResponse.json({ ok: true, matched: result.matched, duplicate: result.duplicate });
  } catch (error) {
    console.error('[RESEND_WEBHOOK] event processing failed', {
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json({ ok: false, error: 'Event processing failed' }, { status: 500 });
  }
}
