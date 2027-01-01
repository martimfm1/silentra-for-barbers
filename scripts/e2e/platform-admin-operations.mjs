import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const rateLimitSecret = process.env.RATE_LIMIT_SECRET || '';
const adminEmail = (process.env.SILENTRA_PLATFORM_ADMIN_EMAIL || '').trim().toLowerCase();
const expectedAdminEmail = 'e2e-platform-admin@e2e.invalid';
const runId = randomUUID().replaceAll('-', '').slice(0, 12);
const ownerEmail = 'admin-owner-' + runId + '@e2e.invalid';
const staffEmail = 'admin-staff-' + runId + '@e2e.invalid';
const globalClientEmail = 'admin-client-' + runId + '@e2e.invalid';
const duplicateProfileAuthEmail = 'admin-duplicate-profile-' + runId + '@e2e.invalid';
const adminPassword = 'E2E-' + randomUUID() + '-Aa9!';
const ownerPassword = 'E2E-' + randomUUID() + '-Aa9!';
const staffPassword = 'E2E-' + randomUUID() + '-Aa9!';
const globalClientPassword = 'E2E-' + randomUUID() + '-Aa9!';
const duplicateProfileAuthPassword = 'E2E-' + randomUUID() + '-Aa9!';
const weeklySchedule = {
  monday: {
    day_off: false,
    work_intervals: [{ start: '09:00', end: '17:00' }],
    break_intervals: [{ start: '12:00', end: '13:00' }],
  },
  tuesday: { day_off: true, work_intervals: [], break_intervals: [] },
  wednesday: { day_off: true, work_intervals: [], break_intervals: [] },
  thursday: { day_off: true, work_intervals: [], break_intervals: [] },
  friday: { day_off: true, work_intervals: [], break_intervals: [] },
  saturday: { day_off: true, work_intervals: [], break_intervals: [] },
  sunday: { day_off: true, work_intervals: [], break_intervals: [] },
};
const closedWeeklySchedule = Object.fromEntries(
  Object.keys(weeklySchedule).map((day) => [
    day,
    { day_off: true, work_intervals: [], break_intervals: [] },
  ]),
);

function assertLoopbackUrl(value, label) {
  const parsed = new URL(value);
  assert.ok(
    ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname),
    label + ' must be loopback-only; refusing to run against a remote environment.',
  );
  return parsed;
}

assertLoopbackUrl(baseUrl, 'E2E_BASE_URL');
assertLoopbackUrl(supabaseUrl, 'NEXT_PUBLIC_SUPABASE_URL');
assert.ok(anonKey, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required.');
assert.ok(serviceRoleKey, 'SUPABASE_SERVICE_ROLE_KEY is required.');
assert.ok(serviceRoleKey !== anonKey, 'The service-role key must differ from the public anon key.');
assert.ok(rateLimitSecret.length >= 32, 'RATE_LIMIT_SECRET is required for verified tenant cleanup.');
assert.equal(
  adminEmail,
  expectedAdminEmail,
  'The platform-admin allowlist must use the dedicated synthetic E2E address.',
);

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const authClient = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

let adminUserId = null;
let ownerUserId = null;
let staffUserId = null;
let staffProfessionalId = null;
let globalClientUserId = null;
let duplicateProfileAuthUserId = null;
let ownerBarbershopId = null;
let planId = null;
let adminAccessToken = null;
let planArchived = false;
const passed = [];

function report(label) {
  passed.push(label);
  console.log('PASS ' + label);
}

function assertStatus(response, expected, label) {
  const details = response.data && typeof response.data === 'object'
    ? ' Response: ' + JSON.stringify(response.data).slice(0, 1000)
    : '';
  assert.equal(
    response.status,
    expected,
    label + ': expected HTTP ' + expected + ', received ' + response.status + '.' + details,
  );
  assert.ok(
    response.data && typeof response.data === 'object',
    label + ': expected a JSON response.',
  );
  return response.data;
}

async function adminRequest(method, path, body) {
  assert.ok(adminAccessToken, 'Synthetic platform-admin session must be available.');
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      Authorization: 'Bearer ' + adminAccessToken,
      Origin: baseUrl,
      Referer: baseUrl + '/',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = { raw: raw.slice(0, 500) };
  }
  return { status: response.status, data };
}

async function archivePlan() {
  if (!planId || !adminAccessToken || planArchived) return;
  const response = await adminRequest(
    'DELETE',
    '/api/silentra-admin/plan-catalog/' + encodeURIComponent(planId),
  );
  if (response.status === 200) {
    planArchived = true;
    return;
  }
  throw new Error(
    'Could not archive the synthetic plan before cleanup: ' +
      response.status + ' ' + JSON.stringify(response.data),
  );
}

async function purgeSyntheticBarbershop() {
  if (!ownerUserId) return;
  if (!ownerBarbershopId) {
    const { data: profile, error: profileError } = await admin
      .from('users')
      .select('barbershop_id')
      .eq('id', ownerUserId)
      .maybeSingle();
    assert.ifError(profileError);
    ownerBarbershopId = profile?.barbershop_id ?? null;
  }
  if (!ownerBarbershopId) return;
  const { data: shop, error: shopError } = await admin
    .from('barbershops')
    .select('created_by')
    .eq('id', ownerBarbershopId)
    .maybeSingle();
  assert.ifError(shopError);
  if (!shop) return;

  const actorId = shop.created_by || ownerUserId;
  const { data: owner, error: ownerError } = await admin
    .from('users')
    .select('email')
    .eq('id', actorId)
    .maybeSingle();
  assert.ifError(ownerError);
  const cleanupEmail = owner?.email || ownerEmail;
  const purgeCode = 'E2E-ADMIN-' + runId + '-' + ownerBarbershopId;
  const codeHash = createHmac('sha256', rateLimitSecret)
    .update(purgeCode)
    .digest('hex');
  const { error: verificationError } = await admin
    .from('barbershop_deletion_verifications')
    .insert({
      barbershop_id: ownerBarbershopId,
      user_id: actorId,
      email: cleanupEmail,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
  assert.ifError(verificationError);

  const { data: purgeResult, error: purgeError } = await admin.rpc(
    'delete_barbershop_after_verification',
    {
      p_barbershop_id: ownerBarbershopId,
      p_actor_user_id: actorId,
      p_code_hash: codeHash,
    },
  );
  assert.ifError(purgeError);
  assert.equal(purgeResult, 'DELETED', 'Synthetic tenant purge must complete.');
  console.log('CLEANUP synthetic barbershop purged through verified deletion.');
}

async function cleanup() {
  const errors = [];
  try {
    await archivePlan();
  } catch (error) {
    errors.push(error);
  }
  try {
    await purgeSyntheticBarbershop();
  } catch (error) {
    errors.push(error);
  }

  if (duplicateProfileAuthUserId) {
    const { error } = await admin
      .from('users')
      .delete()
      .eq('id', duplicateProfileAuthUserId);
    if (error) errors.push(error);
  }

  for (const userId of [
    ownerUserId,
    staffUserId,
    globalClientUserId,
    duplicateProfileAuthUserId,
    adminUserId,
  ].filter(Boolean)) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error && error.code !== 'user_not_found') errors.push(error);
  }

  if (errors.length) {
    for (const error of errors) {
      console.error(
        'PLATFORM_ADMIN_E2E_CLEANUP_FAILED ' +
          (error instanceof Error ? error.message : String(error)),
      );
    }
    throw new Error('Platform Admin E2E synthetic data cleanup failed.');
  }
}

async function createSyntheticAuthUser(email, password, name, role) {
  const accountCreationToken = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(accountCreationToken).digest('hex');
  const { error: intentError } = await admin.from('auth_account_creation_intents').insert({
    token_hash: tokenHash,
    role,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  assert.ifError(intentError);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      name_complete: name,
      name,
      _silentra_account_creation_token: accountCreationToken,
    },
  });
  assert.ifError(error);
  assert.ok(data.user?.id, 'Could not create synthetic Auth user ' + email);
  return data.user.id;
}

async function main() {
  try {
    adminUserId = await createSyntheticAuthUser(
      adminEmail,
      adminPassword,
      'E2E Platform Administrator',
      'owner',
    );
    const { data: adminSession, error: adminSignInError } =
      await authClient.auth.signInWithPassword({
        email: adminEmail,
        password: adminPassword,
      });
    assert.ifError(adminSignInError);
    assert.ok(adminSession.session?.access_token, 'Synthetic admin login must return a session.');
    adminAccessToken = adminSession.session.access_token;
    report('Synthetic platform-admin identity authenticated through Supabase Auth.');

    globalClientUserId = await createSyntheticAuthUser(
      globalClientEmail,
      globalClientPassword,
      'E2E Cliente Global ' + runId,
      'client',
    );
    const { error: globalClientProfileError } = await admin.from('users').upsert(
      {
        id: globalClientUserId,
        name_complete: 'E2E Cliente Global ' + runId,
        name: 'E2E Cliente Global ' + runId,
        email: globalClientEmail,
        num_phone: '+351 910 000 111',
        role: 'client',
        barbershop_id: null,
      },
      { onConflict: 'id' },
    );
    assert.ifError(globalClientProfileError);

    const globalClientList = await adminRequest(
      'GET',
      '/api/silentra-admin/clients?q=' + encodeURIComponent(globalClientEmail),
    );
    assertStatus(
      globalClientList,
      403,
      'Deny access to the global customer directory',
    );

    const clientUpdate = await adminRequest('PATCH', '/api/silentra-admin/clients', {
      userId: globalClientUserId,
      nameComplete: 'E2E Cliente Corrigido ' + runId,
      phone: '+351 910 000 222',
    });
    assertStatus(
      clientUpdate,
      403,
      'Deny customer contact changes from platform admin',
    );
    const unchangedGlobalClient = await admin
      .from('users')
      .select('name_complete,num_phone,email,role,barbershop_id')
      .eq('id', globalClientUserId)
      .single();
    assert.ifError(unchangedGlobalClient.error);
    assert.equal(unchangedGlobalClient.data.name_complete, 'E2E Cliente Global ' + runId);
    assert.equal(unchangedGlobalClient.data.num_phone, '+351 910 000 111');
    assert.equal(unchangedGlobalClient.data.email, globalClientEmail);
    assert.equal(unchangedGlobalClient.data.role, 'client');
    assert.equal(unchangedGlobalClient.data.barbershop_id, null);
    report('Customer PII endpoints are denied; customer profile data remains unchanged.');


    const unauthenticatedCatalog = await fetch(new URL('/api/silentra-admin/plan-catalog', baseUrl), {
      headers: { Origin: baseUrl, Referer: baseUrl + '/' },
      cache: 'no-store',
    });
    assert.equal(
      unauthenticatedCatalog.status,
      404,
      'Unauthenticated callers must not access the internal plan catalogue.',
    );
    report('Internal plan catalogue rejects unauthenticated callers.');

    const catalogueResponse = await adminRequest('GET', '/api/silentra-admin/plan-catalog');
    const catalogue = assertStatus(catalogueResponse, 200, 'Load internal plan catalogue');
    assert.ok(Array.isArray(catalogue.plans), 'Admin catalogue must return plan rows.');

    const slug = 'e2e-admin-' + runId;
    const createdPlanResponse = await adminRequest('POST', '/api/silentra-admin/plan-catalog', {
      slug,
      name: 'E2E Oferta ' + runId,
      description: 'Oferta temporária para teste isolado do catálogo administrativo.',
      tier: 'pro',
      pricingMode: 'manual',
      monthlyPrice: 1.23,
      yearlyPrice: 12.30,
      isPublic: false,
      isActive: true,
      displayOrder: 9900,
    });
    const createdPlanData = assertStatus(createdPlanResponse, 201, 'Create isolated plan offer');
    assert.ok(createdPlanData.plan?.id, 'Created plan must have an ID.');
    planId = createdPlanData.plan.id;
    assert.equal(createdPlanData.plan.slug, slug);
    assert.equal(createdPlanData.plan.is_public, false);
    report('Admin created an isolated Pro offer without making it public.');

    const characteristicsResponse = await adminRequest(
      'PUT',
      '/api/silentra-admin/plan-catalog/' + encodeURIComponent(planId) + '/characteristics',
      {
        items: [
          {
            label: 'Característica E2E ' + runId,
            description: 'Característica comercial de teste, sem efeito no motor técnico.',
            featureKey: null,
            included: true,
            displayOrder: 10,
          },
        ],
      },
    );
    const characteristicsData = assertStatus(
      characteristicsResponse,
      200,
      'Save isolated plan characteristics',
    );
    assert.equal(characteristicsData.count, 1);
    report('Admin saved a commercial characteristic against the new offer.');

    const updatedPlanResponse = await adminRequest(
      'PATCH',
      '/api/silentra-admin/plan-catalog/' + encodeURIComponent(planId),
      { description: 'Descrição atualizada pelo teste E2E ' + runId },
    );
    const updatedPlanData = assertStatus(updatedPlanResponse, 200, 'Edit isolated plan offer');
    assert.equal(updatedPlanData.plan?.description, 'Descrição atualizada pelo teste E2E ' + runId);
    report('Admin edited the commercial offer through the guarded API.');

    const catalogAfterEdit = assertStatus(
      await adminRequest('GET', '/api/silentra-admin/plan-catalog'),
      200,
      'Reload plan catalogue after edits',
    );
    const savedCharacteristic = (catalogAfterEdit.characteristics ?? []).find(
      (item) => item.plan_id === planId && item.label === 'Característica E2E ' + runId,
    );
    assert.ok(savedCharacteristic, 'Saved characteristic must be returned by the admin catalogue.');

    const prospectiveOwnerEmail = 'admin-new-' + runId + '@e2e.invalid';
    const newAccountLookup = assertStatus(
      await adminRequest(
        'GET',
        '/api/silentra-admin/provisioning?email=' + encodeURIComponent(prospectiveOwnerEmail),
      ),
      200,
      'Check a prospective new customer account',
    );
    assert.equal(newAccountLookup.status, 'new_account');
    assert.equal(newAccountLookup.recommendedMode, 'create');
    assert.equal(newAccountLookup.canProvision, true);
    report('Admin recognizes a new email as eligible for invitation-based account creation.');

    const invalidScheduleResponse = await adminRequest(
      'POST',
      '/api/silentra-admin/provisioning',
      {
        accountMode: 'create',
        ownerName: 'E2E Invalid Schedule',
        email: 'invalid-schedule-' + runId + '@e2e.invalid',
        phone: '',
        barbershopName: 'E2E Horário Inválido ' + runId,
        address: '',
        city: 'Porto',
        weeklySchedule: {},
        plan: 'pro',
        planCatalogId: planId,
        serviceName: '',
        servicePrice: '',
        serviceDuration: '',
      },
    );
    const invalidScheduleData = assertStatus(
      invalidScheduleResponse,
      400,
      'Reject assisted provisioning without a complete weekly schedule',
    );
    assert.match(invalidScheduleData.error, /horário semanal completo/i);
    report('Invalid opening hours are rejected before creating an Auth identity or sending an invitation.');

    ownerUserId = await createSyntheticAuthUser(
      ownerEmail,
      ownerPassword,
      'E2E Assisted Owner ' + runId,
      'owner',
    );
    const { error: ownerProfileError } = await admin.from('users').upsert(
      {
        id: ownerUserId,
        name_complete: 'E2E Assisted Owner ' + runId,
        name: 'E2E Assisted Owner ' + runId,
        email: ownerEmail,
        role: 'client',
        barbershop_id: null,
      },
      { onConflict: 'id' },
    );
    assert.ifError(ownerProfileError);

    // Reproduce the legacy duplicate-profile condition without creating a
    // second Auth identity for the same email. The extra synthetic Auth user
    // has its own unique Auth email, while its profile row deliberately
    // carries the existing owner's email, matching the inconsistent legacy
    // state that caused PGRST116 in production.
    duplicateProfileAuthUserId = await createSyntheticAuthUser(
      duplicateProfileAuthEmail,
      duplicateProfileAuthPassword,
      'E2E Duplicate Profile ' + runId,
      'client',
    );
    const { error: duplicateProfileInsertError } = await admin.from('users').upsert(
      {
        id: duplicateProfileAuthUserId,
        name_complete: 'E2E Duplicate Profile ' + runId,
        name: 'E2E Duplicate Profile ' + runId,
        email: ownerEmail,
        role: 'client',
        barbershop_id: null,
      },
      { onConflict: 'id' },
    );
    assert.ifError(duplicateProfileInsertError);

    const ambiguousLookup = assertStatus(
      await adminRequest(
        'GET',
        '/api/silentra-admin/provisioning?email=' + encodeURIComponent(ownerEmail),
      ),
      200,
      'Detect duplicated profiles during assisted provisioning lookup',
    );
    assert.equal(ambiguousLookup.status, 'ambiguous');
    assert.equal(ambiguousLookup.recommendedMode, null);
    assert.equal(ambiguousLookup.canProvision, false);

    const ambiguousProvisionResponse = await adminRequest(
      'POST',
      '/api/silentra-admin/provisioning',
      {
        accountMode: 'existing',
        ownerName: 'E2E Assisted Owner ' + runId,
        email: ownerEmail,
        phone: '',
        barbershopName: 'E2E Duplicated Profile ' + runId,
        address: 'Rua de Teste E2E, 1',
        city: 'Porto',
        weeklySchedule,
        plan: 'pro',
        planCatalogId: planId,
        serviceName: '',
        servicePrice: '',
        serviceDuration: '',
      },
    );
    const ambiguousProvision = assertStatus(
      ambiguousProvisionResponse,
      409,
      'Reject assisted provisioning when the profile email is ambiguous',
    );
    assert.equal(ambiguousProvision.code, 'PROFILE_LOOKUP_AMBIGUOUS');

    const [{ data: duplicateProfiles, error: duplicateProfilesError }, { data: createdShops, error: createdShopsError }] =
      await Promise.all([
        admin
          .from('users')
          .select('id,barbershop_id')
          .eq('email', ownerEmail)
          .limit(2),
        admin
          .from('barbershops')
          .select('id')
          .eq('created_by', ownerUserId)
          .limit(1),
      ]);
    assert.ifError(duplicateProfilesError);
    assert.ifError(createdShopsError);
    assert.equal(duplicateProfiles.length, 2);
    assert.ok(duplicateProfiles.every((profile) => profile.barbershop_id === null));
    assert.equal(createdShops.length, 0);
    report('Duplicate profile emails return an explicit ambiguous state and HTTP 409 without provisioning or selecting either profile.');

    const duplicateProfileUserId = duplicateProfileAuthUserId;
    const { error: removeDuplicateProfileError } = await admin
      .from('users')
      .delete()
      .eq('id', duplicateProfileUserId);
    assert.ifError(removeDuplicateProfileError);
    const { error: removeDuplicateAuthError } = await admin.auth.admin.deleteUser(
      duplicateProfileUserId,
    );
    assert.ifError(removeDuplicateAuthError);
    duplicateProfileAuthUserId = null;

    const closedScheduleRpc = await admin.rpc(
      'platform_admin_create_barbershop_for_owner_with_catalog',
      {
        p_owner_user_id: ownerUserId,
        p_actor_user_id: adminUserId,
        p_name: 'E2E Todos os Dias Fechados ' + runId,
        p_address: '',
        p_city: 'Porto',
        p_phone: '',
        p_plan: 'pro',
        p_weekly_schedule: closedWeeklySchedule,
        p_service_name: null,
        p_service_price: null,
        p_service_duration: 30,
        p_owner_name: 'E2E Assisted Owner ' + runId,
        p_plan_catalog_id: planId,
      },
    );
    assert.ok(closedScheduleRpc.error, 'The database RPC must reject a week with every day closed.');
    assert.match(
      closedScheduleRpc.error.message,
      /WEEKLY_SCHEDULE_REQUIRES_OPEN_DAY/,
    );
    report('The database provisioning RPC rejects a fully closed week before creating a barbershop.');

    const accountLookupResponse = await adminRequest(
      'GET',
      '/api/silentra-admin/provisioning?email=' + encodeURIComponent(ownerEmail),
    );
    const accountLookup = assertStatus(
      accountLookupResponse,
      200,
      'Check existing owner account before assisted provisioning',
    );
    assert.equal(accountLookup.status, 'existing_profile');
    assert.equal(accountLookup.recommendedMode, 'existing');
    assert.equal(accountLookup.canProvision, true);
    report('Admin recognizes an existing client account as eligible for assisted provisioning.');

    const provisionResponse = await adminRequest('POST', '/api/silentra-admin/provisioning', {
      accountMode: 'existing',
      ownerName: 'E2E Assisted Owner ' + runId,
      email: ownerEmail,
      phone: '+351 910 000 000',
      barbershopName: 'E2E Barbearia Admin ' + runId,
      address: 'Rua de Teste E2E, 1',
      city: 'Porto',
      weeklySchedule,
      plan: 'pro',
      planCatalogId: planId,
      serviceName: 'Serviço E2E Admin',
      servicePrice: 12.34,
      serviceDuration: 30,
    });
    const provisioned = assertStatus(provisionResponse, 201, 'Provision synthetic client barbershop');
    assert.equal(provisioned.invitationSent, false);
    assert.equal(provisioned.ownerUserId, ownerUserId);
    assert.ok(provisioned.barbershopId && provisioned.slug);
    ownerBarbershopId = provisioned.barbershopId;
    report('Admin associated an existing client with a new barbershop and first service.');

    const [ownerProfile, assignment, firstService, savedSchedule, firstProfessional] = await Promise.all([
      admin.from('users').select('id,role,barbershop_id').eq('id', ownerUserId).single(),
      admin.from('barbershop_plan_assignments').select('plan,plan_catalog_id').eq('barbershop_id', ownerBarbershopId).single(),
      admin.from('services').select('id,name,price,duration').eq('barbershop_id', ownerBarbershopId).eq('name', 'Serviço E2E Admin').single(),
      admin.from('barbershops').select('weekly_schedule').eq('id', ownerBarbershopId).single(),
      admin
        .from('professionals')
        .select('id,name,active,weekly_schedule,buffer_minutes,accepts_multiple_services')
        .eq('barbershop_id', ownerBarbershopId)
        .limit(1)
        .single(),
    ]);
    assert.ifError(ownerProfile.error);
    assert.ifError(assignment.error);
    assert.ifError(firstService.error);
    assert.ifError(savedSchedule.error);
    assert.ifError(firstProfessional.error);
    const { data: firstProfessionalServices, error: firstProfessionalServicesError } = await admin
      .from('professional_service_assignments')
      .select('service_id')
      .eq('barbershop_id', ownerBarbershopId)
      .eq('professional_id', firstProfessional.data.id);
    assert.ifError(firstProfessionalServicesError);
    assert.deepEqual(savedSchedule.data.weekly_schedule, weeklySchedule);
    report('Provisioning atomically persisted the weekly opening hours before access handoff.');

    // Provisioning intentionally leaves paid plans inactive until manual payment
    // confirmation. This workflow subsequently tests Pro team quotas, so activate
    // a disposable Pro subscription fixture before adding its extra professionals.
    const { error: activateProFixtureError } = await admin.from('subscriptions').insert({
      user_id: ownerUserId,
      barbershop_id: ownerBarbershopId,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      stripe_price_id: null,
      plan: 'pro',
      status: 'active',
      trial_end: null,
      current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      cancel_at_period_end: false,
      payment_method: 'MANUAL',
    });
    assert.ifError(activateProFixtureError);
    const { error: activateProAssignmentError } = await admin
      .from('barbershop_plan_assignments')
      .update({ plan: 'pro' })
      .eq('barbershop_id', ownerBarbershopId);
    assert.ifError(activateProAssignmentError);

    const professionalUpdateDefaults = {
      weeklySchedule: firstProfessional.data.weekly_schedule ?? null,
      bufferMinutes: firstProfessional.data.buffer_minutes ?? null,
      acceptsMultipleServices:
        firstProfessional.data.accepts_multiple_services !== false,
      serviceIds: (firstProfessionalServices ?? []).map((item) => item.service_id),
      reason: 'Automated E2E platform admin update',
    };
    const ownerDeactivationAttempt = assertStatus(
      await adminRequest('PATCH', '/api/silentra-admin/professionals', {
        barbershopId: ownerBarbershopId,
        professionalId: firstProfessional.data.id,
        ...professionalUpdateDefaults,
        name: firstProfessional.data.name,
        active: false,
      }),
      409,
      'Keep the owner as a barber when an admin edits the team',
    );
    assert.match(ownerDeactivationAttempt.error, /proprietário/i);
    report('The owner barber profile cannot be deactivated, even by the platform admin.');

    const managedProfessional = await admin
      .from('professionals')
      .insert({
        barbershop_id: ownerBarbershopId,
        name: 'Profissional E2E ' + runId,
        commission_percentage: 50,
        active: true,
      })
      .select('id')
      .single();
    assert.ifError(managedProfessional.error);
    const deactivateProfessional = assertStatus(
      await adminRequest('PATCH', '/api/silentra-admin/professionals', {
        barbershopId: ownerBarbershopId,
        professionalId: managedProfessional.data.id,
        ...professionalUpdateDefaults,
        name: 'Profissional E2E ' + runId,
        active: false,
      }),
      200,
      'Deactivate a professional from the platform admin',
    );
    assert.equal(deactivateProfessional.professional?.active, false);
    const reactivateProfessional = assertStatus(
      await adminRequest('PATCH', '/api/silentra-admin/professionals', {
        barbershopId: ownerBarbershopId,
        professionalId: managedProfessional.data.id,
        ...professionalUpdateDefaults,
        name: 'Profissional E2E ' + runId,
        active: true,
      }),
      200,
      'Reactivate a professional from the platform admin',
    );
    assert.equal(reactivateProfessional.professional?.active, true);
    const renameProfessional = assertStatus(
      await adminRequest('PATCH', '/api/silentra-admin/professionals', {
        barbershopId: ownerBarbershopId,
        professionalId: managedProfessional.data.id,
        ...professionalUpdateDefaults,
        name: 'Profissional E2E Renomeado ' + runId,
        active: true,
      }),
      200,
      'Rename a professional from the platform admin',
    );
    assert.equal(renameProfessional.professional?.name, 'Profissional E2E Renomeado ' + runId);
    const [renamedProfessional, professionalAudit] = await Promise.all([
      admin.from('professionals').select('name,active').eq('id', managedProfessional.data.id).single(),
      admin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', ownerBarbershopId)
        .eq('entity_id', managedProfessional.data.id)
        .eq('action', 'platform.admin.professional.updated'),
    ]);
    assert.ifError(renamedProfessional.error);
    assert.ifError(professionalAudit.error);
    assert.equal(renamedProfessional.data.name, 'Profissional E2E Renomeado ' + runId);
    assert.equal(renamedProfessional.data.active, true);
    assert.ok(Number(professionalAudit.count ?? 0) >= 3);
    report('Admin can rename a professional and the updated value is persisted and audited.');

    staffUserId = await createSyntheticAuthUser(
      staffEmail,
      staffPassword,
      'E2E Staff Member ' + runId,
      'barber',
    );
    const { error: staffProfileError } = await admin.from('users').upsert(
      {
        id: staffUserId,
        name_complete: 'E2E Staff Member ' + runId,
        name: 'E2E Staff Member ' + runId,
        email: staffEmail,
        role: 'barber',
        barbershop_id: ownerBarbershopId,
      },
      { onConflict: 'id' },
    );
    assert.ifError(staffProfileError);

    const { data: staffProfessional, error: staffProfessionalError } = await admin
      .from('professionals')
      .insert({
        barbershop_id: ownerBarbershopId,
        user_id: staffUserId,
        name: 'E2E Staff Member ' + runId,
        commission_percentage: 50,
        active: true,
      })
      .select('id,active')
      .single();
    assert.ifError(staffProfessionalError);
    staffProfessionalId = staffProfessional.id;

    const { error: memberPermissionError } = await admin
      .from('barbershop_member_permissions')
      .insert({
        user_id: staffUserId,
        barbershop_id: ownerBarbershopId,
        permissions: { dashboard: true, agenda: true, team: false },
      });
    assert.ifError(memberPermissionError);
    const { error: legacyPermissionError } = await admin
      .from('staff_permissions')
      .insert({
        barbershop_id: ownerBarbershopId,
        user_id: staffUserId,
        permission: 'appointments',
        allowed: true,
      });
    assert.ifError(legacyPermissionError);

    const { data: enterpriseRole, error: enterpriseRoleError } = await admin
      .from('enterprise_roles')
      .insert({
        barbershop_id: ownerBarbershopId,
        role_key: 'e2e_staff',
        name: 'E2E Staff Role',
        description: 'Role for isolated member revocation coverage.',
        permissions: { 'appointments.read': true },
        is_system: false,
      })
      .select('id')
      .single();
    assert.ifError(enterpriseRoleError);
    const { data: memberScope, error: memberScopeError } = await admin
      .from('enterprise_member_scopes')
      .insert({
        barbershop_id: ownerBarbershopId,
        user_id: staffUserId,
        role_id: enterpriseRole.id,
        scope_type: 'global',
      })
      .select('id')
      .single();
    assert.ifError(memberScopeError);
    assert.ok(memberScope?.id);
    const { error: permissionOverrideError } = await admin
      .from('enterprise_permission_overrides')
      .insert({
        barbershop_id: ownerBarbershopId,
        user_id: staffUserId,
        location_id: null,
        permission: 'appointments.read',
        allowed: true,
      });
    assert.ifError(permissionOverrideError);
    const { data: pendingInvite, error: pendingInviteError } = await admin
      .from('enterprise_team_invites')
      .insert({
        barbershop_id: ownerBarbershopId,
        email: staffEmail,
        token_hash: createHmac('sha256', rateLimitSecret)
          .update('pending-team-invite-' + runId)
          .digest('hex'),
        role_id: enterpriseRole.id,
        scope_type: 'global',
        location_ids: [],
        invited_by: ownerUserId,
        expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      })
      .select('id')
      .single();
    assert.ifError(pendingInviteError);

    const beforeRevokeDetails = assertStatus(
      await adminRequest(
        'GET',
        '/api/silentra-admin/members?barbershopId=' + encodeURIComponent(ownerBarbershopId),
      ),
      200,
      'Load existing organization members before access revocation',
    );
    assert.ok(
      beforeRevokeDetails.members?.some((member) => member.id === staffUserId),
      'Existing staff must be listed without exposing personal account details.',
    );
    report('Admin can inspect current team members and roles on an existing organization.');

    const ownerRevocationAttempt = await adminRequest(
      'DELETE',
      '/api/silentra-admin/members',
      { barbershopId: ownerBarbershopId, userId: ownerUserId },
    );
    assertStatus(ownerRevocationAttempt, 403, 'Protect the organization owner from access revocation');
    assert.match(ownerRevocationAttempt.data.error, /proprietário/i);

    const revokeResult = assertStatus(
      await adminRequest('DELETE', '/api/silentra-admin/members', {
        barbershopId: ownerBarbershopId,
        userId: staffUserId,
      }),
      200,
      'Revoke an existing staff member access',
    );
    assert.equal(revokeResult.ok, true);
    assert.equal(revokeResult.member?.access_revoked, true);

    const [staffProfileAfterRevoke, professionalAfterRevoke, legacyPermissionAfterRevoke,
      legacyStaffPermissionAfterRevoke, enterpriseScopeAfterRevoke, enterpriseOverrideAfterRevoke,
      pendingInviteAfterRevoke, globalAuditAfterRevoke, enterpriseAuditAfterRevoke, retainedAuthUser] = await Promise.all([
      admin.from('users').select('id,role,barbershop_id').eq('id', staffUserId).single(),
      admin.from('professionals').select('id,active').eq('id', staffProfessionalId).single(),
      admin.from('barbershop_member_permissions').select('user_id').eq('barbershop_id', ownerBarbershopId).eq('user_id', staffUserId).maybeSingle(),
      admin.from('staff_permissions').select('id').eq('barbershop_id', ownerBarbershopId).eq('user_id', staffUserId),
      admin.from('enterprise_member_scopes').select('id').eq('barbershop_id', ownerBarbershopId).eq('user_id', staffUserId).maybeSingle(),
      admin.from('enterprise_permission_overrides').select('id').eq('barbershop_id', ownerBarbershopId).eq('user_id', staffUserId),
      admin.from('enterprise_team_invites').select('id,revoked_at,accepted_at').eq('id', pendingInvite.id).single(),
      admin.from('audit_logs').select('id').eq('barbershop_id', ownerBarbershopId).eq('entity_id', staffUserId).eq('action', 'platform.team_member.access_revoked'),
      admin.from('enterprise_team_audit').select('id').eq('barbershop_id', ownerBarbershopId).eq('target_user_id', staffUserId).eq('operation', 'platform_access_revoked'),
      admin.auth.admin.getUserById(staffUserId),
    ]);
    assert.ifError(staffProfileAfterRevoke.error);
    assert.ifError(professionalAfterRevoke.error);
    assert.ifError(legacyPermissionAfterRevoke.error);
    assert.ifError(legacyStaffPermissionAfterRevoke.error);
    assert.ifError(enterpriseScopeAfterRevoke.error);
    assert.ifError(enterpriseOverrideAfterRevoke.error);
    assert.ifError(pendingInviteAfterRevoke.error);
    assert.ifError(globalAuditAfterRevoke.error);
    assert.ifError(enterpriseAuditAfterRevoke.error);
    assert.ifError(retainedAuthUser.error);
    assert.equal(staffProfileAfterRevoke.data.role, 'client');
    assert.equal(staffProfileAfterRevoke.data.barbershop_id, null);
    assert.equal(professionalAfterRevoke.data.active, false);
    assert.equal(legacyPermissionAfterRevoke.data, null);
    assert.equal(legacyStaffPermissionAfterRevoke.data.length, 0);
    assert.equal(enterpriseScopeAfterRevoke.data, null);
    assert.equal(enterpriseOverrideAfterRevoke.data.length, 0);
    assert.equal(pendingInviteAfterRevoke.data.accepted_at, null);
    assert.ok(pendingInviteAfterRevoke.data.revoked_at);
    assert.ok(globalAuditAfterRevoke.data.length >= 1);
    assert.ok(enterpriseAuditAfterRevoke.data.length >= 1);
    assert.equal(retainedAuthUser.data.user.id, staffUserId);
    report('Admin revocation preserves the Auth account, removes tenant RBAC, disables the linked professional and records audit history.');

    const organizationDetails = assertStatus(
      await adminRequest(
        'GET',
        '/api/silentra-admin/shop?barbershopId=' + encodeURIComponent(ownerBarbershopId),
      ),
      200,
      'Reload organization details after professional management',
    );
    assert.ok(
      organizationDetails.professionals?.some(
        (professional) =>
          professional.id === firstProfessional.data.id &&
          professional.active === true,
      ),
      'The organization detail response must keep the owner as an active barber.',
    );
    assert.equal(ownerProfile.data.role, 'owner');
    assert.equal(ownerProfile.data.barbershop_id, ownerBarbershopId);
    const refreshedAssignment = await admin
      .from('barbershop_plan_assignments')
      .select('plan,plan_catalog_id')
      .eq('barbershop_id', ownerBarbershopId)
      .single();
    assert.ifError(refreshedAssignment.error);
    assert.equal(refreshedAssignment.data.plan, 'pro');
    assert.equal(refreshedAssignment.data.plan_catalog_id, planId);
    assert.equal(firstService.data.price, 12.34);
    assert.equal(firstService.data.duration, 30);
    report('Provisioning persisted the owner link, commercial offer assignment and first service.');

    await archivePlan();
    const archivedPlan = await admin
      .from('platform_plan_catalog')
      .select('id,is_active,is_public,archived_at')
      .eq('id', planId)
      .single();
    assert.ifError(archivedPlan.error);
    assert.equal(archivedPlan.data.is_active, false);
    assert.equal(archivedPlan.data.is_public, false);
    assert.ok(archivedPlan.data.archived_at, 'Archived plan must have an archive timestamp.');

    const retainedAssignment = await admin
      .from('barbershop_plan_assignments')
      .select('plan_catalog_id')
      .eq('barbershop_id', ownerBarbershopId)
      .single();
    assert.ifError(retainedAssignment.error);
    assert.equal(
      retainedAssignment.data.plan_catalog_id,
      planId,
      'Archiving a commercial offer must preserve existing customer assignments.',
    );
    report('Admin archived the offer without deleting or rewriting the customer assignment.');

    console.log('PLATFORM_ADMIN_E2E_RESULT ' + JSON.stringify({ runId, passed }));
  } finally {
    try {
      await cleanup();
    } finally {
      await authClient.auth.signOut().catch(() => undefined);
    }
  }
}

await main();
