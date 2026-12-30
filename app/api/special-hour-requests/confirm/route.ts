import { createHash, createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character] ?? character);

async function POST__unobserved(request: Request) {
  try {
    const parsed = await readJsonObject(request, {
      maxBytes: 1024,
      allowedKeys: ['token'],
    });
    if (!parsed.ok) return parsed.response;
    const token = typeof parsed.value.token === 'string' ? parsed.value.token : '';
    if (!TOKEN_PATTERN.test(token)) {
      return NextResponse.json({ success: false, error: 'Link de confirmação inválido.' }, { status: 400 });
    }

    const secret = process.env.RATE_LIMIT_SECRET;
    if (!secret || secret.length < 32) throw new Error('RATE_LIMIT_SECRET unavailable');
    const rateKey = createHmac('sha256', secret)
      .update(`special-hour-confirmation:${getClientIp(request)}`)
      .digest('hex');
    const admin = createAdminClient();
    const { data: allowed, error: rateError } = await admin.rpc('consume_public_rate_limit', {
      p_key: rateKey,
      p_limit: 10,
      p_window_seconds: 900,
    });
    if (rateError || allowed !== true) {
      return NextResponse.json(
        { success: false, error: 'Demasiadas tentativas. Tenta novamente mais tarde.' },
        { status: rateError ? 503 : 429 },
      );
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { data: appointment, error } = await admin.rpc('confirm_special_hour_request_atomic', {
      p_token_hash: tokenHash,
    });
    if (error || !appointment) {
      const message = String(error?.message ?? '');
      if (message.includes('SPECIAL_HOUR_CONFIRMATION_EXPIRED')) {
        return NextResponse.json({ success: false, error: 'Este link expirou ou já foi utilizado.' }, { status: 409 });
      }
      if (error?.code === '23P01' || message.includes('SPECIAL_HOUR_CONFIRMATION_CONFLICT') || message.includes('BOOKING_CONFLICT')) {
        return NextResponse.json({ success: false, error: 'O horário deixou de estar disponível. Contacta a barbearia.' }, { status: 409 });
      }
      if (message.includes('SPECIAL_HOUR_CONFIRMATION_INVALID')) {
        return NextResponse.json({ success: false, error: 'Link de confirmação inválido.' }, { status: 404 });
      }
      if (message.includes('SPECIAL_HOUR_CONFIRMATION_UNAVAILABLE')) {
        return NextResponse.json({ success: false, error: 'A marcação já não pode ser confirmada. Contacta a barbearia.' }, { status: 409 });
      }
      throw error ?? new Error('SPECIAL_HOUR_CONFIRMATION_FAILED');
    }

    try {
      const { data: details } = await (admin as any).from('special_hour_requests')
        .select('customer_name,customer_email,requested_at,services(name),professionals(name),locations(timezone),shops(name)')
        .eq('appointment_id', appointment.id)
        .eq('status', 'confirmed')
        .maybeSingle();
      if (details?.customer_email) {
        const service = Array.isArray(details.services) ? details.services[0] : details.services;
        const professional = Array.isArray(details.professionals) ? details.professionals[0] : details.professionals;
        const location = Array.isArray(details.locations) ? details.locations[0] : details.locations;
        const shop = Array.isArray(details.shops) ? details.shops[0] : details.shops;
        const timeZone = typeof location?.timezone === 'string' && location.timezone ? location.timezone : 'Europe/Lisbon';
        const formatted = new Intl.DateTimeFormat('pt-PT', {
          dateStyle: 'full',
          timeStyle: 'short',
          timeZone,
        }).format(new Date(details.requested_at));
        const safeName = escapeHtml(String(details.customer_name ?? ''));
        const safeShop = escapeHtml(String(shop?.name ?? 'Silentra for Barbers'));
        const safeService = escapeHtml(String(service?.name ?? ''));
        const safeProfessional = escapeHtml(String(professional?.name ?? ''));
        await sendEmail({
          to: details.customer_email,
          toName: details.customer_name,
          subject: 'Marcação confirmada',
          htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#18181b"><h2>Marcação confirmada</h2><p>Olá ${safeName},</p><p>A tua marcação foi confirmada com sucesso.</p><p><strong>${formatted}</strong></p><p>${safeService} · ${safeProfessional}</p><p>${safeShop}</p><p style="font-size:12px;color:#71717a">Silentra for Barbers</p></div>`,
          textContent: `Olá ${String(details.customer_name ?? '')}, a tua marcação foi confirmada para ${formatted}. ${service?.name ?? ''} · ${professional?.name ?? ''}. ${shop?.name ?? ''}.`,
        });
      }
    } catch (notificationError) {
      console.error('[SPECIAL_HOUR_CONFIRMATION_EMAIL_ERROR]', notificationError instanceof Error ? notificationError.name : 'UNKNOWN');
    }

    return NextResponse.json(
      { success: true, message: 'Marcação confirmada com sucesso.', appointmentId: appointment.id },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[SPECIAL_HOUR_CONFIRMATION_ERROR]', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { success: false, error: 'Não foi possível confirmar a marcação.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const POST = withApiObservability('/api/special-hour-requests/confirm', POST__unobserved);
