import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { parseContactEmail } from '@/lib/barbershops/contact-email';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const respond = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Only the owner and admins choose the email that customers see. */
async function authorize(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return { response: respond({ error: 'Não autenticado.' }, 401) };
  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from('users')
    .select('barbershop_id, role')
    .eq('id', user.id)
    .maybeSingle();
  if (
    error ||
    !profile?.barbershop_id ||
    !['owner', 'admin'].includes(profile.role)
  )
    return {
      response: respond(
        { error: 'Só o proprietário e os administradores podem gerir este email.' },
        403,
      ),
    };
  return { barbershopId: profile.barbershop_id as string };
}

async function GET__unobserved(request: Request) {
  const access = await authorize(request);
  if (access.response) return access.response;
  const { data, error } = await createAdminClient()
    .from('barbershops')
    .select('contact_email')
    .eq('id', access.barbershopId)
    .maybeSingle();
  if (error || !data) {
    console.error('[BARBERSHOP_CONTACT_EMAIL_READ]', error?.code ?? 'NOT_FOUND');
    return respond({ error: 'Não foi possível carregar o email de contacto.' }, 503);
  }
  return respond({ contactEmail: data.contact_email ?? '' });
}

async function PATCH__unobserved(request: Request) {
  const access = await authorize(request);
  if (access.response) return access.response;
  const body = await readJsonObject(request, {
    maxBytes: 1024,
    allowedKeys: ['contactEmail'],
  });
  if (!body.ok) return body.response;
  const parsed = parseContactEmail(body.value.contactEmail);
  if (!parsed.ok)
    return respond({ error: 'Escreve um email válido, como ola@barbearia.pt.' }, 400);
  const { data, error } = await createAdminClient()
    .from('barbershops')
    .update({ contact_email: parsed.email })
    .eq('id', access.barbershopId)
    .select('contact_email')
    .maybeSingle();
  if (error || !data) {
    console.error('[BARBERSHOP_CONTACT_EMAIL_WRITE]', error?.code ?? 'NOT_FOUND');
    return respond({ error: 'Não foi possível guardar o email de contacto.' }, 503);
  }
  return respond({ contactEmail: data.contact_email ?? '' });
}

export const GET = withApiObservability(
  '/api/barbershops/contact-email',
  GET__unobserved,
);
export const PATCH = withApiObservability(
  '/api/barbershops/contact-email',
  PATCH__unobserved,
);
