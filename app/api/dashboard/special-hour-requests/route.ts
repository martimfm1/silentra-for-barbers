import { randomBytes, createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { formatEmailDateTime } from '@/lib/email/format';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const ROLES = ['owner','admin','manager','barber','receptionist','staff'] as const;
async function authorize(request: Request) {
  const tenant = await requireTenantAuthorization(request, ROLES);
  if (!tenant.ok) return { response: NextResponse.json({success:false,error:'Sem autorização.'},{status:tenant.status}) };
  if (tenant.role !== 'owner' && tenant.role !== 'admin') {
    const { data: grant, error } = await tenant.admin.from('barbershop_member_permissions')
      .select('permissions').eq('barbershop_id',tenant.barbershopId).eq('user_id',tenant.userId).maybeSingle();
    const permissions = grant?.permissions && typeof grant.permissions === 'object' ? grant.permissions as Record<string,unknown> : {};
    let allowed = permissions.agenda === true || permissions.appointments === true;
    if (!grant && !error) {
      const legacy = await tenant.admin.from('staff_permissions').select('allowed')
        .eq('barbershop_id',tenant.barbershopId).eq('user_id',tenant.userId)
        .in('permission',['agenda','appointments']).eq('allowed',true).limit(1).maybeSingle();
      allowed = legacy.data?.allowed === true && !legacy.error;
    }
    if (!allowed) return { response:NextResponse.json({success:false,error:'Sem permissão para gerir pedidos.'},{status:403}) };
  }
  return { tenant };
}

async function GET__unobserved(request: Request) {
  try {
    const access = await authorize(request);
    if ('response' in access) return access.response;
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    if (status && !['pending','accepted','declined','expired','confirmed'].includes(status))
      return NextResponse.json({success:false,error:'Estado inválido.'},{status:400});
    let query = access.tenant.admin.from('special_hour_requests')
      .select('id,shop_id,location_id,service_id,professional_id,requested_at,customer_name,customer_phone,customer_email,customer_note,status,expires_at,responded_at,created_at,services(name),professionals(name),locations(name,timezone)')
      .eq('barbershop_id',access.tenant.barbershopId).order('created_at',{ascending:false}).limit(250);
    if (status) query = query.eq('status',status);
    const { data,error } = await query;
    if (error) throw error;
    return NextResponse.json({success:true,requests:data ?? []},{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    console.error('[SPECIAL_HOUR_REQUEST_LIST_ERROR]',error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json({success:false,error:'Não foi possível carregar os pedidos.'},{status:503});
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const access = await authorize(request);
    if ('response' in access) return access.response;
    const parsed = await readJsonObject(request,{maxBytes:2048,allowedKeys:['id','decision']});
    if (!parsed.ok) return parsed.response;
    const id = typeof parsed.value.id === 'string' ? parsed.value.id : '';
    const decision = typeof parsed.value.decision === 'string' ? parsed.value.decision : '';
    if (!UUID_PATTERN.test(id) || !['accepted','declined'].includes(decision))
      return NextResponse.json({success:false,error:'Dados inválidos.'},{status:400});
    const now = new Date().toISOString();
    const { data,error } = await (access.tenant.admin as any).rpc('decide_special_hour_request_atomic', {
      p_request_id:id,
      p_barbershop_id:access.tenant.barbershopId,
      p_responded_by:access.tenant.userId,
      p_decision:decision,
    });
    if (error) {
      if (error.code === '23P01' || String(error.message ?? '').includes('SPECIAL_HOUR_REQUEST_CONFLICT')) {
        return NextResponse.json({success:false,error:'Este horário já tem um conflito na agenda ou com outro pedido aceite.'},{status:409});
      }
      if (String(error.message ?? '').includes('SPECIAL_HOUR_REQUEST_NOT_PENDING')) {
        return NextResponse.json({success:false,error:'Este pedido já expirou ou foi respondido.'},{status:409});
      }
      throw error;
    }
    if (!data) return NextResponse.json({success:false,error:'Não foi possível atualizar o pedido.'},{status:409});
    let confirmationUrl: string | null = null;
    if (decision === 'accepted') {
      try {
        const rawToken = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(rawToken).digest('hex');
        const confirmationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const { error: tokenError } = await (access.tenant.admin as any).from('special_hour_requests')
          .update({ confirmation_token_hash: tokenHash, confirmation_expires_at: confirmationExpiresAt })
          .eq('id', id).eq('barbershop_id', access.tenant.barbershopId).eq('status', 'accepted');
        if (tokenError) throw tokenError;
        confirmationUrl = `https://barbers.silentra.me/confirmar-horario-especial#token=${rawToken}`;
      } catch (tokenError) {
        console.error('[SPECIAL_HOUR_CONFIRMATION_TOKEN_ERROR]', tokenError instanceof Error ? tokenError.name : 'UNKNOWN');
      }
    }
    try {
      const [{data:shop},{data:requestDetails}] = await Promise.all([
        access.tenant.admin.from('barbershops').select('name,slug,default_language').eq('id',data.barbershop_id).maybeSingle(),
        access.tenant.admin.from('special_hour_requests')
          .select('requested_at,services(name),professionals(name),locations(timezone)')
          .eq('id',id).eq('barbershop_id',access.tenant.barbershopId).maybeSingle(),
      ]);
      const language = String(shop?.default_language ?? '').toLowerCase().startsWith('en') ? 'en' : 'pt';
      const serviceRelation = Array.isArray(requestDetails?.services)?requestDetails.services[0]:requestDetails?.services;
      const professionalRelation = Array.isArray(requestDetails?.professionals)?requestDetails.professionals[0]:requestDetails?.professionals;
      const locationRelation = Array.isArray(requestDetails?.locations)?requestDetails.locations[0]:requestDetails?.locations;
      const values = {
        CUSTOMER_NAME: String(data.customer_name ?? 'Cliente'),
        BARBERSHOP_NAME: shop?.name ?? 'barbearia',
        SERVICE_NAME: serviceRelation?.name ?? '—',
        PROFESSIONAL_NAME: professionalRelation?.name ?? '—',
        BOOKING_DATE_TIME: formatEmailDateTime(data.requested_at, {
          language,
          timeZone: locationRelation?.timezone,
        }),
      };
      const email = decision === 'accepted'
        ? silentraEmail(
            'special-hour-accepted',
            { ...values, CONFIRMATION_URL: confirmationUrl ?? '' },
            // The template always has a button, so it needs a link.
            { language, useTemplate: Boolean(confirmationUrl) },
          )
        : silentraEmail(
            'special-hour-declined',
            {
              ...values,
              ...(shop?.slug
                ? { BOOKING_URL: `https://barbers.silentra.me/barbershops/${encodeURIComponent(shop.slug)}` }
                : {}),
            },
            { language },
          );
      await sendEmail({
        to: data.customer_email,
        toName: data.customer_name,
        barbershopId: access.tenant.barbershopId,
        senderName: shop?.name,
        ...email,
      });
    } catch (notificationError) {
      console.error('[SPECIAL_HOUR_CUSTOMER_EMAIL_ERROR]',notificationError instanceof Error?notificationError.name:'UNKNOWN');
    }
    return NextResponse.json({success:true,request:data},{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    console.error('[SPECIAL_HOUR_REQUEST_DECISION_ERROR]',error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json({success:false,error:'Não foi possível atualizar o pedido.'},{status:503});
  }
}
export const GET = withApiObservability('/api/dashboard/special-hour-requests',GET__unobserved);
export const PATCH = withApiObservability('/api/dashboard/special-hour-requests',PATCH__unobserved);
