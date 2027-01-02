import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import {
  hasValidCronSecret,
  hasValidSignedCronRequest,
} from '@/lib/security/secret-comparison';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';
import { formatEmailDateTime } from '@/lib/email/format';

/** Values shared by the two emails about a request that ran out of time. */
function emailValues(item: any) {
  const one = (relation: any) => (Array.isArray(relation) ? relation[0] : relation);
  const shop = one(item.shops);
  return {
    CUSTOMER_NAME: String(item.customer_name ?? 'Cliente'),
    BARBERSHOP_NAME: shop?.name ?? 'barbearia',
    BOOKING_DATE_TIME: formatEmailDateTime(item.requested_at, {
      timeZone: one(item.locations)?.timezone,
    }),
    BOOKING_URL: shop?.slug
      ? `https://barbers.silentra.me/barbershops/${encodeURIComponent(shop.slug)}`
      : 'https://barbers.silentra.me/barbershops',
  };
}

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
      .select('id,customer_name,customer_email,requested_at,barbershop_id,locations(timezone),shops(name,slug)')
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
        await sendEmail({
          to:item.customer_email,
          toName:item.customer_name,
          barbershopId:item.barbershop_id,
          senderName:emailValues(item).BARBERSHOP_NAME,
          ...silentraEmail('special-hour-unanswered',emailValues(item)),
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
      .select('id,customer_name,customer_email,requested_at,barbershop_id,locations(timezone),shops(name,slug)')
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
          await sendEmail({
            to: item.customer_email,
            toName: item.customer_name,
            barbershopId: item.barbershop_id,
            senderName: emailValues(item).BARBERSHOP_NAME,
            ...silentraEmail('special-hour-not-confirmed', emailValues(item)),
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
