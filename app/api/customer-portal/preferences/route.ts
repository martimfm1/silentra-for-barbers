import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/security/request-validation';

export const runtime = 'nodejs';

function jsonError(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function isValidBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date <= new Date()
  );
}

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session)
    return jsonError('Inicia sessão para consultares os teus dados.', 401);

  const admin = createAdminClient();
  const [
    { data: preferences, error: preferencesError },
    { data: profiles, error: profileError },
  ] = await Promise.all([
    admin
      .from('customer_booking_preferences')
      .select('full_name,phone,birth_date,auto_fill_enabled')
      .eq('auth_user_id', session.authUserId)
      .maybeSingle(),
    admin
      .from('users')
      .select('name_complete,num_phone,birth_date')
      .eq('role', 'client')
      .eq('auth_user_id', session.authUserId)
      .limit(20),
  ]);

  if (preferencesError || profileError) {
    console.error('[CUSTOMER_PORTAL_PREFERENCES_LOAD_ERROR]', {
      preferences: preferencesError?.code ?? null,
      profile: profileError?.code ?? null,
    });
    return jsonError('Não foi possível carregar os teus dados.', 503);
  }

  const profile = (profiles ?? []).find((item) =>
    Boolean(item.name_complete || item.num_phone || item.birth_date),
  );
  return NextResponse.json(
    {
      success: true,
      email: session.email,
      fullName: preferences?.full_name ?? profile?.name_complete ?? '',
      phone: preferences?.phone ?? profile?.num_phone ?? '',
      birthDate: preferences?.birth_date ?? profile?.birth_date ?? null,
      autoFillEnabled: preferences?.auto_fill_enabled ?? true,
      hasSavedPreferences: Boolean(preferences),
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
    return jsonError('Inicia sessão para guardares os teus dados.', 401);

  const bodyResult = await readJsonObject(request, {
    maxBytes: 4 * 1024,
    allowedKeys: ['fullName', 'phone', 'birthDate', 'autoFillEnabled'],
  });
  if (!bodyResult.ok) return bodyResult.response;

  const fullName =
    typeof bodyResult.value.fullName === 'string'
      ? bodyResult.value.fullName.replace(/\s+/g, ' ').trim()
      : '';
  const phone =
    typeof bodyResult.value.phone === 'string'
      ? bodyResult.value.phone.trim()
      : '';
  const birthDate =
    typeof bodyResult.value.birthDate === 'string'
      ? bodyResult.value.birthDate.trim()
      : '';
  const autoFillEnabled = bodyResult.value.autoFillEnabled;

  if (!fullName || fullName.length > 80)
    return jsonError('Indica o teu nome (até 80 caracteres).');
  if (phone.replace(/\D/g, '').length < 7 || phone.length > 30)
    return jsonError('Indica um número de telemóvel válido.');
  if (birthDate && !isValidBirthDate(birthDate))
    return jsonError('Indica uma data de nascimento válida.');
  if (typeof autoFillEnabled !== 'boolean')
    return jsonError(
      'Escolhe se queres preencher automaticamente os teus dados.',
    );

  const admin = createAdminClient();
  const { error } = await admin.from('customer_booking_preferences').upsert(
    {
      auth_user_id: session.authUserId,
      full_name: fullName,
      phone,
      birth_date: birthDate || null,
      auto_fill_enabled: autoFillEnabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'auth_user_id' },
  );

  if (error) {
    console.error(
      '[CUSTOMER_PORTAL_PREFERENCES_SAVE_ERROR]',
      error.code ?? 'UNKNOWN',
    );
    return jsonError('Não foi possível guardar as tuas preferências.', 503);
  }

  return NextResponse.json(
    {
      success: true,
      email: session.email,
      fullName,
      phone,
      birthDate: birthDate || null,
      autoFillEnabled,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/preferences',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/customer-portal/preferences',
  PUT__unobserved,
);
