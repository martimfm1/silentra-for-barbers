import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character] ?? character);

function authorized(request:Request) {
  const expected=process.env.CRON_SECRET;
  return Boolean(expected) && (
    request.headers.get('authorization')===`Bearer ${expected}` ||
    request.headers.get('x-cron-secret')===expected
  );
}
async function GET__unobserved(request:Request) {
  if(!authorized(request)) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  try {
    const admin=createAdminClient();
    const now=new Date().toISOString();
    const {data:expired,error:readError}=await (admin as any).from('special_hour_requests')
      .select('id,customer_name,customer_email,requested_at,barbershop_id,locations(timezone)')
      .eq('status','pending').lte('expires_at',now).order('expires_at',{ascending:true}).limit(250);
    if(readError) throw readError;
    const ids=(expired??[]).map((item:any)=>item.id);
    if(ids.length===0) return NextResponse.json({success:true,expired:0});
    const {data:updated,error:updateError}=await (admin as any).from('special_hour_requests')
      .update({status:'expired',updated_at:now}).in('id',ids).eq('status','pending').lte('expires_at',now).select('id');
    if(updateError) throw updateError;
    const expiredIds=new Set((updated??[]).map((item:any)=>item.id));
    const notifications=(expired??[]).filter((item:any)=>expiredIds.has(item.id)).map(async(item:any)=>{
      try {
        const location=Array.isArray(item.locations)?item.locations[0]:item.locations;
        const timeZone=typeof location?.timezone==='string'&&location.timezone?location.timezone:'Europe/Lisbon';
        const formatted=new Intl.DateTimeFormat('pt-PT',{dateStyle:'full',timeStyle:'short',timeZone}).format(new Date(item.requested_at));
        const safeName=escapeHtml(String(item.customer_name??''));
        await sendEmail({
          to:item.customer_email,
          toName:item.customer_name,
          subject:'O teu pedido de horário especial expirou',
          htmlContent:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#18181b"><h2>O pedido expirou</h2><p>Olá ${safeName},</p><p>O barbeiro não respondeu ao teu pedido de horário especial dentro do prazo de 2 horas.</p><p><strong>${formatted}</strong></p><p>Podes enviar um novo pedido ou escolher um horário disponível na agenda.</p><p style="font-size:12px;color:#71717a">Silentra for Barbers</p></div>`,
          textContent:`Olá ${String(item.customer_name??'')}, o teu pedido de horário especial para ${formatted} expirou porque não recebeu resposta dentro de 2 horas.`,
        });
      } catch(error) {
        console.error('[SPECIAL_HOUR_EXPIRY_EMAIL_ERROR]',error instanceof Error?error.name:'UNKNOWN');
      }
    });
    await Promise.all(notifications);
    return NextResponse.json({success:true,expired:expiredIds.size});
  } catch(error) {
    console.error('[SPECIAL_HOUR_EXPIRY_CRON_ERROR]',error instanceof Error?error.message:'UNKNOWN');
    return NextResponse.json({success:false,error:'Could not expire special-hour requests.'},{status:503});
  }
}
export const GET=withApiObservability('/api/cron/expire-special-hour-requests',GET__unobserved);
