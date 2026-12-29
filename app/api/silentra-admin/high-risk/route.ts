import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  isBoundedString,
  readJsonObject,
} from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { getStripeClient } from '@/lib/stripe/server';
import { BarbershopStripeService } from '@/services/billing/barbershop-stripe.service';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONFIRMATION_PHRASE = 'APAGAR PERMANENTEMENTE';
const SEARCH_RE = /^[\p{L}\p{N}\s._@+-]+$/u;

type CustomerProfile = {
  id: string;
  auth_user_id: string | null;
  role: string | null;
  barbershop_id: string | null;
  name_complete: string | null;
  email: string | null;
  created_at: string | null;
};

function jsonError(status: number, error: string) {
  return NextResponse.json(
    { ok: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function isPlatformAdminError(error: unknown) {
  return error instanceof Error && error.name === 'PlatformAdminError';
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const url = new URL(request.url);
    const type =
      url.searchParams.get('type') === 'account' ? 'account' : 'barbershop';
    const query = url.searchParams.get('q')?.trim() ?? '';

    if (query.length > 100 || (query && !SEARCH_RE.test(query))) {
      return jsonError(400, 'A pesquisa contém caracteres não suportados.');
    }

    if (type === 'barbershop') {
      let shopsQuery = admin
        .from('barbershops')
        .select('id,name,slug,created_at,created_by')
        .order('created_at', { ascending: false })
        .limit(query ? 30 : 20);

      if (query) {
        const pattern = '%' + query.replace(/[%_]/g, '') + '%';
        shopsQuery = UUID_RE.test(query)
          ? shopsQuery.or(
              'id.eq.' +
                query +
                ',name.ilike.' +
                pattern +
                ',slug.ilike.' +
                pattern,
            )
          : shopsQuery.or('name.ilike.' + pattern + ',slug.ilike.' + pattern);
      }

      const { data, error } = await shopsQuery;
      if (error) throw error;

      return NextResponse.json(
        {
          ok: true,
          type,
          results: (data ?? []).map((shop) => ({
            id: shop.id,
            type: 'barbershop',
            name: shop.name,
            email: null,
            slug: shop.slug,
            createdAt: shop.created_at,
            eligible: true,
            blockReason: null,
          })),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    let profilesQuery = admin
      .from('users')
      .select(
        'id,auth_user_id,role,barbershop_id,name_complete,email,created_at',
      )
      .order('created_at', { ascending: false })
      .limit(query ? 60 : 30);

    if (query) {
      const pattern = '%' + query.replace(/[%_]/g, '') + '%';
      profilesQuery = UUID_RE.test(query)
        ? profilesQuery.or(
            'id.eq.' +
              query +
              ',auth_user_id.eq.' +
              query +
              ',email.ilike.' +
              pattern +
              ',name_complete.ilike.' +
              pattern,
          )
        : profilesQuery.or(
            'email.ilike.' + pattern + ',name_complete.ilike.' + pattern,
          );
    }

    const { data: profiles, error: profilesError } = await profilesQuery;
    if (profilesError) throw profilesError;

    const accountEmailMatches = query
      ? await admin
          .from('customer_account_emails')
          .select('auth_user_id,email')
          .ilike('email', '%' + query.replace(/[%_]/g, '') + '%')
          .limit(30)
      : { data: [], error: null };

    if (accountEmailMatches.error) throw accountEmailMatches.error;

    const profileRows = (profiles ?? []) as CustomerProfile[];
    // Never pass a CRM profile UUID to the Auth Admin API as a fallback:
    // legacy/orphan profile IDs are not necessarily auth.users IDs and create
    // noisy user_not_found errors. Resolve missing links only by a unique email.
    const unresolvedProfileEmails = [
      ...new Set(
        profileRows
          .filter((profile) => !profile.auth_user_id && profile.email)
          .map((profile) => profile.email!.trim().toLowerCase())
          .filter(Boolean),
      ),
    ].slice(0, 30);

    const recoveredAuthIds = await Promise.all(
      unresolvedProfileEmails.map(async (email) => {
        const { data, error } = await admin.rpc(
          'platform_admin_find_auth_user_by_email',
          { p_email: email },
        );
        if (error) throw error;
        const matches = Array.isArray(data) ? data : [];
        if (matches.length !== 1) return null;
        const authUserId = matches[0]?.user_id;
        return typeof authUserId === 'string' && UUID_RE.test(authUserId)
          ? authUserId
          : null;
      }),
    );

    const candidateIds = [
      ...new Set([
        ...profileRows
          .map((profile) => profile.auth_user_id)
          .filter((id): id is string => typeof id === 'string' && UUID_RE.test(id)),
        ...recoveredAuthIds.filter((id): id is string => id !== null),
        ...(accountEmailMatches.data ?? [])
          .map((entry) => entry.auth_user_id)
          .filter(
            (id): id is string => typeof id === 'string' && UUID_RE.test(id),
          ),
      ]),
    ].slice(0, 30);

    const results = await Promise.all(
      candidateIds.map(async (id) => {
        const [
          { data: authResult, error: authError },
          linkedProfiles,
          ownedShops,
          activeSubscriptions,
        ] = await Promise.all([
          admin.auth.admin.getUserById(id),
          admin
            .from('users')
            .select(
              'id,auth_user_id,role,barbershop_id,name_complete,email,created_at',
            )
            .or('id.eq.' + id + ',auth_user_id.eq.' + id),
          admin.from('barbershops').select('id').eq('created_by', id).limit(1),
          admin
            .from('subscriptions')
            .select('id')
            .eq('user_id', id)
            .in('status', ['active', 'trialing'])
            .limit(1),
        ]);

        if (
          authError ||
          !authResult.user ||
          linkedProfiles.error ||
          ownedShops.error ||
          activeSubscriptions.error
        ) {
          return null;
        }

        const linked = (linkedProfiles.data ?? []) as CustomerProfile[];
        if (!linked.length) return null;

        const hasActiveTeamProfile = linked.some(
          (profile) =>
            profile.role !== 'client' && Boolean(profile.barbershop_id),
        );
        const hasProtectedPlatformRole = linked.some((profile) =>
          ['admin', 'platform_admin', 'superadmin'].includes(
            (profile.role ?? '').toLowerCase(),
          ),
        );
        const ownsBarbershop = (ownedShops.data ?? []).length > 0;
        const hasActiveSubscription =
          (activeSubscriptions.data ?? []).length > 0;
        const email =
          authResult.user.email ??
          linked.find((profile) => profile.email)?.email ??
          null;
        const displayName =
          linked.find((profile) => profile.name_complete)?.name_complete ??
          email ??
          'Conta de cliente';

        return {
          id,
          type: 'account',
          name: displayName,
          email,
          slug: null,
          createdAt:
            authResult.user.created_at ?? linked[0]?.created_at ?? null,
          profileCount: linked.length,
          roles: [
            ...new Set(linked.map((profile) => profile.role ?? 'sem função')),
          ],
          eligible:
            !hasActiveTeamProfile &&
            !hasProtectedPlatformRole &&
            !ownsBarbershop &&
            !hasActiveSubscription &&
            Boolean(email),
          blockReason: ownsBarbershop
            ? 'A conta é proprietária de uma barbearia ativa.'
            : hasActiveTeamProfile
              ? 'A identidade continua associada à equipa de uma barbearia. Remove primeiro o acesso ao tenant.'
              : hasProtectedPlatformRole
                ? 'A identidade tem uma função administrativa protegida.'
                : hasActiveSubscription
                  ? 'A identidade tem uma subscrição ativa.'
                  : !email
                    ? 'A identidade não tem um email de autenticação verificável.'
                    : null,
        };
      }),
    );

    return NextResponse.json(
      {
        ok: true,
        type,
        results: results.filter(
          (item): item is NonNullable<typeof item> => item !== null,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (isPlatformAdminError(error)) return jsonError(404, 'Not found');
    console.error('[SILENTRA_ADMIN_HIGH_RISK_GET_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError(500, 'Não foi possível pesquisar os registos.');
  }
}

async function deleteBarbershop(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string,
  targetId: string,
  confirmName: string,
  reason: string,
) {
  const { data: shop, error: shopError } = await admin
    .from('barbershops')
    .select('id,name')
    .eq('id', targetId)
    .maybeSingle();

  if (shopError) throw shopError;
  if (!shop) return jsonError(404, 'A barbearia já não existe.');
  if (
    shop.name.trim().toLocaleLowerCase('pt-PT') !==
    confirmName.trim().toLocaleLowerCase('pt-PT')
  ) {
    return jsonError(
      409,
      'O nome de confirmação não corresponde à barbearia selecionada.',
    );
  }

  const subscription =
    await BarbershopStripeService.getSubscriptionForBarbershop(targetId);
  if (
    subscription?.payment_method !== 'MANUAL' &&
    subscription?.stripe_subscription_id
  ) {
    const stripe = getStripeClient();
    const remote = await stripe.subscriptions.retrieve(
      subscription.stripe_subscription_id,
    );
    if (!['canceled', 'incomplete_expired'].includes(remote.status)) {
      await stripe.subscriptions.cancel(subscription.stripe_subscription_id);
    }
  }

  const { data: deleted, error: deletionError } = await admin.rpc(
    'admin_delete_barbershop',
    {
      p_barbershop_id: targetId,
      p_actor_user_id: actorId,
      p_reason: reason,
    },
  );

  if (deletionError) throw deletionError;
  if (deleted !== 'DELETED') {
    return jsonError(
      409,
      deleted === 'NOT_FOUND'
        ? 'A barbearia já não existe.'
        : 'A operação de eliminação não foi concluída.',
    );
  }

  const storageResults = await Promise.all([
    admin.storage.from('avatar').remove([targetId + '/avatar.webp']),
    admin.storage.from('banner').remove([targetId + '/banner.webp']),
  ]);
  if (storageResults.some((result) => result.error)) {
    console.error('[SILENTRA_ADMIN_SHOP_STORAGE_CLEANUP_FAILED]', {
      avatarFailed: Boolean(storageResults[0].error),
      bannerFailed: Boolean(storageResults[1].error),
    });
  }

  return NextResponse.json(
    { ok: true, deleted: true, targetType: 'barbershop' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function deleteCustomerAccount(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string,
  targetId: string,
  confirmName: string,
  reason: string,
) {
  if (targetId === actorId) {
    return jsonError(
      403,
      'Não podes eliminar a tua própria identidade administrativa.',
    );
  }

  const { data: authResult, error: authError } =
    await admin.auth.admin.getUserById(targetId);
  if (authError || !authResult.user) {
    return jsonError(404, 'A conta já não existe.');
  }

  const authEmail = authResult.user.email ?? '';
  if (
    !authEmail ||
    authEmail.trim().toLowerCase() !== confirmName.trim().toLowerCase()
  ) {
    return jsonError(
      409,
      'O email de confirmação não corresponde à conta selecionada.',
    );
  }

  const [
    { data: profiles, error: profileError },
    { data: ownedShops, error: shopError },
    { data: subscriptions, error: subscriptionError },
  ] = await Promise.all([
    admin
      .from('users')
      .select(
        'id,auth_user_id,role,barbershop_id,name_complete,email,created_at',
      )
      .or('id.eq.' + targetId + ',auth_user_id.eq.' + targetId),
    admin.from('barbershops').select('id').eq('created_by', targetId).limit(1),
    admin
      .from('subscriptions')
      .select('id,status')
      .eq('user_id', targetId)
      .in('status', ['active', 'trialing'])
      .limit(1),
  ]);

  if (profileError) throw profileError;
  if (shopError) throw shopError;
  if (subscriptionError) throw subscriptionError;

  const linkedProfiles = (profiles ?? []) as CustomerProfile[];
  if (!linkedProfiles.length) {
    return jsonError(
      409,
      'Não foi encontrado um perfil de cliente associado a esta identidade.',
    );
  }
  const hasActiveTeamProfile = linkedProfiles.some(
    (profile) => profile.role !== 'client' && Boolean(profile.barbershop_id),
  );
  const hasProtectedPlatformRole = linkedProfiles.some((profile) =>
    ['admin', 'platform_admin', 'superadmin'].includes(
      (profile.role ?? '').toLowerCase(),
    ),
  );
  if (hasActiveTeamProfile || hasProtectedPlatformRole) {
    return jsonError(
      403,
      'Esta identidade continua associada a uma equipa ou tem uma função administrativa protegida. Remove primeiro o acesso ao tenant ou trata a identidade através do fluxo próprio.',
    );
  }
  if ((ownedShops ?? []).length > 0) {
    return jsonError(
      403,
      'Esta conta é proprietária de uma barbearia. Trata primeiro o tenant e a transferência de propriedade.',
    );
  }
  if ((subscriptions ?? []).length > 0) {
    return jsonError(
      409,
      'A conta tem uma subscrição ativa. Resolve a subscrição antes de eliminar a identidade.',
    );
  }

  const profileIds = linkedProfiles.map((profile) => profile.id);
  const { data: futureAppointments, error: futureAppointmentsError } =
    await admin
      .from('appointments')
      .select('id')
      .in('client_id', profileIds)
      .in('status', ['pending', 'scheduled'])
      .gte('date_hour', new Date().toISOString())
      .limit(1);
  if (futureAppointmentsError) throw futureAppointmentsError;
  if ((futureAppointments ?? []).length > 0) {
    return jsonError(
      409,
      'Esta identidade tem marcações futuras por resolver. Trata primeiro essas marcações na agenda da barbearia.',
    );
  }

  const { error: deletionError } = await admin.auth.admin.deleteUser(targetId);
  if (deletionError) throw deletionError;

  // Keep the historical CRM rows and foreign-key references, but remove
  // personally identifying fields after the Auth identity is deleted.
  const { error: anonymizeError } = await admin
    .from('users')
    .update({
      name_complete: 'Cliente removido',
      name: 'cliente removido',
      email: null,
      num_phone: null,
      style_notes: null,
      auth_user_id: null,
    })
    .in('id', profileIds);

  if (anonymizeError) {
    console.error('[SILENTRA_ADMIN_CUSTOMER_PROFILE_ANONYMIZATION_FAILED]', {
      targetId,
      code: anonymizeError.code ?? 'UNKNOWN',
    });
  }

  const { error: appointmentAnonymizationError } = await admin
    .from('appointments')
    .update({
      manual_name: null,
      manual_phone: null,
      manual_email: null,
      manual_birth_date: null,
      management_token: null,
      management_token_expires_at: new Date().toISOString(),
      email_verified: false,
      email_verified_at: null,
    })
    .in('client_id', profileIds);
  if (appointmentAnonymizationError) {
    console.error(
      '[SILENTRA_ADMIN_CUSTOMER_APPOINTMENT_ANONYMIZATION_FAILED]',
      {
        targetId,
        code: appointmentAnonymizationError.code ?? 'UNKNOWN',
      },
    );
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    action: 'platform.admin.customer_account.deleted',
    entity_type: 'user',
    entity_id: targetId,
    metadata: {
      actor_user_id: actorId,
      reason,
      profile_count: profileIds.length,
      profile_anonymization_succeeded: !anonymizeError,
      appointment_anonymization_succeeded: !appointmentAnonymizationError,
    },
  });

  if (auditError) {
    console.error('[SILENTRA_ADMIN_CUSTOMER_ACCOUNT_AUDIT_FAILED]', {
      targetId,
      code: auditError.code ?? 'UNKNOWN',
    });
  }

  return NextResponse.json(
    {
      ok: true,
      deleted: true,
      targetType: 'account',
      preservedHistoricalProfiles: profileIds.length,
      anonymized: !anonymizeError && !appointmentAnonymizationError,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'action',
        'targetId',
        'confirmName',
        'confirmation',
        'reason',
      ],
    });
    if (!parsed.ok) return parsed.response;

    const action =
      typeof parsed.value.action === 'string' ? parsed.value.action : '';
    const targetId =
      typeof parsed.value.targetId === 'string'
        ? parsed.value.targetId.trim()
        : '';
    const confirmName =
      typeof parsed.value.confirmName === 'string'
        ? parsed.value.confirmName.trim()
        : '';
    const confirmation =
      typeof parsed.value.confirmation === 'string'
        ? parsed.value.confirmation
        : '';
    const reason =
      typeof parsed.value.reason === 'string' ? parsed.value.reason.trim() : '';

    if (!['delete_barbershop', 'delete_customer_account'].includes(action)) {
      return jsonError(400, 'Ação de alto risco inválida.');
    }
    if (!UUID_RE.test(targetId)) {
      return jsonError(400, 'O identificador do registo não é válido.');
    }
    if (!isBoundedString(confirmName, { min: 3, max: 254 })) {
      return jsonError(400, 'Introduz o nome ou email exato do registo.');
    }
    if (confirmation !== CONFIRMATION_PHRASE) {
      return jsonError(400, 'A frase de confirmação não corresponde.');
    }
    if (!isBoundedString(reason, { min: 10, max: 1000 })) {
      return jsonError(400, 'O motivo deve ter entre 10 e 1000 caracteres.');
    }

    const allowed = await consumePublicRateLimit(
      request,
      'silentra-admin-high-risk',
      user.id,
      2,
      60 * 60,
    );
    if (!allowed) {
      return jsonError(
        429,
        'Limite de operações de alto risco atingido. Tenta novamente mais tarde.',
      );
    }

    return action === 'delete_barbershop'
      ? await deleteBarbershop(admin, user.id, targetId, confirmName, reason)
      : await deleteCustomerAccount(
          admin,
          user.id,
          targetId,
          confirmName,
          reason,
        );
  } catch (error) {
    if (isPlatformAdminError(error)) return jsonError(404, 'Not found');
    const message = error instanceof Error ? error.message : '';
    if (
      message.includes('CSRF_VALIDATION_FAILED') ||
      (typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'CSRF_VALIDATION_FAILED')
    ) {
      return jsonError(403, 'Pedido de origem não autorizado.');
    }
    console.error('[SILENTRA_ADMIN_HIGH_RISK_POST_FAILED]', {
      error: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return jsonError(
      500,
      'Não foi possível concluir a operação de alto risco.',
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/high-risk',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/high-risk',
  POST__unobserved,
);
