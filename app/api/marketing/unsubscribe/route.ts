import { createAdminClient } from '@/lib/supabase/admin';
import { verifyMarketingUnsubscribeToken } from '@/lib/marketing/consent';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function page(
  message: string,
  token?: string,
  status = 200,
  channel: 'email' | 'sms' = 'email',
) {
  const safeMessage = message.replace(/[&<>"']/g, (char) =>
    ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char] ?? char,
  );
  const safeToken = (token ?? '').replace(/[^a-zA-Z0-9._-]/g, '');
  const content = token
    ? '<form method="post"><input type="hidden" name="token" value="' +
      safeToken +
      '"><button type="submit" style="border:0;border-radius:999px;background:#18181b;color:#fff;padding:14px 22px;font-weight:700;cursor:pointer;">Cancelar subscrição</button></form>'
    : '';
  const channelTitle = channel === 'sms' ? 'Preferências de SMS' : 'Preferências de email';
  const channelLabel = channel === 'sms' ? 'PREFERÊNCIAS DE SMS' : 'PREFERÊNCIAS DE EMAIL';
  const html = `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${channelTitle}</title><body style="margin:0;background:#f4f2ed;font-family:Arial,sans-serif;color:#18181b;min-height:100vh;display:grid;place-items:center;padding:24px"><main style="max-width:480px;background:white;border:1px solid #e7e3db;border-radius:20px;padding:32px;box-shadow:0 16px 50px #00000010"><div style="font-size:11px;letter-spacing:2px;color:#a18752;font-weight:700">${channelLabel}</div><h1 style="font-size:26px;margin:14px 0">Gerir subscrição</h1><p style="line-height:1.7;color:#52525b">${safeMessage}</p>${content}<p style="margin-top:26px;color:#a1a1aa;font-size:11px">Silentra · Preferências de comunicação</p></main></body></html>`;
  return new NextResponse(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') ?? '';
  try {
    const payload = verifyMarketingUnsubscribeToken(token);
    if (!payload) {
      return page('Este link de cancelamento não é válido ou já foi alterado.', undefined, 400);
    }
    const channel = 'phone' in payload ? 'sms' : 'email';
    return page(
      channel === 'sms'
        ? 'Confirma que pretendes deixar de receber campanhas promocionais por SMS desta barbearia.'
        : 'Confirma que pretendes deixar de receber campanhas e novidades por email desta barbearia.',
      token,
      200,
      channel,
    );
  } catch (error) {
    console.error('[MARKETING_UNSUBSCRIBE_VERIFY]', error);
    return page('Não foi possível validar este link.', undefined, 400);
  }
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const token = String(form.get('token') ?? '');
    const payload = verifyMarketingUnsubscribeToken(token);
    if (!payload) return page('Este link de cancelamento não é válido.', undefined, 400);

    const admin = createAdminClient();
    const now = new Date().toISOString();
    if ('phone' in payload) {
      const { data: updated, error: updateError } = await admin
        .from('marketing_sms_contact_preferences')
        .update({
          sms_unsubscribed_at: now,
          sms_preference_updated_by: null,
          updated_at: now,
        })
        .eq('barbershop_id', payload.barbershopId)
        .eq('phone', payload.phone)
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;

      if (!updated) {
        const { error: insertError } = await admin
          .from('marketing_sms_contact_preferences')
          .insert({
            barbershop_id: payload.barbershopId,
            phone: payload.phone,
            sms_consent_at: null,
            sms_consent_source: null,
            sms_unsubscribed_at: now,
            sms_preference_updated_by: null,
            updated_at: now,
          });
        if (insertError && insertError.code !== '23505') throw insertError;
        if (insertError?.code === '23505') {
          const { error: retryError } = await admin
            .from('marketing_sms_contact_preferences')
            .update({
              sms_unsubscribed_at: now,
              sms_preference_updated_by: null,
              updated_at: now,
            })
            .eq('barbershop_id', payload.barbershopId)
            .eq('phone', payload.phone);
          if (retryError) throw retryError;
        }
      }

      return page(
        'A subscrição SMS foi cancelada. Não voltarás a receber campanhas promocionais desta barbearia.',
        undefined,
        200,
        'sms',
      );
    }

    const { error } = await admin
      .from('marketing_contact_preferences')
      .update({
        email_unsubscribed_at: new Date().toISOString(),
        email_preference_updated_by: null,
        updated_at: new Date().toISOString(),
      })
      .eq('barbershop_id', payload.barbershopId)
      .eq('email', payload.email);
    if (error) throw error;

    return page('A subscrição foi cancelada. Não voltarás a receber campanhas promocionais desta barbearia.');
  } catch (error) {
    console.error('[MARKETING_UNSUBSCRIBE_POST]', error);
    return page('Não foi possível guardar a tua preferência. Tenta novamente.', undefined, 500);
  }
}
