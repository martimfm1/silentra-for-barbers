import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/security/request-validation';
import { assertSameOrigin } from '@/services/billing/http';
import { normalizeMarketingPhone } from '@/lib/marketing/consent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function jsonError(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function verifiedEmails(session: { email: string; emails: string[] }) {
  return [
    ...new Set(
      [session.email, ...(session.emails ?? [])]
        .map((email) => email.trim().toLowerCase())
        .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
    ),
  ];
}

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session)
    return jsonError(
      'Confirma novamente o teu email para gerir preferências.',
      401,
    );

  const admin = createAdminClient();
  const emails = verifiedEmails(session);
  const [profileResult, preferenceResult] = await Promise.all([
    admin
      .from('users')
      .select('id,barbershop_id,email,num_phone')
      .eq('auth_user_id', session.authUserId)
      .eq('role', 'client')
      .limit(100),
    admin
      .from('marketing_contact_preferences')
      .select(
        'id,barbershop_id,client_id,email,email_consent_at,email_unsubscribed_at,sms_phone,sms_consent_at,sms_unsubscribed_at',
      )
      .in('email', emails)
      .limit(500),
  ]);

  if (profileResult.error || preferenceResult.error) {
    console.error('[CUSTOMER_COMMUNICATION_PREFERENCES_LOAD]', {
      profile: profileResult.error?.code ?? null,
      preferences: preferenceResult.error?.code ?? null,
    });
    return jsonError('Não foi possível carregar as preferências.', 503);
  }

  const profileRows = profileResult.data ?? [];
  const profileIds = profileRows.map((profile) => profile.id);
  const { data: smsPreferences, error: smsPreferenceError } = profileIds.length
    ? await admin
        .from('marketing_contact_preferences')
        .select(
          'id,barbershop_id,client_id,email,email_consent_at,email_unsubscribed_at,sms_phone,sms_consent_at,sms_unsubscribed_at',
        )
        .in('client_id', profileIds)
        .limit(500)
    : { data: [], error: null };

  if (smsPreferenceError) {
    console.error(
      '[CUSTOMER_COMMUNICATION_SMS_PREFERENCES_LOAD]',
      smsPreferenceError.code ?? 'UNKNOWN',
    );
    return jsonError('Não foi possível carregar as preferências de SMS.', 503);
  }

  const combinedPreferences = [
    ...(preferenceResult.data ?? []),
    ...(smsPreferences ?? []),
  ];
  const preferenceRows = combinedPreferences.filter(
    (preference, index) =>
      combinedPreferences.findIndex(
        (candidate) => candidate.id === preference.id,
      ) === index,
  );
  const barbershopIds = [
    ...new Set(
      [
        ...profileRows.map((row) => row.barbershop_id),
        ...preferenceRows.map((row) => row.barbershop_id),
      ].filter((value): value is string => Boolean(value)),
    ),
  ];

  if (!barbershopIds.length) {
    return NextResponse.json(
      {
        success: true,
        smsAvailable: Boolean(process.env.BREVO_API_KEY),
        shops: [],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const { data: shops, error: shopsError } = await admin
    .from('barbershops')
    .select('id,name')
    .in('id', barbershopIds);
  if (shopsError) {
    console.error(
      '[CUSTOMER_COMMUNICATION_SHOPS_LOAD]',
      shopsError.code ?? 'UNKNOWN',
    );
    return jsonError('Não foi possível carregar as barbearias.', 503);
  }

  const result = (shops ?? []).map((shop) => {
    const shopProfiles = profileRows.filter(
      (profile) => profile.barbershop_id === shop.id,
    );
    const profile =
      shopProfiles.find(
        (item) =>
          item.email && emails.includes(item.email.trim().toLowerCase()),
      ) ??
      shopProfiles[0] ??
      null;
    const shopPreferences = preferenceRows.filter(
      (item) => item.barbershop_id === shop.id,
    );
    const emailPreferences = new Map<
      string,
      { email: string; enabled: boolean }
    >();

    for (const preference of shopPreferences) {
      const email = String(preference.email ?? '')
        .trim()
        .toLowerCase();
      if (!email || !emails.includes(email)) continue;
      emailPreferences.set(email, {
        email,
        enabled: Boolean(
          preference.email_consent_at && !preference.email_unsubscribed_at,
        ),
      });
    }

    const profileEmail = String(profile?.email ?? '')
      .trim()
      .toLowerCase();
    const accountEmail =
      profileEmail && emails.includes(profileEmail)
        ? profileEmail
        : session.email.trim().toLowerCase();
    if (
      accountEmail &&
      emails.includes(accountEmail) &&
      !emailPreferences.has(accountEmail)
    ) {
      emailPreferences.set(accountEmail, {
        email: accountEmail,
        enabled: false,
      });
    }

    const normalizedPhone = normalizeMarketingPhone(
      String(profile?.num_phone ?? ''),
    );
    const activeSmsPreference = profile
      ? (shopPreferences.find(
          (preference) =>
            preference.client_id === profile.id &&
            preference.sms_consent_at &&
            !preference.sms_unsubscribed_at,
        ) ?? null)
      : null;
    const smsEnabled = Boolean(activeSmsPreference);
    const smsPhoneChanged = Boolean(
      activeSmsPreference &&
      normalizeMarketingPhone(String(activeSmsPreference.sms_phone ?? '')) !==
        normalizedPhone,
    );

    return {
      barbershopId: shop.id,
      barbershopName: shop.name ?? 'Barbearia',
      emails: [...emailPreferences.values()].sort((a, b) =>
        a.email.localeCompare(b.email),
      ),
      smsEnabled,
      smsPhoneAvailable: Boolean(normalizedPhone),
      smsPhoneChanged,
    };
  });

  return NextResponse.json(
    {
      success: true,
      smsAvailable: Boolean(process.env.BREVO_API_KEY),
      shops: result,
    },
    { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}

async function PUT__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return jsonError('A origem do pedido não pôde ser validada.', 403);
  }

  const session = await getPortalSession(request);
  if (!session)
    return jsonError(
      'Confirma novamente o teu email para alterares preferências.',
      401,
    );

  const parsed = await readJsonObject(request, {
    maxBytes: 4 * 1024,
    allowedKeys: ['barbershopId', 'channel', 'enabled', 'email'],
  });
  if (!parsed.ok) return parsed.response;

  const barbershopId =
    typeof parsed.value.barbershopId === 'string'
      ? parsed.value.barbershopId.trim()
      : '';
  const channel = parsed.value.channel;
  const enabled = parsed.value.enabled;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      barbershopId,
    )
  ) {
    return jsonError('Barbearia inválida.');
  }
  if (channel !== 'email' && channel !== 'sms')
    return jsonError('Canal inválido.');
  if (typeof enabled !== 'boolean')
    return jsonError('Escolhe se pretendes receber mensagens promocionais.');

  const admin = createAdminClient();
  const emails = verifiedEmails(session);
  const { data: profiles, error: profileError } = await admin
    .from('users')
    .select('id,email,num_phone')
    .eq('auth_user_id', session.authUserId)
    .eq('barbershop_id', barbershopId)
    .eq('role', 'client')
    .limit(1);
  if (profileError)
    return jsonError('Não foi possível validar a conta nesta barbearia.', 503);
  const profile = profiles?.[0] ?? null;

  if (channel === 'email') {
    const email =
      typeof parsed.value.email === 'string'
        ? parsed.value.email.trim().toLowerCase()
        : session.email.trim().toLowerCase();
    if (!emails.includes(email))
      return jsonError('Só podes gerir emails confirmados nesta conta.', 403);

    const { data: existing, error: existingError } = await admin
      .from('marketing_contact_preferences')
      .select('id,client_id')
      .eq('barbershop_id', barbershopId)
      .eq('email', email)
      .maybeSingle();
    if (existingError)
      return jsonError(
        'Não foi possível consultar a preferência de email.',
        503,
      );

    if (enabled) {
      const now = new Date().toISOString();
      const { error } = await admin
        .from('marketing_contact_preferences')
        .upsert(
          {
            barbershop_id: barbershopId,
            client_id: profile?.id ?? existing?.client_id ?? null,
            email,
            email_consent_at: now,
            email_consent_source: 'customer_portal',
            email_unsubscribed_at: null,
            email_preference_updated_by: session.authUserId,
            updated_at: now,
          },
          { onConflict: 'barbershop_id,email' },
        );
      if (error)
        return jsonError(
          'Não foi possível guardar a autorização de email.',
          503,
        );
    } else if (existing?.id) {
      const { error } = await admin
        .from('marketing_contact_preferences')
        .update({
          email_unsubscribed_at: new Date().toISOString(),
          email_preference_updated_by: session.authUserId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
      if (error)
        return jsonError(
          'Não foi possível revogar a autorização de email.',
          503,
        );
    }

    return NextResponse.json(
      { success: true, channel, enabled },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (enabled && !process.env.BREVO_API_KEY) {
    return jsonError(
      'O envio de SMS promocional não está configurado nesta plataforma.',
      503,
    );
  }

  if (enabled && !profile) {
    return jsonError(
      'É necessário ter um perfil de cliente nesta barbearia para autorizar SMS.',
      409,
    );
  }

  const phone = normalizeMarketingPhone(String(profile?.num_phone ?? ''));
  if (enabled && !phone) {
    return jsonError(
      'Adiciona um número de telemóvel válido ao teu perfil antes de autorizar SMS.',
      409,
    );
  }

  if (profile && phone) {
    const { data: existingSmsRows, error: smsRowsError } = await admin
      .from('marketing_contact_preferences')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .eq('client_id', profile.id)
      .not('sms_phone', 'is', null)
      .not('sms_consent_at', 'is', null);
    if (smsRowsError)
      return jsonError('Não foi possível consultar a preferência de SMS.', 503);

    if (existingSmsRows?.length) {
      const { error } = await admin
        .from('marketing_contact_preferences')
        .update({
          ...(enabled
            ? {
                sms_phone: phone,
                sms_consent_at: new Date().toISOString(),
                sms_consent_source: 'customer_portal',
                sms_unsubscribed_at: null,
                sms_preference_updated_by: session.authUserId,
              }
            : {
                sms_unsubscribed_at: new Date().toISOString(),
                sms_preference_updated_by: session.authUserId,
              }),
          updated_at: new Date().toISOString(),
        })
        .in(
          'id',
          existingSmsRows.map((row) => row.id),
        );
      if (error)
        return jsonError('Não foi possível guardar a preferência de SMS.', 503);
    } else if (enabled) {
      const email = session.email.trim().toLowerCase();
      const { data: existingEmailRow, error: emailRowError } = await admin
        .from('marketing_contact_preferences')
        .select('id')
        .eq('barbershop_id', barbershopId)
        .eq('email', email)
        .maybeSingle();
      if (emailRowError)
        return jsonError('Não foi possível guardar a preferência de SMS.', 503);

      if (existingEmailRow?.id) {
        const { error } = await admin
          .from('marketing_contact_preferences')
          .update({
            client_id: profile.id,
            sms_phone: phone,
            sms_consent_at: new Date().toISOString(),
            sms_consent_source: 'customer_portal',
            sms_unsubscribed_at: null,
            sms_preference_updated_by: session.authUserId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingEmailRow.id);
        if (error)
          return jsonError(
            'Não foi possível guardar a preferência de SMS.',
            503,
          );
      } else {
        const { error } = await admin
          .from('marketing_contact_preferences')
          .insert({
            barbershop_id: barbershopId,
            client_id: profile.id,
            email,
            sms_phone: phone,
            sms_consent_at: new Date().toISOString(),
            sms_consent_source: 'customer_portal',
            sms_unsubscribed_at: null,
            sms_preference_updated_by: session.authUserId,
            updated_at: new Date().toISOString(),
          });
        if (error)
          return jsonError(
            'Não foi possível guardar a preferência de SMS.',
            503,
          );
      }
    } else if (!enabled) {
      // The customer's phone may have changed since the original consent.
      // Revoke any active SMS permission still linked to their verified emails.
      const { data: activeRows, error: activeRowsError } = await admin
        .from('marketing_contact_preferences')
        .select('id')
        .eq('barbershop_id', barbershopId)
        .in('email', emails)
        .not('sms_consent_at', 'is', null)
        .is('sms_unsubscribed_at', null);
      if (activeRowsError)
        return jsonError(
          'Não foi possível consultar a preferência de SMS.',
          503,
        );
      if (activeRows?.length) {
        const { error } = await admin
          .from('marketing_contact_preferences')
          .update({
            sms_unsubscribed_at: new Date().toISOString(),
            sms_preference_updated_by: session.authUserId,
            updated_at: new Date().toISOString(),
          })
          .in(
            'id',
            activeRows.map((row) => row.id),
          );
        if (error)
          return jsonError(
            'Não foi possível revogar a autorização de SMS.',
            503,
          );
      }
    }
  } else {
    // A revocation remains available if the CRM profile was detached from the
    // account after consent was recorded; only verified email aliases match.
    const smsRevocationQuery = admin
      .from('marketing_contact_preferences')
      .select('id')
      .eq('barbershop_id', barbershopId)
      .not('sms_consent_at', 'is', null)
      .is('sms_unsubscribed_at', null);
    const { data: existingRows, error: existingRowsError } = profile
      ? await smsRevocationQuery.eq('client_id', profile.id)
      : await smsRevocationQuery.in('email', emails);
    if (existingRowsError)
      return jsonError('Não foi possível consultar a preferência de SMS.', 503);
    if (existingRows?.length) {
      const { error } = await admin
        .from('marketing_contact_preferences')
        .update({
          sms_unsubscribed_at: new Date().toISOString(),
          sms_preference_updated_by: session.authUserId,
          updated_at: new Date().toISOString(),
        })
        .in(
          'id',
          existingRows.map((row) => row.id),
        );
      if (error)
        return jsonError('Não foi possível revogar a autorização de SMS.', 503);
    }
  }

  return NextResponse.json(
    { success: true, channel, enabled },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/communications',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/customer-portal/communications',
  PUT__unobserved,
);
