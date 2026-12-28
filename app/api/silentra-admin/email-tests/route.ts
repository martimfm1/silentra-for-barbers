import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  EMAIL_TEST_TEMPLATES,
  sendEmailTest,
  type EmailTestTemplateId,
} from '@/services/admin/email-test.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEMPLATE_IDS = new Set<string>(
  EMAIL_TEST_TEMPLATES.map((item) => item.id),
);

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    return NextResponse.json(
      {
        ok: true,
        templates: EMAIL_TEST_TEMPLATES,
        configured: {
          transactional: Boolean(process.env.RESEND_API_KEY),
          billing: Boolean(process.env.RESEND_API_KEY),
          support: Boolean(process.env.RESEND_API_KEY),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Não foi possível carregar os testes de email.' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as {
      templateId?: unknown;
      recipient?: unknown;
      confirmation?: unknown;
    } | null;
    const templateId =
      typeof body?.templateId === 'string' ? body.templateId : '';
    const recipient =
      typeof body?.recipient === 'string'
        ? body.recipient.trim().toLowerCase()
        : '';
    if (!TEMPLATE_IDS.has(templateId)) {
      return NextResponse.json(
        { error: 'Seleciona um modelo de email válido.' },
        { status: 400 },
      );
    }
    if (!EMAIL_RE.test(recipient) || recipient.length > 254) {
      return NextResponse.json(
        { error: 'Introduz um endereço de email válido para receber o teste.' },
        { status: 400 },
      );
    }
    if (body?.confirmation !== 'SEND_TEST_EMAIL') {
      return NextResponse.json(
        { error: 'Confirma explicitamente o envio do email de teste.' },
        { status: 400 },
      );
    }

    const result = await sendEmailTest(
      templateId as EmailTestTemplateId,
      recipient,
    );
    const success = Boolean(result && 'success' in result && result.success);
    try {
      await createAdminClient()
        .from('audit_logs')
        .insert({
          action: success ? 'ADMIN_EMAIL_TEST_SENT' : 'ADMIN_EMAIL_TEST_FAILED',
          entity_type: 'email_test',
          entity_id: null,
          metadata: {
            template_id: templateId,
            recipient,
            message_id:
              result && 'messageId' in result
                ? (result.messageId ?? null)
                : null,
            success,
          },
          created_at: new Date().toISOString(),
        });
    } catch {
      // Delivery result is authoritative; audit logging must not mask it.
    }

    if (!success) {
      const error =
        result && 'error' in result ? result.error : 'EMAIL_TEST_FAILED';
      return NextResponse.json(
        { ok: false, error: error || 'Não foi possível enviar o email.' },
        { status: 502 },
      );
    }
    return NextResponse.json(
      {
        ok: true,
        recipient,
        templateId,
        messageId: 'messageId' in result ? (result.messageId ?? null) : null,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    console.error('[SILENTRA_ADMIN_EMAIL_TEST_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      {
        error:
          error instanceof Error &&
          error.message === 'EMAIL_TEST_TEMPLATE_NOT_SUPPORTED'
            ? 'Este modelo ainda não está disponível para teste.'
            : 'Não foi possível enviar o email de teste.',
      },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/email-tests',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/email-tests',
  POST__unobserved,
);
