import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { getClientIp } from '@/lib/security/public-rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSafePublicBookingDate, isValidTime, normalizeText, UUID_PATTERN } from '@/lib/validation';
import { toZonedDateTimeUtc } from '@/lib/bookings/time-zone';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function POST__unobserved(request: Request) {
  try {
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['shopId','locationId','serviceId','professionalId','date','slot','customerName','customerPhone','customerEmail','customerNote','customerTermsAccepted'],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const shopId = typeof body.shopId === 'string' ? body.shopId : '';
    let locationId = typeof body.locationId === 'string' && body.locationId ? body.locationId : null;
    const serviceId = typeof body.serviceId === 'string' ? body.serviceId : '';
    const professionalId = typeof body.professionalId === 'string' ? body.professionalId : '';
    const date = typeof body.date === 'string' ? body.date : '';
    const slot = typeof body.slot === 'string' ? body.slot.slice(0,5) : '';
    const customerName = normalizeText(body.customerName, 120);
    const customerPhone = normalizeText(body.customerPhone, 30);
    const customerEmail = normalizeText(body.customerEmail, 254)?.toLowerCase() ?? '';
    const customerNote = normalizeText(body.customerNote, 500);
    if (!UUID_PATTERN.test(shopId) || (locationId && !UUID_PATTERN.test(locationId)) ||
        !UUID_PATTERN.test(serviceId) || !UUID_PATTERN.test(professionalId) ||
        !isSafePublicBookingDate(date) || !isValidTime(slot) ||
        !customerName || !customerPhone || !EMAIL_PATTERN.test(customerEmail) || body.customerTermsAccepted !== true ||
        (body.customerNote !== undefined && typeof body.customerNote !== 'string')) {
      return NextResponse.json({ success:false, error:'Confirma os dados e escolhe uma data e hora válidas.' }, { status:400 });
    }

    const secret = process.env.RATE_LIMIT_SECRET;
    if (!secret || secret.length < 32) throw new Error('RATE_LIMIT_SECRET unavailable');
    const rateKey = createHmac('sha256', secret)
      .update(`special-hour-request:${shopId}:${getClientIp(request)}`)
      .digest('hex');
    const admin = createAdminClient();
    const { data: allowed, error: rateError } = await admin.rpc('consume_public_rate_limit', {
      p_key: rateKey, p_limit: 5, p_window_seconds: 900,
    });
    if (rateError || allowed !== true) {
      return NextResponse.json({ success:false, error:'Demasiados pedidos. Tenta novamente mais tarde.' }, { status: rateError ? 503 : 429 });
    }

    const { data: shop, error: shopError } = await (admin as any)
      .from('shops')
      .select('id,barbershop_id,is_active,public_profile_enabled,slug,barbershops(allow_special_hour_requests)')
      .eq('id', shopId).maybeSingle();
    const settings = Array.isArray(shop?.barbershops) ? shop.barbershops[0] : shop?.barbershops;
    if (shopError) throw shopError;
    if (!shop?.is_active || shop.public_profile_enabled !== true || !shop.slug || !shop.barbershop_id || settings?.allow_special_hour_requests !== true) {
      return NextResponse.json({ success:false, error:'Os pedidos de horário especial não estão disponíveis nesta barbearia.' }, { status:404 });
    }

    let timeZone = 'Europe/Lisbon';
    if (!locationId) {
      const { data: activeLocations, error: locationsError } = await admin.from('locations')
        .select('id,public_visibility,booking_enabled')
        .eq('parent_barbershop_id', shop.barbershop_id)
        .eq('active', true);
      if (locationsError) throw locationsError;
      const publicLocations = (activeLocations ?? []).filter((item) =>
        item.public_visibility === true && item.booking_enabled === true
      );
      if (publicLocations.length === 1) {
        locationId = publicLocations[0].id;
      } else if ((activeLocations ?? []).length > 0) {
        return NextResponse.json(
          { success:false, error:'Seleciona uma localização pública para enviar o pedido.' },
          { status:409 }
        );
      }
    }
    if (locationId) {
      const { data: location, error } = await admin.from('locations')
        .select('id,timezone,active,public_visibility,booking_enabled,parent_barbershop_id')
        .eq('id', locationId).eq('parent_barbershop_id', shop.barbershop_id).maybeSingle();
      if (error) throw error;
      if (!location || location.active !== true || location.public_visibility !== true || location.booking_enabled !== true)
        return NextResponse.json({ success:false, error:'Localização indisponível.' }, { status:404 });
      timeZone = location.timezone || timeZone;
      const { data: locationService, error: locationServiceError } = await admin
        .from('location_services')
        .select('service_id')
        .eq('barbershop_id', shop.barbershop_id)
        .eq('location_id', locationId)
        .eq('service_id', serviceId)
        .eq('active', true)
        .maybeSingle();
      if (locationServiceError) throw locationServiceError;
      if (!locationService) {
        return NextResponse.json({ success:false, error:'Este serviço não está disponível nesta localização.' }, { status:409 });
      }
      const { data: professionalAssignment, error: professionalLocationError } = await admin
        .from('professional_locations')
        .select('id')
        .eq('barbershop_id', shop.barbershop_id)
        .eq('location_id', locationId)
        .eq('professional_id', professionalId)
        .eq('active', true)
        .maybeSingle();
      if (professionalLocationError) throw professionalLocationError;
      if (!professionalAssignment) {
        return NextResponse.json({ success:false, error:'Este barbeiro não trabalha nesta localização.' }, { status:409 });
      }
    }

    const [{ data: service, error: serviceError }, { data: professional, error: professionalError }] = await Promise.all([
      admin.from('services').select('id,duration,buffer_minutes').eq('id',serviceId).eq('barbershop_id',shop.barbershop_id).eq('is_active',true).maybeSingle(),
      admin.from('professionals').select('id').eq('id',professionalId).eq('barbershop_id',shop.barbershop_id).eq('active',true).maybeSingle(),
    ]);
    if (serviceError || professionalError) throw serviceError ?? professionalError;
    if (!service || !professional)
      return NextResponse.json({ success:false, error:'Serviço ou barbeiro indisponível.' }, { status:404 });
    const { data: assignments, error: assignmentError } = await admin
      .from('professional_service_assignments')
      .select('service_id')
      .eq('barbershop_id',shop.barbershop_id)
      .eq('professional_id',professionalId);
    if (assignmentError) throw assignmentError;
    if ((assignments?.length ?? 0) > 0 && !assignments?.some((item) => item.service_id === serviceId))
      return NextResponse.json({ success:false, error:'Este barbeiro não está associado ao serviço escolhido.' }, { status:409 });

    const requestedAt = toZonedDateTimeUtc(date, slot, timeZone);
    if (!requestedAt || new Date(requestedAt).getTime() <= Date.now())
      return NextResponse.json({ success:false, error:'Escolhe um horário futuro válido.' }, { status:400 });

    const { data: created, error: insertError } = await (admin as any).from('special_hour_requests').insert({
      shop_id: shopId, barbershop_id: shop.barbershop_id, location_id: locationId,
      service_id: serviceId, professional_id: professionalId, requested_at: requestedAt.toISOString(),
      customer_name: customerName, customer_phone: customerPhone, customer_email: customerEmail,
      customer_note: customerNote, status:'pending',
    }).select('id,expires_at').single();
    if (insertError) throw insertError;
    return NextResponse.json({ success:true, request:created }, { status:201, headers:{'Cache-Control':'no-store'} });
  } catch (error) {
    console.error('[SPECIAL_HOUR_REQUEST_CREATE_ERROR]', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json({ success:false, error:'Não foi possível enviar o pedido de horário especial.' }, { status:503 });
  }
}
export const POST = withApiObservability('/api/special-hour-requests', POST__unobserved);
