import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

async function createRequestClient(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (authorization?.startsWith('Bearer ')) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey)
      throw new Error('Supabase server configuration is incomplete.');
    return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient();
}

async function POST__unobserved(request: Request) {
  const user = await getCurrentUser(request);
  if (!user)
    return NextResponse.json(
      { error: 'Inicia sessão com o email que recebeu o convite.' },
      { status: 401 },
    );
  const body = (await request.json().catch(() => null)) as {
    token?: unknown;
  } | null;
  if (typeof body?.token !== 'string' || !/^[a-f0-9]{64}$/i.test(body.token))
    return NextResponse.json(
      { error: 'Token de convite inválido.' },
      { status: 400 },
    );
  const tokenHash = createHash('sha256').update(body.token).digest('hex');
  const supabase = await createRequestClient(request);
  const { error } = await supabase.rpc('enterprise_accept_team_invite', {
    p_token_hash: tokenHash,
  });
  if (error) {
    const message =
      error.message === 'verified_email_required'
        ? 'Confirma o teu endereço de email antes de aceitar o convite.'
        : error.message === 'invite_invalid_expired_or_email_mismatch'
          ? 'O convite expirou, foi revogado ou pertence a outro email.'
          : 'Não foi possível aceitar o convite.';
    return NextResponse.json(
      { error: message },
      { status: error.code === '42501' ? 403 : 400 },
    );
  }
  return NextResponse.json({ success: true });
}
export const POST = withApiObservability(
  '/api/enterprise/team/invites/accept',
  POST__unobserved,
);
