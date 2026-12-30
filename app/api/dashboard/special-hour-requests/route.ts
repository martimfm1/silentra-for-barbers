import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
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
    const now = new Date().toISOString();
    await access.tenant.admin.from('special_hour_requests').update({status:'expired',updated_at:now})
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
    const { data,error } = await access.tenant.admin.from('special_hour_requests')
      .update({status:decision,responded_by:access.tenant.userId,responded_at:now,updated_at:now})
      .eq('id',id).eq('barbershop_id',access.tenant.barbershopId)
      .eq('status','pending').gt('expires_at',now)
      .select('id,status,requested_at,customer_email,customer_name,expires_at').maybeSingle();
    if (error) throw error;
    if (!data) {
      await access.tenant.admin.from('special_hour_requests').update({status:'expired',updated_at:now})
        .eq('id',id).eq('barbershop_id',access.tenant.barbershopId).eq('status','pending').lte('expires_at',now);
      return NextResponse.json({success:false,error:'Este pedido já expirou ou foi respondido.'},{status:409});
    }
    return NextResponse.json({success:true,request:data},{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    console.error('[SPECIAL_HOUR_REQUEST_DECISION_ERROR]',error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json({success:false,error:'Não foi possível atualizar o pedido.'},{status:503});
  }
}
export const GET = withApiObservability('/api/dashboard/special-hour-requests',GET__unobserved);
export const PATCH = withApiObservability('/api/dashboard/special-hour-requests',PATCH__unobserved);
