import { NextResponse } from 'next/server';
import { EMAIL_TEMPLATES } from '@/lib/email/templates';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  isEmailTemplateAlias,
  publishResendTemplate,
} from '@/services/admin/resend-templates.service';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 });
const isAdminError = (error: unknown) =>
  error instanceof Error && error.name === 'PlatformAdminError';

async function GET__unobserved() {
  try {
    await requirePlatformAdmin();
    return NextResponse.json(
      { ok: true, templates: Object.keys(EMAIL_TEMPLATES) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (isAdminError(error)) return notFound();
    return NextResponse.json(
      { error: 'Não foi possível carregar os modelos de email.' },
      { status: 500 },
    );
  }
}

/** Publishes one template per request, so the page can show the progress. */
async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePlatformAdmin();
    const body = (await request.json().catch(() => null)) as {
      alias?: unknown;
      confirmation?: unknown;
    } | null;
    if (!isEmailTemplateAlias(body?.alias)) {
      return NextResponse.json({ error: 'Modelo de email inválido.' }, { status: 400 });
    }
    if (body.confirmation !== 'PUBLISH_EMAIL_TEMPLATE') {
      return NextResponse.json(
        { error: 'Confirma explicitamente a publicação do modelo.' },
        { status: 400 },
      );
    }

    const alias = body.alias;
    const result = await publishResendTemplate(alias);
    try {
      await createAdminClient()
        .from('audit_logs')
        .insert({
          action: result.ok ? 'ADMIN_EMAIL_TEMPLATE_PUBLISHED' : 'ADMIN_EMAIL_TEMPLATE_FAILED',
          entity_type: 'email_template',
          entity_id: null,
          metadata: { alias, success: result.ok },
          created_at: new Date().toISOString(),
        });
    } catch {
      // The result in Resend is authoritative; audit logging must not mask it.
    }
    return result.ok
      ? NextResponse.json({ ok: true, alias, created: result.created })
      : NextResponse.json({ ok: false, error: result.error }, { status: 502 });
  } catch (error) {
    if (isAdminError(error)) return notFound();
    console.error('[SILENTRA_ADMIN_EMAIL_TEMPLATE_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível publicar o modelo de email.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability('/api/silentra-admin/email-templates', GET__unobserved);
export const POST = withApiObservability('/api/silentra-admin/email-templates', POST__unobserved);
