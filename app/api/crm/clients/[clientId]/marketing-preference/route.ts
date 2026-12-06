import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { normalizeSmsPhone } from '@/lib/marketing/sms-consent';
import type { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ clientId: string }> };
type ClientContact = { id: string; email: string | null; num_phone: string | null };

async function getPreference(
  admin: ReturnType<typeof createAdminClient>,
  barbershopId: string,
  client: ClientContact,
) {
  const email = String(client.email ?? '').trim().toLowerCase();
  const phone = normalizeSmsPhone(client.num_phone);

  let emailPreference: {
    email_consent_at: string | null;
    email_unsubscribed_at: string | null;
  } | null = null;
  let smsPreference: {
    sms_consent_at: string | null;
    sms_unsubscribed_at: string | null;
  } | null = null;

  if (email) {
    const { data, error } = await admin
      .from('marketing_contact_preferences')
      .select('email_consent_at,email_unsubscribed_at')
      .eq('barbershop_id', barbershopId)
      .eq('email', email)
      .maybeSingle();
    if (error) throw error;
    emailPreference = data;
  }

  if (phone) {
    const { data, error } = await admin
      .from('marketing_sms_contact_preferences')
      .select('sms_consent_at,sms_unsubscribed_at')
      .eq('barbershop_id', barbershopId)
      .eq('phone', phone)
      .maybeSingle();
    if (error) throw error;
    smsPreference = data;
  }

  return {
    active: Boolean(
      emailPreference?.email_consent_at && !emailPreference.email_unsubscribed_at,
    ),
    consentedAt: emailPreference?.email_consent_at ?? null,
    unsubscribedAt: emailPreference?.email_unsubscribed_at ?? null,
    email: email || null,
    smsActive: Boolean(
      smsPreference?.sms_consent_at && !smsPreference.sms_unsubscribed_at,
    ),
    smsConsentedAt: smsPreference?.sms_consent_at ?? null,
    smsUnsubscribedAt: smsPreference?.sms_unsubscribed_at ?? null,
    phone,
  };
}

async function GET__unobserved(request: Request, { params }: Params) {
  try {
    const context = await requireModuleContext(
      'marketing_campaigns',
      'marketing',
      request,
    );
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await context.admin
      .from('users')
      .select('id,email,num_phone')
      .eq('id', clientId)
      .eq('barbershop_id', context.barbershopId)
      .eq('role', 'client')
      .maybeSingle();
    if (clientError) throw clientError;
    if (!client) {
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        preference: await getPreference(context.admin, context.barbershopId, client),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[CRM_CLIENT_MARKETING_PREFERENCE_GET]', error);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível carregar as preferências de comunicação.' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request, { params }: Params) {
  try {
    const context = await requireModuleContext(
      'marketing_campaigns',
      'marketing',
      request,
    );
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const payload = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: ['channel', 'consent', 'confirmedByCustomer'],
    });
    if (!payload.ok) return payload.response;

    const consent = payload.value.consent;
    const channel = payload.value.channel ?? 'email';
    const confirmedByCustomer = payload.value.confirmedByCustomer;
    if (channel !== 'email' && channel !== 'sms') {
      return NextResponse.json(
        { error: 'Canal de comunicação inválido.' },
        { status: 400 },
      );
    }
    if (typeof consent !== 'boolean') {
      return NextResponse.json(
        { error: 'Indica se a autorização deve ficar ativa ou ser revogada.' },
        { status: 400 },
      );
    }
    if (consent && confirmedByCustomer !== true) {
      return NextResponse.json(
        {
          error:
            'Só podes registar a autorização depois de o cliente a ter confirmado expressamente.',
        },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await context.admin
      .from('users')
      .select('id,email,num_phone')
      .eq('id', clientId)
      .eq('barbershop_id', context.barbershopId)
      .eq('role', 'client')
      .maybeSingle();
    if (clientError) throw clientError;
    if (!client) {
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404 },
      );
    }

    const now = new Date().toISOString();
    if (channel === 'email') {
      const email = String(client.email ?? '').trim().toLowerCase();
      if (!email) {
        return NextResponse.json(
          { error: 'Adiciona primeiro um email válido à ficha do cliente.' },
          { status: 409 },
        );
      }

      if (consent) {
        const { error } = await context.admin
          .from('marketing_contact_preferences')
          .upsert(
            {
              barbershop_id: context.barbershopId,
              client_id: client.id,
              email,
              email_consent_at: now,
              email_consent_source: 'staff_recorded',
              email_unsubscribed_at: null,
              email_preference_updated_by: context.userId,
              updated_at: now,
            },
            { onConflict: 'barbershop_id,email' },
          );
        if (error) throw error;
      } else {
        const { data: updated, error: updateError } = await context.admin
          .from('marketing_contact_preferences')
          .update({
            email_unsubscribed_at: now,
            email_preference_updated_by: context.userId,
            updated_at: now,
          })
          .eq('barbershop_id', context.barbershopId)
          .eq('email', email)
          .select('id')
          .maybeSingle();
        if (updateError) throw updateError;

        if (!updated) {
          const { error: insertError } = await context.admin
            .from('marketing_contact_preferences')
            .insert({
              barbershop_id: context.barbershopId,
              client_id: client.id,
              email,
              email_consent_at: null,
              email_consent_source: null,
              email_unsubscribed_at: now,
              email_preference_updated_by: context.userId,
              updated_at: now,
            });
          if (insertError) throw insertError;
        }
      }
    } else {
      const phone = normalizeSmsPhone(client.num_phone);
      if (!phone) {
        return NextResponse.json(
          { error: 'Adiciona primeiro um número de telefone válido à ficha do cliente.' },
          { status: 409 },
        );
      }

      const { error } = await context.admin
        .from('marketing_sms_contact_preferences')
        .upsert(
          {
            barbershop_id: context.barbershopId,
            client_id: client.id,
            phone,
            sms_consent_at: consent ? now : null,
            sms_consent_source: consent ? 'staff_recorded' : null,
            sms_unsubscribed_at: consent ? null : now,
            sms_preference_updated_by: context.userId,
            updated_at: now,
          },
          { onConflict: 'barbershop_id,phone' },
        );
      if (error) throw error;
    }

    return NextResponse.json({
      ok: true,
      preference: await getPreference(context.admin, context.barbershopId, client),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[CRM_CLIENT_MARKETING_PREFERENCE_POST]', error);
    return NextResponse.json(
      { ok: false, error: 'Não foi possível guardar as preferências de comunicação.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/crm/clients/[clientId]/marketing-preference',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/crm/clients/[clientId]/marketing-preference',
  POST__unobserved,
);
