import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import {
  hasValidCronSecret,
  hasValidSignedCronRequest,
} from '@/lib/security/secret-comparison';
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
  const cronSecret=process.env.CRON_SECRET;
  return (
    hasValidCronSecret(request,cronSecret) ||
    hasValidSignedCronRequest(
      request,
      process.env.BOOKING_OUTBOX_CRON_SECRET ?? cronSecret,
      'expire-special-hour-requests',
    )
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
    let expiredIds = new Set<string>();
    if(ids.length>0) {
      const {data:updated,error:updateError}=await (admin as any).from('special_hour_requests')
        .update({status:'expired',updated_at:now}).in('id',ids).eq('status','pending').lte('expires_at',now).select('id');
      if(updateError) throw updateError;
      expiredIds=new Set((updated??[]).map((item:any)=>item.id));
    }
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

    const confirmationFallbackCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const confirmationExpiryFilter = `confirmation_expires_at.lte.${now},and(confirmation_expires_at.is.null,responded_at.lte.${confirmationFallbackCutoff})`;
    const { data: unconfirmed, error: unconfirmedReadError } = await (admin as any)
      .from('special_hour_requests')
      .select('id,customer_name,customer_email,requested_at,locations(timezone)')
      .eq('status', 'accepted')
      .or(confirmationExpiryFilter)
      .order('responded_at', { ascending: true })
      .limit(250);
    if (unconfirmedReadError) throw unconfirmedReadError;
    const unconfirmedIds = (unconfirmed ?? []).map((item: any) => item.id);
    let expiredConfirmations = 0;
    if (unconfirmedIds.length > 0) {
      const { data: expiredAccepted, error: expireAcceptedError } = await (admin as any)
        .from('special_hour_requests')
        .update({
          status: 'expired',
          confirmation_token_hash: null,
          updated_at: now,
        })
        .in('id', unconfirmedIds)
        .eq('status', 'accepted')
        .or(confirmationExpiryFilter)
        .select('id');
      if (expireAcceptedError) throw expireAcceptedError;
      expiredConfirmations = expiredAccepted?.length ?? 0;
      const expiredConfirmationIds = new Set((expiredAccepted ?? []).map((item: any) => item.id));
      await Promise.all((unconfirmed ?? []).filter((item: any) => expiredConfirmationIds.has(item.id)).map(async (item: any) => {
        try {
          const location = Array.isArray(item.locations) ? item.locations[0] : item.locations;
          const timeZone = typeof location?.timezone === 'string' && location.timezone ? location.timezone : 'Europe/Lisbon';
          const formatted = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'full', timeStyle: 'short', timeZone })
            .format(new Date(item.requested_at));
          await sendEmail({
            to: item.customer_email,
            toName: item.customer_name,
            subject: 'O prazo para confirmar a tua marcação terminou',
            htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#18181b"><h2>O prazo de confirmação terminou</h2><p>Olá ${escapeHtml(String(item.customer_name ?? ''))},</p><p>O horário especial aprovado para <strong>${formatted}</strong> já não está reservado porque a marcação não foi confirmada dentro de 24 horas.</p><p>Podes enviar um novo pedido à barbearia.</p><p style="font-size:12px;color:#71717a">Silentra for Barbers</p></div>`,
            textContent: `Olá ${String(item.customer_name ?? '')}, o prazo de 24 horas para confirmar o horário especial de ${formatted} terminou. Envia um novo pedido à barbearia se ainda pretendes marcar.`,
          });
        } catch (emailError) {
          console.error('[SPECIAL_HOUR_CONFIRMATION_EXPIRY_EMAIL_ERROR]', emailError instanceof Error ? emailError.name : 'UNKNOWN');
        }
      }));
    }

    return NextResponse.json({success:true,expired:expiredIds.size,expiredConfirmations});
  } catch(error) {
    console.error('[SPECIAL_HOUR_EXPIRY_CRON_ERROR]',error instanceof Error?error.message:'UNKNOWN');
    return NextResponse.json({success:false,error:'Could not expire special-hour requests.'},{status:503});
  }
}
export const GET=withApiObservability('/api/cron/expire-special-hour-requests',GET__unobserved);
