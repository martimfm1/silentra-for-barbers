import { createHash } from 'node:crypto';
import {
  createAuthAccountCreationIntent,
  revokeAuthAccountCreationIntent,
  AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY,
} from '@/lib/auth/account-creation-intent';
import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { withApiObservability } from '@/lib/observability/api';
import { TERMS_VERSION } from '@/lib/legal/terms-and-conditions';

const PASSWORD_MIN_LENGTH = 12;

async function POST__unobserved(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    token?: unknown;
    password?: unknown;
  } | null;
  if (
    typeof body?.token !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(body.token) ||
    typeof body.password !== 'string' ||
    body.password.length < PASSWORD_MIN_LENGTH ||
    body.password.length > 128
  ) {
    return NextResponse.json(
      { error: 'O convite ou a palavra-passe não são válidos. Usa pelo menos 12 caracteres.' },
      { status: 400 },
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return NextResponse.json(
      { error: 'O serviço de ativação de contas está temporariamente indisponível.' },
      { status: 503 },
    );
  }

  const tokenHash = createHash('sha256').update(body.token).digest('hex');
  const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: invite, error: inviteError } = await admin
    .from('enterprise_team_invites')
    .select('id,email,expires_at,accepted_at,revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (
    inviteError ||
    !invite ||
    invite.accepted_at ||
    invite.revoked_at ||
    new Date(invite.expires_at).getTime() <= Date.now()
  ) {
    return NextResponse.json(
      { error: 'Este convite é inválido, já foi utilizado ou expirou.' },
      { status: 400 },
    );
  }

  const email = String(invite.email).trim().toLowerCase();
  let teamMemberIntentToken: string;
  try {
    teamMemberIntentToken = await createAuthAccountCreationIntent(admin, 'barber');
  } catch (intentError) {
    console.error('[TEAM_INVITE_ACCOUNT_INTENT_CREATE_FAILED]', {
      reason: intentError instanceof Error ? intentError.message : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'O serviço de ativação de contas está temporariamente indisponível.' },
      { status: 503 },
    );
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: body.password,
    email_confirm: true,
    user_metadata: {
      invited_via: 'enterprise_team_invite',
      // Evidence of which Terms were shown and accepted on the invite form.
      terms_version: TERMS_VERSION,
      terms_accepted_at: new Date().toISOString(),
      [AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY]: teamMemberIntentToken,
    },
  });
  if (createError || !created.user) {
    try {
      await revokeAuthAccountCreationIntent(admin, teamMemberIntentToken);
    } catch (cleanupError) {
      console.error('[TEAM_INVITE_ACCOUNT_INTENT_REVOKE_FAILED]', {
        reason: cleanupError instanceof Error ? cleanupError.message : 'UNKNOWN',
      });
    }
    const alreadyExists =
      createError?.message.toLowerCase().includes('already') ||
      createError?.message.toLowerCase().includes('registered');
    return NextResponse.json(
      {
        error: alreadyExists
          ? 'Este email já tem uma conta. Inicia sessão ou recupera a palavra-passe para aceitar o convite.'
          : 'Não foi possível criar a conta. Tenta novamente.',
        email,
      },
      { status: alreadyExists ? 409 : 400 },
    );
  }

  const { data: createdProfile, error: profileError } = await admin
    .from('users')
    .select('id,role,barbershop_id')
    .eq('id', created.user.id)
    .maybeSingle();
  if (
    profileError ||
    !createdProfile ||
    createdProfile.role !== 'barber' ||
    createdProfile.barbershop_id !== null
  ) {
    const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
    console.error('[TEAM_INVITE_ACCOUNT_PROFILE_CREATION_FAILED]', {
      code: profileError?.code ?? 'PROFILE_NOT_CREATED_AS_TEAM_MEMBER',
      rollbackCode: rollbackError?.code ?? null,
    });
    return NextResponse.json(
      { error: 'Não foi possível preparar a conta da equipa. Tenta novamente mais tarde.' },
      { status: 500 },
    );
  }

  const authClient = createSupabaseClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: sessionData, error: signInError } = await authClient.auth.signInWithPassword({
    email,
    password: body.password,
  });
  if (signInError || !sessionData.session) {
    return NextResponse.json(
      { error: 'A conta foi criada, mas não foi possível iniciar sessão. Usa o email e a palavra-passe para entrar.', email },
      { status: 502 },
    );
  }

  const memberClient = createSupabaseClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${sessionData.session.access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: acceptError } = await memberClient.rpc('enterprise_accept_team_invite', {
    p_token_hash: tokenHash,
  });
  if (acceptError) {
    console.error('[TEAM_INVITE_ACCOUNT_SETUP_ACCEPT_FAILED]', acceptError.code ?? 'unknown');
    return NextResponse.json(
      { error: 'A conta foi criada, mas não foi possível concluir a entrada na equipa. Inicia sessão para tentares novamente.', email },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true, email }, { headers: { 'Cache-Control': 'no-store' } });
}

export const POST = withApiObservability(
  '/api/enterprise/team/invites/setup-password',
  POST__unobserved,
);
