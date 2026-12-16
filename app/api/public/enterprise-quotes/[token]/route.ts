import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit, getClientIp } from '@/lib/security/public-rate-limit';
export const runtime='nodejs';
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');
async function GET__unobserved(request:Request,{params}:{params:Promise<{token:string}>}) {
 try {
  const {token}=await params;
  if(!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return NextResponse.json({error:'Invalid or expired link'},{status:404});
  if(!(await consumePublicRateLimit(request,'enterprise_quote_view',token,30,60))) return NextResponse.json({error:'Too many requests'},{status:429});
  if(!(await consumePublicRateLimit(request,'enterprise_quote_action',token,10,60))) return NextResponse.json({error:'Too many requests'},{status:429});
  const nowDate=new Date(), now=nowDate.toISOString();
  const admin=createAdminClient(), tokenHash=hash(token);
  const {data:quote,error}=await admin.from('enterprise_quotes').select(
    'id,quote_number,status,recipient_name,recipient_email,valid_until,contract_duration_months,customer_terms,public_token_expires_at,public_token_revoked_at,last_viewed_at,current_version_id,barbershop_id'
  ).eq('public_token_hash',tokenHash).maybeSingle();
  if(error) throw error;
  const expired=Boolean(quote&&(
    Date.parse(quote.valid_until)<=nowDate.getTime()||
    !quote.public_token_expires_at||
    Date.parse(quote.public_token_expires_at)<=nowDate.getTime()
  ));
  if(quote&&expired&&['sent','viewed','negotiating'].includes(quote.status)) {
    const {error:expireError}=await admin.from('enterprise_quotes').update({
      status:'expired',public_token_hash:null,public_token_revoked_at:now,updated_at:now
    }).eq('id',quote.id).eq('public_token_hash',tokenHash);
    if(expireError) throw expireError;
    const {error:eventError}=await admin.from('enterprise_quote_events').insert({
      quote_id:quote.id,barbershop_id:quote.barbershop_id,version_id:quote.current_version_id,
      actor_type:'system',event_type:'expired'
    });
    if(eventError) throw eventError;
  }
  if(!quote||quote.public_token_revoked_at||expired||
    !['sent','viewed','negotiating'].includes(quote.status))
    return NextResponse.json({error:'This proposal link is no longer available'},{status:410});
  const {data:version,error:versionError}=await admin.from('enterprise_quote_versions').select(
    'id,version_number,pricing_result,subtotal_cents,discount_cents,tax_cents,total_cents,interval,conditions,created_at'
  ).eq('id',quote.current_version_id).eq('quote_id',quote.id).maybeSingle();
  if(versionError) throw versionError;
  if(!version) return NextResponse.json({error:'Proposal version not found'},{status:404});
  const {data:shop}=await admin.from('barbershops').select('name').eq('id',quote.barbershop_id).maybeSingle();
  const viewedRecently=Boolean(quote.last_viewed_at);
  if(!viewedRecently) {
    const nextStatus=quote.status==='sent'?'viewed':quote.status;
    await admin.from('enterprise_quotes').update({status:nextStatus,last_viewed_at:now,updated_at:now})
      .eq('id',quote.id).eq('public_token_hash',tokenHash).in('status',['sent','viewed','negotiating']);
    await admin.from('enterprise_quote_events').insert({
      quote_id:quote.id,barbershop_id:quote.barbershop_id,version_id:version.id,actor_type:'customer',event_type:'viewed'
    });
  } else {
    await admin.from('enterprise_quotes').update({last_viewed_at:now}).eq('id',quote.id).eq('public_token_hash',tokenHash);
  }
  return NextResponse.json({quote:{id:quote.id,quoteNumber:quote.quote_number,status:quote.status,
    recipientName:quote.recipient_name,validUntil:quote.valid_until,contractDurationMonths:quote.contract_duration_months,
    terms:quote.customer_terms,organizationName:shop?.name??'Organização',version},},
    {headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 } catch {
  return NextResponse.json({error:'Unable to load proposal'},{status:500});
 }
}
async function POST__unobserved(request:Request,{params}:{params:Promise<{token:string}>}) {
 try {
  const {token}=await params;
  if(!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return NextResponse.json({error:'Invalid or expired link'},{status:404});
  const parsed=await readJsonObject(request,{maxBytes:8*1024,allowedKeys:['action','name','email','message','consent']});
  if(!parsed.ok) return parsed.response;
  const b=parsed.value, action=b.action;
  const name=typeof b.name==='string'?b.name.trim().slice(0,160):'';
  const email=typeof b.email==='string'?b.email.trim().toLowerCase().slice(0,254):'';
  const message=typeof b.message==='string'?b.message.trim().slice(0,3000):'';
  if(!['accept','reject','request_changes'].includes(String(action))||name.length<2||!/^\S+@\S+\.\S+$/.test(email))
    return NextResponse.json({error:'Invalid response details'},{status:400});
  const nowDate=new Date(), now=nowDate.toISOString();
  const admin=createAdminClient(), tokenHash=hash(token);
  const {data:quote,error}=await admin.from('enterprise_quotes').select(
    'id,barbershop_id,status,current_version_id,recipient_email,valid_until,public_token_expires_at,public_token_revoked_at'
  ).eq('public_token_hash',tokenHash).maybeSingle();
  if(error) throw error;
  if(!quote||quote.public_token_revoked_at||!quote.public_token_expires_at||Date.parse(quote.public_token_expires_at)<=nowDate.getTime())
    return NextResponse.json({error:'Invalid or expired link'},{status:410});
  if(email!==quote.recipient_email.toLowerCase()) return NextResponse.json({error:'Use the email address to which this proposal was sent'},{status:403});
  if(Date.parse(quote.valid_until)<=nowDate.getTime()) {
    await admin.from('enterprise_quotes').update({status:'expired',updated_at:now}).eq('id',quote.id);
    return NextResponse.json({error:'Proposal expired'},{status:410});
  }
  if(!['sent','viewed','negotiating'].includes(quote.status))
    return NextResponse.json({error:'Proposal is no longer actionable'},{status:409});
  if(action==='accept') {
    if(b.consent!==true) return NextResponse.json({error:'Acceptance consent is required'},{status:400});
    const ip=getClientIp(request);
    const metadata={consentVersion:'enterprise-quote-acceptance-v1',consentText:'Aceito esta proposta comercial Enterprise e as condições apresentadas nesta versão.',
      userAgent:(request.headers.get('user-agent')??'').slice(0,500),
      ipHash:ip?createHash('sha256').update(ip).digest('hex'):null,acceptedAt:now};
    const {data,error:acceptError}=await admin.rpc('accept_enterprise_quote_atomic',{
      p_quote_id:quote.id,p_token_hash:tokenHash,p_version_id:quote.current_version_id,p_name:name,p_email:email,p_metadata:metadata
    });
    if(acceptError) throw acceptError;
    if(!data?.ok) {
      const status=data?.code==='INVALID_TOKEN'?410:data?.code==='NOT_FOUND'?404:data?.code==='EMAIL_MISMATCH'?403:409;
      return NextResponse.json({error:data?.code??'ACCEPTANCE_FAILED'},{status});
    }
    return NextResponse.json({success:true,status:'accepted'});
  }
  if(action==='reject') {
    const {data:updated,error:updateError}=await admin.from('enterprise_quotes').update({status:'rejected',updated_at:now})
      .eq('id',quote.id).eq('current_version_id',quote.current_version_id).in('status',['sent','viewed','negotiating'])
      .select('id').maybeSingle();
    if(updateError) throw updateError;
    if(!updated) return NextResponse.json({error:'Proposal has already changed'},{status:409});
    await admin.from('enterprise_quote_events').insert({quote_id:quote.id,barbershop_id:quote.barbershop_id,
      version_id:quote.current_version_id,actor_type:'customer',event_type:'rejected',message});
    return NextResponse.json({success:true,status:'rejected'});
  }
  if(message.length<5) return NextResponse.json({error:'Please describe the changes you want'},{status:400});
  const {data:updated,error:updateError}=await admin.from('enterprise_quotes').update({status:'negotiating',updated_at:now})
    .eq('id',quote.id).eq('current_version_id',quote.current_version_id).in('status',['sent','viewed','negotiating'])
    .select('id').maybeSingle();
  if(updateError) throw updateError;
  if(!updated) return NextResponse.json({error:'Proposal has already changed'},{status:409});
  const {error:eventError}=await admin.from('enterprise_quote_events').insert({quote_id:quote.id,barbershop_id:quote.barbershop_id,
    version_id:quote.current_version_id,actor_type:'customer',event_type:'counterproposal_requested',message});
  if(eventError) throw eventError;
  return NextResponse.json({success:true,status:'negotiating'});
 } catch {
  return NextResponse.json({error:'Unable to process proposal response'},{status:500});
 }
}
export const GET=withApiObservability('/api/public/enterprise-quotes/[token]',GET__unobserved);
export const POST=withApiObservability('/api/public/enterprise-quotes/[token]',POST__unobserved);
