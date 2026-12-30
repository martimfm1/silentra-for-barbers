import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import { sendEmail } from '@/lib/email/transport';
import { getReservedAppointmentMinutes } from '@/lib/bookings/appointment-capacity';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

const ROLES = ['owner','admin','manager','barber','receptionist','staff'] as const;
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character] ?? character);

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
    const now = new Date().toISOString();
    await (access.tenant.admin as any).from('special_hour_requests').update({status:'expired',updated_at:now})
      .eq('barbershop_id',access.tenant.barbershopId).eq('status','pending').lte('expires_at',now);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    if (status && !['pending','accepted','declined','expired'].includes(status))
      return NextResponse.json({success:false,error:'Estado inválido.'},{status:400});
    let query = access.tenant.admin.from('special_hour_requests')
      .select('id,shop_id,location_id,service_id,professional_id,requested_at,customer_name,customer_phone,customer_email,customer_note,status,expires_at,responded_at,created_at,services(name),professionals(name),locations(name)')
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
    if (decision === 'accepted') {
      const { data: candidate, error: candidateError } = await (access.tenant.admin as any)
        .from('special_hour_requests')
        .select('requested_at,professional_id,services(duration,buffer_minutes),professionals(buffer_minutes)')
        .eq('id',id).eq('barbershop_id',access.tenant.barbershopId)
        .eq('status','pending').gt('expires_at',now).maybeSingle();
      if (candidateError) throw candidateError;
      if (!candidate)
        return NextResponse.json({success:false,error:'Este pedido já expirou ou foi respondido.'},{status:409});
      const service = Array.isArray(candidate.services)?candidate.services[0]:candidate.services;
      const duration = Math.min(Math.max(Number(service?.duration??30),1),1440);
      const professional = candidate.professionals && Array.isArray(candidate.professionals) ? candidate.professionals[0] : candidate.professionals;
      const buffer = Math.min(Math.max(Number(professional?.buffer_minutes??service?.buffer_minutes??0),0),120);
      const start = new Date(candidate.requested_at).getTime();
      const end = start + (duration+buffer)*60_000;
      const from = new Date(start-28*60*60_000).toISOString();
      const to = new Date(end).toISOString();
      const { data: appointments, error: appointmentsError } = await access.tenant.admin
        .from('appointments')
        .select('date_hour,duration_minutes,buffer_minutes,services(duration,buffer_minutes)')
        .eq('barbershop_id',access.tenant.barbershopId)
        .eq('professional_id',candidate.professional_id)
        .in('status',['pending','scheduled'])
        .gte('date_hour',from).lt('date_hour',to);
      if (appointmentsError) throw appointmentsError;
      const appointmentConflict = (appointments??[]).some((appointment:any)=>{
        const appointmentStart = new Date(appointment.date_hour).getTime();
        const appointmentEnd = appointmentStart + getReservedAppointmentMinutes(appointment)*60_000;
        return start < appointmentEnd && end > appointmentStart;
      });
      const { data: acceptedRequests, error: acceptedError } = await (access.tenant.admin as any)
        .from('special_hour_requests')
        .select('requested_at,services(duration,buffer_minutes)')
        .eq('barbershop_id',access.tenant.barbershopId)
        .eq('professional_id',candidate.professional_id)
        .eq('status','accepted').neq('id',id)
        .gte('requested_at',from).lt('requested_at',to);
      if (acceptedError) throw acceptedError;
      const acceptedConflict = (acceptedRequests??[]).some((other:any)=>{
        const otherService=Array.isArray(other.services)?other.services[0]:other.services;
        const otherStart=new Date(other.requested_at).getTime();
        const otherEnd=otherStart+(Math.min(Math.max(Number(otherService?.duration??30),1),1440)+Math.min(Math.max(Number(otherService?.buffer_minutes??0),0),120))*60_000;
        return start<otherEnd&&end>otherStart;
      });
      if (appointmentConflict || acceptedConflict)
        return NextResponse.json({success:false,error:'Este horário já tem um conflito na agenda ou com outro pedido aceite.'},{status:409});
    }
    const { data,error } = await (access.tenant.admin as any).from('special_hour_requests')
      .update({status:decision,responded_by:access.tenant.userId,responded_at:now,updated_at:now})
      .eq('id',id).eq('barbershop_id',access.tenant.barbershopId)
      .eq('status','pending').gt('expires_at',now)
      .select('id,status,requested_at,customer_email,customer_name,expires_at,barbershop_id').maybeSingle();
    if (error) throw error;
    if (!data) {
      await access.tenant.admin.from('special_hour_requests').update({status:'expired',updated_at:now})
        .eq('id',id).eq('barbershop_id',access.tenant.barbershopId).eq('status','pending').lte('expires_at',now);
      return NextResponse.json({success:false,error:'Este pedido já expirou ou foi respondido.'},{status:409});
    }
    try {
      const [{data:shop},{data:requestDetails}] = await Promise.all([
        access.tenant.admin.from('barbershops').select('name').eq('id',data.barbershop_id).maybeSingle(),
        access.tenant.admin.from('special_hour_requests')
          .select('requested_at,services(name),professionals(name),locations(timezone)')
          .eq('id',id).eq('barbershop_id',access.tenant.barbershopId).maybeSingle(),
      ]);
      const en = request.headers.get('accept-language')?.toLowerCase().includes('en') ?? false;
      const serviceRelation = Array.isArray(requestDetails?.services)?requestDetails.services[0]:requestDetails?.services;
      const professionalRelation = Array.isArray(requestDetails?.professionals)?requestDetails.professionals[0]:requestDetails?.professionals;
      const locationRelation = Array.isArray(requestDetails?.locations)?requestDetails.locations[0]:requestDetails?.locations;
      const timeZone = typeof locationRelation?.timezone === 'string' && locationRelation.timezone ? locationRelation.timezone : 'Europe/Lisbon';
      const formatted = new Intl.DateTimeFormat(en?'en-GB':'pt-PT',{dateStyle:'full',timeStyle:'short',timeZone}).format(new Date(data.requested_at));
      const safeName = escapeHtml(data.customer_name);
      const safeShopName = escapeHtml(shop?.name ?? 'Silentra for Barbers');
      const safeServiceName = escapeHtml(serviceRelation?.name ?? '');
      const safeProfessionalName = escapeHtml(professionalRelation?.name ?? '');
      const subject = decision==='accepted'
        ? (en?'Your special-hour request was accepted':'O teu pedido de horário especial foi aceite')
        : (en?'Your special-hour request was declined':'O teu pedido de horário especial foi recusado');
      const htmlContent = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#18181b"><h2>${subject}</h2><p>${en?'Hello':'Olá'} ${safeName},</p><p>${decision==='accepted'?(en?'The barber can receive you at the requested time.':'O barbeiro tem disponibilidade para te receber no horário pedido.'):(en?'Unfortunately, the barber cannot receive you at that time.':'Infelizmente, o barbeiro não te consegue receber nesse horário.')}</p><p><strong>${formatted}</strong></p><p>${safeServiceName} · ${safeProfessionalName}</p><p>${safeShopName}</p><p style="color:#71717a;font-size:12px">${en?'This response does not create a confirmed appointment.':'Esta resposta não cria uma marcação confirmada.'}</p></div>`;
      await sendEmail({to:data.customer_email,toName:data.customer_name,subject,htmlContent,textContent:`${subject}\n${formatted}\n${serviceRelation?.name??''} · ${professionalRelation?.name??''}\n${en?'This is not a confirmed appointment.':'Esta resposta não é uma marcação confirmada.'}`});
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
