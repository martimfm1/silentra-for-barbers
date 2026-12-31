import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const runId = randomUUID().replaceAll('-', '').slice(0, 12);
const createdAuthUsers = [];
const createdAuthUserLabels = new Map();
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
    await client.realtime.setAuth();
  }
  return client;
}

function subscribeRealtimeBroadcast(
  client,
  topic,
  eventName,
  isPrivate,
  label,
) {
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
    .channel(topic, { config: { private: isPrivate } })
    .on('broadcast', { event: eventName }, (message) =>
      entry.events.push(message.payload),
    )
    .subscribe((status, error) => {
      entry.status = status;
      entry.error = error ?? null;
      if (
        ['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)
      ) {
        resolveReady(status);
      }
    });
  realtimeChannels.push(entry);
  return entry;
}

function realtimeWait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForRealtimeStatus(subscription, expectedStatus, label) {
  const status = await Promise.race([
    subscription.ready,
    realtimeWait(10_000).then(() => 'WAIT_TIMEOUT'),
  ]);
  assert.equal(
    status,
    expectedStatus,
    label +
      ' expected ' +
      expectedStatus +
      ', received ' +
      status +
      (subscription.error
        ? ' (' + String(subscription.error.message ?? subscription.error) + ')'
        : ''),
  );
}

async function waitForRealtimeDenial(subscription, label) {
  const status = await Promise.race([
    subscription.ready,
    realtimeWait(10_000).then(() => null),
  ]);
  assert.equal(
    status,
    'CHANNEL_ERROR',
    label +
      ' must return CHANNEL_ERROR for an authorization denial; received ' +
      status,
  );
}

async function waitForRealtimeEvent(subscription, label) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (subscription.events.length > 0) return subscription.events[0];
    await realtimeWait(50);
  }
  throw new Error(
    label + ' did not receive a Realtime event; status=' + subscription.status,
  );
}

async function assertRealtimeSilence(subscriptions, label) {
  const counts = subscriptions.map((item) => item.events.length);
  await realtimeWait(750);
  for (const [index, subscription] of subscriptions.entries()) {
    assert.equal(
      subscription.events.length,
      counts[index],
      label + ': unexpected event in ' + subscription.label,
    );
  }
}

function assertLoopbackUrl(value, label) {
  const parsed = new URL(value);
  assert.ok(
    ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname),
    label +
      ' must be loopback-only; refusing to run against a remote environment.',
  );
  return parsed;
}

assertLoopbackUrl(baseUrl, 'E2E_BASE_URL');
assertLoopbackUrl(supabaseUrl, 'NEXT_PUBLIC_SUPABASE_URL');
assert.ok(anonKey, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required.');
assert.ok(serviceRoleKey, 'SUPABASE_SERVICE_ROLE_KEY is required.');
assert.ok(
  serviceRoleKey !== anonKey,
  'The service-role key must differ from the public anon key.',
);
assert.ok(
  (process.env.RATE_LIMIT_SECRET || '').length >= 32,
  'RATE_LIMIT_SECRET is required for verified synthetic-tenant cleanup.',
);

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function report(label) {
  passed.push(label);
  console.log('PASS ' + label);
}

async function verifyDocumentCsp(path, label, options = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    headers: options.referer ? { Referer: options.referer } : undefined,
  });
  assert.equal(response.status, 200, label + ' must return HTTP 200.');

  const policy = response.headers.get('content-security-policy') ?? '';
  assert.ok(
    policy.includes("'strict-dynamic'"),
    label + ' must use strict-dynamic.',
  );
  assert.ok(
    /frame-ancestors\s/.test(policy),
    label + ' must declare a frame-ancestors directive.',
  );
  if (options.referer) {
    assert.ok(
      (response.headers.get('vary') ?? '')
        .toLowerCase()
        .split(',')
        .map((value) => value.trim())
        .includes('referer'),
      label + ' must vary on Referer when the embed origin is evaluated.',
    );
  }
  const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce, label + ' must receive a per-request CSP nonce.');

  const html = await response.text();
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
  assert.ok(scripts.length > 0, label + ' must render script elements.');
  const inlineScriptsWithoutNonce = scripts.filter(
    ([, attributes]) =>
      !/\bsrc\s*=/.test(attributes) && !/\bnonce\s*=/.test(attributes),
  );
  assert.equal(
    inlineScriptsWithoutNonce.length,
    0,
    label + ' must not render executable inline scripts without the CSP nonce.',
  );

  const frameOptions = response.headers.get('x-frame-options');
  if (options.noFraming) {
    assert.ok(
      policy.includes("frame-ancestors 'none'"),
      label + ' must deny all framing.',
    );
    assert.equal(
      frameOptions?.toLowerCase(),
      'deny',
      label + ' must send X-Frame-Options DENY.',
    );
  }
  if (options.embeddable) {
    assert.ok(
      !policy.includes("frame-ancestors 'none'"),
      label + ' must remain embeddable.',
    );
    assert.notEqual(
      frameOptions?.toLowerCase(),
      'deny',
      label + ' must not block partner embeds.',
    );
  }
  if (options.allowedOrigin) {
    assert.ok(
      policy.includes(`frame-ancestors 'self' ${options.allowedOrigin}`),
      label +
        ' must allow only the configured partner origin in frame-ancestors.',
    );
    assert.match(response.headers.get('vary') ?? '', /referer/i);
  }

  const supabase = new URL(supabaseUrl);
  if (
    supabase.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '::1'].includes(supabase.hostname)
  ) {
    const connect =
      policy
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith('connect-src ')) ?? '';
    assert.ok(
      connect.includes('http:') && connect.includes('ws:'),
      label + ' must allow the local Supabase HTTP/Realtime origin.',
    );
  }
}

async function api(page, method, path, body, extraHeaders = {}) {
  return page.evaluate(
    async (input) => {
      const response = await fetch(input.path, {
        method: input.method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          ...(input.body === undefined
            ? {}
            : { 'Content-Type': 'application/json' }),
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
    },
    { method, path, body, extraHeaders },
  );
}

async function uploadCRMReferencePhoto(page, path) {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
  return page.evaluate(
    async (input) => {
      const binary = atob(input.pngBase64);
      const bytes = Uint8Array.from(binary, (character) =>
        character.charCodeAt(0),
      );
      const formData = new FormData();
      formData.set(
        'file',
        new File([bytes], 'reference.png', { type: 'image/png' }),
      );
      formData.set('consentConfirmed', 'true');
      formData.set('consentMethod', 'verbal');
      const response = await fetch(input.path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        body: formData,
      });
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text.slice(0, 400) };
      }
      return { status: response.status, data };
    },
    { path, pngBase64 },
  );
}

function assertStatus(response, expected, label) {
  const responseDetails =
    response.data && typeof response.data === 'object'
      ? ' Response: ' + JSON.stringify(response.data).slice(0, 800)
      : '';
  assert.equal(
    response.status,
    expected,
    label +
      ': expected HTTP ' +
      expected +
      ', received ' +
      response.status +
      '.' +
      responseDetails,
  );
  assert.ok(
    response.data && typeof response.data === 'object',
    label + ': expected JSON response.',
  );
  return response.data;
}

async function createIdentity(role, label) {
  const email = label + '-' + runId + '@e2e.invalid';
  const password = 'E2E-' + randomUUID() + '-Aa9!';
  const accountRole = role === 'owner' || role === 'client' ? role : 'barber';
  const accountCreationToken = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(accountCreationToken).digest('hex');
  const { error: intentError } = await admin.from('auth_account_creation_intents').insert({
    token_hash: tokenHash,
    role: accountRole,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  assert.ifError(intentError);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      name_complete: 'E2E ' + label + ' ' + runId,
      _silentra_account_creation_token: accountCreationToken,
    },
  });
  assert.ifError(error);
  assert.ok(
    data.user && data.user.id,
    'Could not create synthetic ' + label + ' Auth user.',
  );
  createdAuthUsers.push(data.user.id);
  createdAuthUserLabels.set(data.user.id, label);

  const { error: profileError } = await admin.from('users').upsert(
    {
      id: data.user.id,
      name_complete: 'E2E ' + label + ' ' + runId,
      email,
      role,
      barbershop_id: null,
    },
    { onConflict: 'id' },
  );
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

  // The isolated workflow uses hCaptcha's official test sitekey/secret. Mock
  // only the browser widget callback so synthetic users can submit the form
  // without a human challenge; the server still verifies the token with the
  // configured hCaptcha test secret through the real siteverify endpoint.
  await page.route(
    /^https:\/\/js\.hcaptcha\.com\/1\/api\.js/,
    async (route) => {
      console.log('E2E_HCAPTCHA_WIDGET_MOCK_HIT');
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
        (() => {
          let nextWidgetId = 1;
          window.hcaptcha = {
            render(container, options) {
              const widgetId = nextWidgetId++;
              queueMicrotask(() => {
                options.callback('e2e-hcaptcha-test-token-1234567890');
              });
              return widgetId;
            },
            reset() {},
            remove() {},
          };
        })();
      `,
      });
    },
  );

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
      console.error(
        'E2E_BROWSER_CONSOLE_ERROR ' + message.text().slice(0, 500),
      );
    }
  });
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (
      url.origin === baseUrl &&
      (url.pathname.startsWith('/api/auth/') || url.pathname === '/login')
    ) {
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
  const rejectOptionalCookies = page.getByRole('button', {
    name: 'Rejeitar opcionais',
    exact: true,
  });
  try {
    await rejectOptionalCookies.waitFor({ state: 'visible', timeout: 2_000 });
    await rejectOptionalCookies.click();
  } catch {
    // No consent dialog is also a valid state for an already-consented context.
  }
}

async function login(page, identity, redirectPath) {
  const query = redirectPath
    ? '?redirect=' + encodeURIComponent(redirectPath)
    : '';
  const requestedLoginUrl = baseUrl + '/login' + query;
  const loginPageResponse = await page.goto(requestedLoginUrl, {
    waitUntil: 'domcontentloaded',
  });
  await dismissCookieConsent(page);
  try {
    await page
      .locator('form[data-testid="login-form"][data-login-ready="true"]')
      .waitFor({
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
    throw new Error(
      'Synthetic login page did not hydrate: ' +
        (error instanceof Error ? error.message : 'unknown'),
    );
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
    invalidFields: Array.from(form.querySelectorAll(':invalid')).map(
      (field) => ({
        id: field.id,
        type: field.type,
        valueLength: String(field.value || '').length,
      }),
    ),
  }));
  assert.ok(
    formState.valid && !formState.disabled,
    'Synthetic login form is not submittable: ' + JSON.stringify(formState),
  );
  const loginRequestPromise = page.waitForRequest(isLoginRequest, {
    timeout: 15_000,
  });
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
  assert.equal(
    loginResult && loginResult.success,
    true,
    'Authentication API did not confirm a successful login.',
  );

  // Next.js App Router transitions are same-document navigations. Poll the
  // pathname instead of waiting for a full document load event.
  await page.waitForFunction(
    () =>
      window.location.pathname === '/onboarding' ||
      window.location.pathname === '/dashboard',
    undefined,
    { timeout: 30_000 },
  );
  await dismissCookieConsent(page);
}

function createWeeklySchedule() {
  const keys = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ];
  return Object.fromEntries(
    keys.map((key) => [
      key,
      key === 'sunday'
        ? { day_off: true, work_intervals: [], break_intervals: [] }
        : {
            day_off: false,
            work_intervals: [{ start: '09:00', end: '19:00' }],
            break_intervals: [{ start: '13:00', end: '14:00' }],
          },
    ]),
  );
}

async function createBarbershop(page, owner, suffix) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl + '/onboarding', { waitUntil: 'domcontentloaded' });
  // Verify the actual split grid at desktop width and the stacked layout on mobile.
  await page.locator('main[data-draft-ready="true"]').waitFor({
    state: 'attached',
    timeout: 15_000,
  });
  const onboardingGrid = page.locator('main[data-draft-ready="true"] > section');
  await page.setViewportSize({ width: 1440, height: 960 });
  const desktopColumnCount = await onboardingGrid.evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length,
  );
  assert.equal(desktopColumnCount, 2, 'Onboarding must show a split view on desktop.');
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileColumnCount = await onboardingGrid.evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length,
  );
  assert.equal(mobileColumnCount, 1, 'Onboarding must stack the form and preview on mobile.');

  await page.getByRole('button', { name: 'Criar a minha barbearia' }).click();
  const livePreview = page.locator('aside[aria-label="Pré-visualização"]');
  await livePreview.getByText('AO VIVO', { exact: true }).waitFor({
    state: 'visible',
    timeout: 10_000,
  });

  // Required fields must block navigation without losing the current step.
  await page.locator('#shop-name').fill('');
  await page.locator('form').getByRole('button', { name: 'Continuar', exact: true }).click();
  assert.equal(
    await page.locator('#shop-name').evaluate((input) => !input.checkValidity()),
    true,
    'An empty barbershop name must be rejected by native form validation.',
  );
  assert.equal(await page.locator('#shop-name').isVisible(), true);
  const expectedShopName = 'E2E ' + suffix + ' ' + runId;
  await page.locator('#shop-name').fill(expectedShopName);
  await livePreview.getByText(expectedShopName, { exact: true }).waitFor({
    state: 'visible',
    timeout: 10_000,
  });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    true,
    'Onboarding must not overflow horizontally on mobile.',
  );


  await page
    .locator('form')
    .getByRole('button', { name: 'Continuar', exact: true })
    .click();

  const expectedAddress = 'Rua de Teste ' + suffix;
  const addressField = page.locator('#address');
  const cityField = page.locator('#city');
  const addressSearchPromise = page.waitForResponse(
    (response) => {
      const url = new URL(response.url());
      return (
        url.origin === baseUrl &&
        url.pathname === '/api/address/search' &&
        url.searchParams.get('q') === expectedAddress
      );
    },
    { timeout: 15_000 },
  );
  const locationDraftSavePromise = page
    .waitForResponse(
      (response) => {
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
      },
      { timeout: 15_000 },
    )
    .catch(() => null);

  await addressField.fill(expectedAddress);
  await addressSearchPromise;
  assert.equal(
    await addressField.inputValue(),
    expectedAddress,
    'The address input changed immediately after autocomplete finished.',
  );
  assert.equal(
    await cityField.count(),
    1,
    'The onboarding city field must be unique.',
  );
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
    addressPreserved:
      (await addressField.inputValue()) === addressBeforeCityFill,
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
  assert.ok(
    locationSavedResponse,
    'The onboarding location draft must be saved successfully.',
  );

  const persistedDraftResponse = await api(
    page,
    'GET',
    '/api/onboarding/draft',
  );
  const persistedDraft = assertStatus(
    persistedDraftResponse,
    200,
    'Read persisted onboarding draft',
  );
  console.log('E2E_ONBOARDING_LOCATION_DRAFT_CHECKED');
  assert.equal(
    persistedDraft.draft?.address,
    expectedAddress,
    'The saved draft must preserve the street address exactly.',
  );
  assert.equal(
    persistedDraft.draft?.city,
    'Porto',
    'The saved draft must preserve the city separately.',
  );

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#address').waitFor({ state: 'visible', timeout: 15_000 });
  const restoredLocation = {
    address: await page.locator('#address').inputValue(),
    city: await cityField.inputValue(),
  };
  console.log('E2E_ONBOARDING_LOCATION_RESTORED_CHECKED');
  assert.equal(
    restoredLocation.address,
    expectedAddress,
    'Reload must restore the street address without appending the city.',
  );
  assert.equal(restoredLocation.city, 'Porto');
  await page
    .locator('form')
    .getByRole('button', { name: 'Continuar', exact: true })
    .click();

  const serviceForm = page
    .locator('form')
    .filter({ has: page.locator('#first-service-name') });
  assert.equal(
    await serviceForm.count(),
    1,
    'Onboarding must render one first-service form.',
  );
  const serviceNameInput = serviceForm.locator('input#first-service-name');
  assert.equal(
    await serviceNameInput.evaluate((input) => input.type),
    'text',
    'The service name must be a text input.',
  );
  const serviceNumericInputs = serviceForm.locator('input[type="number"]');
  assert.equal(
    await serviceNumericInputs.count(),
    2,
    'The first-service form must expose exactly two numeric inputs.',
  );
  const servicePriceInput = serviceNumericInputs.nth(0);
  const serviceDurationInput = serviceNumericInputs.nth(1);
  assert.equal(
    await servicePriceInput.getAttribute('id'),
    'price',
    'The first numeric input must be the service price.',
  );
  assert.equal(
    await serviceDurationInput.getAttribute('id'),
    'first-service-duration',
    'The second numeric input must be service duration.',
  );
  console.log(
    'E2E_ONBOARDING_SERVICE_INPUT_MAP ' +
      JSON.stringify(
        await serviceForm.locator('input').evaluateAll((inputs) =>
          inputs.map((input) => ({
            id: input.id,
            type: input.type,
            value: input.value,
            name: input.name,
          })),
        ),
      ),
  );
  const expectedServiceName = 'Corte E2E ' + suffix;

  // The "saving" status is intentionally transient and can be missed when a
  // local Supabase write completes in a single browser polling interval.
  // Wait for the actual PUT that contains the complete service snapshot.
  const serviceDraftSavePromise = page
    .waitForResponse(
      (response) => {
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
          console.log(
            'E2E_ONBOARDING_SERVICE_DRAFT_CANDIDATE ' +
              JSON.stringify(serviceSnapshot),
          );
          return (
            serviceSnapshot.firstServiceName === expectedServiceName &&
            serviceSnapshot.price === 25 &&
            serviceSnapshot.firstServiceDuration === '30'
          );
        } catch {
          return false;
        }
      },
      { timeout: 15_000 },
    )
    .catch(() => null);

  await serviceNameInput.fill(expectedServiceName);
  await serviceNameInput.blur();
  const serviceNameAfterFill = await serviceNameInput.inputValue();
  assert.equal(
    serviceNameAfterFill,
    expectedServiceName,
    'Service name must remain unchanged after its own input event.',
  );

  await servicePriceInput.fill('25');
  await servicePriceInput.blur();
  const serviceStateAfterPrice = {
    name: await serviceNameInput.inputValue(),
    price: await servicePriceInput.inputValue(),
  };
  console.log(
    'E2E_ONBOARDING_AFTER_PRICE_INPUT ' +
      JSON.stringify(serviceStateAfterPrice),
  );
  assert.equal(
    serviceStateAfterPrice.name,
    expectedServiceName,
    'Editing price must not modify the service name.',
  );
  assert.equal(
    serviceStateAfterPrice.price,
    '25',
    'Price input must retain the new value.',
  );

  await serviceDurationInput.fill('30');
  await serviceDurationInput.blur();
  const serviceInputState = {
    name: await serviceNameInput.inputValue(),
    price: await servicePriceInput.inputValue(),
    duration: await serviceDurationInput.inputValue(),
  };
  console.log(
    'E2E_ONBOARDING_SERVICE_INPUTS_CHECKED ' +
      JSON.stringify(serviceInputState),
  );
  assert.equal(serviceInputState.name, expectedServiceName);
  assert.equal(serviceInputState.price, '25');
  assert.equal(serviceInputState.duration, '30');

  const servicePreviewText = await livePreview.innerText();
  assert.ok(
    servicePreviewText.includes(expectedServiceName),
    'The live preview must reflect the edited service name.',
  );
  assert.ok(
    servicePreviewText.includes('25,00') && servicePreviewText.includes('30 minutos'),
    'The live preview must reflect the edited service price and duration.',
  );
  const readiness = livePreview.getByRole('progressbar', { name: 'Preparação da barbearia' });
  assert.ok(
    Number(await readiness.getAttribute('aria-valuenow')) > 0,
    'The preview must expose an accessible readiness value.',
  );

  const serviceSavedResponse = await serviceDraftSavePromise;
  assert.ok(
    serviceSavedResponse,
    'The first-service draft must be saved with the expected name, price and duration.',
  );

  const savedServiceDraftResponse = await api(
    page,
    'GET',
    '/api/onboarding/draft',
  );
  const savedServiceDraft = assertStatus(
    savedServiceDraftResponse,
    200,
    'Read first-service draft',
  );
  assert.equal(
    savedServiceDraft.draft?.firstServiceName,
    serviceInputState.name,
  );
  assert.equal(savedServiceDraft.draft?.price, 25);
  assert.equal(savedServiceDraft.draft?.firstServiceDuration, '30');

  // Resume from the exact step stored in the server-backed onboarding draft.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('main[data-draft-ready="true"]').waitFor({
    state: 'attached',
    timeout: 15_000,
  });
  await serviceForm.waitFor({ state: 'visible', timeout: 15_000 });
  const restoredServiceDraft = {
    name: await serviceNameInput.inputValue(),
    price: await servicePriceInput.inputValue(),
    duration: await serviceDurationInput.inputValue(),
  };
  assert.deepEqual(
    restoredServiceDraft,
    {
      name: expectedServiceName,
      price: '25',
      duration: '30',
    },
    'Abandoning onboarding must resume at the persisted service step.',
  );
  console.log('E2E_ONBOARDING_SERVICE_DRAFT_RESTORED ' + JSON.stringify(restoredServiceDraft));

  const formState = await serviceForm.evaluate((form) => {
    const invalidFields = Array.from(form.elements)
      .filter(
        (element) =>
          element instanceof HTMLInputElement &&
          element.willValidate &&
          !element.checkValidity(),
      )
      .map((element) => element.id || element.name || element.type);
    return {
      valid: form.checkValidity(),
      invalidFields,
      submitEnabled: !form.querySelector('button[type="submit"]')?.disabled,
    };
  });
  console.log(
    'E2E_ONBOARDING_SERVICE_FORM_VALIDITY ' + JSON.stringify(formState),
  );
  assert.equal(
    formState.valid,
    true,
    'First-service form must be natively valid before submitting.',
  );
  assert.equal(
    formState.submitEnabled,
    true,
    'First-service submit button must be enabled.',
  );

  await serviceForm.locator('button[type="submit"]').click();

  const mondayDayOff = page.locator('#onboarding-monday-day-off');
  try {
    await mondayDayOff.waitFor({ state: 'visible', timeout: 15_000 });
  } catch {
    const currentScreen = await page.locator('body').innerText();
    const validationMessages = await page
      .locator('[data-sonner-toast]')
      .allTextContents();
    throw new Error(
      'Onboarding did not reach the weekly schedule step. Validation: ' +
        validationMessages.join(' | ').slice(0, 400) +
        '. Screen: ' +
        currentScreen.slice(-1_000),
    );
  }
  for (const dayKey of [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ]) {
    const dayOffControl = page.locator('#onboarding-' + dayKey + '-day-off');
    if (!(await dayOffControl.isChecked())) await dayOffControl.check();
  }
  await page
    .locator('form')
    .getByRole('button', { name: 'Continuar', exact: true })
    .click();
  const closedScheduleToast = page
    .locator('[data-sonner-toast]')
    .filter({ hasText: 'Define pelo menos um dia de funcionamento.' });
  await closedScheduleToast.waitFor({ state: 'visible', timeout: 10_000 });
  assert.equal(await mondayDayOff.isChecked(), true);
  console.log('E2E_ONBOARDING_CLOSED_SCHEDULE_REJECTED');

  if (await mondayDayOff.isChecked()) await mondayDayOff.uncheck();
  await page.locator('#onboarding-monday-start').fill('09:00');
  await page.locator('#onboarding-monday-end').fill('19:00');
  await page
    .locator('form')
    .getByRole('button', { name: 'Continuar', exact: true })
    .click();

  await page.locator('#tags').fill('e2e, teste');
  const createResponsePromise = page.waitForResponse(
    (response) => {
      const url = new URL(response.url());
      return (
        url.pathname === '/api/onboarding/create' &&
        response.request().method() === 'POST'
      );
    },
    { timeout: 30_000 },
  );
  await page
    .getByRole('button', { name: 'Criar a minha barbearia', exact: true })
    .click();
  const createResponse = await createResponsePromise;
  const result = await createResponse.json();
  assert.equal(
    createResponse.status(),
    200,
    'Browser onboarding API must return HTTP 200.',
  );
  assert.equal(result.success, true);
  assert.equal(result.persisted, true);
  assert.ok(result.barbershopId && result.serviceId && result.professionalId);
  await page.waitForFunction(
    () => window.location.pathname === '/dashboard',
    undefined,
    { timeout: 30_000 },
  );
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
  assert.ok(
    shop && shop.id && shop.slug && shop.is_active,
    'Public profile for ' + suffix + ' was not persisted.',
  );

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

async function createLocationFixture(shop, slug, name, timezone, isDefault) {
  const weeklySchedule = Object.fromEntries(
    [
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ].map((day) => [
      day,
      {
        day_off: false,
        work_intervals: [{ start: '09:00', end: '19:00' }],
        break_intervals: [],
      },
    ]),
  );
  const { error: createError } = await admin.rpc('create_location_atomic', {
    p_parent_barbershop_id: shop.id,
    p_payload: {
      name,
      slug,
      timezone,
      weekly_schedule: weeklySchedule,
      opening_time: '09:00',
      closing_time: '19:00',
      is_default: isDefault,
      public_visibility: true,
      booking_enabled: true,
    },
  });
  assert.ifError(createError);

  const { data: location, error: locationError } = await admin
    .from('locations')
    .select('id,name,slug,timezone,is_default,active')
    .eq('parent_barbershop_id', shop.id)
    .eq('slug', slug)
    .single();
  assert.ifError(locationError);
  assert.ok(
    location?.id,
    'Atomic location creation must persist a location row.',
  );

  const [serviceAssignment, professionalAssignment] = await Promise.all([
    admin.from('location_services').upsert(
      {
        barbershop_id: shop.id,
        location_id: location.id,
        service_id: shop.serviceId,
        active: true,
      },
      { onConflict: 'barbershop_id,service_id,location_id' },
    ),
    admin.from('professional_locations').upsert(
      {
        barbershop_id: shop.id,
        location_id: location.id,
        professional_id: shop.professionalId,
        active: true,
        is_primary: isDefault,
      },
      { onConflict: 'barbershop_id,professional_id,location_id' },
    ),
  ]);
  assert.ifError(serviceAssignment.error);
  assert.ifError(professionalAssignment.error);
  if (isDefault) {
    const { data: primaryAssignments, error: primaryAssignmentsError } =
      await admin
        .from('professional_locations')
        .select('location_id')
        .eq('barbershop_id', shop.id)
        .eq('professional_id', shop.professionalId)
        .eq('active', true)
        .eq('is_primary', true);
    assert.ifError(primaryAssignmentsError);
    assert.equal(
      primaryAssignments?.length,
      1,
      'Each professional must have exactly one active primary location.',
    );
    assert.equal(
      primaryAssignments?.[0]?.location_id,
      location.id,
      'The default location must be the professional primary location.',
    );
  }
  return location;
}

async function joinWithInvite(browser, identity, inviteValue, label) {
  const page = await newPage(browser);
  const redirectPath = '/onboarding?invite=' + encodeURIComponent(inviteValue);
  await login(page, identity, redirectPath);
  const current = new URL(page.url());
  assert.equal(
    current.pathname,
    '/onboarding',
    label + ' did not return to onboarding after login.',
  );
  assert.equal(
    current.searchParams.get('invite'),
    inviteValue,
    label + ' invite was not preserved through authentication.',
  );
  await page.waitForFunction(
    () =>
      Boolean(
        document.querySelector('#invite-code') &&
        document.querySelector('#invite-code').value,
      ),
    undefined,
    { timeout: 10_000 },
  );
  const visibleValue = await page.locator('#invite-code').inputValue();
  assert.ok(
    visibleValue.startsWith('SIL-'),
    label + ' invite link/QR token was not prefilled.',
  );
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

let publicBookingIpSequence = 1;

async function createPublicBooking(
  page,
  shop,
  date,
  slot,
  label,
  prepayment,
  locationId,
) {
  // Isolate independent synthetic bookings from the shared persistent rate
  // limiter used by the local production-mode E2E server.
  const testIp = `198.51.100.${publicBookingIpSequence++}`;
  const response = await api(
    page,
    'POST',
    '/api/bookings',
    {
      shopId: shop.shopId,
      service: shop.serviceId,
      date,
      slot,
      professionalId: shop.professionalId,
      ...(locationId ? { locationId } : {}),
      customerName: 'Cliente E2E ' + label,
      customerPhone: '912345678',
      customerEmail: 'customer-' + label + '-' + runId + '@e2e.invalid',
      customerTermsAccepted: true,
      customerBirthDate: '1990-02-03',
      ...(prepayment ? { prepayment: true } : {}),
    },
    // The Worker trusts only CF-Connecting-IP; every other host ignores it.
    { 'x-real-ip': testIp, 'cf-connecting-ip': testIp },
  );
  const result = assertStatus(response, 201, 'Public booking ' + label);
  assert.equal(result.success, true);
  assert.ok(
    result.booking && result.booking.id,
    'Public booking did not return an appointment id.',
  );
  return result;
}

async function assertTenantCannotAccess(page, appointmentId, label) {
  const activity = await api(
    page,
    'GET',
    '/api/appointments/' + appointmentId + '/activity',
  );
  assertStatus(activity, 404, label + ' activity isolation');

  const reschedule = await api(
    page,
    'PATCH',
    '/api/appointments/' + appointmentId + '/reschedule',
    {
      date: nextWorkingDate(),
      time: '12:00',
    },
  );
  assert.ok(
    [404, 409].includes(reschedule.status),
    label + ' reschedule must not expose another tenant appointment.',
  );

  const confirm = await api(
    page,
    'POST',
    '/api/appointments/' + appointmentId + '/confirm',
  );
  assert.equal(confirm.status, 404, label + ' confirmation isolation');
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  let ownerA;
  let ownerB;
  let staffLink;
  let staffQr;
  let staffTenantB;
  let staffTransfer;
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
    staffTransfer = await createIdentity('barber', 'staff-transfer');

    pageA = await newPage(browser);
    pageB = await newPage(browser);
    await login(pageA, ownerA);
    await login(pageB, ownerB);
    const shopA = await createBarbershop(pageA, ownerA, 'A');
    const shopB = await createBarbershop(pageB, ownerB, 'B');

    const invalidLocationSchedule = await admin.rpc('create_location_atomic', {
      p_parent_barbershop_id: shopA.id,
      p_payload: {
        name: 'Invalid E2E Weekly Schedule ' + runId,
        slug: 'e2e-' + runId + '-invalid-weekly-schedule',
        timezone: 'Pacific/Kiritimati',
        weekly_schedule: {
          monday: {
            day_off: false,
            work_intervals: [],
            break_intervals: [],
          },
        },
      },
    });
    assert.equal(
      invalidLocationSchedule.error?.code,
      '22023',
      'Location creation must reject incomplete/invalid weekly schedule contracts.',
    );
    const singleLocationShopB = await createLocationFixture(
      shopB,
      'e2e-' + runId + '-single',
      'E2E Single Location ' + runId,
      'Europe/Lisbon',
      true,
    );

    const { data: shopALocations, error: shopALocationsError } = await admin
      .from('locations')
      .select('id,name,timezone,is_default,active,booking_enabled')
      .eq('parent_barbershop_id', shopA.id)
      .eq('active', true)
      .order('name', { ascending: true });
    assert.ifError(shopALocationsError);
    let shopALocation =
      (shopALocations ?? []).find((location) => location.is_default) ??
      ((shopALocations ?? []).length === 1 ? shopALocations[0] : null);
    if ((shopALocations ?? []).length === 0) {
      shopALocation = await createLocationFixture(
        shopA,
        'e2e-' + runId + '-shop-a',
        'E2E Single Location A ' + runId,
        'Europe/Lisbon',
        true,
      );
    }
    assert.ok(
      shopALocation?.id,
      'Tenant A must have one active location for location-aware booking tests.',
    );
    assert.equal(
      (shopALocations ?? []).length <= 1,
      true,
      'The baseline concurrency fixture must remain a single-location tenant.',
    );
    shopA.locationId = shopALocation.id;
    const [shopAServiceAssignment, shopAProfessionalAssignment] =
      await Promise.all([
        admin.from('location_services').upsert(
          {
            barbershop_id: shopA.id,
            location_id: shopA.locationId,
            service_id: shopA.serviceId,
            active: true,
          },
          { onConflict: 'barbershop_id,service_id,location_id' },
        ),
        admin.from('professional_locations').upsert(
          {
            barbershop_id: shopA.id,
            location_id: shopA.locationId,
            professional_id: shopA.professionalId,
            active: true,
            is_primary: true,
          },
          { onConflict: 'barbershop_id,professional_id,location_id' },
        ),
      ]);
    assert.ifError(shopAServiceAssignment.error);
    assert.ifError(shopAProfessionalAssignment.error);

    const initialCapability = await admin.rpc(
      'replace_professional_service_assignments',
      {
        p_barbershop_id: shopA.id,
        p_professional_id: shopA.professionalId,
        p_service_ids: [shopA.serviceId],
      },
    );
    assert.ifError(initialCapability.error);
    const singleLocationBookingData = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/shops/' +
          shopA.shopId +
          '/booking-data?date=' +
          encodeURIComponent(nextWorkingDate()) +
          '&serviceId=' +
          encodeURIComponent(shopA.serviceId),
      ),
      200,
      'Public availability infers the only active default location',
    );
    assert.equal(
      singleLocationBookingData.selectedLocationId,
      shopA.locationId,
    );
    assert.equal(singleLocationBookingData.requiresLocationSelection, false);
    assert.equal(
      singleLocationBookingData.professionals.some(
        (item) => item.id === shopA.professionalId,
      ),
      true,
      'The default single location must retain its assigned professional when inferred.',
    );
    report(
      'Public booking infers a single default location and preserves its assigned professional.',
    );

    // Special-hour request flow: public visibility, opt-in, atomic decisions,
    // one-time confirmation and scheduled expiry are exercised only against the
    // disposable local Supabase used by this workflow.
    const { data: specialHourSetting, error: specialHourSettingReadError } = await admin
      .from('barbershops')
      .select('allow_special_hour_requests')
      .eq('id', shopA.id)
      .single();
    assert.ifError(specialHourSettingReadError);
    assert.equal(
      specialHourSetting.allow_special_hour_requests,
      false,
      'Special-hour requests must be disabled by default.',
    );

    const specialHourDate = nextWorkingDate();
    const specialHourSlot = '20:30';
    const specialHourPayload = {
      shopId: shopA.shopId,
      locationId: shopA.locationId,
      serviceId: shopA.serviceId,
      professionalId: shopA.professionalId,
      date: specialHourDate,
      slot: specialHourSlot,
      customerName: 'Special Hour Customer ' + runId,
      customerPhone: '912345678',
      customerEmail: 'special-hour-' + runId + '@e2e.invalid',
      customerNote: 'Synthetic special-hour request.',
      customerTermsAccepted: true,
    };
    const disabledSpecialHour = await api(
      pageA,
      'POST',
      '/api/special-hour-requests',
      specialHourPayload,
    );
    assertStatus(disabledSpecialHour, 404, 'Special-hour requests are opt-in');

    const enableSpecialHourRequests = await admin
      .from('barbershops')
      .update({ allow_special_hour_requests: true })
      .eq('id', shopA.id);
    assert.ifError(enableSpecialHourRequests.error);

    const hidePublicProfile = await admin
      .from('shops')
      .update({ public_profile_enabled: false })
      .eq('id', shopA.shopId);
    assert.ifError(hidePublicProfile.error);
    const hiddenProfileSpecialHour = await api(
      pageA,
      'POST',
      '/api/special-hour-requests',
      specialHourPayload,
    );
    assertStatus(hiddenProfileSpecialHour, 404, 'Hidden public profile rejects special-hour requests');
    const restorePublicProfile = await admin
      .from('shops')
      .update({ public_profile_enabled: true })
      .eq('id', shopA.shopId);
    assert.ifError(restorePublicProfile.error);

    const hidePublicLocation = await admin
      .from('locations')
      .update({ public_visibility: false })
      .eq('id', shopA.locationId);
    assert.ifError(hidePublicLocation.error);
    const hiddenLocationSpecialHour = await api(
      pageA,
      'POST',
      '/api/special-hour-requests',
      specialHourPayload,
    );
    assertStatus(hiddenLocationSpecialHour, 404, 'Hidden location rejects special-hour requests');
    const restorePublicLocation = await admin
      .from('locations')
      .update({ public_visibility: true })
      .eq('id', shopA.locationId);
    assert.ifError(restorePublicLocation.error);

    const createdSpecialHourResponse = assertStatus(
      await api(pageA, 'POST', '/api/special-hour-requests', specialHourPayload),
      201,
      'Public customer can request an out-of-hours slot after the owner enables the feature',
    );
    assert.equal(createdSpecialHourResponse.success, true);
    assert.ok(createdSpecialHourResponse.request?.id);
    const { data: createdSpecialHour, error: createdSpecialHourError } = await admin
      .from('special_hour_requests')
      .select('id,status,created_at,expires_at,requested_at')
      .eq('id', createdSpecialHourResponse.request.id)
      .single();
    assert.ifError(createdSpecialHourError);
    assert.equal(createdSpecialHour.status, 'pending');
    assert.equal(
      Date.parse(createdSpecialHour.expires_at) - Date.parse(createdSpecialHour.created_at),
      2 * 60 * 60 * 1000,
      'Special-hour requests must expire exactly two hours after creation.',
    );

    const acceptSpecialHour = await admin.rpc('decide_special_hour_request_atomic', {
      p_request_id: createdSpecialHour.id,
      p_barbershop_id: shopA.id,
      p_responded_by: ownerA.id,
      p_decision: 'accepted',
    });
    assert.ifError(acceptSpecialHour.error);
    assert.equal(acceptSpecialHour.data?.status, 'accepted');

    const conflictSpecialHourInsert = await admin
      .from('special_hour_requests')
      .insert({
        shop_id: shopA.shopId,
        barbershop_id: shopA.id,
        location_id: shopA.locationId,
        service_id: shopA.serviceId,
        professional_id: shopA.professionalId,
        requested_at: createdSpecialHour.requested_at,
        customer_name: 'Conflicting Special Hour ' + runId,
        customer_phone: '912345679',
        customer_email: 'special-hour-conflict-' + runId + '@e2e.invalid',
      })
      .select('id')
      .single();
    assert.ifError(conflictSpecialHourInsert.error);
    const conflictingDecision = await admin.rpc('decide_special_hour_request_atomic', {
      p_request_id: conflictSpecialHourInsert.data.id,
      p_barbershop_id: shopA.id,
      p_responded_by: ownerA.id,
      p_decision: 'accepted',
    });
    assert.equal(
      conflictingDecision.error?.code,
      '23P01',
      'A second accepted request cannot reserve an already accepted professional slot.',
    );

    const declineSpecialHourInsert = await admin
      .from('special_hour_requests')
      .insert({
        shop_id: shopA.shopId,
        barbershop_id: shopA.id,
        location_id: shopA.locationId,
        service_id: shopA.serviceId,
        professional_id: shopA.professionalId,
        requested_at: new Date(Date.parse(createdSpecialHour.requested_at) + 2 * 24 * 60 * 60 * 1000).toISOString(),
        customer_name: 'Declined Special Hour ' + runId,
        customer_phone: '912345670',
        customer_email: 'special-hour-declined-' + runId + '@e2e.invalid',
      })
      .select('id')
      .single();
    assert.ifError(declineSpecialHourInsert.error);
    const declineSpecialHour = await admin.rpc('decide_special_hour_request_atomic', {
      p_request_id: declineSpecialHourInsert.data.id,
      p_barbershop_id: shopA.id,
      p_responded_by: ownerA.id,
      p_decision: 'declined',
    });
    assert.ifError(declineSpecialHour.error);
    assert.equal(declineSpecialHour.data?.status, 'declined');

    const confirmationTokenHash = createHash('sha256')
      .update('special-hour-confirmation-' + runId)
      .digest('hex');
    const saveConfirmationToken = await admin
      .from('special_hour_requests')
      .update({
        confirmation_token_hash: confirmationTokenHash,
        confirmation_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
      .eq('id', createdSpecialHour.id)
      .eq('status', 'accepted');
    assert.ifError(saveConfirmationToken.error);
    const confirmedSpecialHour = await admin.rpc('confirm_special_hour_request_atomic', {
      p_token_hash: confirmationTokenHash,
    });
    assert.ifError(confirmedSpecialHour.error);
    assert.ok(confirmedSpecialHour.data?.id);
    const duplicateSpecialHourConfirmation = await admin.rpc('confirm_special_hour_request_atomic', {
      p_token_hash: confirmationTokenHash,
    });
    assert.ok(
      duplicateSpecialHourConfirmation.error,
      'A consumed special-hour confirmation token must not be reusable.',
    );
    const { data: confirmedSpecialHourRow, error: confirmedSpecialHourReadError } = await admin
      .from('special_hour_requests')
      .select('status,appointment_id')
      .eq('id', createdSpecialHour.id)
      .single();
    assert.ifError(confirmedSpecialHourReadError);
    assert.equal(confirmedSpecialHourRow.status, 'confirmed');
    assert.equal(confirmedSpecialHourRow.appointment_id, confirmedSpecialHour.data.id);

    const expiredPendingCreatedAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const expiredPending = await admin
      .from('special_hour_requests')
      .insert({
        shop_id: shopA.shopId,
        barbershop_id: shopA.id,
        location_id: shopA.locationId,
        service_id: shopA.serviceId,
        professional_id: shopA.professionalId,
        requested_at: createdSpecialHour.requested_at,
        customer_name: 'Expired Special Hour ' + runId,
        customer_phone: '912345671',
        customer_email: 'special-hour-expired-' + runId + '@e2e.invalid',
        created_at: expiredPendingCreatedAt,
        expires_at: new Date(Date.parse(expiredPendingCreatedAt) + 2 * 60 * 60 * 1000).toISOString(),
      })
      .select('id')
      .single();
    assert.ifError(expiredPending.error);

    const expiredAcceptedTokenHash = createHash('sha256')
      .update('special-hour-expired-confirmation-' + runId)
      .digest('hex');
    const expiredAcceptedCreatedAt = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
    const expiredAccepted = await admin
      .from('special_hour_requests')
      .insert({
        shop_id: shopA.shopId,
        barbershop_id: shopA.id,
        location_id: shopA.locationId,
        service_id: shopA.serviceId,
        professional_id: shopA.professionalId,
        requested_at: createdSpecialHour.requested_at,
        customer_name: 'Unconfirmed Special Hour ' + runId,
        customer_phone: '912345672',
        customer_email: 'special-hour-unconfirmed-' + runId + '@e2e.invalid',
        status: 'accepted',
        created_at: expiredAcceptedCreatedAt,
        expires_at: new Date(Date.parse(expiredAcceptedCreatedAt) + 2 * 60 * 60 * 1000).toISOString(),
        responded_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
        confirmation_token_hash: expiredAcceptedTokenHash,
        confirmation_expires_at: new Date(Date.now() - 60 * 1000).toISOString(),
      })
      .select('id')
      .single();
    assert.ifError(expiredAccepted.error);

    assert.ok(
      (process.env.CRON_SECRET || '').length >= 16,
      'A synthetic CRON_SECRET is required for isolated expiry testing.',
    );
    const expiryResponse = await fetch(new URL('/api/cron/expire-special-hour-requests', baseUrl), {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET },
      cache: 'no-store',
    });
    assert.equal(expiryResponse.status, 200, 'The authenticated expiry worker must return HTTP 200.');
    const expiryResult = await expiryResponse.json();
    assert.equal(expiryResult.success, true);
    assert.ok(expiryResult.expired >= 1, 'The worker must expire pending requests past the two-hour deadline.');
    assert.ok(expiryResult.expiredConfirmations >= 1, 'The worker must release accepted requests past the confirmation deadline.');

    report(
      'Special-hour requests enforce opt-in and public visibility, accept/decline atomically, prevent duplicate slot reservations, confirm once, and expire pending/unconfirmed requests.',
    );

    // Smart waitlist database-backed isolation + worker race fixture.
    // The test uses only the disposable local Supabase created by isolated-e2e.yml.
    const waitlistLocationB = await createLocationFixture(
      shopA,
      'e2e-' + runId + '-waitlist-b',
      'E2E Waitlist Location B ' + runId,
      'America/New_York',
      false,
    );
    const waitlistEnabled = await admin
      .from('locations')
      .update({ waitlist_enabled: true })
      .in('id', [shopA.locationId, waitlistLocationB.id]);
    assert.ifError(waitlistEnabled.error);

    const crossTenantAssignment = await admin.from('location_services').insert({
      barbershop_id: shopA.id,
      location_id: singleLocationShopB.id,
      service_id: shopA.serviceId,
      active: true,
    });
    assert.equal(
      crossTenantAssignment.error?.code,
      '23503',
      'Composite tenant/location foreign keys must reject a service assignment into another tenant.',
    );
    report(
      'Database composite constraints reject cross-tenant location assignments.',
    );

    const waitlistDate = nextWorkingDate();
    const waitlistSlot = '18:00';
    const waitlistEmails = {
      wrongLocation: 'waitlist-a-' + runId + '@e2e.invalid',
      matchingLocation: 'waitlist-b-' + runId + '@e2e.invalid',
    };
    const waitlistRows = await admin
      .from('booking_waitlist')
      .insert([
        {
          barbershop_id: shopA.id,
          shop_id: shopA.shopId,
          service_id: shopA.serviceId,
          professional_id: shopA.professionalId,
          location_id: shopA.locationId,
          customer_name: 'Waitlist Wrong Location ' + runId,
          customer_email: waitlistEmails.wrongLocation,
          customer_phone: '912345678',
          preferred_date: waitlistDate,
          consented_at: new Date().toISOString(),
          status: 'waiting',
        },
        {
          barbershop_id: shopA.id,
          shop_id: shopA.shopId,
          service_id: shopA.serviceId,
          professional_id: shopA.professionalId,
          location_id: waitlistLocationB.id,
          customer_name: 'Waitlist Matching Location ' + runId,
          customer_email: waitlistEmails.matchingLocation,
          customer_phone: '912345678',
          preferred_date: waitlistDate,
          consented_at: new Date().toISOString(),
          status: 'waiting',
        },
      ])
      .select('id,location_id,customer_email');
    assert.ifError(waitlistRows.error);
    assert.equal(
      waitlistRows.data?.length,
      2,
      'Both location-scoped waitlist fixtures must persist.',
    );
    const wrongLocationWaitlist = waitlistRows.data.find(
      (entry) => entry.location_id === shopA.locationId,
    );
    const matchingLocationWaitlist = waitlistRows.data.find(
      (entry) => entry.location_id === waitlistLocationB.id,
    );
    assert.ok(wrongLocationWaitlist?.id && matchingLocationWaitlist?.id);

    const cancelledSlotBooking = await createPublicBooking(
      pageA,
      shopA,
      waitlistDate,
      waitlistSlot,
      'waitlist-vacancy',
      false,
      waitlistLocationB.id,
    );
    const cancelResult = await admin
      .from('appointments')
      .update({ status: 'cancelled' })
      .eq('id', cancelledSlotBooking.booking.id)
      .eq('barbershop_id', shopA.id)
      .select('id')
      .single();
    assert.ifError(cancelResult.error);
    const { data: waitlistVacancy, error: waitlistVacancyError } = await admin
      .from('booking_waitlist_vacancies')
      .select('id,status,location_id,slot_starts_at')
      .eq('appointment_id', cancelledSlotBooking.booking.id)
      .single();
    assert.ifError(waitlistVacancyError);
    assert.equal(waitlistVacancy.status, 'pending');
    assert.equal(waitlistVacancy.location_id, waitlistLocationB.id);
    assert.ok(waitlistVacancy.slot_starts_at);

    // Two independent RPC calls race against PostgreSQL FOR UPDATE SKIP LOCKED.
    const [workerOne, workerTwo] = await Promise.all([
      admin.rpc('claim_booking_waitlist_vacancies', { p_batch_size: 1 }),
      admin.rpc('claim_booking_waitlist_vacancies', { p_batch_size: 1 }),
    ]);
    assert.ifError(workerOne.error);
    assert.ifError(workerTwo.error);
    const claimedWaitlistOffers = [
      ...(workerOne.data ?? []),
      ...(workerTwo.data ?? []),
    ];
    assert.equal(
      claimedWaitlistOffers.length,
      1,
      'Two concurrent workers must claim exactly one offer for the same vacancy.',
    );
    assert.equal(claimedWaitlistOffers[0].vacancy_id, waitlistVacancy.id);
    assert.equal(claimedWaitlistOffers[0].location_id, waitlistLocationB.id);
    assert.equal(
      claimedWaitlistOffers[0].waitlist_id,
      matchingLocationWaitlist.id,
      'A vacancy at location B must never be offered to the waiting customer at location A.',
    );
    const [wrongLocationState, matchingLocationState, vacancyState] =
      await Promise.all([
        admin
          .from('booking_waitlist')
          .select('status')
          .eq('id', wrongLocationWaitlist.id)
          .single(),
        admin
          .from('booking_waitlist')
          .select('status')
          .eq('id', matchingLocationWaitlist.id)
          .single(),
        admin
          .from('booking_waitlist_vacancies')
          .select('status,waitlist_id')
          .eq('id', waitlistVacancy.id)
          .single(),
      ]);
    assert.ifError(wrongLocationState.error);
    assert.ifError(matchingLocationState.error);
    assert.ifError(vacancyState.error);
    assert.equal(wrongLocationState.data.status, 'waiting');
    assert.equal(matchingLocationState.data.status, 'offered');
    assert.equal(vacancyState.data.status, 'dispatching');
    assert.equal(vacancyState.data.waitlist_id, matchingLocationWaitlist.id);
    // Exercise the durable push outbox state machine independently from
    // email delivery. No external push provider or production credentials are used.
    const emailAccepted = await admin.rpc(
      'complete_booking_waitlist_offer_delivery',
      {
        p_vacancy_id: waitlistVacancy.id,
        p_waitlist_id: matchingLocationWaitlist.id,
      },
    );
    assert.ifError(emailAccepted.error);
    assert.equal(
      emailAccepted.data,
      true,
      'The email acceptance transition must activate the offer.',
    );

    const pushQueueInsert = await admin
      .from('booking_waitlist_push_deliveries')
      .upsert(
        {
          vacancy_id: waitlistVacancy.id,
          waitlist_id: matchingLocationWaitlist.id,
          status: 'pending',
          attempts: 0,
          available_at: new Date().toISOString(),
          email_accepted_at: new Date().toISOString(),
        },
        { onConflict: 'vacancy_id' },
      )
      .select('id')
      .single();
    assert.ifError(pushQueueInsert.error);
    const [pushWorkerOne, pushWorkerTwo] = await Promise.all([
      admin.rpc('claim_booking_waitlist_push_deliveries', { p_batch_size: 1 }),
      admin.rpc('claim_booking_waitlist_push_deliveries', { p_batch_size: 1 }),
    ]);
    assert.ifError(pushWorkerOne.error);
    assert.ifError(pushWorkerTwo.error);
    const pushClaims = [
      ...(pushWorkerOne.data ?? []),
      ...(pushWorkerTwo.data ?? []),
    ];
    assert.equal(
      pushClaims.length,
      1,
      'Concurrent push workers must claim one delivery exactly once.',
    );
    assert.equal(pushClaims[0].delivery_id, pushQueueInsert.data.id);
    assert.equal(pushClaims[0].waitlist_id, matchingLocationWaitlist.id);

    const simulateNewOfferOwner = await admin
      .from('booking_waitlist_push_deliveries')
      .update({ waitlist_id: wrongLocationWaitlist.id })
      .eq('id', pushQueueInsert.data.id);
    assert.ifError(simulateNewOfferOwner.error);
    const stalePushCompletion = await admin.rpc(
      'complete_booking_waitlist_push_delivery',
      {
        p_delivery_id: pushQueueInsert.data.id,
        p_waitlist_id: matchingLocationWaitlist.id,
      },
    );
    assert.ifError(stalePushCompletion.error);
    assert.equal(
      stalePushCompletion.data,
      false,
      'A stale worker must not complete a delivery that has been reassigned to a newer waitlist offer.',
    );
    const restoreOfferOwner = await admin
      .from('booking_waitlist_push_deliveries')
      .update({ waitlist_id: matchingLocationWaitlist.id })
      .eq('id', pushQueueInsert.data.id);
    assert.ifError(restoreOfferOwner.error);

    const pushFailure = await admin.rpc('fail_booking_waitlist_push_delivery', {
      p_delivery_id: pushQueueInsert.data.id,
      p_waitlist_id: matchingLocationWaitlist.id,
      p_error: 'E2E_PROVIDER_TIMEOUT',
    });
    assert.ifError(pushFailure.error);
    assert.equal(pushFailure.data, true);
    const { data: retryState, error: retryStateError } = await admin
      .from('booking_waitlist_push_deliveries')
      .select('status,attempts,available_at')
      .eq('id', pushQueueInsert.data.id)
      .single();
    assert.ifError(retryStateError);
    assert.equal(retryState.status, 'pending');
    assert.equal(retryState.attempts, 1);
    const makeRetryDue = await admin
      .from('booking_waitlist_push_deliveries')
      .update({ available_at: new Date(Date.now() - 1_000).toISOString() })
      .eq('id', pushQueueInsert.data.id);
    assert.ifError(makeRetryDue.error);

    const pushRetry = await admin.rpc(
      'claim_booking_waitlist_push_deliveries',
      {
        p_batch_size: 1,
      },
    );
    assert.ifError(pushRetry.error);
    assert.equal(
      pushRetry.data?.length,
      1,
      'A failed push must be reclaimable after its backoff.',
    );
    assert.equal(pushRetry.data[0].attempts, 2);
    const pushCompleted = await admin.rpc(
      'complete_booking_waitlist_push_delivery',
      {
        p_delivery_id: pushQueueInsert.data.id,
        p_waitlist_id: matchingLocationWaitlist.id,
      },
    );
    assert.ifError(pushCompleted.error);
    assert.equal(pushCompleted.data, true);
    const pushAfterCompletion = await admin.rpc(
      'claim_booking_waitlist_push_deliveries',
      {
        p_batch_size: 1,
      },
    );
    assert.ifError(pushAfterCompletion.error);
    assert.equal(
      pushAfterCompletion.data?.length,
      0,
      'A completed push must not be delivered again.',
    );

    // Expired priority offers are retired before any worker can reclaim them.
    const expireOffer = await Promise.all([
      admin
        .from('booking_waitlist')
        .update({
          offer_expires_at: new Date(Date.now() - 1_000).toISOString(),
        })
        .eq('id', matchingLocationWaitlist.id),
      admin
        .from('booking_waitlist_vacancies')
        .update({
          offer_expires_at: new Date(Date.now() - 1_000).toISOString(),
        })
        .eq('id', waitlistVacancy.id),
    ]);
    assert.ifError(expireOffer[0].error);
    assert.ifError(expireOffer[1].error);
    const recoveredOffers = await admin.rpc(
      'recover_stale_booking_waitlist_offers',
    );
    assert.ifError(recoveredOffers.error);
    const [expiredEntry, expiredVacancy] = await Promise.all([
      admin
        .from('booking_waitlist')
        .select('status')
        .eq('id', matchingLocationWaitlist.id)
        .single(),
      admin
        .from('booking_waitlist_vacancies')
        .select('status')
        .eq('id', waitlistVacancy.id)
        .single(),
    ]);
    assert.ifError(expiredEntry.error);
    assert.ifError(expiredVacancy.error);
    assert.equal(expiredEntry.data.status, 'expired');
    assert.equal(expiredVacancy.data.status, 'pending');
    report(
      'Waitlist push outbox is idempotent under worker races, retries provider timeouts, and stops after success; expired offers are recovered safely.',
    );

    // The offer is a priority invitation, not a reservation hold. Two public
    // booking requests still race through the atomic booking path; only one wins.
    const bookingRacePayload = (label) => ({
      shopId: shopA.shopId,
      service: shopA.serviceId,
      date: waitlistDate,
      slot: waitlistSlot,
      professionalId: shopA.professionalId,
      locationId: waitlistLocationB.id,
      customerName: 'Concurrent Waitlist Booking ' + label + ' ' + runId,
      customerPhone: '912345678',
      customerEmail: 'waitlist-race-' + label + '-' + runId + '@e2e.invalid',
      customerTermsAccepted: true,
      customerBirthDate: '1990-02-03',
    });
    const bookingRace = await Promise.all([
      api(pageA, 'POST', '/api/bookings', bookingRacePayload('one')),
      api(pageB, 'POST', '/api/bookings', bookingRacePayload('two')),
    ]);
    const bookingRaceWinners = bookingRace.filter(
      (result) => result.status === 201,
    );
    assert.equal(
      bookingRaceWinners.length,
      1,
      'Exactly one concurrent public booking request may reserve the offered slot.',
    );
    assert.ok(
      bookingRace.every(
        (result) => result.status === 201 || [400, 409].includes(result.status),
      ),
      'The losing booking request must receive a normal unavailable-slot response.',
    );
    const { data: raceAppointments, error: raceAppointmentsError } = await admin
      .from('appointments')
      .select('id')
      .eq('barbershop_id', shopA.id)
      .eq('location_id', waitlistLocationB.id)
      .eq('professional_id', shopA.professionalId)
      .eq('date_hour', waitlistVacancy.slot_starts_at)
      .in('status', ['pending', 'scheduled']);
    assert.ifError(raceAppointmentsError);
    assert.equal(
      raceAppointments?.length,
      1,
      'The database must persist exactly one appointment for the contested slot.',
    );
    report(
      'Concurrent public booking requests persist exactly one appointment for the same location, professional and instant.',
    );

    const createCancelledWaitlistFixture = async (slot, label) => {
      const booking = await createPublicBooking(
        pageA,
        shopA,
        waitlistDate,
        slot,
        'waitlist-' + label,
        false,
        waitlistLocationB.id,
      );
      const email = 'waitlist-' + label + '-' + runId + '@e2e.invalid';
      const { data: entry, error: entryError } = await admin
        .from('booking_waitlist')
        .insert({
          barbershop_id: shopA.id,
          shop_id: shopA.shopId,
          service_id: shopA.serviceId,
          professional_id: shopA.professionalId,
          location_id: waitlistLocationB.id,
          customer_name: 'Waitlist ' + label + ' ' + runId,
          customer_email: email,
          customer_phone: '912345678',
          preferred_date: waitlistDate,
          consented_at: new Date().toISOString(),
          status: 'waiting',
        })
        .select('id')
        .single();
      assert.ifError(entryError);
      const { error: cancelError } = await admin
        .from('appointments')
        .update({ status: 'cancelled' })
        .eq('id', booking.booking.id)
        .eq('barbershop_id', shopA.id);
      assert.ifError(cancelError);
      const { data: vacancy, error: vacancyError } = await admin
        .from('booking_waitlist_vacancies')
        .select('id,status')
        .eq('appointment_id', booking.booking.id)
        .single();
      assert.ifError(vacancyError);
      assert.equal(vacancy.status, 'pending');
      return { entryId: entry.id, vacancyId: vacancy.id };
    };

    const blockedFixture = await createCancelledWaitlistFixture(
      '16:00',
      'schedule-block',
    );
    const scheduleBlock = await admin
      .from('schedule_blocks')
      .insert({
        barbershop_id: shopA.id,
        professional_id: shopA.professionalId,
        location_id: waitlistLocationB.id,
        date: waitlistDate,
        start_time: '16:00',
        end_time: '17:00',
        reason: 'E2E waitlist availability block',
      })
      .select('id')
      .single();
    assert.ifError(scheduleBlock.error);
    const blockedClaim = await admin.rpc('claim_booking_waitlist_vacancies', {
      p_batch_size: 5,
    });
    assert.ifError(blockedClaim.error);
    assert.equal(
      (blockedClaim.data ?? []).some(
        (event) => event.vacancy_id === blockedFixture.vacancyId,
      ),
      false,
      'A schedule-blocked vacancy must never be offered.',
    );
    const blockedState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', blockedFixture.vacancyId)
      .single();
    assert.ifError(blockedState.error);
    assert.equal(blockedState.data.status, 'completed');

    // Keep the synthetic schedule block scoped to this assertion; leaking it
    // into later booking journeys can make unrelated public-booking E2E fail.
    const removeScheduleBlock = await admin
      .from('schedule_blocks')
      .delete()
      .eq('id', scheduleBlock.data.id)
      .eq('barbershop_id', shopA.id);
    assert.ifError(removeScheduleBlock.error);

    const breakFixture = await createCancelledWaitlistFixture(
      '17:00',
      'break-interval',
    );
    const { data: locationBeforeBreak, error: locationBeforeBreakError } =
      await admin
        .from('locations')
        .select('weekly_schedule')
        .eq('id', waitlistLocationB.id)
        .single();
    assert.ifError(locationBeforeBreakError);
    const weekdayKeys = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const breakDayKey =
      weekdayKeys[new Date(waitlistDate + 'T12:00:00.000Z').getUTCDay()];
    const scheduleWithBreak = {
      ...locationBeforeBreak.weekly_schedule,
      [breakDayKey]: {
        ...locationBeforeBreak.weekly_schedule[breakDayKey],
        break_intervals: [{ start: '17:00', end: '17:30' }],
      },
    };
    const addBreak = await admin
      .from('locations')
      .update({ weekly_schedule: scheduleWithBreak })
      .eq('id', waitlistLocationB.id);
    assert.ifError(addBreak.error);
    const breakClaim = await admin.rpc('claim_booking_waitlist_vacancies', {
      p_batch_size: 5,
    });
    assert.ifError(breakClaim.error);
    assert.equal(
      (breakClaim.data ?? []).some(
        (event) => event.vacancy_id === breakFixture.vacancyId,
      ),
      false,
      'A vacancy overlapping a location break must not be offered.',
    );
    const breakState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', breakFixture.vacancyId)
      .single();
    assert.ifError(breakState.error);
    assert.equal(breakState.data.status, 'completed');
    const restoreBreaks = await admin
      .from('locations')
      .update({ weekly_schedule: locationBeforeBreak.weekly_schedule })
      .eq('id', waitlistLocationB.id);
    assert.ifError(restoreBreaks.error);

    const inactiveLocationFixture = await createCancelledWaitlistFixture(
      '13:00',
      'inactive-location',
    );
    const deactivateLocation = await admin
      .from('locations')
      .update({ active: false })
      .eq('id', waitlistLocationB.id);
    assert.ifError(deactivateLocation.error);
    const inactiveLocationClaim = await admin.rpc(
      'claim_booking_waitlist_vacancies',
      {
        p_batch_size: 5,
      },
    );
    assert.ifError(inactiveLocationClaim.error);
    assert.equal(
      (inactiveLocationClaim.data ?? []).some(
        (event) => event.vacancy_id === inactiveLocationFixture.vacancyId,
      ),
      false,
      'An inactive location must not produce a waitlist offer.',
    );
    const inactiveLocationState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', inactiveLocationFixture.vacancyId)
      .single();
    assert.ifError(inactiveLocationState.error);
    assert.equal(inactiveLocationState.data.status, 'pending');
    const reactivateLocation = await admin
      .from('locations')
      .update({ active: true })
      .eq('id', waitlistLocationB.id);
    assert.ifError(reactivateLocation.error);
    const retireInactiveLocationVacancy = await admin
      .from('booking_waitlist_vacancies')
      .update({
        status: 'completed',
        last_error: 'E2E inactive-location assertion complete',
      })
      .eq('id', inactiveLocationFixture.vacancyId);
    assert.ifError(retireInactiveLocationVacancy.error);

    const unassignedProfessionalFixture = await createCancelledWaitlistFixture(
      '12:00',
      'unassigned-professional',
    );
    const unassignProfessional = await admin
      .from('professional_locations')
      .update({ active: false })
      .eq('barbershop_id', shopA.id)
      .eq('location_id', waitlistLocationB.id)
      .eq('professional_id', shopA.professionalId);
    assert.ifError(unassignProfessional.error);
    const unassignedProfessionalClaim = await admin.rpc(
      'claim_booking_waitlist_vacancies',
      {
        p_batch_size: 5,
      },
    );
    assert.ifError(unassignedProfessionalClaim.error);
    assert.equal(
      (unassignedProfessionalClaim.data ?? []).some(
        (event) => event.vacancy_id === unassignedProfessionalFixture.vacancyId,
      ),
      false,
      'A professional no longer assigned to the vacancy location must not receive an offer.',
    );
    const unassignedProfessionalState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', unassignedProfessionalFixture.vacancyId)
      .single();
    assert.ifError(unassignedProfessionalState.error);
    assert.equal(unassignedProfessionalState.data.status, 'no_match');
    const reassignProfessional = await admin
      .from('professional_locations')
      .update({ active: true })
      .eq('barbershop_id', shopA.id)
      .eq('location_id', waitlistLocationB.id)
      .eq('professional_id', shopA.professionalId);
    assert.ifError(reassignProfessional.error);

    const disabledFixture = await createCancelledWaitlistFixture(
      '15:00',
      'booking-disabled',
    );
    const disableLocation = await admin
      .from('locations')
      .update({ booking_enabled: false })
      .eq('id', waitlistLocationB.id);
    assert.ifError(disableLocation.error);
    const disabledClaim = await admin.rpc('claim_booking_waitlist_vacancies', {
      p_batch_size: 5,
    });
    assert.ifError(disabledClaim.error);
    assert.equal(
      (disabledClaim.data ?? []).some(
        (event) => event.vacancy_id === disabledFixture.vacancyId,
      ),
      false,
      'A booking-disabled location must not produce a waitlist offer.',
    );
    const disabledState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', disabledFixture.vacancyId)
      .single();
    assert.ifError(disabledState.error);
    assert.equal(disabledState.data.status, 'pending');
    const restoreLocation = await admin
      .from('locations')
      .update({ booking_enabled: true })
      .eq('id', waitlistLocationB.id);
    assert.ifError(restoreLocation.error);
    const retireDisabledVacancy = await admin
      .from('booking_waitlist_vacancies')
      .update({
        status: 'completed',
        last_error: 'E2E disabled-location assertion complete',
      })
      .eq('id', disabledFixture.vacancyId);
    assert.ifError(retireDisabledVacancy.error);

    const inactiveServiceFixture = await createCancelledWaitlistFixture(
      '14:00',
      'inactive-service',
    );
    const disableService = await admin
      .from('services')
      .update({ is_active: false })
      .eq('id', shopA.serviceId)
      .eq('barbershop_id', shopA.id);
    assert.ifError(disableService.error);
    const inactiveServiceClaim = await admin.rpc(
      'claim_booking_waitlist_vacancies',
      {
        p_batch_size: 5,
      },
    );
    assert.ifError(inactiveServiceClaim.error);
    assert.equal(
      (inactiveServiceClaim.data ?? []).some(
        (event) => event.vacancy_id === inactiveServiceFixture.vacancyId,
      ),
      false,
      'A vacancy for an inactive service must not produce an offer.',
    );
    const inactiveServiceState = await admin
      .from('booking_waitlist_vacancies')
      .select('status')
      .eq('id', inactiveServiceFixture.vacancyId)
      .single();
    assert.ifError(inactiveServiceState.error);
    assert.equal(inactiveServiceState.data.status, 'no_match');
    const restoreService = await admin
      .from('services')
      .update({ is_active: true })
      .eq('id', shopA.serviceId)
      .eq('barbershop_id', shopA.id);
    assert.ifError(restoreService.error);
    report(
      'Database worker rejects schedule-blocked, booking-disabled and inactive-service vacancies.',
    );

    await verifyDocumentCsp('/', 'Homepage');
    await verifyDocumentCsp('/login', 'Login page', { noFraming: true });
    await verifyDocumentCsp(
      '/barbershops/' + encodeURIComponent(shopA.slug),
      'Public barbershop booking page',
      { embeddable: true },
    );
    report(
      'Nonce CSP covers the homepage and login while preserving embeddable public booking and local Supabase connectivity.',
    );
    report('Two isolated owners completed persisted onboarding.');

    // Professional service capabilities must filter public choices and remain
    // enforced by the database when a client bypasses the availability UI.
    const { data: specialistService, error: specialistServiceError } =
      await admin
        .from('services')
        .insert({
          barbershop_id: shopA.id,
          name: 'Serviço especialista E2E ' + runId,
          price: 21,
          duration: 45,
          is_active: true,
        })
        .select('id')
        .single();
    assert.ifError(specialistServiceError);
    assert.ok(specialistService?.id);
    const capabilityAssignment = await admin.rpc(
      'replace_professional_service_assignments',
      {
        p_barbershop_id: shopA.id,
        p_professional_id: shopA.professionalId,
        p_service_ids: [specialistService.id],
      },
    );
    assert.ifError(capabilityAssignment.error);

    const { data: capabilityRows, error: capabilityRowsError } = await admin
      .from('professional_service_assignments')
      .select('barbershop_id,professional_id,service_id')
      .eq('barbershop_id', shopA.id)
      .eq('professional_id', shopA.professionalId);
    assert.ifError(capabilityRowsError);
    assert.deepEqual(
      (capabilityRows ?? []).map((row) => row.service_id),
      [specialistService.id],
      'The professional must have exactly the selected specialist service assignment.',
    );
    const { data: locationCapabilityRows, error: locationCapabilityRowsError } =
      await admin
        .from('professional_locations')
        .select('location_id,professional_id,active')
        .eq('barbershop_id', shopA.id)
        .eq('location_id', shopA.locationId)
        .eq('professional_id', shopA.professionalId)
        .eq('active', true);
    assert.ifError(locationCapabilityRowsError);
    assert.equal(
      locationCapabilityRows?.length,
      1,
      'The same professional must be actively assigned to the selected test location.',
    );

    const specialistLocationAssignment = await admin
      .from('location_services')
      .upsert(
        {
          barbershop_id: shopA.id,
          location_id: shopA.locationId,
          service_id: specialistService.id,
          active: true,
        },
        { onConflict: 'barbershop_id,service_id,location_id' },
      );
    assert.ifError(specialistLocationAssignment.error);

    const capabilityDate = nextWorkingDate();
    const publicUnsupportedService = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/shops/' +
          shopA.shopId +
          '/booking-data?date=' +
          encodeURIComponent(capabilityDate) +
          '&serviceId=' +
          encodeURIComponent(shopA.serviceId),
      ),
      200,
      'Public availability with a service the barber cannot perform',
    );
    assert.equal(
      publicUnsupportedService.professionals.some(
        (item) => item.id === shopA.professionalId,
      ),
      false,
      'The public booking flow must hide professionals that cannot perform the selected service.',
    );
    const publicSupportedService = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/shops/' +
          shopA.shopId +
          '/booking-data?date=' +
          encodeURIComponent(capabilityDate) +
          '&serviceId=' +
          encodeURIComponent(specialistService.id) +
          '&locationId=' +
          encodeURIComponent(shopA.locationId),
      ),
      200,
      'Public availability with an assigned service',
    );
    assert.equal(
      publicSupportedService.professionals.some(
        (item) => item.id === shopA.professionalId,
      ),
      true,
      'The public booking flow must retain professionals assigned to the selected service.',
    );

    const publicSupportedServiceLocationSelection = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/shops/' +
          shopA.shopId +
          '/booking-data?date=' +
          encodeURIComponent(capabilityDate) +
          '&serviceId=' +
          encodeURIComponent(specialistService.id),
      ),
      200,
      'Public availability requires a choice when more than one public location exists',
    );
    assert.equal(
      publicSupportedServiceLocationSelection.requiresLocationSelection,
      true,
      'A multi-location tenant must explicitly select a public location.',
    );
    assert.equal(
      publicSupportedServiceLocationSelection.selectedLocationId,
      null,
    );
    assert.equal(
      publicSupportedServiceLocationSelection.professionals.length,
      0,
    );
    assert.ok(
      publicSupportedServiceLocationSelection.locations.some(
        (location) => location.id === shopA.locationId,
      ) &&
        publicSupportedServiceLocationSelection.locations.some(
          (location) => location.id === waitlistLocationB.id,
        ),
      'The location selector must expose both active public locations.',
    );

    const bypassedCapabilityBooking = await api(
      pageA,
      'POST',
      '/api/bookings',
      {
        shopId: shopA.shopId,
        service: shopA.serviceId,
        date: capabilityDate,
        slot: '12:00',
        professionalId: shopA.professionalId,
        customerName: 'Cliente E2E serviço incompatível',
        customerPhone: '912345678',
        customerEmail: 'customer-capability-' + runId + '@e2e.invalid',
        customerTermsAccepted: true,
        customerBirthDate: '1990-02-03',
      },
    );
    assertStatus(
      bypassedCapabilityBooking,
      409,
      'Database rejects a public booking for an unsupported service',
    );

    const concurrentDate = nextWorkingDate();
    const concurrentStart = new Date(
      concurrentDate + 'T12:00:00.000Z',
    ).toISOString();
    const concurrentBookingPayload = (email) => ({
      p_barbershop_id: shopA.id,
      p_service_id: specialistService.id,
      p_professional_id: shopA.professionalId,
      p_date_hour: concurrentStart,
      p_duration_minutes: 45,
      p_manual_name: 'Cliente E2E concorrência',
      p_manual_phone:
        '9' +
        String(Number.parseInt(runId.slice(0, 7), 16) % 100_000_000).padStart(
          8,
          '0',
        ),
      p_manual_email: email,
      p_manual_birth_date: '1990-02-03',
      p_status: 'pending',
      p_location_id: shopA.locationId,
    });
    const concurrentBookings = await Promise.all([
      admin.rpc(
        'create_booking_for_location_atomic',
        concurrentBookingPayload('race-a-' + runId + '@e2e.invalid'),
      ),
      admin.rpc(
        'create_booking_for_location_atomic',
        concurrentBookingPayload('race-b-' + runId + '@e2e.invalid'),
      ),
    ]);
    const concurrentSuccesses = concurrentBookings.filter(
      (result) => !result.error,
    );
    const concurrentConflicts = concurrentBookings.filter(
      (result) =>
        result.error?.code === '23P01' ||
        result.error?.code === '23505' ||
        result.error?.message?.includes('BOOKING_CONFLICT'),
    );
    assert.equal(
      concurrentSuccesses.length,
      1,
      'Exactly one simultaneous booking may reserve a professional/time slot. Results: ' +
        JSON.stringify(
          concurrentBookings.map((result) => ({
            data: result.data?.id ?? null,
            error: result.error
              ? {
                  code: result.error.code,
                  message: result.error.message,
                  details: result.error.details,
                  hint: result.error.hint,
                }
              : null,
          })),
        ),
    );
    assert.equal(
      concurrentConflicts.length,
      1,
      'The competing simultaneous booking must be rejected as a conflict.',
    );

    // A service capability change and a booking for the service being removed
    // must serialize on the same professional lock.
    const capabilityRaceDate = nextWorkingDate();
    const capabilityRaceStart = new Date(
      capabilityRaceDate + 'T13:00:00.000Z',
    ).toISOString();
    const capabilityRaceBooking = admin.rpc(
      'create_booking_for_location_atomic',
      {
        ...concurrentBookingPayload(
          'capability-race-' + runId + '@e2e.invalid',
        ),
        p_date_hour: capabilityRaceStart,
      },
    );
    const capabilityRaceUpdate = admin.rpc(
      'replace_professional_service_assignments',
      {
        p_barbershop_id: shopA.id,
        p_professional_id: shopA.professionalId,
        p_service_ids: [shopA.serviceId],
      },
    );
    const [capabilityBookingResult, capabilityUpdateResult] = await Promise.all(
      [capabilityRaceBooking, capabilityRaceUpdate],
    );
    assert.ifError(capabilityUpdateResult.error);
    if (capabilityBookingResult.error) {
      assert.equal(
        capabilityBookingResult.error.code,
        '23514',
        'A booking that loses the capability-change race must fail with the explicit capability constraint.',
      );
    }
    report(
      'Professional service capabilities filter public availability, reject bypassed bookings and serialize simultaneous booking/capability changes.',
    );

    // The integration registry accepts exact HTTPS origins only. The iframe
    // runtime also validates Referer server-side and returns a CSP limited to
    // the configured origin.
    const embedAppearance = {
      mode: 'auto',
      accentColor: '#10b981',
      borderRadius: '16px',
    };
    const allowedOriginA = 'https://embed.partner.example';
    const allowedOriginB = 'https://tenant-b.partner.example';
    const invalidEmbedOrigins = await api(
      pageA,
      'POST',
      '/api/enterprise/booking-integrations',
      {
        name: 'E2E invalid embed ' + runId,
        origins: [allowedOriginA + '/widget'],
        locationIds: [],
        appearance: embedAppearance,
      },
    );
    assert.equal(
      invalidEmbedOrigins.status,
      400,
      'Embed settings must reject origins containing paths.',
    );

    const savedEmbedSettingsA = await api(
      pageA,
      'POST',
      '/api/enterprise/booking-integrations',
      {
        name: 'E2E tenant A embed ' + runId,
        origins: [allowedOriginA],
        locationIds: [],
        appearance: embedAppearance,
      },
    );
    const integrationA = assertStatus(
      savedEmbedSettingsA,
      201,
      'Save exact HTTPS embed origin for tenant A',
    ).integration;
    assert.ok(
      integrationA?.public_key,
      'Tenant A integration must return a public embed key.',
    );

    const savedEmbedSettingsB = await api(
      pageB,
      'POST',
      '/api/enterprise/booking-integrations',
      {
        name: 'E2E tenant B embed ' + runId,
        origins: [allowedOriginB],
        locationIds: [],
        appearance: embedAppearance,
      },
    );
    const integrationB = assertStatus(
      savedEmbedSettingsB,
      201,
      'Save exact HTTPS embed origin for tenant B',
    ).integration;
    assert.ok(
      integrationB?.public_key,
      'Tenant B integration must return a public embed key.',
    );

    const embedPathA =
      '/embed/booking/' + encodeURIComponent(integrationA.public_key);
    const embedPathB =
      '/embed/booking/' + encodeURIComponent(integrationB.public_key);
    const allowedEmbedA = await fetch(new URL(embedPathA, baseUrl), {
      headers: { Referer: allowedOriginA + '/widget' },
    });
    assert.equal(
      allowedEmbedA.status,
      200,
      'A registered HTTPS origin must receive its embed page.',
    );
    const embedPolicyA =
      allowedEmbedA.headers.get('content-security-policy') ?? '';
    console.log(
      'E2E_EMBED_RESPONSE_HEADERS ' +
        JSON.stringify({
          status: allowedEmbedA.status,
          contentSecurityPolicy: embedPolicyA,
          vary: allowedEmbedA.headers.get('vary'),
          cacheControl: allowedEmbedA.headers.get('cache-control'),
        }),
    );
    const frameAncestorsA = embedPolicyA
      .split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('frame-ancestors '));
    assert.deepEqual(
      frameAncestorsA?.split(/\s+/).slice(1) ?? [],
      [allowedOriginA],
      'Tenant A embed CSP must contain only its registered origin. Received CSP: ' +
        embedPolicyA,
    );
    assert.ok(
      (allowedEmbedA.headers.get('vary') ?? '')
        .toLowerCase()
        .split(',')
        .map((value) => value.trim())
        .includes('referer'),
      'Embed responses must vary on Referer.',
    );
    const embedHtmlA = await allowedEmbedA.text();
    const iframeSrcA = embedHtmlA.match(/<iframe\b[^>]*\bsrc="([^"]+)"/i)?.[1];
    assert.ok(iframeSrcA, 'Tenant A embed must render its booking iframe.');
    const bookingUrlA = new URL(iframeSrcA, baseUrl);
    assert.equal(
      bookingUrlA.origin,
      new URL(baseUrl).origin,
      'Tenant A iframe must remain same-origin.',
    );
    assert.equal(
      bookingUrlA.pathname,
      '/barbershops/' + encodeURIComponent(shopA.slug),
      'Tenant A embed must resolve its own public profile.',
    );
    assert.equal(
      bookingUrlA.searchParams.get('integration'),
      integrationA.public_key,
      'Tenant A iframe must use its own integration key.',
    );

    const rejectedEmbedOrigin = await fetch(new URL(embedPathA, baseUrl), {
      headers: { Referer: 'https://untrusted.partner.example/widget' },
    });
    assert.equal(
      rejectedEmbedOrigin.status,
      404,
      'Unlisted partner origins must not receive the embed page.',
    );
    const missingEmbedReferer = await fetch(new URL(embedPathA, baseUrl));
    assert.equal(
      missingEmbedReferer.status,
      200,
      'Privacy-focused browsers may omit Referer; the registered frame-ancestors policy remains authoritative.',
    );
    const missingRefererPolicy =
      missingEmbedReferer.headers.get('content-security-policy') ?? '';
    const missingRefererAncestors = missingRefererPolicy
      .split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('frame-ancestors '));
    assert.deepEqual(
      missingRefererAncestors?.split(/\s+/).slice(1) ?? [],
      [allowedOriginA],
      'A request without Referer must still receive a CSP limited to its registered parent origin.',
    );
    assert.ok(
      (missingEmbedReferer.headers.get('vary') ?? '')
        .toLowerCase()
        .split(',')
        .map((value) => value.trim())
        .includes('referer'),
      'Referer-optional embed responses must still vary on Referer.',
    );

    const crossTenantEmbed = await fetch(new URL(embedPathB, baseUrl), {
      headers: { Referer: allowedOriginA + '/widget' },
    });
    assert.equal(
      crossTenantEmbed.status,
      404,
      'Tenant A origin must not authorize tenant B integration.',
    );
    const allowedEmbedB = await fetch(new URL(embedPathB, baseUrl), {
      headers: { Referer: allowedOriginB + '/widget' },
    });
    assert.equal(
      allowedEmbedB.status,
      200,
      'Tenant B integration must accept only its own registered origin.',
    );
    const embedHtmlB = await allowedEmbedB.text();
    const iframeSrcB = embedHtmlB.match(/<iframe\b[^>]*\bsrc="([^"]+)"/i)?.[1];
    assert.ok(iframeSrcB, 'Tenant B embed must render its booking iframe.');
    const bookingUrlB = new URL(iframeSrcB, baseUrl);
    assert.equal(
      bookingUrlB.origin,
      new URL(baseUrl).origin,
      'Tenant B iframe must remain same-origin.',
    );
    assert.equal(
      bookingUrlB.pathname,
      '/barbershops/' + encodeURIComponent(shopB.slug),
      'Tenant B embed must resolve its own public profile.',
    );
    assert.equal(
      bookingUrlB.searchParams.get('integration'),
      integrationB.public_key,
      'Tenant B iframe must use its own integration key.',
    );
    report(
      'External embed enforces exact HTTPS Referer allowlists, dynamic frame-ancestors CSP, Vary: Referer and cross-tenant isolation.',
    );

    // Exercise atomic location lifecycle and real bookings at two different
    // IANA timezones. Both customers choose 09:00 local time; the stored
    // instants must therefore differ while retaining the same local wall time.
    const lisbonLocation = await createLocationFixture(
      shopA,
      'e2e-' + runId + '-lisbon',
      'E2E Lisbon ' + runId,
      'Europe/Lisbon',
      true,
    );
    const newYorkLocation = await createLocationFixture(
      shopA,
      'e2e-' + runId + '-new-york',
      'E2E New York ' + runId,
      'America/New_York',
      false,
    );

    const promoteNewYorkDefault = await admin.rpc('update_location_atomic', {
      p_parent_barbershop_id: shopA.id,
      p_location_id: newYorkLocation.id,
      p_payload: { is_default: true },
    });
    assert.ifError(promoteNewYorkDefault.error);
    assert.equal(promoteNewYorkDefault.data?.is_default, true);
    const { data: newYorkPrimaryAssignments, error: newYorkPrimaryError } =
      await admin
        .from('professional_locations')
        .select('location_id')
        .eq('barbershop_id', shopA.id)
        .eq('professional_id', shopA.professionalId)
        .eq('active', true)
        .eq('is_primary', true);
    assert.ifError(newYorkPrimaryError);
    assert.equal(
      newYorkPrimaryAssignments?.length,
      1,
      'Default promotion must retain one primary assignment.',
    );
    assert.equal(
      newYorkPrimaryAssignments?.[0]?.location_id,
      newYorkLocation.id,
      'Promoted location must become the professional primary location.',
    );

    const restoreLisbonDefault = await admin.rpc('update_location_atomic', {
      p_parent_barbershop_id: shopA.id,
      p_location_id: lisbonLocation.id,
      p_payload: { is_default: true },
    });
    assert.ifError(restoreLisbonDefault.error);
    assert.equal(restoreLisbonDefault.data?.is_default, true);
    const { data: restoredPrimaryAssignments, error: restoredPrimaryError } =
      await admin
        .from('professional_locations')
        .select('location_id')
        .eq('barbershop_id', shopA.id)
        .eq('professional_id', shopA.professionalId)
        .eq('active', true)
        .eq('is_primary', true);
    assert.ifError(restoredPrimaryError);
    assert.equal(
      restoredPrimaryAssignments?.length,
      1,
      'Restoring the default must not leave duplicate primary assignments.',
    );
    assert.equal(
      restoredPrimaryAssignments?.[0]?.location_id,
      lisbonLocation.id,
    );

    // Archiving the current default while alternatives remain active must
    // release the unique default index before promoting a replacement.
    const archiveCurrentDefault = await admin.rpc('update_location_atomic', {
      p_parent_barbershop_id: shopA.id,
      p_location_id: lisbonLocation.id,
      p_payload: { active: false },
    });
    assert.ifError(archiveCurrentDefault.error);
    const { data: promotedAfterArchive, error: promotedAfterArchiveError } =
      await admin
        .from('locations')
        .select('id')
        .eq('parent_barbershop_id', shopA.id)
        .eq('active', true)
        .eq('is_default', true)
        .single();
    assert.ifError(promotedAfterArchiveError);
    assert.ok(
      promotedAfterArchive?.id,
      'Archiving the default must promote an active replacement.',
    );
    assert.notEqual(promotedAfterArchive.id, lisbonLocation.id);
    const { data: primaryAfterArchive, error: primaryAfterArchiveError } =
      await admin
        .from('professional_locations')
        .select('location_id')
        .eq('barbershop_id', shopA.id)
        .eq('professional_id', shopA.professionalId)
        .eq('active', true)
        .eq('is_primary', true);
    assert.ifError(primaryAfterArchiveError);
    assert.equal(
      primaryAfterArchive?.length,
      1,
      'Default archive must preserve one professional primary assignment.',
    );
    assert.equal(
      primaryAfterArchive?.[0]?.location_id,
      promotedAfterArchive.id,
    );

    const restoreLisbonAfterArchive = await admin.rpc(
      'update_location_atomic',
      {
        p_parent_barbershop_id: shopA.id,
        p_location_id: lisbonLocation.id,
        p_payload: { active: true, is_default: true },
      },
    );
    assert.ifError(restoreLisbonAfterArchive.error);
    assert.equal(restoreLisbonAfterArchive.data?.is_default, true);
    const { error: enableLisbonMbwayError } = await admin
      .from('locations')
      .update({ mbway_enabled: true, mbway_phone: '351912345678' })
      .eq('id', lisbonLocation.id)
      .eq('parent_barbershop_id', shopA.id);
    assert.ifError(enableLisbonMbwayError);
    report(
      'Creating, promoting and archiving a default location preserves the unique default and professional primary assignments.',
    );

    report(
      'Creating and promoting a default location keeps exactly one primary professional assignment.',
    );

    // A tenant transfer must remove old location memberships and their local
    // permission rows before the composite users(id, barbershop_id) FK is checked.
    const { error: transferUserToAError } = await admin
      .from('users')
      .update({ barbershop_id: shopA.id })
      .eq('id', staffTransfer.id);
    assert.ifError(transferUserToAError);

    const { error: transferMembershipError } = await admin
      .from('location_members')
      .insert({
        location_id: lisbonLocation.id,
        user_id: staffTransfer.id,
        role: 'staff',
        barbershop_id: shopA.id,
        active: true,
      });
    assert.ifError(transferMembershipError);

    const { error: transferPermissionsError } = await admin
      .from('location_member_permissions')
      .insert({
        location_id: lisbonLocation.id,
        user_id: staffTransfer.id,
        barbershop_id: shopA.id,
        permissions: { agenda: true },
      });
    assert.ifError(transferPermissionsError);

    const { error: transferUserToBError } = await admin
      .from('users')
      .update({ barbershop_id: shopB.id })
      .eq('id', staffTransfer.id);
    assert.ifError(transferUserToBError);

    const [
      { data: oldTransferMembership, error: oldTransferMembershipError },
      { data: oldTransferPermission, error: oldTransferPermissionError },
      { data: newTransferMembership, error: newTransferMembershipError },
    ] = await Promise.all([
      admin
        .from('location_members')
        .select('id')
        .eq('user_id', staffTransfer.id)
        .eq('barbershop_id', shopA.id)
        .maybeSingle(),
      admin
        .from('location_member_permissions')
        .select('id')
        .eq('user_id', staffTransfer.id)
        .eq('barbershop_id', shopA.id)
        .maybeSingle(),
      admin
        .from('location_members')
        .select('id,active,role')
        .eq('user_id', staffTransfer.id)
        .eq('barbershop_id', shopB.id)
        .eq('location_id', singleLocationShopB.id)
        .maybeSingle(),
    ]);
    assert.ifError(oldTransferMembershipError);
    assert.ifError(oldTransferPermissionError);
    assert.ifError(newTransferMembershipError);
    assert.equal(
      oldTransferMembership,
      null,
      'Tenant transfer must remove all memberships in the previous tenant.',
    );
    assert.equal(
      oldTransferPermission,
      null,
      'Tenant transfer must remove all local permission grants in the previous tenant.',
    );
    assert.ok(
      newTransferMembership?.id,
      'A transferred staff member must inherit the sole destination location.',
    );
    assert.equal(newTransferMembership.active, true);
    assert.equal(newTransferMembership.role, 'staff');
    report(
      'Tenant transfer removed old location permissions before composite FK validation and seeded the destination single-location membership.',
    );

    // SECURITY DEFINER location lifecycle functions are server-only. Even an
    // authenticated tenant owner must use the authorized application route.
    const ownerRpcClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const ownerRpcLogin = await ownerRpcClient.auth.signInWithPassword({
      email: ownerA.email,
      password: ownerA.password,
    });
    assert.ifError(ownerRpcLogin.error);
    const directLocationCreate = await ownerRpcClient.rpc(
      'create_location_atomic',
      {
        p_parent_barbershop_id: shopA.id,
        p_payload: {
          name: 'Unauthorized E2E Location',
          slug: 'e2e-' + runId + '-unauthorized',
          timezone: 'Europe/Lisbon',
        },
      },
    );
    assert.equal(
      directLocationCreate.error?.code,
      '42501',
      'Authenticated clients must not execute the SECURITY DEFINER create RPC.',
    );
    const directLocationUpdate = await ownerRpcClient.rpc(
      'update_location_atomic',
      {
        p_parent_barbershop_id: shopA.id,
        p_location_id: lisbonLocation.id,
        p_payload: { name: 'Unauthorized Rename' },
      },
    );
    assert.equal(
      directLocationUpdate.error?.code,
      '42501',
      'Authenticated clients must not execute the SECURITY DEFINER update RPC.',
    );
    // Do not revoke the owner's server session: pageA uses the same identity for subsequent requests.
    await ownerRpcClient.auth.signOut({ scope: 'local' });

    const locationBookingDate = nextWorkingDate();
    const lisbonLocationBooking = await createPublicBooking(
      pageA,
      shopA,
      locationBookingDate,
      '09:00',
      'Location-Lisbon',
      false,
      lisbonLocation.id,
    );
    const newYorkLocationBooking = await createPublicBooking(
      pageA,
      shopA,
      locationBookingDate,
      '09:00',
      'Location-New-York',
      false,
      newYorkLocation.id,
    );
    const staffLocationReschedule = await api(
      pageA,
      'PATCH',
      '/api/appointments/' + newYorkLocationBooking.booking.id + '/reschedule',
      {
        date: locationBookingDate,
        time: '10:00',
        reason: 'E2E timezone-aware reschedule validation',
      },
    );
    assertStatus(
      staffLocationReschedule,
      200,
      'Reschedule New York booking in local time',
    );
    const { data: locationAppointments, error: locationAppointmentsError } =
      await admin
        .from('appointments')
        .select('id,date_hour,location_id')
        .in('id', [
          lisbonLocationBooking.booking.id,
          newYorkLocationBooking.booking.id,
        ]);
    assert.ifError(locationAppointmentsError);
    const lisbonAppointment = locationAppointments?.find(
      (row) => row.id === lisbonLocationBooking.booking.id,
    );
    const newYorkAppointment = locationAppointments?.find(
      (row) => row.id === newYorkLocationBooking.booking.id,
    );
    assert.ok(
      lisbonAppointment && newYorkAppointment,
      'Both location bookings must persist.',
    );
    assert.equal(lisbonAppointment.location_id, lisbonLocation.id);
    assert.equal(newYorkAppointment.location_id, newYorkLocation.id);
    const localParts = (instant, timezone) => {
      const values = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: timezone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        })
          .formatToParts(new Date(instant))
          .map((part) => [part.type, part.value]),
      );
      return {
        date: values.year + '-' + values.month + '-' + values.day,
        time: values.hour + ':' + values.minute,
      };
    };
    assert.deepEqual(localParts(lisbonAppointment.date_hour, 'Europe/Lisbon'), {
      date: locationBookingDate,
      time: '09:00',
    });
    assert.deepEqual(
      localParts(newYorkAppointment.date_hour, 'America/New_York'),
      { date: locationBookingDate, time: '10:00' },
    );
    assert.notEqual(
      new Date(lisbonAppointment.date_hour).getTime(),
      new Date(newYorkAppointment.date_hour).getTime(),
      'Equal wall-clock times at different timezones must persist as different UTC instants.',
    );

    const { error: updateLocationError } = await admin.rpc(
      'update_location_atomic',
      {
        p_parent_barbershop_id: shopA.id,
        p_location_id: newYorkLocation.id,
        p_payload: { phone: '351912345678' },
      },
    );
    assert.ifError(updateLocationError);
    const { data: updatedLocation, error: updatedLocationError } = await admin
      .from('locations')
      .select('phone')
      .eq('id', newYorkLocation.id)
      .single();
    assert.ifError(updatedLocationError);
    assert.equal(
      updatedLocation.phone,
      '351912345678',
      'Atomic location update must persist its fields.',
    );
    const { error: archiveLocationError } = await admin.rpc(
      'update_location_atomic',
      {
        p_parent_barbershop_id: shopA.id,
        p_location_id: newYorkLocation.id,
        p_payload: { active: false },
      },
    );
    assert.ifError(archiveLocationError);
    const { data: archivedLocation, error: archivedLocationError } = await admin
      .from('locations')
      .select('active')
      .eq('id', newYorkLocation.id)
      .single();
    assert.ifError(archivedLocationError);
    assert.equal(
      archivedLocation.active,
      false,
      'Location archive must deactivate without deleting history.',
    );
    const { data: retainedAppointment, error: retainedAppointmentError } =
      await admin
        .from('appointments')
        .select('location_id')
        .eq('id', newYorkLocationBooking.booking.id)
        .single();
    assert.ifError(retainedAppointmentError);
    assert.equal(
      retainedAppointment.location_id,
      newYorkLocation.id,
      'Archived location history must remain attached.',
    );

    // Other scenarios created additional synthetic locations (including the
    // waitlist branch). Archive every remaining branch except Lisbon so this
    // assertion really targets the last active location, not merely the
    // original onboarding default.
    const {
      data: activeLocationsBeforeFinalArchive,
      error: activeLocationsBeforeFinalArchiveError,
    } = await admin
      .from('locations')
      .select('id')
      .eq('parent_barbershop_id', shopA.id)
      .eq('active', true);
    assert.ifError(activeLocationsBeforeFinalArchiveError);
    assert.ok(
      activeLocationsBeforeFinalArchive?.some(
        (location) => location.id === lisbonLocation.id,
      ),
      'Lisbon must still be active before the final-location archive check.',
    );
    for (const location of activeLocationsBeforeFinalArchive ?? []) {
      if (location.id === lisbonLocation.id) continue;
      const archiveOtherLocation = await admin.rpc('update_location_atomic', {
        p_parent_barbershop_id: shopA.id,
        p_location_id: location.id,
        p_payload: { active: false },
      });
      assert.ifError(archiveOtherLocation.error);
    }
    const {
      data: remainingActiveLocations,
      error: remainingActiveLocationsError,
    } = await admin
      .from('locations')
      .select('id')
      .eq('parent_barbershop_id', shopA.id)
      .eq('active', true);
    assert.ifError(remainingActiveLocationsError);
    assert.deepEqual(
      (remainingActiveLocations ?? []).map((location) => location.id),
      [lisbonLocation.id],
      'The final-location archive scenario must have exactly one active location.',
    );

    const lastLocationArchive = await admin.rpc('update_location_atomic', {
      p_parent_barbershop_id: shopA.id,
      p_location_id: lisbonLocation.id,
      p_payload: { active: false },
    });
    assert.equal(
      lastLocationArchive.error?.code,
      '22023',
      'The last active location must not be archived.',
    );
    report(
      'Atomic location create/update/archive safeguards passed; Lisbon and New York bookings preserved their local 09:00 time.',
    );

    // Public Marketplace responses expose only coarse availability. Actual
    // stock remains private and is checked atomically by the checkout RPC.
    const { error: marketplaceSettingsError } = await admin
      .from('barbershops')
      .update({
        is_public_in_directory: true,
        marketplace_sales_mode: 'physical_and_online',
      })
      .eq('id', shopA.id);
    assert.ifError(marketplaceSettingsError);

    const { data: marketplaceProduct, error: marketplaceProductError } =
      await admin
        .from('inventory_products')
        .insert({
          barbershop_id: shopA.id,
          name: 'Produto E2E Marketplace ' + runId,
          description:
            'Produto sintético para testar a disponibilidade pública.',
          category: 'E2E',
          unit_price: 9.99,
          stock_quantity: 3,
          active: true,
          marketplace_visible: true,
        })
        .select('id')
        .single();
    assert.ifError(marketplaceProductError);
    assert.ok(marketplaceProduct?.id);

    const publicMarketplaceCatalog = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/marketplace/products?shop=' + encodeURIComponent(shopA.id),
      ),
      200,
      'Public marketplace catalogue',
    );
    const publicMarketplaceProduct = publicMarketplaceCatalog.products?.find(
      (product) => product.id === marketplaceProduct.id,
    );
    assert.ok(
      publicMarketplaceProduct,
      'The in-stock synthetic product must appear in the public catalogue.',
    );
    assert.equal(publicMarketplaceProduct.stock_status, 'available');
    assert.equal(
      Object.hasOwn(publicMarketplaceProduct, 'stock_quantity'),
      false,
      'Public catalogue must not disclose exact stock_quantity.',
    );

    const publicMarketplaceDetail = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/marketplace/products?id=' +
          encodeURIComponent(marketplaceProduct.id),
      ),
      200,
      'Public marketplace product detail',
    );
    assert.equal(publicMarketplaceDetail.product.stock_status, 'available');
    assert.equal(
      Object.hasOwn(publicMarketplaceDetail.product, 'stock_quantity'),
      false,
      'Public product detail must not disclose exact stock_quantity.',
    );

    const insufficientMarketplaceOrder = await api(
      pageA,
      'POST',
      '/api/marketplace/orders',
      {
        barbershopId: shopA.id,
        customerName: 'Cliente E2E Marketplace ' + runId,
        customerEmail: 'marketplace-stock-conflict-' + runId + '@e2e.invalid',
        customerPhone: '912345678',
        fulfillmentMethod: 'pickup',
        items: [{ productId: marketplaceProduct.id, quantity: 4 }],
      },
    );
    assertStatus(
      insufficientMarketplaceOrder,
      409,
      'Marketplace rejects quantities above real stock',
    );
    const {
      data: unchangedMarketplaceProduct,
      error: unchangedMarketplaceProductError,
    } = await admin
      .from('inventory_products')
      .select('stock_quantity')
      .eq('id', marketplaceProduct.id)
      .single();
    assert.ifError(unchangedMarketplaceProductError);
    assert.equal(
      unchangedMarketplaceProduct.stock_quantity,
      3,
      'Rejected marketplace order must not decrement stock.',
    );

    const marketplaceOrder = assertStatus(
      await api(pageA, 'POST', '/api/marketplace/orders', {
        barbershopId: shopA.id,
        customerName: 'Cliente E2E Marketplace ' + runId,
        customerEmail: 'marketplace-order-' + runId + '@e2e.invalid',
        customerPhone: '912345678',
        fulfillmentMethod: 'pickup',
        items: [{ productId: marketplaceProduct.id, quantity: 2 }],
      }),
      201,
      'Marketplace order within available stock',
    );
    assert.ok(marketplaceOrder.order?.id);

    const {
      data: marketplaceStockAfterSale,
      error: marketplaceStockAfterSaleError,
    } = await admin
      .from('inventory_products')
      .select('stock_quantity')
      .eq('id', marketplaceProduct.id)
      .single();
    assert.ifError(marketplaceStockAfterSaleError);
    assert.equal(
      marketplaceStockAfterSale.stock_quantity,
      1,
      'Successful order must decrement actual stock atomically.',
    );

    assertStatus(
      await api(pageA, 'POST', '/api/marketplace/orders', {
        barbershopId: shopA.id,
        customerName: 'Cliente E2E Marketplace ' + runId,
        customerEmail: 'marketplace-final-unit-' + runId + '@e2e.invalid',
        customerPhone: '912345678',
        fulfillmentMethod: 'pickup',
        items: [{ productId: marketplaceProduct.id, quantity: 1 }],
      }),
      201,
      'Marketplace order for final unit',
    );

    const soldOutMarketplaceDetail = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/marketplace/products?id=' +
          encodeURIComponent(marketplaceProduct.id),
      ),
      200,
      'Sold-out marketplace product detail',
    );
    assert.equal(soldOutMarketplaceDetail.product.stock_status, 'sold_out');
    assert.equal(
      Object.hasOwn(soldOutMarketplaceDetail.product, 'stock_quantity'),
      false,
      'Sold-out product detail must not disclose exact stock.',
    );
    report(
      'Marketplace catalogue exposes coarse availability only; atomic checkout rejects insufficient stock and updates real inventory.',
    );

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

    pageStaffLink = await joinWithInvite(
      browser,
      staffLink,
      linkInvite.inviteValue,
      'Link',
    );
    await joinWithInvite(browser, staffQr, qrInvite.inviteValue, 'QR');

    const tenantBInviteResponse = await api(pageB, 'POST', '/api/team/invite', {
      method: 'link',
      expiresInHours: 24,
    });
    const tenantBInvite = assertStatus(
      tenantBInviteResponse,
      200,
      'Create tenant B staff invite',
    );
    assert.ok(/^SIL-[0-9A-F]{32}$/.test(tenantBInvite.inviteValue || ''));
    pageStaffB = await joinWithInvite(
      browser,
      staffTenantB,
      tenantBInvite.inviteValue,
      'Tenant B',
    );

    for (const identity of [staffLink, staffQr]) {
      const { data: membership, error } = await admin
        .from('users')
        .select('barbershop_id,role')
        .eq('id', identity.id)
        .maybeSingle();
      assert.ifError(error);
      assert.equal(membership && membership.barbershop_id, shopA.id);
      assert.equal(membership && membership.role, 'barber');
      const { data: assignedLocations, error: assignedLocationsError } =
        await admin
          .from('location_members')
          .select('location_id')
          .eq('barbershop_id', shopA.id)
          .eq('user_id', identity.id)
          .eq('active', true);
      assert.ifError(assignedLocationsError);
      const { data: defaultLocation, error: defaultLocationError } = await admin
        .from('locations')
        .select('id')
        .eq('parent_barbershop_id', shopA.id)
        .eq('active', true)
        .eq('is_default', true)
        .maybeSingle();
      assert.ifError(defaultLocationError);
      assert.ok(
        defaultLocation?.id,
        'Tenant A must have an active default location for legacy invites.',
      );
      assert.deepEqual(
        (assignedLocations ?? []).map((item) => item.location_id).sort(),
        [defaultLocation.id].sort(),
        'Legacy link/QR invitations must grant only the current default active location.',
      );
    }
    const { data: membershipB, error: membershipBError } = await admin
      .from('users')
      .select('barbershop_id,role')
      .eq('id', staffTenantB.id)
      .maybeSingle();
    assert.ifError(membershipBError);
    assert.equal(membershipB && membershipB.barbershop_id, shopB.id);
    assert.equal(membershipB && membershipB.role, 'barber');
    const {
      data: singleLocationMembership,
      error: singleLocationMembershipError,
    } = await admin
      .from('location_members')
      .select('id,active,role')
      .eq('location_id', singleLocationShopB.id)
      .eq('user_id', staffTenantB.id)
      .single();
    assert.ifError(singleLocationMembershipError);
    assert.equal(singleLocationMembership.active, true);
    assert.equal(singleLocationMembership.role, 'staff');

    const inviteList = await api(pageA, 'GET', '/api/team/invite');
    const listed = assertStatus(inviteList, 200, 'List active invites');
    assert.equal(
      (listed.invites || []).length,
      0,
      'Used link and QR invites should no longer be listed as active.',
    );
    report(
      'Synthetic staff accepted link and QR invitations across two isolated tenants; membership survived refresh.',
    );

    // Exercise the real authenticated PostgREST role, not the service-role
    // fixture client: normal manual booking INSERT must work, while payment
    // data, direct UPDATE and hard DELETE must be rejected.
    const staffDb = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const staffLogin = await staffDb.auth.signInWithPassword({
      email: staffTenantB.email,
      password: staffTenantB.password,
    });
    assert.ifError(staffLogin.error);
    assert.ok(
      staffLogin.data.session?.access_token,
      'Synthetic staff must obtain an authenticated JWT.',
    );

    const directInsertDay = nextWorkingDate();
    const [insertYear, insertMonth, insertDate] = directInsertDay
      .split('-')
      .map(Number);
    const safeManualDate = new Date(
      Date.UTC(insertYear, insertMonth - 1, insertDate + 7, 11, 0, 0),
    );
    const manualAppointmentPayload = {
      barbershop_id: shopB.id,
      date_hour: safeManualDate.toISOString(),
      status: 'pending',
      client_id: null,
      service_id: shopB.serviceId,
      professional_id: shopB.professionalId,
      manual_name: 'E2E Manual Booking ' + runId,
      manual_phone: '912345678',
      manual_birth_date: null,
      manual_email: 'manual-booking-' + runId + '@e2e.invalid',
    };

    const forgedPaymentInsert = await staffDb
      .from('appointments')
      .insert({
        ...manualAppointmentPayload,
        payment_method: 'mbway',
        payment_status: 'confirmed',
        payment_amount: 25,
        payment_reviewed_at: new Date().toISOString(),
      })
      .select('id')
      .maybeSingle();
    assert.ok(
      forgedPaymentInsert.error,
      'Authenticated direct INSERT must reject payment fields.',
    );
    assert.equal(forgedPaymentInsert.error.code, '42501');
    assert.match(
      forgedPaymentInsert.error.message,
      /APPOINTMENT_PAYMENT_FIELDS_SERVER_ONLY/,
      'Authenticated direct INSERT must fail at the payment-field guard.',
    );

    const manualInsert = await staffDb
      .from('appointments')
      .insert(manualAppointmentPayload)
      .select('id,status')
      .single();
    assert.ifError(manualInsert.error);
    assert.ok(
      manualInsert.data?.id,
      'Authorized manual booking INSERT must remain available.',
    );

    const { data: crmLinkedBooking, error: crmLinkedBookingError } = await admin
      .from('appointments')
      .select('client_id,location_id')
      .eq('id', manualInsert.data.id)
      .eq('barbershop_id', shopB.id)
      .single();
    assert.ifError(crmLinkedBookingError);
    assert.ok(
      crmLinkedBooking.client_id,
      'Manual booking must still create/link its CRM client.',
    );
    assert.equal(
      crmLinkedBooking.location_id,
      singleLocationShopB.id,
      'A legacy-style manual insert must resolve to the sole default location.',
    );

    const { data: crmClient, error: crmClientError } = await admin
      .from('users')
      .select('id,role,barbershop_id,name_complete,num_phone,email')
      .eq('id', crmLinkedBooking.client_id)
      .eq('barbershop_id', shopB.id)
      .single();
    assert.ifError(crmClientError);
    assert.equal(crmClient.role, 'client');
    assert.equal(crmClient.name_complete, manualAppointmentPayload.manual_name);
    assert.equal(crmClient.num_phone, manualAppointmentPayload.manual_phone);
    assert.equal(crmClient.email, manualAppointmentPayload.manual_email);
    const directUpdate = await staffDb
      .from('appointments')
      .update({
        payment_status: 'confirmed',
        payment_method: 'mbway',
        payment_amount: 25,
      })
      .eq('id', manualInsert.data.id)
      .select('id')
      .maybeSingle();
    assert.ok(
      directUpdate.error,
      'Authenticated direct UPDATE must be denied.',
    );
    assert.equal(directUpdate.error.code, '42501');

    const directDelete = await staffDb
      .from('appointments')
      .delete()
      .eq('id', manualInsert.data.id)
      .select('id')
      .maybeSingle();
    assert.ok(
      directDelete.error,
      'Authenticated direct DELETE must be denied.',
    );
    assert.equal(directDelete.error.code, '42501');

    const { data: preservedManualBooking, error: preservedManualBookingError } =
      await admin
        .from('appointments')
        .select('id,status,payment_method,payment_status,payment_amount')
        .eq('id', manualInsert.data.id)
        .eq('barbershop_id', shopB.id)
        .maybeSingle();
    assert.ifError(preservedManualBookingError);
    assert.ok(
      preservedManualBooking,
      'Denied direct mutations must preserve the manual appointment.',
    );
    assert.equal(preservedManualBooking.payment_method, null);
    assert.equal(preservedManualBooking.payment_status, null);
    assert.equal(preservedManualBooking.payment_amount, null);
    report(
      'Authenticated PostgREST allows manual booking INSERT with CRM client linkage, rejects payment-field INSERT, direct UPDATE and hard DELETE.',
    );

    await staffDb.auth.signOut();

    // Module-scoped RLS must agree with the server-side requireModuleContext
    // checks. A tenant member without POS/inventory permission cannot read the
    // POS catalogue or call either module API; granting the module restores only
    // the intended reads, never direct Data API writes.
    const { data: staffPermissionRow, error: staffPermissionReadError } =
      await admin
        .from('barbershop_member_permissions')
        .select('permissions')
        .eq('barbershop_id', shopA.id)
        .eq('user_id', staffLink.id)
        .maybeSingle();
    assert.ifError(staffPermissionReadError);
    const originalStaffPermissions = staffPermissionRow?.permissions ?? {};
    assert.notEqual(
      originalStaffPermissions.pos,
      true,
      'Synthetic barber fixture must start without POS permission.',
    );
    assert.notEqual(
      originalStaffPermissions.inventory,
      true,
      'Synthetic barber fixture must start without inventory permission.',
    );

    const moduleTestProduct = await admin
      .from('inventory_products')
      .insert({
        barbershop_id: shopA.id,
        name: 'E2E module scoped product ' + runId,
        unit_price: 9.99,
        stock_quantity: 3,
        low_stock_threshold: 1,
      })
      .select('id')
      .single();
    assert.ifError(moduleTestProduct.error);
    assert.ok(moduleTestProduct.data?.id);

    const modulePermissionPage = await newPage(browser);
    await login(modulePermissionPage, staffLink, '/dashboard');

    // The invite flow assigns the member to the current active default
    // location. Earlier lifecycle tests may promote a different location, so
    // do not reuse the original fixture location ID for this authorization
    // check: resolve the member's actual active assignment.
    const { data: moduleMemberships, error: moduleMembershipsError } =
      await admin
        .from('location_members')
        .select('location_id')
        .eq('barbershop_id', shopA.id)
        .eq('user_id', staffLink.id)
        .eq('active', true);
    assert.ifError(moduleMembershipsError);
    const moduleLocationIds = [
      ...new Set(
        (moduleMemberships ?? []).map((membership) => membership.location_id),
      ),
    ];
    assert.ok(
      moduleLocationIds.length > 0,
      'Synthetic module member must retain an active location assignment.',
    );
    const { data: moduleActiveLocations, error: moduleActiveLocationsError } =
      await admin
        .from('locations')
        .select('id')
        .eq('parent_barbershop_id', shopA.id)
        .eq('active', true)
        .in('id', moduleLocationIds);
    assert.ifError(moduleActiveLocationsError);
    const moduleLocationId = moduleActiveLocations?.[0]?.id;
    assert.ok(
      moduleLocationId,
      'Module permission checks must target an active location assigned to the member.',
    );

    const moduleStaffDb = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const moduleStaffLogin = await moduleStaffDb.auth.signInWithPassword({
      email: staffLink.email,
      password: staffLink.password,
    });
    assert.ifError(moduleStaffLogin.error);
    assert.ok(moduleStaffLogin.data.session?.access_token);

    const deniedCatalog = await moduleStaffDb
      .from('inventory_products')
      .select('id')
      .eq('id', moduleTestProduct.data.id);
    assert.ifError(deniedCatalog.error);
    assert.equal(
      (deniedCatalog.data ?? []).length,
      0,
      'A tenant member without POS/inventory permission must not read the inventory catalogue directly.',
    );
    assertStatus(
      await api(
        modulePermissionPage,
        'GET',
        '/api/enterprise/pos?locationId=' +
          encodeURIComponent(moduleLocationId),
      ),
      403,
      'POS API denies member without POS permission',
    );
    assertStatus(
      await api(
        modulePermissionPage,
        'GET',
        '/api/enterprise/inventory?locationId=' +
          encodeURIComponent(moduleLocationId),
      ),
      403,
      'Inventory API denies member without inventory permission',
    );

    const grantedStaffPermissions = {
      ...originalStaffPermissions,
      pos: true,
      inventory: true,
    };
    const permissionWrite = staffPermissionRow
      ? await admin
          .from('barbershop_member_permissions')
          .update({ permissions: grantedStaffPermissions })
          .eq('barbershop_id', shopA.id)
          .eq('user_id', staffLink.id)
          .select('permissions')
          .single()
      : await admin
          .from('barbershop_member_permissions')
          .insert({
            barbershop_id: shopA.id,
            user_id: staffLink.id,
            permissions: grantedStaffPermissions,
          })
          .select('permissions')
          .single();
    assert.ifError(permissionWrite.error);
    assert.equal(permissionWrite.data.permissions.pos, true);
    assert.equal(permissionWrite.data.permissions.inventory, true);

    const allowedCatalog = await moduleStaffDb
      .from('inventory_products')
      .select('id,name,unit_price,stock_quantity,active')
      .eq('id', moduleTestProduct.data.id);
    assert.ifError(allowedCatalog.error);
    assert.equal(
      allowedCatalog.data?.length,
      1,
      'POS or inventory permission must restore the scoped catalogue read.',
    );

    assertStatus(
      await api(
        modulePermissionPage,
        'GET',
        '/api/enterprise/pos?locationId=' +
          encodeURIComponent(moduleLocationId),
      ),
      200,
      'POS API allows member with POS permission',
    );
    assertStatus(
      await api(
        modulePermissionPage,
        'GET',
        '/api/enterprise/inventory?locationId=' +
          encodeURIComponent(moduleLocationId),
      ),
      200,
      'Inventory API allows member with inventory permission',
    );

    const directInventoryUpdate = await moduleStaffDb
      .from('inventory_products')
      .update({ stock_quantity: 999 })
      .eq('id', moduleTestProduct.data.id)
      .select('id')
      .maybeSingle();
    assert.ok(
      directInventoryUpdate.error,
      'Authenticated direct inventory UPDATE must be denied.',
    );
    assert.equal(directInventoryUpdate.error.code, '42501');

    const { data: unchangedProduct, error: unchangedProductError } = await admin
      .from('inventory_products')
      .select('stock_quantity')
      .eq('id', moduleTestProduct.data.id)
      .single();
    assert.ifError(unchangedProductError);
    assert.equal(
      unchangedProduct.stock_quantity,
      3,
      'Denied direct writes must preserve inventory stock.',
    );
    report(
      'Module-scoped RLS denies POS/inventory reads without permissions, restores authorized reads, and blocks direct inventory writes.',
    );

    await moduleStaffDb.auth.signOut();

    // Realtime tests use only synthetic identities and the disposable local Supabase stack.
    const module_realtimeOwnerA = await createRealtimeClient(ownerA);
    const module_realtimeOwnerB = await createRealtimeClient(ownerB);
    const module_realtimeStaffA = await createRealtimeClient(staffLink);
    const module_realtimeStaffB = await createRealtimeClient(staffTenantB);
    const module_realtimeAnonymousA = await createRealtimeClient();
    const module_realtimeAnonymousB = await createRealtimeClient();

    const ownerAEvents = subscribeRealtimeBroadcast(
      module_realtimeOwnerA,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant A owner',
    );
    const ownerBEvents = subscribeRealtimeBroadcast(
      module_realtimeOwnerB,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant B owner',
    );
    const staffAEvents = subscribeRealtimeBroadcast(
      module_realtimeStaffA,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant A staff',
    );
    const staffBEvents = subscribeRealtimeBroadcast(
      module_realtimeStaffB,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant B staff',
    );
    const staffACrossTenant = subscribeRealtimeBroadcast(
      module_realtimeStaffA,
      'barbershop:' + shopB.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant A staff cross-tenant attempt',
    );
    const staffBCrossTenant = subscribeRealtimeBroadcast(
      module_realtimeStaffB,
      'barbershop:' + shopA.id + ':appointments',
      'appointment.changed',
      true,
      'Tenant B staff cross-tenant attempt',
    );
    const anonymousAEvents = subscribeRealtimeBroadcast(
      module_realtimeAnonymousA,
      'barbershop:' + shopA.id + ':availability',
      'availability.changed',
      false,
      'Anonymous Tenant A',
    );
    const anonymousBEvents = subscribeRealtimeBroadcast(
      module_realtimeAnonymousB,
      'barbershop:' + shopB.id + ':availability',
      'availability.changed',
      false,
      'Anonymous Tenant B',
    );
    const anonymousCrossTenantProbe = subscribeRealtimeBroadcast(
      module_realtimeAnonymousA,
      'barbershop:' + shopB.id + ':availability',
      'availability.changed',
      false,
      'Anonymous cross-tenant public topic',
    );

    await Promise.all([
      waitForRealtimeStatus(
        ownerAEvents,
        'SUBSCRIBED',
        'Tenant A owner channel',
      ),
      waitForRealtimeStatus(
        ownerBEvents,
        'SUBSCRIBED',
        'Tenant B owner channel',
      ),
      waitForRealtimeStatus(
        staffAEvents,
        'SUBSCRIBED',
        'Tenant A staff channel',
      ),
      waitForRealtimeStatus(
        staffBEvents,
        'SUBSCRIBED',
        'Tenant B staff channel',
      ),
      waitForRealtimeStatus(
        anonymousAEvents,
        'SUBSCRIBED',
        'Anonymous Tenant A availability',
      ),
      waitForRealtimeStatus(
        anonymousBEvents,
        'SUBSCRIBED',
        'Anonymous Tenant B availability',
      ),
      waitForRealtimeStatus(
        anonymousCrossTenantProbe,
        'SUBSCRIBED',
        'Public availability remains publicly subscribable',
      ),
    ]);
    await Promise.all([
      waitForRealtimeDenial(
        staffACrossTenant,
        'Tenant A staff cross-tenant appointment channel',
      ),
      waitForRealtimeDenial(
        staffBCrossTenant,
        'Tenant B staff cross-tenant appointment channel',
      ),
    ]);

    const module_realtimeDate = nextWorkingDate();
    const bookingBProbe = await createPublicBooking(
      pageB,
      shopB,
      module_realtimeDate,
      '16:30',
      'b-realtime-probe',
      false,
    );
    const [ownerBEvent, staffBEvent, anonymousBEvent, anonymousCrossEvent] =
      await Promise.all([
        waitForRealtimeEvent(ownerBEvents, 'Tenant B owner appointment event'),
        waitForRealtimeEvent(staffBEvents, 'Tenant B staff appointment event'),
        waitForRealtimeEvent(
          anonymousBEvents,
          'Anonymous Tenant B availability invalidation',
        ),
        waitForRealtimeEvent(
          anonymousCrossTenantProbe,
          'Public availability cross-tenant invalidation',
        ),
      ]);
    assert.equal(ownerBEvent.appointmentId, bookingBProbe.booking.id);
    assert.equal(staffBEvent.appointmentId, bookingBProbe.booking.id);
    for (const [label, payload] of [
      ['Tenant B anonymous visitor', anonymousBEvent],
      ['Cross-tenant anonymous visitor', anonymousCrossEvent],
    ]) {
      assert.deepEqual(
        Object.keys(payload).sort(),
        ['changedAt', 'id'],
        label + ' must receive only an opaque invalidation.',
      );
      assert.notEqual(payload.id, bookingBProbe.booking.id);
      assert.ok(Number.isFinite(Date.parse(payload.changedAt)));
    }
    await assertRealtimeSilence(
      [ownerAEvents, staffAEvents, anonymousAEvents],
      'Tenant B booking must not reach Tenant A appointment or availability channels',
    );

    const bookingAProbe = await createPublicBooking(
      pageA,
      shopA,
      module_realtimeDate,
      '16:30',
      'a-realtime-probe',
      false,
    );
    const [ownerAEvent, staffAEvent, anonymousAEvent] = await Promise.all([
      waitForRealtimeEvent(ownerAEvents, 'Tenant A owner appointment event'),
      waitForRealtimeEvent(staffAEvents, 'Tenant A staff appointment event'),
      waitForRealtimeEvent(
        anonymousAEvents,
        'Anonymous Tenant A availability invalidation',
      ),
    ]);
    assert.equal(ownerAEvent.appointmentId, bookingAProbe.booking.id);
    assert.equal(staffAEvent.appointmentId, bookingAProbe.booking.id);
    assert.deepEqual(Object.keys(anonymousAEvent).sort(), ['changedAt', 'id']);
    assert.notEqual(anonymousAEvent.id, bookingAProbe.booking.id);
    assert.ok(Number.isFinite(Date.parse(anonymousAEvent.changedAt)));
    await assertRealtimeSilence(
      [ownerBEvents, staffBEvents, anonymousBEvents, anonymousCrossTenantProbe],
      'Tenant A booking must not reach Tenant B appointment or availability channels',
    );
    report(
      'Realtime delivers private appointment events only within each tenant and public availability as timestamp-only hints.',
    );

    // Public-page layout must be measured without an authenticated session.
    // Reusing the owner dashboard tab can trigger auth refresh/redirects while
    // changing viewport sizes, destroying the browser execution context.
    const publicPage = await newPage(browser);
    const publicPath = '/barbershops/' + encodeURIComponent(shopA.slug);
    const publicPageResponse = await publicPage.goto(baseUrl + publicPath, {
      waitUntil: 'load',
    });
    assert.equal(
      publicPageResponse && publicPageResponse.status(),
      200,
      'The public barbershop page must render.',
    );
    await publicPage.waitForURL((url) => url.pathname === publicPath, {
      timeout: 15_000,
    });
    await publicPage.waitForFunction(() => document.readyState === 'complete');
    const mobileViewports = [
      { width: 320, height: 640, label: 'small mobile' },
      { width: 375, height: 812, label: 'iPhone portrait' },
      { width: 390, height: 844, label: 'mobile portrait' },
      { width: 430, height: 932, label: 'large mobile' },
      { width: 844, height: 390, label: 'mobile landscape' },
    ];
    for (const viewport of mobileViewports) {
      await publicPage.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await publicPage.waitForLoadState('domcontentloaded');
      const dimensions = await publicPage.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(
        dimensions.document <= dimensions.viewport + 1,
        'Public barbershop page overflows at ' +
          viewport.label +
          ' (' +
          dimensions.document +
          'px > ' +
          dimensions.viewport +
          'px).',
      );
    }
    report(
      'Persisted public page renders without horizontal overflow at 320, 375, 390, 430px and landscape.',
    );

    const publicWaitlistDate = nextWorkingDate();
    const waitlistPayload = {
      serviceId: shopB.serviceId,
      professionalId: shopB.professionalId,
      date: publicWaitlistDate,
      preferredTimeStart: '10:00',
      preferredTimeEnd: '12:00',
      customerName: 'Cliente E2E Waitlist ' + runId,
      customerEmail: 'waitlist-' + runId + '@e2e.invalid',
      customerPhone: '912345678',
      consent: true,
    };
    const waitlistResponse = await api(
      pageB,
      'POST',
      '/api/shops/' + shopB.shopId + '/waitlist',
      waitlistPayload,
    );
    const waitlistResult = assertStatus(
      waitlistResponse,
      201,
      'Create public waitlist entry',
    );
    assert.equal(waitlistResult.success, true);
    assert.equal(waitlistResult.entry.status, 'waiting');
    const duplicateWaitlist = await api(
      pageB,
      'POST',
      '/api/shops/' + shopB.shopId + '/waitlist',
      waitlistPayload,
    );
    assertStatus(duplicateWaitlist, 409, 'Duplicate waitlist entry');

    const tenantBWaitlist = assertStatus(
      await api(pageB, 'GET', '/api/dashboard/waitlist'),
      200,
      'Tenant B lists its waitlist',
    );
    assert.ok(
      (tenantBWaitlist.entries || []).some(
        (entry) => entry.id === waitlistResult.entry.id,
      ),
    );
    const tenantAWaitlist = assertStatus(
      await api(pageA, 'GET', '/api/dashboard/waitlist'),
      200,
      'Tenant A lists its waitlist',
    );
    assert.ok(
      !(tenantAWaitlist.entries || []).some(
        (entry) => entry.id === waitlistResult.entry.id,
      ),
    );
    const crossTenantWaitlistUpdate = await api(
      pageA,
      'PATCH',
      '/api/dashboard/waitlist',
      {
        id: waitlistResult.entry.id,
        status: 'cancelled',
      },
    );
    assert.ok(
      [403, 404].includes(crossTenantWaitlistUpdate.status),
      "Cross-tenant waitlist update must be denied without revealing another tenant's entry.",
    );
    const cancelledWaitlist = assertStatus(
      await api(pageB, 'PATCH', '/api/dashboard/waitlist', {
        id: waitlistResult.entry.id,
        status: 'cancelled',
      }),
      200,
      'Tenant B cancels its waitlist entry',
    );
    assert.equal(cancelledWaitlist.entry.status, 'cancelled');
    report(
      'Enterprise waitlist create, duplicate guard, tenant isolation and cancellation passed.',
    );

    const date = nextWorkingDate();

    // Professional overrides replace the service default; NULL inherits it
    // and an explicit zero remains a real (zero-minute) override.
    const { error: serviceBufferAError } = await admin
      .from('services')
      .update({ buffer_minutes: 5 })
      .eq('id', shopA.serviceId)
      .eq('barbershop_id', shopA.id);
    assert.ifError(serviceBufferAError);
    const { error: professionalBufferAError } = await admin
      .from('professionals')
      .update({ buffer_minutes: 20 })
      .eq('id', shopA.professionalId)
      .eq('barbershop_id', shopA.id);
    assert.ifError(professionalBufferAError);

    const { error: serviceBufferBError } = await admin
      .from('services')
      .update({ buffer_minutes: 5 })
      .eq('id', shopB.serviceId)
      .eq('barbershop_id', shopB.id);
    assert.ifError(serviceBufferBError);
    const { error: professionalBufferBError } = await admin
      .from('professionals')
      .update({ buffer_minutes: null })
      .eq('id', shopB.professionalId)
      .eq('barbershop_id', shopB.id);
    assert.ifError(professionalBufferBError);

    const bookingA = await createPublicBooking(
      pageA,
      shopA,
      date,
      '10:00',
      'a-main',
      false,
    );
    const bookingB = await createPublicBooking(
      pageB,
      shopB,
      date,
      '10:00',
      'b-main',
      false,
    );
    const { data: overrideBooking, error: overrideBookingError } = await admin
      .from('appointments')
      .select('duration_minutes,buffer_minutes')
      .eq('id', bookingA.booking.id)
      .eq('barbershop_id', shopA.id)
      .single();
    assert.ifError(overrideBookingError);
    assert.equal(Number(overrideBooking.duration_minutes), 30);
    assert.equal(Number(overrideBooking.buffer_minutes), 20);

    const { data: inheritedBooking, error: inheritedBookingError } = await admin
      .from('appointments')
      .select('duration_minutes,buffer_minutes')
      .eq('id', bookingB.booking.id)
      .eq('barbershop_id', shopB.id)
      .single();
    assert.ifError(inheritedBookingError);
    assert.equal(Number(inheritedBooking.duration_minutes), 30);
    assert.equal(Number(inheritedBooking.buffer_minutes), 5);

    const { error: zeroOverrideError } = await admin
      .from('professionals')
      .update({ buffer_minutes: 0 })
      .eq('id', shopA.professionalId)
      .eq('barbershop_id', shopA.id);
    assert.ifError(zeroOverrideError);
    const { data: preservedSnapshot, error: preservedSnapshotError } =
      await admin
        .from('appointments')
        .select('buffer_minutes')
        .eq('id', bookingA.booking.id)
        .eq('barbershop_id', shopA.id)
        .single();
    assert.ifError(preservedSnapshotError);
    assert.equal(
      Number(preservedSnapshot.buffer_minutes),
      20,
      'Changing a professional buffer must not rewrite an existing appointment capacity snapshot.',
    );

    const zeroOverrideBooking = await createPublicBooking(
      pageA,
      shopA,
      date,
      '11:00',
      'a-zero-buffer',
      false,
    );
    const { data: zeroSnapshot, error: zeroSnapshotError } = await admin
      .from('appointments')
      .select('buffer_minutes')
      .eq('id', zeroOverrideBooking.booking.id)
      .eq('barbershop_id', shopA.id)
      .single();
    assert.ifError(zeroSnapshotError);
    assert.equal(Number(zeroSnapshot.buffer_minutes), 0);
    report(
      'Public booking snapshots professional buffer overrides (20 min), explicit zero and service inheritance (5 min).',
    );
    const appointmentA = bookingA.booking.id;
    const appointmentB = bookingB.booking.id;

    const portalCustomer = await createIdentity('client', 'customer-portal');
    const portalBooking = await createPublicBooking(
      pageA,
      shopA,
      date,
      '14:00',
      'portal',
      false,
    );
    const portalEmail = portalCustomer.email;
    createdPortalEmails.add(portalEmail);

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
      typeof portalCode === 'string' && /^\d{8}$/.test(portalCode),
      'Supabase Auth did not generate the configured eight-digit customer OTP.',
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
      await api(pageA, 'POST', '/api/customer-portal/session', undefined, {
        Authorization: 'Bearer ' + verifiedCustomerAuth.session.accessToken,
        'x-supabase-refresh-token': verifiedCustomerAuth.session.refreshToken,
      }),
      200,
      'Create customer portal session after Auth verification',
    );
    assert.equal(portalSession.email, portalEmail);
    assert.ok(portalSession.sessionToken);
    const portalHeaders = {
      Authorization: 'Bearer ' + portalSession.sessionToken,
    };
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
      [
        ...(portalAppointments.upcoming ?? []),
        ...(portalAppointments.past ?? []),
      ].some((appointment) => appointment.id === portalBooking.booking.id),
      'Customer portal must return the authenticated customer own booking.',
    );
    const portalAppointmentAvailability = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/customer-portal/appointments/' +
          portalBooking.booking.id +
          '?date=' +
          encodeURIComponent(date),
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
        '?date=' +
        encodeURIComponent(date),
      undefined,
      portalHeaders,
    );
    assertStatus(
      crossTenantPortalRead,
      404,
      'Customer portal tenant isolation',
    );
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
    report(
      'Customer portal Supabase Auth OTP, own-booking access, cross-tenant denial, reschedule and cancellation passed.',
    );

    const overlappingBooking = await api(pageA, 'POST', '/api/bookings', {
      shopId: shopA.shopId,
      service: shopA.serviceId,
      date,
      slot: '10:00',
      professionalId: shopA.professionalId,
      customerName: 'Cliente E2E Conflito ' + runId,
      customerPhone: '912345678',
      customerEmail: 'conflict-' + runId + '@e2e.invalid',
      customerTermsAccepted: true,
      customerBirthDate: '1990-02-03',
    });
    assertStatus(
      overlappingBooking,
      409,
      'Overlapping public booking conflict',
    );

    await assertTenantCannotAccess(pageB, appointmentA, 'Tenant B owner');
    await assertTenantCannotAccess(pageA, appointmentB, 'Tenant A owner');

    const staffActivityPageA = await newPage(browser);
    const staffActivityPageB = await newPage(browser);
    await login(staffActivityPageA, staffLink, '/dashboard');
    await login(staffActivityPageB, staffTenantB, '/dashboard');
    const staffBCrossTenantActivity = await api(
      staffActivityPageB,
      'GET',
      '/api/appointments/' + appointmentA + '/activity',
    );
    assert.ok(
      [403, 404].includes(staffBCrossTenantActivity.status),
      'Tenant B staff must not read Tenant A appointment activity.',
    );
    const staffACrossTenantActivity = await api(
      staffActivityPageA,
      'GET',
      '/api/appointments/' + appointmentB + '/activity',
    );
    assert.ok(
      [403, 404].includes(staffACrossTenantActivity.status),
      'Tenant A staff must not read Tenant B appointment activity.',
    );
    const { data: unchangedA, error: unchangedError } = await admin
      .from('appointments')
      .select('status,date_hour,barbershop_id')
      .eq('id', appointmentA)
      .maybeSingle();
    assert.ifError(unchangedError);
    assert.equal(unchangedA && unchangedA.barbershop_id, shopA.id);
    assert.equal(unchangedA && unchangedA.date_hour.slice(11, 16), '10:00');
    report(
      'Booking records are isolated in both directions across two tenants.',
    );

    // 11:00 is deliberately occupied by the explicit-zero-buffer fixture above.
    // Move to the next free slot so this lifecycle assertion tests rescheduling,
    // not the expected database overlap constraint.
    const rescheduled = await api(
      pageA,
      'PATCH',
      '/api/appointments/' + appointmentA + '/reschedule',
      {
        date,
        time: '11:30',
        reason: 'E2E owner reschedule lifecycle validation',
      },
    );
    const rescheduleResult = assertStatus(
      rescheduled,
      200,
      'Owner reschedules pending booking',
    );
    assert.equal(rescheduleResult.success, true);

    const confirmed = await api(
      pageA,
      'POST',
      '/api/appointments/' + appointmentA + '/confirm',
    );
    const confirmedResult = assertStatus(
      confirmed,
      200,
      'Owner confirms booking',
    );
    assert.equal(confirmedResult.success, true);

    const completed = await api(
      pageA,
      'POST',
      '/api/appointments/' + appointmentA + '/complete',
      {
        paymentMethod: 'cash',
        descriptionProducts: '',
        valueProducts: 0,
      },
    );
    const completedResult = assertStatus(
      completed,
      200,
      'Owner completes appointment',
    );
    assert.equal(completedResult.success, true);

    const { data: finalAppointment, error: finalError } = await admin
      .from('appointments')
      .select('status,date_hour,client_id')
      .eq('id', appointmentA)
      .eq('barbershop_id', shopA.id)
      .maybeSingle();
    assert.ifError(finalError);
    assert.equal(finalAppointment && finalAppointment.status, 'completed');
    assert.equal(
      finalAppointment && finalAppointment.date_hour.slice(11, 16),
      '11:30',
    );
    assert.ok(
      finalAppointment?.client_id,
      'Completed public booking must be linked to a CRM client profile.',
    );

    const crmInsights = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/crm/clients/' + finalAppointment.client_id + '/insights',
      ),
      200,
      'Read CRM visit insights for own tenant client',
    );
    assert.equal(crmInsights.insights?.completedVisitCount, 1);
    assert.equal(crmInsights.insights?.returnStatus, 'insufficient_data');
    assert.equal(crmInsights.insights?.medianIntervalDays, null);
    assert.ok(Array.isArray(crmInsights.insights?.topProducts));
    const crossTenantCrmInsights = await api(
      pageB,
      'GET',
      '/api/crm/clients/' + finalAppointment.client_id + '/insights',
    );
    assertStatus(
      crossTenantCrmInsights,
      404,
      'CRM visit insights tenant isolation',
    );
    report(
      'CRM insights return insufficient-data state honestly and enforce cross-tenant denial.',
    );
    const referencePhotosUrl =
      '/api/crm/clients/' + finalAppointment.client_id + '/reference-photos';
    const emptyReferencePhotos = assertStatus(
      await api(pageA, 'GET', referencePhotosUrl),
      200,
      'Read CRM reference photos for own tenant client',
    );
    assert.equal(emptyReferencePhotos.consentGranted, false);
    assert.deepEqual(emptyReferencePhotos.photos, []);

    const noConsentUpload = await pageA.evaluate(async (path) => {
      const formData = new FormData();
      formData.set('consentConfirmed', 'false');
      formData.set('consentMethod', 'verbal');
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        body: formData,
      });
      return { status: response.status };
    }, referencePhotosUrl);
    assert.equal(
      noConsentUpload.status,
      400,
      'Reference photo upload must require explicit consent.',
    );

    const firstReferenceUpload = await uploadCRMReferencePhoto(
      pageA,
      referencePhotosUrl,
    );
    assert.equal(
      firstReferenceUpload.status,
      201,
      'Reference photo upload with explicit consent must succeed: ' +
        JSON.stringify(firstReferenceUpload.data),
    );
    const firstReferencePhotoId = firstReferenceUpload.data?.photo?.id;
    assert.ok(
      firstReferencePhotoId,
      'Reference photo metadata ID must be returned.',
    );

    const storedReferencePhotos = assertStatus(
      await api(pageA, 'GET', referencePhotosUrl),
      200,
      'Read consented CRM reference photos',
    );
    assert.equal(storedReferencePhotos.consentGranted, true);
    assert.equal(storedReferencePhotos.consent?.method, 'verbal');
    assert.equal(storedReferencePhotos.photos.length, 1);
    assert.ok(storedReferencePhotos.photos[0].signedUrl);
    assert.ok(
      !storedReferencePhotos.photos[0].signedUrl.includes('/object/public/'),
    );

    const crossTenantReferencePhotos = await api(
      pageB,
      'GET',
      referencePhotosUrl,
    );
    assertStatus(
      crossTenantReferencePhotos,
      404,
      'CRM reference photo tenant isolation',
    );
    const crossTenantPhotoDelete = await api(
      pageB,
      'DELETE',
      referencePhotosUrl + '/' + firstReferencePhotoId,
    );
    assertStatus(
      crossTenantPhotoDelete,
      404,
      'CRM reference photo deletion tenant isolation',
    );

    assertStatus(
      await api(
        pageA,
        'DELETE',
        referencePhotosUrl + '/' + firstReferencePhotoId,
      ),
      200,
      'Delete own CRM reference photo',
    );
    const afterPhotoDelete = assertStatus(
      await api(pageA, 'GET', referencePhotosUrl),
      200,
      'Read CRM reference photos after single deletion',
    );
    assert.equal(afterPhotoDelete.photos.length, 0);
    assert.equal(afterPhotoDelete.consentGranted, true);

    const secondReferenceUpload = await uploadCRMReferencePhoto(
      pageA,
      referencePhotosUrl,
    );
    assert.equal(
      secondReferenceUpload.status,
      201,
      'Second photo upload with active consent must succeed.',
    );
    const withdrawal = assertStatus(
      await api(pageA, 'DELETE', referencePhotosUrl),
      200,
      'Withdraw CRM reference photo consent and delete all images',
    );
    assert.equal(withdrawal.withdrawn, true);
    assert.equal(withdrawal.deletedCount, 1);
    const afterWithdrawal = assertStatus(
      await api(pageA, 'GET', referencePhotosUrl),
      200,
      'Read CRM reference photos after consent withdrawal',
    );
    assert.equal(afterWithdrawal.consentGranted, false);
    assert.deepEqual(afterWithdrawal.photos, []);

    report(
      'CRM reference photos require explicit consent, use private signed URLs, enforce tenant isolation, and delete on withdrawal.',
    );
    const exportJson = assertStatus(
      await api(pageA, 'GET', '/api/barbershops/data-export?format=json'),
      200,
      'Owner downloads complete barbershop JSON export',
    );
    assert.equal(exportJson.scope, 'barbershop');
    assert.equal(exportJson.barbershopId, shopA.id);
    assert.ok(
      exportJson.data?.clients?.some(
        (client) => client.id === finalAppointment.client_id,
      ),
      'JSON export must include this tenant CRM client.',
    );
    assert.ok(
      exportJson.data?.appointments?.some((item) => item.id === appointmentA),
      'JSON export must include this tenant appointment.',
    );
    const serializedExport = JSON.stringify(exportJson);
    for (const privateField of [
      'management_token',
      'token_hash',
      'code_hash',
      'auth_user_id',
      'storage_path',
      'stripe_customer_id',
      'service_role_key',
    ]) {
      assert.ok(
        !serializedExport.includes(privateField),
        'JSON export must never include private field ' + privateField,
      );
    }
    assert.ok(Array.isArray(exportJson.privacy?.sensitiveFieldsRemoved));

    const originalClient = await admin
      .from('users')
      .select('name_complete')
      .eq('id', finalAppointment.client_id)
      .eq('barbershop_id', shopA.id)
      .maybeSingle();
    assert.ifError(originalClient.error);
    assert.ok(originalClient.data?.name_complete);
    const formulaName = '=HYPERLINK("https://example.invalid","Open")';
    const { error: formulaUpdateError } = await admin
      .from('users')
      .update({ name_complete: formulaName })
      .eq('id', finalAppointment.client_id)
      .eq('barbershop_id', shopA.id);
    assert.ifError(formulaUpdateError);

    const clientsCsv = await pageA.evaluate(async () => {
      const response = await fetch(
        '/api/barbershops/data-export?format=csv&resource=clients',
        {
          credentials: 'same-origin',
          cache: 'no-store',
        },
      );
      const bytes = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        contentType: response.headers.get('content-type'),
        disposition: response.headers.get('content-disposition'),
        hasUtf8Bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
        body: new TextDecoder().decode(bytes),
      };
    });
    assert.equal(clientsCsv.status, 200);
    assert.ok(clientsCsv.contentType?.includes('text/csv'));
    assert.ok(clientsCsv.disposition?.includes('.csv'));
    assert.equal(clientsCsv.hasUtf8Bom, true);
    assert.ok(
      clientsCsv.body.includes("'=HYPERLINK("),
      'CSV export must neutralise spreadsheet formula injection.',
    );

    const { error: restoreClientError } = await admin
      .from('users')
      .update({ name_complete: originalClient.data.name_complete })
      .eq('id', finalAppointment.client_id)
      .eq('barbershop_id', shopA.id);
    assert.ifError(restoreClientError);

    const invalidCsvResource = await api(
      pageA,
      'GET',
      '/api/barbershops/data-export?format=csv&resource=unlisted_table',
    );
    assertStatus(invalidCsvResource, 400, 'Reject arbitrary CSV table names');

    const crossTenantExport = assertStatus(
      await api(pageB, 'GET', '/api/barbershops/data-export?format=json'),
      200,
      'Owner exports only their own barbershop data',
    );
    assert.equal(crossTenantExport.barbershopId, shopB.id);
    assert.ok(
      !JSON.stringify(crossTenantExport).includes(finalAppointment.client_id),
    );

    const staffExportPage = await newPage(browser);
    await login(staffExportPage, staffLink, '/dashboard');
    const staffExportDenied = await api(
      staffExportPage,
      'GET',
      '/api/barbershops/data-export?format=json',
    );
    assertStatus(
      staffExportDenied,
      403,
      'Staff cannot export full barbershop data',
    );

    const { data: exportAuditRows, error: exportAuditError } = await admin
      .from('barbershop_data_exports')
      .select('export_format,resource,record_count,file_size_bytes')
      .eq('barbershop_id', shopA.id)
      .eq('actor_user_id', ownerA.id);
    assert.ifError(exportAuditError);
    assert.ok(
      exportAuditRows?.some(
        (row) => row.export_format === 'json' && row.resource === 'all',
      ),
    );
    assert.ok(
      exportAuditRows?.some(
        (row) => row.export_format === 'csv' && row.resource === 'clients',
      ),
    );
    assert.ok(exportAuditRows?.every((row) => row.file_size_bytes > 0));
    report(
      'GDPR-aware JSON/CSV export is owner-only, tenant-scoped, audited and formula-safe.',
    );

    const staffOwnActivityPage = await newPage(browser);
    await login(staffOwnActivityPage, staffLink, '/dashboard');
    const activityA = await api(
      staffOwnActivityPage,
      'GET',
      '/api/appointments/' + appointmentA + '/activity',
    );
    const activityResult = assertStatus(
      activityA,
      200,
      'Staff reads own tenant activity',
    );
    assert.ok(Array.isArray(activityResult.events));
    report(
      'Pending booking → reschedule → confirmation → completion passed for owner and staff.',
    );

    const cancellable = await createPublicBooking(
      pageA,
      shopA,
      date,
      '14:00',
      'a-cancel',
      false,
    );
    const cancelled = await api(
      pageA,
      'DELETE',
      '/api/appointments/' + cancellable.booking.id + '/cancel',
    );
    const cancelledResult = assertStatus(
      cancelled,
      200,
      'Owner cancels another booking',
    );
    assert.equal(cancelledResult.success, true);
    const { data: cancelledRow, error: cancelledError } = await admin
      .from('appointments')
      .select('status')
      .eq('id', cancellable.booking.id)
      .maybeSingle();
    assert.ifError(cancelledError);
    assert.equal(cancelledRow && cancelledRow.status, 'cancelled');
    // Late cancellation classification is manual and only available once a
    // cancellation has already been persisted. It must not change its status.
    const lateCancellation = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/appointments/' + cancellable.booking.id + '/attendance',
        {
          outcome: 'late_cancelled',
          note: 'Cliente cancelou pouco antes da hora marcada.',
        },
      ),
      200,
      'Owner manually classifies an already cancelled booking as late',
    );
    assert.equal(lateCancellation.success, true);
    assert.equal(lateCancellation.attendance?.outcome, 'late_cancelled');
    const { data: lateCancelledStatus, error: lateCancelledStatusError } =
      await admin
        .from('appointments')
        .select('status')
        .eq('id', cancellable.booking.id)
        .eq('barbershop_id', shopA.id)
        .single();
    assert.ifError(lateCancelledStatusError);
    assert.equal(lateCancelledStatus.status, 'cancelled');

    const lateCancellationActivity = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/appointments/' + cancellable.booking.id + '/activity',
      ),
      200,
      'Read late-cancellation audit history',
    );
    assert.equal(
      lateCancellationActivity.attendance?.outcome,
      'late_cancelled',
    );
    assert.ok(
      lateCancellationActivity.events.some(
        (event) =>
          event.action === 'appointment.attendance_classified' &&
          event.metadata?.outcome === 'late_cancelled' &&
          event.metadata?.reason ===
            'Cliente cancelou pouco antes da hora marcada.',
      ),
    );

    const noShowDateValue = new Date(date + 'T12:00:00');
    noShowDateValue.setDate(noShowDateValue.getDate() + 7);
    while (noShowDateValue.getDay() === 0)
      noShowDateValue.setDate(noShowDateValue.getDate() + 1);
    const noShowDate = [
      noShowDateValue.getFullYear(),
      String(noShowDateValue.getMonth() + 1).padStart(2, '0'),
      String(noShowDateValue.getDate()).padStart(2, '0'),
    ].join('-');
    const noShow = await createPublicBooking(
      pageA,
      shopA,
      noShowDate,
      '15:00',
      'a-no-show',
      false,
    );
    const noShowConfirmed = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/appointments/' + noShow.booking.id + '/confirm',
      ),
      200,
      'Confirm booking before a no-show decision',
    );
    assert.equal(noShowConfirmed.success, true);

    const prematureNoShow = await api(
      pageA,
      'POST',
      '/api/appointments/' + noShow.booking.id + '/attendance',
      { outcome: 'no_show', note: 'Tentativa antes da hora marcada.' },
    );
    assertStatus(
      prematureNoShow,
      409,
      'No-show cannot be recorded before the booking time',
    );

    const pastStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: pastAppointment, error: pastAppointmentError } = await admin
      .from('appointments')
      .update({ date_hour: pastStart })
      .eq('id', noShow.booking.id)
      .eq('barbershop_id', shopA.id)
      .eq('status', 'scheduled')
      .select('id,status,date_hour')
      .maybeSingle();
    assert.ifError(pastAppointmentError);
    assert.ok(pastAppointment && pastAppointment.status === 'scheduled');

    const noShowClassification = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/appointments/' + noShow.booking.id + '/attendance',
        {
          outcome: 'no_show',
          note: 'Cliente não compareceu nem contactou a barbearia.',
        },
      ),
      200,
      'Owner manually records a no-show after its scheduled time',
    );
    assert.equal(noShowClassification.attendance?.outcome, 'no_show');

    const duplicateNoShow = await api(
      pageA,
      'POST',
      '/api/appointments/' + noShow.booking.id + '/attendance',
      { outcome: 'no_show', note: 'Duplicação da classificação.' },
    );
    assertStatus(duplicateNoShow, 409, 'Duplicate attendance classification');

    const noShowActivity = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/appointments/' + noShow.booking.id + '/activity',
      ),
      200,
      'Read manual no-show audit history',
    );
    assert.equal(noShowActivity.attendance?.outcome, 'no_show');
    assert.equal(
      noShowActivity.attendance?.note,
      'Cliente não compareceu nem contactou a barbearia.',
    );
    assert.ok(
      noShowActivity.events.some(
        (event) =>
          event.action === 'appointment.attendance_classified' &&
          event.metadata?.outcome === 'no_show',
      ),
    );

    const crossTenantAttendance = await api(
      pageB,
      'POST',
      '/api/appointments/' + noShow.booking.id + '/attendance',
      { outcome: 'no_show', note: 'Tentativa cross-tenant.' },
    );
    assert.ok([403, 404].includes(crossTenantAttendance.status));

    const removedNoShow = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/appointments/' + noShow.booking.id + '/attendance',
        {
          outcome: 'remove',
          note: 'Revisão manual: classificação removida após validação.',
        },
      ),
      200,
      'Owner removes an incorrect no-show classification with an audit reason',
    );
    assert.equal(removedNoShow.attendance, null);

    const correctedActivity = assertStatus(
      await api(
        pageA,
        'GET',
        '/api/appointments/' + noShow.booking.id + '/activity',
      ),
      200,
      'Read attendance correction history',
    );
    assert.equal(correctedActivity.attendance, null);
    assert.ok(
      correctedActivity.events.some(
        (event) =>
          event.action === 'appointment.attendance_classified' &&
          event.metadata?.outcome === 'no_show',
      ),
    );
    assert.ok(
      correctedActivity.events.some(
        (event) =>
          event.action === 'appointment.attendance_classification_removed' &&
          event.metadata?.previousOutcome === 'no_show' &&
          event.metadata?.reason ===
            'Revisão manual: classificação removida após validação.',
      ),
    );
    const { data: noShowStatus, error: noShowStatusError } = await admin
      .from('appointments')
      .select('status')
      .eq('id', noShow.booking.id)
      .eq('barbershop_id', shopA.id)
      .single();
    assert.ifError(noShowStatusError);
    assert.equal(noShowStatus.status, 'scheduled');

    report(
      'Manual no-show and late-cancellation classifications, required reasons, tenant isolation and correction audit passed without changing appointment statuses.',
    );

    const prepayment = await createPublicBooking(
      pageA,
      shopA,
      date,
      '16:00',
      'a-mbway',
      true,
    );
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

    const seriesOne = await createPublicBooking(
      pageA,
      shopA,
      date,
      '17:00',
      'series-one',
      false,
    );
    const seriesTwo = await createPublicBooking(
      pageA,
      shopA,
      date,
      '18:00',
      'series-two',
      false,
    );
    const recurrenceSeriesId = randomUUID();
    const { error: seriesLinkError } = await admin
      .from('appointments')
      .update({ recurrence_series_id: recurrenceSeriesId })
      .eq('barbershop_id', shopA.id)
      .in('id', [seriesOne.booking.id, seriesTwo.booking.id]);
    assert.ifError(seriesLinkError);
    const seriesCancellation = assertStatus(
      await api(
        pageA,
        'POST',
        '/api/appointments/' + seriesOne.booking.id + '/cancel-series',
        {
          scope: 'all',
        },
      ),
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
    assert.ok(
      cancelledSeries.every(
        (appointment) => appointment.status === 'cancelled',
      ),
    );
    report(
      'Recurring series cancellation updates every active occurrence without sending individual emails.',
    );

    console.log('E2E_RESULT ' + JSON.stringify({ runId, passed }));
  } finally {
    await Promise.allSettled(
      realtimeChannels.map((subscription) =>
        subscription.client.removeChannel(subscription.channel),
      ),
    );
    await Promise.allSettled(
      [...realtimeClients].map((client) => client.auth.signOut()),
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
        if (profile.barbershop_id)
          createdBarbershopIds.add(profile.barbershop_id);
      }
    }

    for (const email of createdPortalEmails) {
      const [verificationCleanup, sessionCleanup] = await Promise.all([
        admin.from('booking_portal_verifications').delete().eq('email', email),
        admin.from('booking_portal_sessions').delete().eq('email', email),
      ]);
      if (verificationCleanup.error || sessionCleanup.error) {
        console.error(
          'E2E cleanup failed for synthetic customer portal records.',
        );
      }
    }

    for (const barbershopId of createdBarbershopIds) {
      // Use the same verified, transaction-scoped purge path as production.
      // Direct parent DELETE is intentionally blocked by immutable tenant audit ledgers.
      const { data: shop, error: shopLookupError } = await admin
        .from('barbershops')
        .select('created_by')
        .eq('id', barbershopId)
        .maybeSingle();
      if (shopLookupError || !shop?.created_by) {
        console.error(
          'E2E cleanup failed to resolve synthetic tenant owner (' +
            (shopLookupError?.code || 'owner_not_found') +
            ').',
        );
        continue;
      }

      const actorId = shop.created_by;
      const { data: owner, error: ownerLookupError } = await admin
        .from('users')
        .select('email')
        .eq('id', actorId)
        .maybeSingle();
      if (ownerLookupError || !owner?.email) {
        console.error(
          'E2E cleanup failed to resolve synthetic tenant owner email (' +
            (ownerLookupError?.code || 'email_not_found') +
            ').',
        );
        continue;
      }

      const purgeCode = 'E2E-' + runId + '-' + barbershopId;
      const codeHash = createHmac('sha256', process.env.RATE_LIMIT_SECRET)
        .update(purgeCode)
        .digest('hex');
      const { error: verificationInsertError } = await admin
        .from('barbershop_deletion_verifications')
        .insert({
          barbershop_id: barbershopId,
          user_id: actorId,
          email: owner.email,
          code_hash: codeHash,
          expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        });
      if (verificationInsertError) {
        console.error(
          'E2E cleanup failed to create synthetic verification (' +
            (verificationInsertError.code || 'unknown') +
            ': ' +
            (verificationInsertError.message || 'unknown') +
            ').',
        );
        continue;
      }

      const { data: purgeResult, error: purgeError } = await admin.rpc(
        'delete_barbershop_after_verification',
        {
          p_barbershop_id: barbershopId,
          p_actor_user_id: actorId,
          p_code_hash: codeHash,
        },
      );
      if (purgeError || purgeResult !== 'DELETED') {
        console.error(
          'E2E cleanup failed for synthetic barbershop (' +
            (purgeError?.code || purgeResult || 'unknown') +
            ': ' +
            (purgeError?.message || 'verified_purge_rejected') +
            ').',
        );
      }
    }
    for (const userId of userIds) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error)
        console.error(
          'E2E cleanup failed for synthetic Auth user (' +
            (createdAuthUserLabels.get(userId) || 'unknown-label') +
            '; code=' +
            (error.code || error.status || error.name || 'unknown') +
            '; message=' +
            (error.message || 'unknown') +
            ').',
        );
    }
  }
}

await main();
