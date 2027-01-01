import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { getAuthCallbackUrl } from '@/lib/auth/email-confirmation';
import {
  createAuthAccountCreationIntent,
  revokeAuthAccountCreationIntent,
  AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY,
} from '@/lib/auth/account-creation-intent';
import { sendResendTemplateEmail } from '@/lib/email/resend';
import { EMAIL_PATTERN } from '@/lib/validation';
import {
  WEEKDAY_KEYS,
  validateWeeklySchedule,
  type WeeklySchedule,
} from '@/lib/scheduling/weekly-schedule';

export const runtime = 'nodejs';

const TIERS = new Set(['free', 'pro', 'team', 'enterprise']);

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeErrorDetails(error: unknown) {
  if (error instanceof Error) return { errorType: error.name };
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return { errorCode: error.code };
  }
  return { errorType: 'UnknownError' };
}

function isWeeklySchedule(value: unknown): value is WeeklySchedule {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const schedule = value as Record<string, unknown>;
  return WEEKDAY_KEYS.every((dayKey) => {
    const day = schedule[dayKey];
    if (!day || typeof day !== 'object' || Array.isArray(day)) return false;
    const candidate = day as Record<string, unknown>;
    const validIntervals = (intervals: unknown) =>
      Array.isArray(intervals) &&
      intervals.every((interval) =>
        Boolean(
          interval &&
          typeof interval === 'object' &&
          !Array.isArray(interval) &&
          typeof (interval as Record<string, unknown>).start === 'string' &&
          typeof (interval as Record<string, unknown>).end === 'string',
        ),
      );
    return (
      typeof candidate.day_off === 'boolean' &&
      validIntervals(candidate.work_intervals) &&
      validIntervals(candidate.break_intervals)
    );
  });
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const email = new URL(request.url).searchParams.get('email')?.trim().toLowerCase() ?? '';
    if (!EMAIL_PATTERN.test(email) || email.length > 254)
      return json({ error: 'Indica um email válido.' }, 400);

    const [profileResult, authResult] = await Promise.all([
      admin
        .from('users')
        .select('id,barbershop_id,role')
        .eq('email', email)
        .limit(2),
      admin.rpc('platform_admin_find_auth_user_by_email', {
        p_email: email,
      }),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (authResult.error) throw authResult.error;

    const profileMatches = Array.isArray(profileResult.data) ? profileResult.data : [];
    if (profileMatches.length > 1)
      return json({
        status: 'ambiguous',
        recommendedMode: null,
        canProvision: false,
        message: 'Foram encontrados vários perfis Silentra para este email. É necessária uma revisão manual.',
      });

    const authMatches = Array.isArray(authResult.data) ? authResult.data : [];
    if (authMatches.length > 1)
      return json({
        status: 'ambiguous',
        recommendedMode: null,
        canProvision: false,
        message: 'Foram encontradas várias contas de autenticação para este email. É necessária uma revisão manual.',
      });

    const authAccount = authMatches[0] as {
      user_id: string;
      email_confirmed_at: string | null;
    } | undefined;
    const profile = profileMatches[0];

    if (profile && (!authAccount || authAccount.user_id !== profile.id))
      return json({
        status: 'profile_without_auth',
        recommendedMode: null,
        canProvision: false,
        message: 'Foi encontrado um perfil Silentra sem uma conta de autenticação correspondente. É necessária uma recuperação manual antes de criar a barbearia.',
      });
    if (profile?.barbershop_id)
      return json({
        status: 'already_linked',
        recommendedMode: null,
        canProvision: false,
        message: 'Esta conta já está associada a uma barbearia.',
      });
    if (profile && !['client', 'owner'].includes(String(profile.role ?? '').toLowerCase()))
      return json({
        status: 'not_eligible',
        recommendedMode: null,
        canProvision: false,
        message: 'A conta existe, mas tem uma função de equipa ou administração e não pode ser convertida num proprietário.',
      });
    if (profile)
      return json({
        status: 'existing_profile',
        recommendedMode: 'existing',
        canProvision: true,
        emailConfirmed: Boolean(authAccount?.email_confirmed_at),
        message: 'Conta Silentra encontrada e sem barbearia associada. Podes ligá-la à nova organização.',
      });
    if (authAccount)
      return json({
        status: 'auth_without_profile',
        recommendedMode: 'existing',
        canProvision: true,
        emailConfirmed: Boolean(authAccount.email_confirmed_at),
        message: authAccount.email_confirmed_at
          ? 'Conta de autenticação encontrada sem perfil Silentra. A criação vai recuperar o perfil e associá-lo à barbearia.'
          : 'Foi encontrada uma conta por confirmar sem perfil Silentra. A criação vai recuperar o perfil; o cliente terá de concluir a confirmação do email.',
      });

    return json({
      status: 'new_account',
      recommendedMode: 'create',
      canProvision: true,
      emailConfirmed: false,
      message: 'Não existe conta com este email. Será criada e receberá um convite para ativar o acesso.',
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PROVISIONING_LOOKUP]', safeErrorDetails(error));
    return json({ error: 'Não foi possível verificar a conta.' }, 500);
  }
}

async function POST__unobserved(request: Request) {
  let invitedUserId: string | null = null;
  let didCreateAuthUser = false;

  try {
    assertSameOrigin(request);
    const { admin, user: actor } = await requirePlatformAdmin();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return json({ error: 'Dados do cliente inválidos.' }, 400);
    const data = body as Record<string, unknown>;

    const ownerName = text(data.ownerName, 120);
    const email = text(data.email, 254).toLowerCase();
    const phone = text(data.phone, 40);
    const barbershopName = text(data.barbershopName, 120);
    const address = text(data.address, 240);
    const city = text(data.city, 100);
    const weeklyScheduleValue = data.weeklySchedule;
    const plan = text(data.plan, 20).toLowerCase();
    const planCatalogId = text(data.planCatalogId, 36);
    const serviceName = text(data.serviceName, 100);
    const servicePrice = data.servicePrice === '' || data.servicePrice == null
      ? null
      : Number(data.servicePrice);
    const serviceDuration = data.serviceDuration === '' || data.serviceDuration == null
      ? 30
      : Number(data.serviceDuration);
    const accountMode = data.accountMode === 'existing' ? 'existing' : 'create';

    if (ownerName.length < 2 || !EMAIL_PATTERN.test(email) || barbershopName.length < 2 || city.length < 2) {
      return json({ error: 'Preenche o nome, email, nome da barbearia e cidade.' }, 400);
    }
    if (!TIERS.has(plan)) return json({ error: 'Escolhe um plano válido.' }, 400);
    if (!isWeeklySchedule(weeklyScheduleValue)) {
      return json({ error: 'Define o horário semanal completo da barbearia.' }, 400);
    }
    if (WEEKDAY_KEYS.every((day) => weeklyScheduleValue[day].day_off)) {
      return json({ error: 'A barbearia tem de ter pelo menos um dia de funcionamento.' }, 400);
    }
    const weeklyScheduleError = validateWeeklySchedule(weeklyScheduleValue, 'pt');
    if (weeklyScheduleError) return json({ error: weeklyScheduleError }, 400);
    if (serviceName && (
      servicePrice === null || !Number.isFinite(servicePrice) || servicePrice < 0 || servicePrice > 10000 ||
      !Number.isInteger(serviceDuration) || serviceDuration < 1 || serviceDuration > 1440
    )) {
      return json({ error: 'O preço e a duração do primeiro serviço são inválidos.' }, 400);
    }
    if (!serviceName && servicePrice !== null) {
      return json({ error: 'Indica também o nome do serviço ou deixa os campos em branco.' }, 400);
    }

    let selectedOfferId: string | null = null;
    if (planCatalogId) {
      const { data: offer, error: offerError } = await admin
        .from('platform_plan_catalog')
        .select('id,tier')
        .eq('id', planCatalogId)
        .eq('tier', plan)
        .eq('is_active', true)
        .is('archived_at', null)
        .maybeSingle();
      if (offerError) throw offerError;
      if (!offer) return json({ error: 'A oferta selecionada não corresponde ao perfil de acesso.' }, 400);
      selectedOfferId = offer.id;
    }

    let ownerUserId: string;
    let invitationSent = false;

    const [profileResult, authResult] = await Promise.all([
      admin
        .from('users')
        .select('id,barbershop_id,email,role')
        .eq('email', email)
        .limit(2),
      admin.rpc('platform_admin_find_auth_user_by_email', {
        p_email: email,
      }),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (authResult.error) throw authResult.error;
    const profileMatches = Array.isArray(profileResult.data) ? profileResult.data : [];
    if (profileMatches.length > 1)
      return json({
        error: 'Foram encontrados vários perfis Silentra para este email. É necessária uma revisão manual.',
        code: 'PROFILE_LOOKUP_AMBIGUOUS',
      }, 409);
    const existingProfile = profileMatches[0];

    const authMatches = Array.isArray(authResult.data) ? authResult.data : [];
    if (authMatches.length > 1)
      return json({ error: 'Foram encontradas várias contas de autenticação para este email. É necessária uma revisão manual.', code: 'ACCOUNT_LOOKUP_AMBIGUOUS' }, 409);
    const authAccount = authMatches[0] as {
      user_id: string;
      email_confirmed_at: string | null;
    } | undefined;

    if (existingProfile && (!authAccount || authAccount.user_id !== existingProfile.id))
      return json({
        error: 'O perfil Silentra encontrado não tem uma conta de autenticação correspondente. É necessária uma recuperação manual antes de criar a barbearia.',
        code: 'PROFILE_WITHOUT_AUTH_ACCOUNT',
      }, 409);

    let accountEmailConfirmed = Boolean(authAccount?.email_confirmed_at);
    let accountRecoveredFromAuth = false;

    if (existingProfile) {
      if (accountMode !== 'existing') {
        return json({
          error: 'Já existe uma conta com este email. Seleciona “Associar conta existente” para a ligar à barbearia.',
          code: 'ACCOUNT_ALREADY_EXISTS',
        }, 409);
      }
      if (existingProfile.barbershop_id) {
        return json({
          error: 'Esta conta já está associada a uma barbearia.',
          code: 'ACCOUNT_ALREADY_LINKED',
        }, 409);
      }
      const existingRole = String(existingProfile.role ?? '').toLowerCase();
      if (!['client', 'owner'].includes(existingRole)) {
        return json({
          error: 'Só podes associar uma conta de cliente que ainda não tenha uma barbearia. Contas de equipa e administração não podem ser convertidas.',
          code: 'ACCOUNT_ROLE_NOT_ELIGIBLE',
        }, 409);
      }
      ownerUserId = existingProfile.id;
    } else if (authAccount) {
      if (accountMode !== 'existing') {
        return json({
          error: 'Já existe uma conta de autenticação com este email, mas o perfil Silentra ainda não foi criado. Verifica o email e escolhe “Associar conta existente” para recuperar a conta.',
          code: 'AUTH_ACCOUNT_WITHOUT_PROFILE',
        }, 409);
      }
      ownerUserId = authAccount.user_id;
      accountRecoveredFromAuth = true;
    } else {
      if (accountMode === 'existing') {
        return json({
          error: 'Não foi encontrada uma conta existente com este email.',
          code: 'ACCOUNT_NOT_FOUND',
        }, 404);
      }

      const inviteRedirect = getAuthCallbackUrl(request, '/reset-password');
      let ownerIntentToken: string;
      try {
        ownerIntentToken = await createAuthAccountCreationIntent(admin, 'owner');
      } catch (intentError) {
        console.error('[SILENTRA_ADMIN_OWNER_INTENT_CREATE_FAILED]', safeErrorDetails(intentError));
        return json({ error: 'Não foi possível preparar o convite de acesso.' }, 503);
      }
      const { data: invite, error: inviteError } = await admin.auth.admin.generateLink({
        type: 'invite',
        email,
        options: {
          redirectTo: inviteRedirect,
          data: {
            name_complete: ownerName,
            num_phone: phone || '',
            [AUTH_ACCOUNT_CREATION_TOKEN_METADATA_KEY]: ownerIntentToken,
          },
        },
      });
      if (inviteError || !invite.user || !invite.properties?.hashed_token) {
        try {
          await revokeAuthAccountCreationIntent(admin, ownerIntentToken);
        } catch (cleanupError) {
          console.error('[SILENTRA_ADMIN_OWNER_INTENT_REVOKE_FAILED]', safeErrorDetails(cleanupError));
        }
        const message = inviteError?.message ?? 'Não foi possível criar o convite.';
        if (/already|registered|exists/i.test(message)) {
          return json({
            error: 'Este email já tem conta na autenticação. Pede ao cliente para entrar, ou associa a conta existente depois de o perfil ficar disponível.',
            code: 'ACCOUNT_ALREADY_EXISTS',
          }, 409);
        }
        console.error('[SILENTRA_ADMIN_INVITE_USER]', safeErrorDetails(inviteError));
        return json({ error: 'Não foi possível preparar o convite de acesso.' }, 502);
      }
      const { data: createdOwnerProfile, error: createdOwnerProfileError } = await admin
        .from('users')
        .select('id,role,barbershop_id')
        .eq('id', invite.user.id)
        .maybeSingle();
      if (
        createdOwnerProfileError ||
        !createdOwnerProfile ||
        createdOwnerProfile.role !== 'owner' ||
        createdOwnerProfile.barbershop_id !== null
      ) {
        await admin.auth.admin.deleteUser(invite.user.id);
        console.error('[SILENTRA_ADMIN_OWNER_PROFILE_CREATION_FAILED]', safeErrorDetails(createdOwnerProfileError));
        return json({ error: 'Não foi possível preparar o perfil profissional do proprietário.' }, 500);
      }

      ownerUserId = invite.user.id;
      invitedUserId = ownerUserId;
      didCreateAuthUser = true;
      accountEmailConfirmed = false;

      const setupUrl = new URL(inviteRedirect);
      setupUrl.searchParams.set('token_hash', invite.properties.hashed_token);
      setupUrl.searchParams.set('type', 'invite');
      const invitationDelivery = await sendResendTemplateEmail({
        to: email,
        templateId: 'b3ef7424-5d2a-4895-8b67-c27894c1c474',
        variables: {
          INVITEE_NAME: ownerName,
          ORGANIZATION_NAME: barbershopName,
          ROLE_NAME: 'Proprietário',
          SET_PASSWORD_URL: setupUrl.toString(),
          EXPIRY_HOURS: '24',
        },
        tags: [
          { name: 'category', value: 'onboarding' },
          { name: 'template', value: 'assisted-owner-invitation' },
        ],
        idempotencyKey: `assisted-owner-invite:${invite.user.id}`,
      });
      if (!invitationDelivery.success) {
        console.error('[SILENTRA_ADMIN_INVITE_EMAIL_FAILED]', { errorCode: invitationDelivery.errorCode || 'UNKNOWN' });
        await admin.auth.admin.deleteUser(invite.user.id);
        invitedUserId = null;
        didCreateAuthUser = false;
        return json({ error: 'Não foi possível enviar o email de ativação. A criação foi interrompida; tenta novamente.' }, 502);
      }
      invitationSent = true;
      accountEmailConfirmed = false;
    }

    const { data: provisioned, error: provisionError } = await admin.rpc(
      'platform_admin_create_barbershop_for_owner_with_catalog',
      {
        p_owner_user_id: ownerUserId,
        p_actor_user_id: actor.id,
        p_name: barbershopName,
        p_address: address || null,
        p_city: city,
        p_phone: phone || null,
        // Paid offers are not granted as an admin override during onboarding.
        // The tenant starts on Free and is upgraded only by the manual payment confirmation RPC.
        p_plan: 'free',
        p_weekly_schedule: weeklyScheduleValue,
        p_service_name: serviceName || null,
        p_service_price: servicePrice,
        p_service_duration: serviceDuration,
        p_owner_name: ownerName,
        p_plan_catalog_id: selectedOfferId,
      },
    );

    if (provisionError || !provisioned) {
      if (didCreateAuthUser && invitedUserId) {
        const { error: deleteError } = await admin.auth.admin.deleteUser(invitedUserId);
        if (deleteError) console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', safeErrorDetails(deleteError));
      }
      const code = provisionError?.message ?? 'PROVISIONING_FAILED';
      if (code === 'OWNER_ALREADY_LINKED')
        return json({ error: 'Esta conta já está associada a uma barbearia.' }, 409);
      if (code === 'OWNER_ROLE_NOT_ELIGIBLE')
        return json({ error: 'Esta conta não é elegível para ser convertida em proprietário.' }, 409);
      console.error('[SILENTRA_ADMIN_PROVISIONING_RPC]', safeErrorDetails(provisionError));
      return json({
        error: didCreateAuthUser
          ? 'A configuração da barbearia falhou. A conta e o convite foram invalidados; podes tentar novamente.'
          : 'Não foi possível associar a conta à barbearia.',
      }, 500);
    }

    return json({
      ok: true,
      ownerUserId,
      barbershopId: provisioned.barbershop_id,
      slug: provisioned.slug,
      plan,
      serviceId: provisioned.service_id ?? null,
      invitationSent,
      accountEmailConfirmed,
      accountRecoveredFromAuth,
      message: invitationSent
        ? 'Barbearia criada e convite enviado ao proprietário.'
        : accountRecoveredFromAuth
          ? 'A conta de autenticação existente foi recuperada e associada à barbearia.'
          : 'A conta existente foi associada à nova barbearia.',
    }, 201);
  } catch (error) {
    if (invitedUserId && didCreateAuthUser) {
      try {
        const { error: rollbackError } = await (await import('@/lib/supabase/admin'))
          .createAdminClient().auth.admin.deleteUser(invitedUserId);
        if (rollbackError) console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', safeErrorDetails(rollbackError));
      } catch (rollbackError) {
        console.error('[SILENTRA_ADMIN_INVITE_ROLLBACK]', safeErrorDetails(rollbackError));
      }
    }
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    console.error('[SILENTRA_ADMIN_PROVISIONING]', safeErrorDetails(error));
    return json({ error: 'Não foi possível criar a conta e a barbearia.' }, 500);
  }
}

export const GET = withApiObservability('/api/silentra-admin/provisioning', GET__unobserved);
export const POST = withApiObservability('/api/silentra-admin/provisioning', POST__unobserved);
