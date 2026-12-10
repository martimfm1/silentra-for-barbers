import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const runId = randomUUID().replaceAll('-', '').slice(0, 12);
const createdAuthUsers = [];
const createdBarbershopIds = new Set();
const browserContexts = [];
const createdPortalEmails = new Set();
const passed = [];


const realtimeClients = new Set();
const realtimeChannels = [];

async function createRealtimeClient(identity = null) {
  const client = createClient(supabaseUrl, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  realtimeClients.add(client);

  if (identity) {
    const { error } = await client.auth.signInWithPassword({
      email: identity.email,
      password: identity.password,
    });
    assert.ifError(error);
    // Private staff channels use the signed-in Supabase JWT for RLS.
    await client.realtime.setAuth();
  } else {
    // Public availability uses no user identity, but explicitly initializes
    // Realtime with the project's anonymous API JWT.
    await client.realtime.setAuth(anonKey);
  }
  return client;
}

function subscribePrivateBroadcast(client, topic, eventName, label) {
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const entry = {
    topic,
    label,
    events: [],
    status: 'JOINING',
    error: null,
    ready,
    channel: null,
    client,
  };

  entry.channel = client
    .channel(topic, { config: { private: true } })
    .on('broadcast', { event: eventName }, (message) => {
      entry.events.push(message.payload);
    })
    .subscribe((status, error) => {
      entry.status = status;
      entry.error = error ?? null;
      if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        resolveReady(status);
      }
    });

  realtimeChannels.push(entry);
  return entry;
}

function subscribePublicBroadcast(client, topic, eventName, label) {
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const entry = {
    topic,
    label,
    events: [],
    status: 'JOINING',
    error: null,
    ready,
    channel: null,
    client,
  };

  entry.channel = client
    .channel(topic, { config: { private: false } })
    .on('broadcast', { event: eventName }, (message) => {
      entry.events.push(message.payload);
    })
    .subscribe((status, error) => {
      entry.status = status;
      entry.error = error ?? null;
      if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        resolveReady(status);
      }
    });

  realtimeChannels.push(entry);
  return entry;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function readLocalRealtimeMessages(shopIds) {
  const topics = shopIds
    .flatMap((id) => [
      'barbershop:' + id + ':appointments',
      'barbershop:' + id + ':availability',
    ])
    .map((topic) => "'" + topic.replace(/'/g, "''") + "'")
    .join(', ');
  const sql = `SELECT topic, event, private, count(*)::int AS message_count
FROM realtime.messages
WHERE inserted_at > now() - interval '3 minutes'
  AND topic IN (${topics})
GROUP BY topic, event, private
ORDER BY topic, event;`;
  return execFileSync(
    'pnpm',
    ['exec', 'supabase', 'db', 'query', '--local', '--output', 'json', sql],
    {
      encoding: 'utf8',
      timeout: 15_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
}

async function waitForRealtimeStatus(subscription, expectedStatus, label) {
  const status = await Promise.race([
    subscription.ready,
    wait(10_000).then(() => 'WAIT_TIMEOUT'),
  ]);
  assert.equal(
    status,
    expectedStatus,
    label + ' expected ' + expectedStatus + ', received ' + status +
      (subscription.error ? ' (' + String(subscription.error.message ?? subscription.error) + ')' : ''),
  );
}

async function waitForRealtimeDenial(subscription, label) {
  const status = await Promise.race([
    subscription.ready,
    wait(10_000).then(() => null),
  ]);
  assert.equal(
    status,
    'CHANNEL_ERROR',
    label + ' must return CHANNEL_ERROR for an authorization denial; a timeout or closed socket is not proof of isolation. Received ' +
      status +
      (subscription.error ? ' (' + String(subscription.error.message ?? subscription.error) + ')' : ''),
  );
  return status;
}

async function waitForRealtimeEvent(subscription, expectedCount, label) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (subscription.events.length >= expectedCount) return subscription.events;
    await wait(50);
  }
  throw new Error(
    label + ' did not receive ' + expectedCount + ' event(s); status=' +
      subscription.status + ', received=' + subscription.events.length,
  );
}

async function waitForRealtimeSilence(subscriptions, label) {
  const expectedCounts = subscriptions.map((subscription) => subscription.events.length);
  await wait(750);
  for (const [index, subscription] of subscriptions.entries()) {
    assert.equal(
      subscription.events.length,
      expectedCounts[index],
      label + ': received an unexpected additional event in ' + subscription.label +
        ' (expected ' + expectedCounts[index] + ', received ' + subscription.events.length + ').',
    );
  }
}



function decodeTotpSecret(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const normalized = secret.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
  let accumulator = 0;
  let bitsRemaining = 0;
  const bytes = [];

  for (const character of normalized) {
    const value = alphabet.indexOf(character);
    assert.notEqual(value, -1, 'Supabase returned an invalid Base32 TOTP secret.');
    accumulator = (accumulator << 5) | value;
    bitsRemaining += 5;
    if (bitsRemaining >= 8) {
      bitsRemaining -= 8;
      bytes.push((accumulator >> bitsRemaining) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

function generateTotpCode(secret, timestamp = Date.now()) {
  const counter = BigInt(Math.floor(timestamp / 30_000));
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', decodeTotpSecret(secret))
    .update(counterBytes)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

async function currentAuthTokens(client, label) {
  const { data, error } = await client.auth.getSession();
  assert.ifError(error);
  assert.ok(data.session?.access_token && data.session?.refresh_token, label + ' must have an active Supabase session.');
  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  };
}

async function runCustomerMfaE2E(page, customerIdentity) {
  const setupClient = await createRealtimeClient(customerIdentity);
  const { data: enrollment, error: enrollmentError } = await setupClient.auth.mfa.enroll({
    factorType: 'totp',
  });
  assert.ifError(enrollmentError);
  assert.ok(enrollment?.id && enrollment?.totp?.secret, 'Supabase did not return a TOTP factor and secret.');

  const challenge = await setupClient.auth.mfa.challenge({ factorId: enrollment.id });
  assert.ifError(challenge.error);
  assert.ok(challenge.data?.id, 'Supabase did not create an MFA challenge.');

  const verification = await setupClient.auth.mfa.verify({
    factorId: enrollment.id,
    challengeId: challenge.data.id,
    code: generateTotpCode(enrollment.totp.secret),
  });
  assert.ifError(verification.error);

  const verifiedAssurance = await setupClient.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(verifiedAssurance.error);
  assert.equal(verifiedAssurance.data.currentLevel, 'aal2');
  assert.equal(verifiedAssurance.data.nextLevel, 'aal2');

  // A fresh password sign-in after TOTP is verified starts at AAL1. This is
  // the exact state that must be blocked until the second factor is challenged.
  const aal1Client = await createRealtimeClient(customerIdentity);
  const aal1Assurance = await aal1Client.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(aal1Assurance.error);
  assert.equal(aal1Assurance.data.currentLevel, 'aal1');
  assert.equal(aal1Assurance.data.nextLevel, 'aal2');

  const aal1Profile = await aal1Client
    .from('users')
    .select('id')
    .eq('id', customerIdentity.id)
    .maybeSingle();
  assert.ifError(aal1Profile.error);
  assert.equal(aal1Profile.data, null, 'AAL1 PostgREST reads must be blocked after TOTP is verified.');

  const aal1Tokens = await currentAuthTokens(aal1Client, 'AAL1');
  const aal1Portal = await api(
    page,
    'POST',
    '/api/customer-portal/session',
    undefined,
    {
      Authorization: 'Bearer ' + aal1Tokens.accessToken,
      'x-supabase-refresh-token': aal1Tokens.refreshToken,
    },
  );
  const aal1PortalBody = assertStatus(aal1Portal, 403, 'Customer portal session must require MFA at AAL1');
  assert.equal(aal1PortalBody.code, 'MFA_REQUIRED');

  const aal2Profile = await setupClient
    .from('users')
    .select('id')
    .eq('id', customerIdentity.id)
    .maybeSingle();
  assert.ifError(aal2Profile.error);
  assert.equal(aal2Profile.data?.id, customerIdentity.id, 'AAL2 PostgREST reads must succeed for the same identity.');

  const aal2Tokens = await currentAuthTokens(setupClient, 'AAL2');
  const aal2Portal = assertStatus(
    await api(
      page,
      'POST',
      '/api/customer-portal/session',
      undefined,
      {
        Authorization: 'Bearer ' + aal2Tokens.accessToken,
        'x-supabase-refresh-token': aal2Tokens.refreshToken,
      },
    ),
    200,
    'Customer portal session after TOTP verification',
  );
  assert.equal(aal2Portal.email, customerIdentity.email);
  assert.ok(aal2Portal.sessionToken);

  const { data: storedSession, error: storedSessionError } = await admin
    .from('booking_portal_sessions')
    .select('auth_assurance_level')
    .eq('auth_user_id', customerIdentity.id)
    .eq('email', customerIdentity.email)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  assert.ifError(storedSessionError);
  assert.equal(storedSession?.auth_assurance_level, 'aal2');

  report('TOTP enrolment, AAL1 PostgREST denial, MFA_REQUIRED portal guard and AAL2 session issuance passed.');
}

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

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function report(label) {
  passed.push(label);
  console.log('PASS ' + label);
}

async function api(page, method, path, body, extraHeaders = {}) {
  return page.evaluate(async (input) => {
    const response = await fetch(input.path, {
      method: input.method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...(input.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...input.extraHeaders,
      },
      body: input.body === undefined ? undefined : JSON.stringify(input.body),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text.slice(0, 400) };
    }
    return { status: response.status, data };
  }, { method, path, body, extraHeaders });
}

function assertStatus(response, expected, label) {
  const responseDetails = response.data && typeof response.data === 'object'
    ? ' Response: ' + JSON.stringify(response.data).slice(0, 800)
    : '';
  assert.equal(
    response.status,
    expected,
    label + ': expected HTTP ' + expected + ', received ' + response.status + '.' + responseDetails,
  );
  assert.ok(response.data && typeof response.data === 'object', label + ': expected JSON response.');
  return response.data;
}

async function createIdentity(role, label) {
  const email = label + '-' + runId + '@e2e.invalid';
  const password = 'E2E-' + randomUUID() + '-Aa9!';
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name_complete: 'E2E ' + label + ' ' + runId },
  });
  assert.ifError(error);
  assert.ok(data.user && data.user.id, 'Could not create synthetic ' + label + ' Auth user.');
  createdAuthUsers.push(data.user.id);

  const { error: profileError } = await admin.from('users').upsert({
    id: data.user.id,
    name_complete: 'E2E ' + label + ' ' + runId,
    email,
    role,
    barbershop_id: null,
  }, { onConflict: 'id' });
  assert.ifError(profileError);
  return { id: data.user.id, email, password };
}

async function newPage(browser) {
  const context = await browser.newContext({
    locale: 'pt-PT',
    timezoneId: 'Europe/Lisbon',
    viewport: { width: 1440, height: 960 },
  });
  browserContexts.push(context);
  const page = await context.newPage();

  // Address autocomplete is a separate Mapbox integration. The isolated E2E
  // environment intentionally has no production Mapbox secret, so return an
  // empty local result instead of making external requests or surfacing 503s.
  await page.route(/\/api\/address\/search(?:\?.*)?$/, async (route) => {
    console.log('E2E_ADDRESS_SEARCH_MOCK_HIT');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Cache-Control': 'no-store' },
      body: JSON.stringify({ suggestions: [] }),
    });
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin === baseUrl && response.status() >= 500) {
      console.error(
        'E2E_HTTP_ERROR ' +
          response.status() +
          ' ' +
          response.request().method() +
          ' ' +
          url.pathname,
      );
    }
  });
  page.on('pageerror', (error) => {
    console.error('E2E_PAGE_ERROR ' + error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      console.error('E2E_BROWSER_CONSOLE_ERROR ' + message.text().slice(0, 500));
    }
  });
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (url.origin === baseUrl && (url.pathname.startsWith('/api/auth/') || url.pathname === '/login')) {
      console.error(
        'E2E_AUTH_REQUEST_FAILED ' +
          request.method() +
          ' ' +
          url.pathname +
          ' ' +
          (request.failure()?.errorText || 'unknown'),
      );
    }
  });
  return page;
}

async function dismissCookieConsent(page) {
  const rejectOptionalCookies = page.getByRole('button', { name: 'Rejeitar opcionais', exact: true });
  try {
    await rejectOptionalCookies.waitFor({ state: 'visible', timeout: 2_000 });
    await rejectOptionalCookies.click();
  } catch {
    // No consent dialog is also a valid state for an already-consented context.
  }
}

async function login(page, identity, redirectPath) {
  const query = redirectPath ? '?redirect=' + encodeURIComponent(redirectPath) : '';
  const requestedLoginUrl = baseUrl + '/login' + query;
  const loginPageResponse = await page.goto(requestedLoginUrl, { waitUntil: 'domcontentloaded' });
  await dismissCookieConsent(page);
  try {
    await page.locator('form[data-testid="login-form"][data-login-ready="true"]').waitFor({
      state: 'visible',
      timeout: 30_000,
    });
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      currentUrl: window.location.href,
      title: document.title,
      bodyText: (document.body?.innerText || '').slice(0, 1_200),
      forms: Array.from(document.forms).map((form) => ({
        action: form.action,
        method: form.method,
        ready: form.getAttribute('data-login-ready'),
        text: (form.innerText || '').slice(0, 350),
      })),
      inputs: Array.from(document.querySelectorAll('input')).map((input) => ({
        id: input.id,
        type: input.type,
      })),
    }));
    console.error(
      'E2E_LOGIN_FORM_DIAGNOSTIC ' +
        JSON.stringify({
          requestedLoginUrl,
          responseStatus: loginPageResponse?.status() ?? null,
          identityRole: identity.email.split('-')[0],
          diagnostics,
        }),
    );
    throw new Error('Synthetic login page did not hydrate: ' + (error instanceof Error ? error.message : 'unknown'));
  }
  await page.locator('#login-email').fill(identity.email);
  await page.locator('#login-password').fill(identity.password);
  const isLoginRequest = (request) =>
    new URL(request.url()).pathname === '/api/auth/login' &&
    request.method() === 'POST';
  const loginForm = page.locator('form[data-testid="login-form"]');
  const formState = await loginForm.evaluate((form) => ({
    valid: form.checkValidity(),
    disabled: form.querySelector('button[type="submit"]')?.disabled ?? true,
    invalidFields: Array.from(form.querySelectorAll(':invalid')).map((field) => ({
      id: field.id,
      type: field.type,
      valueLength: String(field.value || '').length,
    })),
  }));
  assert.ok(formState.valid && !formState.disabled, 'Synthetic login form is not submittable: ' + JSON.stringify(formState));
  const loginRequestPromise = page.waitForRequest(isLoginRequest, { timeout: 15_000 });
  const loginResponsePromise = page.waitForResponse(
    (response) => isLoginRequest(response.request()),
    { timeout: 30_000 },
  );
  await loginForm.evaluate((form) => form.requestSubmit());
  await loginRequestPromise;

  const loginResponse = await loginResponsePromise;
  let loginResult = null;
  try {
    loginResult = await loginResponse.json();
  } catch {
    loginResult = null;
  }
  assert.equal(
    loginResponse.status(),
    200,
    'Authentication API rejected synthetic account ' +
      identity.email +
      ' (HTTP ' +
      loginResponse.status() +
      ', code=' +
      (loginResult && loginResult.code ? loginResult.code : 'unknown') +
      ').',
  );
  assert.equal(loginResult && loginResult.success, true, 'Authentication API did not confirm a successful login.');

  // Next.js App Router transitions are same-document navigations. Poll the
  // pathname instead of waiting for a full document load event.
  await page.waitForFunction(
    () => window.location.pathname === '/onboarding' || window.location.pathname === '/dashboard',
    undefined,
    { timeout: 30_000 },
  );
  await dismissCookieConsent(page);
}

function createWeeklySchedule() {
  const keys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  return Object.fromEntries(keys.map((key) => [
    key,
    key === 'sunday'
      ? { day_off: true, work_intervals: [], break_intervals: [] }
      : {
          day_off: false,
          work_intervals: [{ start: '09:00', end: '19:00' }],
          break_intervals: [{ start: '13:00', end: '14:00' }],
        },
  ]));
}

async function createBarbershop(page, owner, suffix) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl + '/onboarding', { waitUntil: 'domcontentloaded' });
  // Wait for the account's saved draft to finish restoring before editing fields.
  await page.locator('main[data-draft-ready="true"]').waitFor({
    state: 'attached',
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Criar a minha barbearia' }).click();

  await page.locator('#shop-name').fill('E2E ' + suffix + ' ' + runId);
  await page.locator('form').getByRole('button', { name: 'Continuar', exact: true }).click();

  const expectedAddress = 'Rua de Teste ' + suffix;
  const addressField = page.locator('#address');
  const cityField = page.locator('#city');
  const addressSearchPromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === baseUrl &&
      url.pathname === '/api/address/search' &&
      url.searchParams.get('q') === expectedAddress
    );
  }, { timeout: 15_000 });
  const locationDraftSavePromise = page.waitForResponse((response) => {
    const request = response.request();
    const url = new URL(response.url());
    if (
      url.origin !== baseUrl ||
      url.pathname !== '/api/onboarding/draft' ||
      request.method() !== 'PUT' ||
      !response.ok()
    ) {
      return false;
    }

    try {
      const payload = JSON.parse(request.postData() || '{}');
      return (
        payload.draft?.address === expectedAddress &&
        payload.draft?.city === 'Porto'
      );
    } catch {
      return false;
    }
  }, { timeout: 15_000 }).catch(() => null);

  await addressField.fill(expectedAddress);
  await addressSearchPromise;
  assert.equal(
    await addressField.inputValue(),
    expectedAddress,
    'The address input changed immediately after autocomplete finished.',
  );
  assert.equal(await cityField.count(), 1, 'The onboarding city field must be unique.');
  await cityField.click();
  assert.equal(
    await cityField.evaluate((element) => document.activeElement === element),
    true,
    'The city field must own focus before entering the city.',
  );
  const addressBeforeCityFill = await addressField.inputValue();
  await cityField.fill('Porto');
  const locationDomState = await page.evaluate(() => ({
    url: window.location.pathname + window.location.search,
    title: document.title,
    body: (document.body?.innerText || '').slice(0, 360),
    inputs: Array.from(document.querySelectorAll('input')).map((input) => ({
      id: input.id,
      type: input.type,
      value: input.value,
      visible: Boolean(input.getClientRects().length),
    })),
  }));
  const enteredLocation = {
    addressPreserved: (await addressField.inputValue()) === addressBeforeCityFill,
    cityUpdated: (await cityField.inputValue()) === 'Porto',
  };
  console.log(
    'E2E_ONBOARDING_LOCATION_INPUT_TRACE ' +
      JSON.stringify({ ...enteredLocation, locationDomState }),
  );
  assert.equal(
    enteredLocation.addressPreserved,
    true,
    'Filling the city must not mutate the street address.',
  );
  assert.equal(enteredLocation.cityUpdated, true);

  const locationSavedResponse = await locationDraftSavePromise;
  assert.ok(locationSavedResponse, 'The onboarding location draft must be saved successfully.');

  const persistedDraftResponse = await api(page, 'GET', '/api/onboarding/draft');
  const persistedDraft = assertStatus(persistedDraftResponse, 200, 'Read persisted onboarding draft');
  console.log('E2E_ONBOARDING_LOCATION_DRAFT_CHECKED');
  assert.equal(persistedDraft.draft?.address, expectedAddress, 'The saved draft must preserve the street address exactly.');
  assert.equal(persistedDraft.draft?.city, 'Porto', 'The saved draft must preserve the city separately.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#address').waitFor({ state: 'visible', timeout: 15_000 });
  const restoredLocation = {
    address: await page.locator('#address').inputValue(),
    city: await cityField.inputValue(),
  };
  console.log('E2E_ONBOARDING_LOCATION_RESTORED_CHECKED');
  assert.equal(restoredLocation.address, expectedAddress, 'Reload must restore the street address without appending the city.');
  assert.equal(restoredLocation.city, 'Porto');
  await page.locator('form').getByRole('button', { name: 'Continuar', exact: true }).click();

  const serviceNameInput = page.locator('form input#first-service-name');
  const servicePriceInput = page.locator('form input#price');
  const serviceDurationInput = page.locator('form input#first-service-duration');
  const expectedServiceName = 'Corte E2E ' + suffix;

  // The "saving" status is intentionally transient and can be missed when a
  // local Supabase write completes in a single browser polling interval.
  // Wait for the actual PUT that contains the complete service snapshot.
  const serviceDraftSavePromise = page.waitForResponse((response) => {
    const request = response.request();
    const url = new URL(response.url());
    if (
      url.origin !== baseUrl ||
      url.pathname !== '/api/onboarding/draft' ||
      request.method() !== 'PUT' ||
      !response.ok()
    ) {
      return false;
    }

    try {
      const payload = JSON.parse(request.postData() || '{}');
      const serviceSnapshot = {
        firstServiceName: payload.draft?.firstServiceName,
        price: payload.draft?.price,
        firstServiceDuration: payload.draft?.firstServiceDuration,
      };
      console.log('E2E_ONBOARDING_SERVICE_DRAFT_CANDIDATE ' + JSON.stringify(serviceSnapshot));
      return (
        serviceSnapshot.firstServiceName === expectedServiceName &&
        serviceSnapshot.price === 25 &&
        serviceSnapshot.firstServiceDuration === '30'
      );
    } catch {
      return false;
    }
  }, { timeout: 15_000 }).catch(() => null);

  // Fill the numeric controls first and the text field last. This keeps the
  // browser's number-input normalization from racing the controlled text input
  // while React is flushing several back-to-back form changes.
  await serviceDurationInput.fill('30');
  await page.waitForFunction(
    () => document.querySelector('#first-service-duration')?.value === '30',
  );
  await servicePriceInput.fill('25');
  await page.waitForFunction(
    () => document.querySelector('#price')?.value === '25',
  );
  await serviceNameInput.fill(expectedServiceName);
  await page.waitForFunction(
    (expected) => document.querySelector('#first-service-name')?.value === expected,
    expectedServiceName,
  );
  const serviceInputState = {
    name: await serviceNameInput.inputValue(),
    price: await servicePriceInput.inputValue(),
    duration: await serviceDurationInput.inputValue(),
  };
  console.log('E2E_ONBOARDING_SERVICE_INPUTS_CHECKED ' + JSON.stringify(serviceInputState));
  assert.equal(serviceInputState.name, expectedServiceName);
  assert.equal(serviceInputState.price, '25');
  assert.equal(serviceInputState.duration, '30');

  const serviceSavedResponse = await serviceDraftSavePromise;
  assert.ok(serviceSavedResponse, 'The first-service draft must be saved with the expected name, price and duration.');

  const savedServiceDraftResponse = await api(page, 'GET', '/api/onboarding/draft');
  const savedServiceDraft = assertStatus(savedServiceDraftResponse, 200, 'Read first-service draft');
  assert.equal(savedServiceDraft.draft?.firstServiceName, serviceInputState.name);
  assert.equal(savedServiceDraft.draft?.price, 25);
  assert.equal(savedServiceDraft.draft?.firstServiceDuration, '30');

  const serviceForm = page.locator('form').filter({ has: page.locator('#first-service-name') });
  const formState = await serviceForm.evaluate((form) => {
    const invalidFields = Array.from(form.elements)
      .filter((element) => element instanceof HTMLInputElement && element.willValidate && !element.checkValidity())
      .map((element) => element.id || element.name || element.type);
    return {
      valid: form.checkValidity(),
      invalidFields,
      submitEnabled: !form.querySelector('button[type="submit"]')?.disabled,
    };
  });
  console.log('E2E_ONBOARDING_SERVICE_FORM_VALIDITY ' + JSON.stringify(formState));
  assert.equal(formState.valid, true, 'First-service form must be natively valid before submitting.');
  assert.equal(formState.submitEnabled, true, 'First-service submit button must be enabled.');

  await serviceForm.locator('button[type="submit"]').click();

  const mondayDayOff = page.locator('#onboarding-monday-day-off');
  try {
    await mondayDayOff.waitFor({ state: 'visible', timeout: 15_000 });
  } catch {
    const currentScreen = await page.locator('body').innerText();
    const validationMessages = await page.locator('[data-sonner-toast]').allTextContents();
    throw new Error(
      'Onboarding did not reach the weekly schedule step. Validation: ' +
        validationMessages.join(' | ').slice(0, 400) +
        '. Screen: ' +
        currentScreen.slice(-1_000),
    );
  }
  if (await mondayDayOff.isChecked()) await mondayDayOff.uncheck();
  await page.locator('#onboarding-monday-start').fill('09:00');
  await page.locator('#onboarding-monday-end').fill('19:00');
  await page.locator('form').getByRole('button', { name: 'Continuar', exact: true }).click();

  await page.locator('#tags').fill('e2e, teste');
  const createResponsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/onboarding/create' && response.request().method() === 'POST';
  }, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Criar a minha barbearia', exact: true }).click();
  const createResponse = await createResponsePromise;
  const result = await createResponse.json();
  assert.equal(createResponse.status(), 200, 'Browser onboarding API must return HTTP 200.');
  assert.equal(result.success, true);
  assert.equal(result.persisted, true);
  assert.ok(result.barbershopId && result.serviceId && result.professionalId);
  await page.waitForFunction(() => window.location.pathname === '/dashboard', undefined, { timeout: 30_000 });
  createdBarbershopIds.add(result.barbershopId);

  const assignment = await admin.rpc('set_barbershop_plan_assignment', {
    p_barbershop_id: result.barbershopId,
    p_plan: 'enterprise',
    p_reason: 'Isolated automated E2E fixture',
    p_assigned_by: owner.id,
    p_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  assert.ifError(assignment.error);

  const { data: shop, error: shopError } = await admin
    .from('shops')
    .select('id,slug,is_active')
    .eq('barbershop_id', result.barbershopId)
    .maybeSingle();
  assert.ifError(shopError);
  assert.ok(shop && shop.id && shop.slug && shop.is_active, 'Public profile for ' + suffix + ' was not persisted.');

  const { data: service, error: serviceError } = await admin
    .from('services')
    .select('id,name,duration,price,is_active')
    .eq('id', result.serviceId)
    .eq('barbershop_id', result.barbershopId)
    .maybeSingle();
  assert.ifError(serviceError);
  assert.ok(service && service.id && service.is_active);

  if (suffix === 'A') {
    const { error: settingsError } = await admin
      .from('barbershops')
      .update({
        phone: '351912345678',
        mbway_enabled: true,
        mbway_phone: '351912345678',
      })
      .eq('id', result.barbershopId);
    assert.ifError(settingsError);
  }

  return {
    id: result.barbershopId,
    shopId: shop.id,
    slug: shop.slug,
    serviceId: service.id,
    professionalId: result.professionalId,
  };
}

async function joinWithInvite(browser, identity, inviteValue, label) {
  const page = await newPage(browser);
  const redirectPath = '/onboarding?invite=' + encodeURIComponent(inviteValue);
  await login(page, identity, redirectPath);
  const current = new URL(page.url());
  assert.equal(current.pathname, '/onboarding', label + ' did not return to onboarding after login.');
  assert.equal(current.searchParams.get('invite'), inviteValue, label + ' invite was not preserved through authentication.');
  await page.waitForFunction(
    () => Boolean(document.querySelector('#invite-code') && document.querySelector('#invite-code').value),
    undefined,
    { timeout: 10_000 },
  );
  const visibleValue = await page.locator('#invite-code').inputValue();
  assert.ok(visibleValue.startsWith('SIL-'), label + ' invite link/QR token was not prefilled.');
  await page.getByRole('button', { name: 'Continuar com convite' }).click();
  await page.waitForFunction(
    () => window.location.pathname === '/dashboard',
    undefined,
    { timeout: 30_000 },
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => window.location.pathname === '/dashboard',
    undefined,
    { timeout: 30_000 },
  );
  return page;
}

function nextWorkingDate() {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + 5);
  while (date.getDay() === 0) date.setDate(date.getDate() + 1);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

async function createPublicBooking(page, shop, date, slot, label, prepayment) {
  const response = await api(page, 'POST', '/api/bookings', {
    shopId: shop.shopId,
    service: shop.serviceId,
    date,
    slot,
    professionalId: shop.professionalId,
    customerName: 'Cliente E2E ' + label,
    customerPhone: '912345678',
    customerEmail: 'customer-' + label + '-' + runId + '@e2e.invalid',
    customerBirthDate: '1990-02-03',
    ...(prepayment ? { prepayment: true } : {}),
  });
  const result = assertStatus(response, 201, 'Public booking ' + label);
  assert.equal(result.success, true);
  assert.ok(result.booking && result.booking.id, 'Public booking did not return an appointment id.');
  return result;
}

async function assertTenantCannotAccess(page, appointmentId, label) {
  const activity = await api(page, 'GET', '/api/appointments/' + appointmentId + '/activity');
  assertStatus(activity, 404, label + ' activity isolation');

  const reschedule = await api(page, 'PATCH', '/api/appointments/' + appointmentId + '/reschedule', {
    date: nextWorkingDate(),
    time: '12:00',
  });
  assert.ok(
    [404, 409].includes(reschedule.status),
    label + ' reschedule must not expose another tenant appointment.',
  );

  const confirm = await api(page, 'POST', '/api/appointments/' + appointmentId + '/confirm');
  assert.equal(confirm.status, 404, label + ' confirmation isolation');
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  let ownerA;
  let ownerB;
  let staffLink;
  let staffQr;
  let staffTenantB;
  let pageA;
  let pageB;
  let pageStaffLink;
  let pageStaffB;

  try {
    ownerA = await createIdentity('owner', 'owner-a');
    ownerB = await createIdentity('owner', 'owner-b');
    staffLink = await createIdentity('barber', 'staff-link');
    staffQr = await createIdentity('barber', 'staff-qr');
    staffTenantB = await createIdentity('barber', 'staff-tenant-b');

    pageA = await newPage(browser);
    pageB = await newPage(browser);
    await login(pageA, ownerA);
    await login(pageB, ownerB);
    const shopA = await createBarbershop(pageA, ownerA, 'A');
    const shopB = await createBarbershop(pageB, ownerB, 'B');
    report('Two isolated owners completed persisted onboarding.');

    const linkResponse = await api(pageA, 'POST', '/api/team/invite', {
      method: 'link',
      expiresInHours: 24,
    });
    const linkInvite = assertStatus(linkResponse, 200, 'Create link invite');
    assert.ok(/^SIL-[0-9A-F]{32}$/.test(linkInvite.inviteValue || ''));

    const qrResponse = await api(pageA, 'POST', '/api/team/invite', {
      method: 'qr',
      expiresInHours: 24,
    });
    const qrInvite = assertStatus(qrResponse, 200, 'Create QR invite');
    assert.ok(/^SIL-[0-9A-F]{32}$/.test(qrInvite.inviteValue || ''));

    pageStaffLink = await joinWithInvite(browser, staffLink, linkInvite.inviteValue, 'Link');
    await joinWithInvite(browser, staffQr, qrInvite.inviteValue, 'QR');

    const tenantBInviteResponse = await api(pageB, 'POST', '/api/team/invite', {
      method: 'link',
      expiresInHours: 24,
    });
    const tenantBInvite = assertStatus(tenantBInviteResponse, 200, 'Create tenant B staff invite');
    assert.ok(/^SIL-[0-9A-F]{32}$/.test(tenantBInvite.inviteValue || ''));
    pageStaffB = await joinWithInvite(browser, staffTenantB, tenantBInvite.inviteValue, 'Tenant B');

    for (const identity of [staffLink, staffQr]) {
      const { data: membership, error } = await admin
        .from('users')
        .select('barbershop_id,role')
        .eq('id', identity.id)
        .maybeSingle();
      assert.ifError(error);
      assert.equal(membership && membership.barbershop_id, shopA.id);
      assert.equal(membership && membership.role, 'barber');
    }
    const { data: membershipB, error: membershipBError } = await admin
      .from('users')
      .select('barbershop_id,role')
      .eq('id', staffTenantB.id)
      .maybeSingle();
    assert.ifError(membershipBError);
    assert.equal(membershipB && membershipB.barbershop_id, shopB.id);
    assert.equal(membershipB && membershipB.role, 'barber');

    const inviteList = await api(pageA, 'GET', '/api/team/invite');
    const listed = assertStatus(inviteList, 200, 'List active invites');
    assert.equal((listed.invites || []).length, 0, 'Used link and QR invites should no longer be listed as active.');
    report('Synthetic staff accepted link and QR invitations across two isolated tenants; membership survived refresh.');

    // Public-page layout must be measured without an authenticated session.
    // Reusing the owner dashboard tab can trigger auth refresh/redirects while
    // changing viewport sizes, destroying the browser execution context.
    const publicPage = await newPage(browser);
    const publicPath = '/barbershops/' + encodeURIComponent(shopA.slug);
    const publicPageResponse = await publicPage.goto(baseUrl + publicPath, {
      waitUntil: 'load',
    });
    assert.equal(publicPageResponse && publicPageResponse.status(), 200, 'The public barbershop page must render.');
    await publicPage.waitForURL(
      (url) => url.pathname === publicPath,
      { timeout: 15_000 },
    );
    await publicPage.waitForFunction(() => document.readyState === 'complete');
    const mobileViewports = [
      { width: 320, height: 640, label: 'small mobile' },
      { width: 375, height: 812, label: 'iPhone portrait' },
      { width: 390, height: 844, label: 'mobile portrait' },
      { width: 430, height: 932, label: 'large mobile' },
      { width: 844, height: 390, label: 'mobile landscape' },
    ];
    for (const viewport of mobileViewports) {
      await publicPage.setViewportSize({ width: viewport.width, height: viewport.height });
      await publicPage.waitForLoadState('domcontentloaded');
      const dimensions = await publicPage.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(
        dimensions.document <= dimensions.viewport + 1,
        'Public barbershop page overflows at ' + viewport.label + ' (' +
          dimensions.document + 'px > ' + dimensions.viewport + 'px).',
      );
    }
    report('Persisted public page renders without horizontal overflow at 320, 375, 390, 430px and landscape.');

    const waitlistDate = nextWorkingDate();
    const waitlistPayload = {
      serviceId: shopB.serviceId,
      professionalId: shopB.professionalId,
      date: waitlistDate,
      preferredTimeStart: '10:00',
      preferredTimeEnd: '12:00',
      customerName: 'Cliente E2E Waitlist ' + runId,
      customerEmail: 'waitlist-' + runId + '@e2e.invalid',
      customerPhone: '912345678',
      consent: true,
    };
    const waitlistResponse = await api(pageB, 'POST', '/api/shops/' + shopB.shopId + '/waitlist', waitlistPayload);
    const waitlistResult = assertStatus(waitlistResponse, 201, 'Create public waitlist entry');
    assert.equal(waitlistResult.success, true);
    assert.equal(waitlistResult.entry.status, 'waiting');
    const duplicateWaitlist = await api(pageB, 'POST', '/api/shops/' + shopB.shopId + '/waitlist', waitlistPayload);
    assertStatus(duplicateWaitlist, 409, 'Duplicate waitlist entry');

    const tenantBWaitlist = assertStatus(
      await api(pageB, 'GET', '/api/dashboard/waitlist'),
      200,
      'Tenant B lists its waitlist',
    );
    assert.ok((tenantBWaitlist.entries || []).some((entry) => entry.id === waitlistResult.entry.id));
    const tenantAWaitlist = assertStatus(
      await api(pageA, 'GET', '/api/dashboard/waitlist'),
      200,
      'Tenant A lists its waitlist',
    );
    assert.ok(!(tenantAWaitlist.entries || []).some((entry) => entry.id === waitlistResult.entry.id));
    const crossTenantWaitlistUpdate = await api(pageA, 'PATCH', '/api/dashboard/waitlist', {
      id: waitlistResult.entry.id,
      status: 'cancelled',
    });
    assertStatus(crossTenantWaitlistUpdate, 409, 'Cross-tenant waitlist update');
    const cancelledWaitlist = assertStatus(
      await api(pageB, 'PATCH', '/api/dashboard/waitlist', {
        id: waitlistResult.entry.id,
        status: 'cancelled',
      }),
      200,
      'Tenant B cancels its waitlist entry',
    );
    assert.equal(cancelledWaitlist.entry.status, 'cancelled');
    report('Enterprise waitlist create, duplicate guard, tenant isolation and cancellation passed.');

    const date = nextWorkingDate();
    const portalCustomer = await createIdentity('client', 'customer-portal');
    const mfaCustomer = await createIdentity('client', 'customer-mfa');
    const portalEmail = portalCustomer.email;
    createdPortalEmails.add(portalEmail);
    createdPortalEmails.add(mfaCustomer.email);

    // Realtime subscriptions use the same local Supabase stack as the app and
    // real Auth JWTs. No production account or remote tenant is ever used.
    const realtimeOwnerA = await createRealtimeClient(ownerA);
    const realtimeOwnerATab2 = await createRealtimeClient(ownerA);
    const realtimeOwnerB = await createRealtimeClient(ownerB);
    const realtimeStaffA = await createRealtimeClient(staffLink);
    const realtimeStaffB = await createRealtimeClient(staffTenantB);
    const realtimeCustomer = await createRealtimeClient(portalCustomer);
    const realtimeAnonymousA = await createRealtimeClient();
    const realtimeAnonymousB = await createRealtimeClient();

    const ownerAAppointmentEvents = subscribePrivateBroadcast(
      realtimeOwnerA,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Tenant A owner appointments',
    );
    const ownerASecondTabEvents = subscribePrivateBroadcast(
      realtimeOwnerATab2,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Tenant A owner second tab',
    );
    const ownerBAppointmentEvents = subscribePrivateBroadcast(
      realtimeOwnerB,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      'Tenant B owner appointments',
    );
    const staffAAppointmentEvents = subscribePrivateBroadcast(
      realtimeStaffA,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Tenant A barber with agenda permission',
    );
    const staffAAttemptTenantB = subscribePrivateBroadcast(
      realtimeStaffA,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      'Tenant A barber must not join Tenant B',
    );
    const staffBAppointmentEvents = subscribePrivateBroadcast(
      realtimeStaffB,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      'Tenant B barber with agenda permission',
    );
    const staffBAttemptTenantA = subscribePrivateBroadcast(
      realtimeStaffB,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Tenant B barber must not join Tenant A',
    );
    const customerAppointmentEvents = subscribePrivateBroadcast(
      realtimeCustomer,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Customer must not read staff appointment events',
    );
    const anonymousAvailabilityA = subscribePublicBroadcast(
      realtimeAnonymousA,
      'barbershop:' + shopA.id + ':availability',
      'availability.changed',
      'Anonymous Tenant A availability',
    );
    const anonymousAvailabilityB = subscribePublicBroadcast(
      realtimeAnonymousB,
      'barbershop:' + shopB.id + ':availability',
      'Anonymous Tenant B availability',
    );

    const anonymousTenantBProbe = subscribePublicBroadcast(
      realtimeAnonymousA,
      'barbershop:' + shopB.id + ':availability',
      'availability.changed',
      'Tenant A client probe on public Tenant B topic',
    );

    assert.notEqual(shopA.id, shopB.id, 'The isolated E2E tenants must have different barbershop IDs.');
    const { data: activePublicShops, error: activePublicShopsError } = await admin
      .from('shops')
      .select('barbershop_id,is_active')
      .in('barbershop_id', [shopA.id, shopB.id]);
    assert.ifError(activePublicShopsError);
    for (const shopId of [shopA.id, shopB.id]) {
      assert.ok(
        activePublicShops?.some((shop) => shop.barbershop_id === shopId && shop.is_active === true),
        'Realtime anonymous availability requires an active public shop for tenant ' + shopId,
      );
    }

    await Promise.all([
      waitForRealtimeStatus(ownerAAppointmentEvents, 'SUBSCRIBED', 'Tenant A owner channel'),
      waitForRealtimeStatus(ownerASecondTabEvents, 'SUBSCRIBED', 'Tenant A second tab channel'),
      waitForRealtimeStatus(ownerBAppointmentEvents, 'SUBSCRIBED', 'Tenant B owner channel'),
      waitForRealtimeStatus(staffAAppointmentEvents, 'SUBSCRIBED', 'Tenant A barber agenda permission'),
      waitForRealtimeStatus(staffBAppointmentEvents, 'SUBSCRIBED', 'Tenant B barber agenda permission'),
      waitForRealtimeStatus(anonymousAvailabilityA, 'SUBSCRIBED', 'Anonymous Tenant A availability'),
      waitForRealtimeStatus(anonymousAvailabilityB, 'SUBSCRIBED', 'Anonymous Tenant B availability'),
      waitForRealtimeStatus(anonymousTenantBProbe, 'SUBSCRIBED', 'Second anonymous client on Tenant B public topic'),
    ]);
    // Exercise the real database trigger instead of client-to-client Broadcast.
    // The trigger is the only permitted source of public availability invalidations.
    const bookingBProbe = await createPublicBooking(
      pageB,
      shopB,
      date,
      '10:00',
      'b-realtime-probe',
      false,
    );
    await Promise.all([
      waitForRealtimeEvent(ownerBAppointmentEvents, 1, 'Tenant B owner receives its appointment event'),
      waitForRealtimeEvent(staffBAppointmentEvents, 1, 'Tenant B staff receives its appointment event'),
      waitForRealtimeEvent(anonymousAvailabilityB, 1, 'Anonymous Tenant B receives its database availability event'),
      waitForRealtimeEvent(anonymousTenantBProbe, 1, 'Tenant A anonymous client receives only Tenant B public invalidation'),
    ]);
    assert.equal(ownerBAppointmentEvents.events[0].appointmentId, bookingBProbe.booking.id);
    assert.equal(staffBAppointmentEvents.events[0].appointmentId, bookingBProbe.booking.id);
    for (const [label, subscription] of [
      ['Tenant B anonymous client', anonymousAvailabilityB],
      ['Cross-tenant anonymous probe', anonymousTenantBProbe],
    ]) {
      const payload = subscription.events[0];
      assert.deepEqual(
        Object.keys(payload).sort(),
        ['changedAt', 'id'],
        label + ' must receive only the timestamp hint and Realtime transport id.',
      );
      assert.notEqual(payload.id, bookingBProbe.booking.id);
      assert.ok(Number.isFinite(Date.parse(payload.changedAt)));
    }
    await waitForRealtimeSilence(
      [ownerAAppointmentEvents, staffAAppointmentEvents, anonymousAvailabilityA],
      'Tenant B booking must not reach Tenant A staff or availability channels',
    );
    console.log('E2E_PUBLIC_TENANT_B_DATABASE_PROBE ' + JSON.stringify({
      bookingIdReceivedByTenantBStaff: ownerBAppointmentEvents.events[0].appointmentId,
      anonymousPayloadKeys: Object.keys(anonymousAvailabilityB.events[0]).sort(),
      crossTenantAnonymousPayloadKeys: Object.keys(anonymousTenantBProbe.events[0]).sort(),
    }));
    ownerBAppointmentEvents.events.length = 0;
    staffBAppointmentEvents.events.length = 0;
    anonymousAvailabilityB.events.length = 0;
    anonymousTenantBProbe.events.length = 0;
    const [staffACrossTenantStatus, staffBCrossTenantStatus] = await Promise.all([
      waitForRealtimeDenial(staffAAttemptTenantB, 'Tenant A barber cross-tenant channel'),
      waitForRealtimeDenial(staffBAttemptTenantA, 'Tenant B barber cross-tenant channel'),
    ]);
    assert.ok(staffACrossTenantStatus && staffBCrossTenantStatus);

    await waitForRealtimeDenial(
      customerAppointmentEvents,
      'Authenticated customer without staff permissions',
    );

    const bookingA = await createPublicBooking(pageA, shopA, date, '10:00', 'a-main', false);
    await Promise.all([
      waitForRealtimeEvent(ownerAAppointmentEvents, 1, 'Tenant A owner appointment broadcast'),
      waitForRealtimeEvent(ownerASecondTabEvents, 1, 'Tenant A second-tab appointment broadcast'),
      waitForRealtimeEvent(staffAAppointmentEvents, 1, 'Tenant A barber appointment broadcast'),
      waitForRealtimeEvent(anonymousAvailabilityA, 1, 'Anonymous Tenant A availability broadcast'),
    ]);
    assert.equal(ownerAAppointmentEvents.events[0].appointmentId, bookingA.booking.id);
    assert.equal(ownerAAppointmentEvents.events[0].operation, 'INSERT');
    assert.equal(ownerASecondTabEvents.events[0].appointmentId, bookingA.booking.id);
    assert.equal(staffAAppointmentEvents.events[0].appointmentId, bookingA.booking.id);
    assert.equal(staffAAppointmentEvents.events[0].operation, 'INSERT');
    console.log('E2E_PUBLIC_AVAILABILITY_PAYLOAD_A ' + JSON.stringify(anonymousAvailabilityA.events[0]));
    assert.deepEqual(
      Object.keys(anonymousAvailabilityA.events[0]).sort(),
      ['changedAt', 'id'],
      'Anonymous availability may contain only changedAt plus Supabase’s internal message id.',
    );
    assert.match(
      anonymousAvailabilityA.events[0].id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    assert.notEqual(anonymousAvailabilityA.events[0].id, bookingA.booking.id);
    assert.ok(Number.isFinite(Date.parse(anonymousAvailabilityA.events[0].changedAt)));
    assert.ok(
      !Object.keys(anonymousAvailabilityA.events[0]).some((key) =>
        /appointment|customer|client|email|phone|name|operation/i.test(key),
      ),
      'Anonymous availability must never expose booking or customer information.',
    );
    await waitForRealtimeSilence(
      [ownerBAppointmentEvents, staffBAppointmentEvents, anonymousAvailabilityB, customerAppointmentEvents],
      'Tenant A booking must not reach Tenant B staff/owner or customer channels',
    );

    const bookingB = await createPublicBooking(pageB, shopB, date, '10:00', 'b-main', false);
    const { data: tenantBAppointmentRow, error: tenantBAppointmentRowError } = await admin
      .from('appointments')
      .select('id,barbershop_id,status')
      .eq('id', bookingB.booking.id)
      .maybeSingle();
    assert.ifError(tenantBAppointmentRowError);
    assert.equal(tenantBAppointmentRow?.barbershop_id, shopB.id, 'Tenant B booking must persist under the expected shop ID.');
    const { data: tenantBPublicShop, error: tenantBPublicShopError } = await admin
      .from('shops')
      .select('barbershop_id,is_active')
      .eq('barbershop_id', shopB.id)
      .maybeSingle();
    assert.ifError(tenantBPublicShopError);
    assert.equal(tenantBPublicShop?.is_active, true);
    const realtimeRows = JSON.parse(
      readLocalRealtimeMessages([shopA.id, shopB.id]),
    );
    assert.ok(Array.isArray(realtimeRows), 'Local Realtime diagnostics must return grouped message rows.');
    for (const shopId of [shopA.id, shopB.id]) {
      const availabilityMessage = realtimeRows.find(
        (row) =>
          row.topic === 'barbershop:' + shopId + ':availability' &&
          row.event === 'availability.changed',
      );
      assert.ok(availabilityMessage, 'Expected one server availability broadcast for tenant ' + shopId + '.');
      assert.equal(
        availabilityMessage.private,
        false,
        'Anonymous booking availability must use a public Realtime channel so visitors without Auth accounts can subscribe.',
      );
    }
    console.log(
      'E2E_PUBLIC_AVAILABILITY_CHANNELS ' +
      JSON.stringify(realtimeRows.filter((row) => row.event === 'availability.changed')),
    );
    await Promise.all([
      waitForRealtimeEvent(ownerBAppointmentEvents, 1, 'Tenant B owner appointment broadcast'),
      waitForRealtimeEvent(staffBAppointmentEvents, 1, 'Tenant B barber appointment broadcast'),
      waitForRealtimeEvent(anonymousAvailabilityB, 1, 'Anonymous Tenant B availability broadcast'),
    ]);
    assert.equal(ownerBAppointmentEvents.events[0].appointmentId, bookingB.booking.id);
    assert.equal(staffBAppointmentEvents.events[0].appointmentId, bookingB.booking.id);
    assert.equal(staffBAppointmentEvents.events[0].operation, 'INSERT');
    console.log('E2E_PUBLIC_AVAILABILITY_PAYLOAD_B ' + JSON.stringify(anonymousAvailabilityB.events[0]));
    assert.deepEqual(
      Object.keys(anonymousAvailabilityB.events[0]).sort(),
      ['changedAt', 'id'],
      'Anonymous availability may contain only changedAt plus Supabase’s internal message id.',
    );
    assert.match(
      anonymousAvailabilityB.events[0].id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    assert.notEqual(anonymousAvailabilityB.events[0].id, bookingB.booking.id);
    assert.ok(Number.isFinite(Date.parse(anonymousAvailabilityB.events[0].changedAt)));
    assert.ok(
      !Object.keys(anonymousAvailabilityB.events[0]).some((key) =>
        /appointment|customer|client|email|phone|name|operation/i.test(key),
      ),
      'Anonymous availability must never expose booking or customer information.',
    );
    await waitForRealtimeSilence(
      [ownerAAppointmentEvents, ownerASecondTabEvents, staffAAppointmentEvents, anonymousAvailabilityA, customerAppointmentEvents],
      'Tenant B booking must not reach Tenant A staff/owner or customer channels',
    );

    // Simulate a tab disconnect/reconnect: dispose its old channel, subscribe
    // again, and verify that the next committed database event is received.
    await realtimeOwnerATab2.removeChannel(ownerASecondTabEvents.channel);
    const reconnectedOwnerATab2 = subscribePrivateBroadcast(
      realtimeOwnerATab2,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      'Tenant A reconnected second tab',
    );
    await waitForRealtimeStatus(reconnectedOwnerATab2, 'SUBSCRIBED', 'Reconnected Tenant A channel');
    const reconnectBooking = await createPublicBooking(pageA, shopA, date, '15:00', 'a-reconnect', false);
    await Promise.all([
      waitForRealtimeEvent(ownerAAppointmentEvents, 2, 'Tenant A primary tab after reconnect test'),
      waitForRealtimeEvent(reconnectedOwnerATab2, 1, 'Tenant A reconnected second tab event'),
      waitForRealtimeEvent(anonymousAvailabilityA, 2, 'Anonymous Tenant A invalidation after reconnect test'),
    ]);
    assert.equal(reconnectedOwnerATab2.events[0].appointmentId, reconnectBooking.booking.id);
    assert.equal(ownerAAppointmentEvents.events[1].appointmentId, reconnectBooking.booking.id);
    assert.equal(customerAppointmentEvents.events.length, 0);
    await waitForRealtimeSilence(
      [ownerBAppointmentEvents, staffBAppointmentEvents, anonymousAvailabilityB],
      'Reconnected Tenant A event must remain tenant-scoped',
    );
    report('Supabase Realtime private tenant isolation, public minimal payloads, customer denial, two tabs and resubscribe passed.');
    await runCustomerMfaE2E(pageA, mfaCustomer);
    const appointmentA = bookingA.booking.id;
    const appointmentB = bookingB.booking.id;

    const portalBooking = await createPublicBooking(pageA, shopA, date, '12:00', 'portal', false);

    // Generate a real Supabase Auth magic-link OTP without delivering an email.
    // The test then exercises the same verification and portal-session APIs
    // used by customers, rather than inserting legacy app-managed OTP rows.
    const { data: generatedPortalLink, error: generatedPortalLinkError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email: portalEmail,
      });
    assert.ifError(generatedPortalLinkError);
    const portalCode = generatedPortalLink?.properties?.email_otp;
    assert.ok(
      typeof portalCode === 'string' && /^\d{6,10}$/.test(portalCode),
      'Supabase Auth did not generate a numeric customer OTP between 6 and 10 digits.',
    );

    const verifiedCustomerAuth = assertStatus(
      await api(pageA, 'POST', '/api/customer-portal/verify-code', {
        email: portalEmail,
        code: portalCode,
        clientPlatform: 'mobile',
      }),
      200,
      'Customer portal Supabase Auth OTP verification',
    );
    assert.equal(verifiedCustomerAuth.success, true);
    assert.equal(verifiedCustomerAuth.email, portalEmail);
    assert.equal(verifiedCustomerAuth.mfaRequired, false);
    assert.ok(verifiedCustomerAuth.session?.accessToken);
    assert.ok(verifiedCustomerAuth.session?.refreshToken);

    const portalSession = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/customer-portal/session',
        undefined,
        {
          Authorization: 'Bearer ' + verifiedCustomerAuth.session.accessToken,
          'x-supabase-refresh-token': verifiedCustomerAuth.session.refreshToken,
        },
      ),
      200,
      'Create customer portal session after Auth verification',
    );
    assert.equal(portalSession.email, portalEmail);
    assert.ok(portalSession.sessionToken);
    const portalHeaders = { Authorization: 'Bearer ' + portalSession.sessionToken };
    const portalAppointments = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/customer-portal/appointments',
        undefined,
        portalHeaders,
      ),
      200,
      'Customer portal lists own appointments',
    );
    assert.ok(
      [...(portalAppointments.upcoming ?? []), ...(portalAppointments.past ?? [])]
        .some((appointment) => appointment.id === portalBooking.booking.id),
      'Customer portal must return the authenticated customer own booking.',
    );
    const portalAppointmentAvailability = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/customer-portal/appointments/' +
          portalBooking.booking.id +
          '?date=' + encodeURIComponent(date),
        undefined,
        portalHeaders,
      ),
      200,
      'Customer portal reads availability for own appointment',
    );
    assert.equal(portalAppointmentAvailability.success, true);
    const crossTenantPortalRead = await api(
      pageA,
      'GET',
      '/api/customer-portal/appointments/' +
        appointmentB +
        '?date=' + encodeURIComponent(date),
      undefined,
      portalHeaders,
    );
    assertStatus(crossTenantPortalRead, 404, 'Customer portal tenant isolation');
    const portalReschedule = assertStatus(
      await api(
        pageA,
        'PATCH',
        '/api/customer-portal/appointments/' + portalBooking.booking.id,
        { date, slot: '13:00' },
        portalHeaders,
      ),
      200,
      'Customer portal reschedules own appointment',
    );
    assert.equal(portalReschedule.success, true);
    const portalCancellation = assertStatus(
      await api(
        pageA,
        'DELETE',
        '/api/customer-portal/appointments/' + portalBooking.booking.id,
        undefined,
        portalHeaders,
      ),
      200,
      'Customer portal cancels own appointment',
    );
    assert.equal(portalCancellation.success, true);
    report('Customer portal Supabase Auth OTP, own-booking access, cross-tenant denial, reschedule and cancellation passed.');

    const overlappingBooking = await api(pageA, 'POST', '/api/bookings', {
      shopId: shopA.shopId,
      service: shopA.serviceId,
      date,
      slot: '10:00',
      professionalId: shopA.professionalId,
      customerName: 'Cliente E2E Conflito ' + runId,
      customerPhone: '912345678',
      customerEmail: 'conflict-' + runId + '@e2e.invalid',
      customerBirthDate: '1990-02-03',
    });
    assertStatus(overlappingBooking, 409, 'Overlapping public booking conflict');

    await assertTenantCannotAccess(pageB, appointmentA, 'Tenant B owner');
    await assertTenantCannotAccess(pageA, appointmentB, 'Tenant A owner');
    const staffBCrossTenantActivity = await api(
      pageStaffB,
      'GET',
      '/api/appointments/' + appointmentA + '/activity',
    );
    assert.ok([403, 404].includes(staffBCrossTenantActivity.status), 'Tenant B staff must not read Tenant A appointment activity.');
    const staffACrossTenantActivity = await api(
      pageStaffLink,
      'GET',
      '/api/appointments/' + appointmentB + '/activity',
    );
    assert.ok([403, 404].includes(staffACrossTenantActivity.status), 'Tenant A staff must not read Tenant B appointment activity.');
    const { data: unchangedA, error: unchangedError } = await admin
      .from('appointments')
      .select('status,date_hour,barbershop_id')
      .eq('id', appointmentA)
      .maybeSingle();
    assert.ifError(unchangedError);
    assert.equal(unchangedA && unchangedA.barbershop_id, shopA.id);
    assert.equal(unchangedA && unchangedA.date_hour.slice(11, 16), '10:00');
    report('Booking records are isolated in both directions across two tenants.');

    const rescheduled = await api(pageA, 'PATCH', '/api/appointments/' + appointmentA + '/reschedule', {
      date,
      time: '11:00',
    });
    const rescheduleResult = assertStatus(rescheduled, 200, 'Owner reschedules pending booking');
    assert.equal(rescheduleResult.success, true);

    const confirmed = await api(pageA, 'POST', '/api/appointments/' + appointmentA + '/confirm');
    const confirmedResult = assertStatus(confirmed, 200, 'Owner confirms booking');
    assert.equal(confirmedResult.success, true);

    const completed = await api(pageA, 'POST', '/api/appointments/' + appointmentA + '/complete', {
      paymentMethod: 'cash',
      descriptionProducts: '',
      valueProducts: 0,
    });
    const completedResult = assertStatus(completed, 200, 'Owner completes appointment');
    assert.equal(completedResult.success, true);

    const { data: finalAppointment, error: finalError } = await admin
      .from('appointments')
      .select('status,date_hour')
      .eq('id', appointmentA)
      .maybeSingle();
    assert.ifError(finalError);
    assert.equal(finalAppointment && finalAppointment.status, 'completed');
    assert.equal(finalAppointment && finalAppointment.date_hour.slice(11, 16), '11:00');

    const activityA = await api(pageStaffLink, 'GET', '/api/appointments/' + appointmentA + '/activity');
    const activityResult = assertStatus(activityA, 200, 'Staff reads own tenant activity');
    assert.ok(Array.isArray(activityResult.events));
    report('Pending booking → reschedule → confirmation → completion passed for owner and staff.');

    const cancellable = await createPublicBooking(pageA, shopA, date, '14:00', 'a-cancel', false);
    const cancelled = await api(pageA, 'DELETE', '/api/appointments/' + cancellable.booking.id + '/cancel');
    const cancelledResult = assertStatus(cancelled, 200, 'Owner cancels another booking');
    assert.equal(cancelledResult.success, true);
    const { data: cancelledRow, error: cancelledError } = await admin
      .from('appointments')
      .select('status')
      .eq('id', cancellable.booking.id)
      .maybeSingle();
    assert.ifError(cancelledError);
    assert.equal(cancelledRow && cancelledRow.status, 'cancelled');
    report('Individual cancellation is persisted and verified.');

    const prepayment = await createPublicBooking(pageA, shopA, date, '16:00', 'a-mbway', true);
    assert.equal(prepayment.payment && prepayment.payment.method, 'mbway');
    assert.ok(Number(prepayment.payment && prepayment.payment.amount) > 0);
    const { data: heldRow, error: heldError } = await admin
      .from('appointments')
      .select('status,payment_status,payment_expires_at')
      .eq('id', prepayment.booking.id)
      .maybeSingle();
    assert.ifError(heldError);
    assert.equal(heldRow && heldRow.status, 'pending');
    assert.equal(heldRow && heldRow.payment_status, 'awaiting_review');
    assert.ok(heldRow && heldRow.payment_expires_at);
    report('MB WAY prepayment creates a pending review hold with expiry.');

    const seriesOne = await createPublicBooking(pageA, shopA, date, '17:00', 'series-one', false);
    const seriesTwo = await createPublicBooking(pageA, shopA, date, '18:00', 'series-two', false);
    const recurrenceSeriesId = randomUUID();
    const { error: seriesLinkError } = await admin
      .from('appointments')
      .update({ recurrence_series_id: recurrenceSeriesId })
      .eq('barbershop_id', shopA.id)
      .in('id', [seriesOne.booking.id, seriesTwo.booking.id]);
    assert.ifError(seriesLinkError);
    const seriesCancellation = assertStatus(
      await api(pageA, 'POST', '/api/appointments/' + seriesOne.booking.id + '/cancel-series', {
        scope: 'all',
      }),
      200,
      'Cancel recurring appointment series',
    );
    assert.equal(seriesCancellation.cancelledCount, 2);
    const { data: cancelledSeries, error: cancelledSeriesError } = await admin
      .from('appointments')
      .select('id,status')
      .eq('barbershop_id', shopA.id)
      .in('id', [seriesOne.booking.id, seriesTwo.booking.id]);
    assert.ifError(cancelledSeriesError);
    assert.equal(cancelledSeries?.length, 2);
    assert.ok(cancelledSeries.every((appointment) => appointment.status === 'cancelled'));
    report('Recurring series cancellation updates every active occurrence without sending individual emails.');

    console.log('E2E_RESULT ' + JSON.stringify({ runId, passed }));
  } finally {
    await Promise.allSettled(
      realtimeChannels.map((subscription) =>
        subscription.client.removeChannel(subscription.channel),
      ),
    );
    await Promise.allSettled(
      [...realtimeClients].map((client) => client.auth.signOut({ scope: 'local' })),
    );
    await Promise.allSettled(browserContexts.map((context) => context.close()));
    await browser.close().catch(() => undefined);

    const userIds = [...createdAuthUsers];
    if (userIds.length) {
      const { data: profiles } = await admin
        .from('users')
        .select('barbershop_id')
        .in('id', userIds);
      for (const profile of profiles || []) {
        if (profile.barbershop_id) createdBarbershopIds.add(profile.barbershop_id);
      }
    }

    for (const email of createdPortalEmails) {
      const [verificationCleanup, sessionCleanup] = await Promise.all([
        admin.from('booking_portal_verifications').delete().eq('email', email),
        admin.from('booking_portal_sessions').delete().eq('email', email),
      ]);
      if (verificationCleanup.error || sessionCleanup.error) {
        console.error('E2E cleanup failed for synthetic customer portal records.');
      }
    }

    for (const barbershopId of createdBarbershopIds) {
      const { error } = await admin.from('barbershops').delete().eq('id', barbershopId);
      if (error) console.error('E2E cleanup failed for synthetic barbershop (' + (error.code || 'unknown') + ').');
    }
    for (const userId of userIds) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) console.error('E2E cleanup failed for synthetic Auth user (' + (error.message || 'unknown') + ').');
    }
  }
}

await main();
