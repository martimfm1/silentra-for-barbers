import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { UUID_PATTERN } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';

async function GET__unobserved(_request: Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const {id}=await params;
    if(!UUID_PATTERN.test(id)) return NextResponse.json({success:false,error:'Barbearia inválida.'},{status:400});
    const admin=createAdminClient();
    const {data,error}=await (admin as any).from('shops')
      .select('is_active,barbershops(allow_special_hour_requests)')
      .eq('id',id).maybeSingle();
    if(error) throw error;
    const settings=Array.isArray(data?.barbershops)?data.barbershops[0]:data?.barbershops;
    return NextResponse.json({success:true,enabled:data?.is_active===true && settings?.allow_special_hour_requests===true},{headers:{'Cache-Control':'no-store'}});
  } catch(error) {
    console.error('[SPECIAL_HOUR_SETTINGS_ERROR]',error instanceof Error?error.message:'UNKNOWN');
    return NextResponse.json({success:false,error:'Não foi possível carregar esta opção.'},{status:503});
  }
}
export const GET=withApiObservability('/api/shops/[id]/special-hour-settings',GET__unobserved);
