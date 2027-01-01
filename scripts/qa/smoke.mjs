import process from 'node:process';

const baseUrl = (process.env.QA_BASE_URL || 'http://127.0.0.1:3000').replace(
  /\/$/,
  '',
);
const usesCiPlaceholderSupabase =
  process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://ci.invalid.supabase.co' &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === 'ci-anon-key-placeholder';

const routes = [
  '/',
  '/login',
  '/plans',
  '/software-gestao-barbearia',
  '/agenda-online-barbearia',
  '/api/health',
  '/api/health/database',
  '/status',
  '/api/public/status',
  '/dashboard',
  '/dashboard/agenda',
  '/dashboard/clientes',
  '/dashboard/servicos',
  '/dashboard/equipa',
  '/dashboard/automations',
  '/dashboard/settings',
  '/dashboard/billing',
];

const expectedPrivateRedirects = new Set([
  '/dashboard',
  '/dashboard/agenda',
  '/dashboard/clientes',
  '/dashboard/servicos',
  '/dashboard/equipa',
  '/dashboard/automations',
  '/dashboard/settings',
  '/dashboard/billing',
]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function checkRoute(route) {
  const response = await fetch(`${baseUrl}${route}`, {
    redirect: 'manual',
    // An unknown cookie selects the per-request render, whose nonce contract is
    // checked here. qa:security-hardening-followup covers the cached copy.
    headers: { 'User-Agent': 'Silentra-QA-Smoke/1.0', Cookie: 'silentra_qa=1' },
  });

  const location = response.headers.get('location');
  const allowedRedirect = expectedPrivateRedirects.has(route) && location;

  const expectedCiDatabaseFailure =
    route === '/api/health/database' &&
    usesCiPlaceholderSupabase &&
    response.status === 503;

  assert(
    response.status < 500 || expectedCiDatabaseFailure,
    `${route}: respondeu ${response.status}`,
  );

  assert(
    response.status === 200 ||
      allowedRedirect ||
      expectedCiDatabaseFailure ||
      (response.status >= 300 && response.status < 400),
    `${route}: estado inesperado ${response.status}${location ? ` -> ${location}` : ''}`,
  );

  if (route === '/') {
    const csp = response.headers.get('content-security-policy') ?? '';
    const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
    assert(
      Boolean(nonce) && csp.includes("'strict-dynamic'"),
      '/: Content-Security-Policy nonce/strict-dynamic ausente',
    );
    assert(
      csp.includes("script-src-attr 'none'") &&
        csp.includes("object-src 'none'") &&
        csp.includes("base-uri 'self'"),
      '/: Content-Security-Policy sem as diretivas de proteção base',
    );
    assert(
      response.headers.get('x-frame-options') !== 'DENY' &&
        !csp.includes("frame-ancestors 'none'"),
      '/: a homepage não deve perder a possibilidade de embed apenas por CSP',
    );
    assert(
      (response.headers.get('cache-control') ?? '').includes('no-store'),
      '/: HTML com nonce não pode ser partilhado em cache',
    );

    const html = await response.text();
    const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
    const executableScriptsWithoutNonce = scripts.filter(
      ([, attributes]) => !/\bnonce\s*=/.test(attributes),
    );
    assert(
      executableScriptsWithoutNonce.length === 0,
      '/: existem scripts sem nonce no HTML, incluindo scripts de hidratação',
    );
    assert(
      html.includes('id="google-consent-mode-bootstrap"') &&
        html.includes('id="marketplace-tracking-token-bootstrap"') &&
        html.includes('id="global-session-cache-reset"'),
      '/: scripts de bootstrap esperados não foram renderizados',
    );
  }

  if (
    route === '/plans' ||
    route === '/software-gestao-barbearia' ||
    route === '/agenda-online-barbearia'
  ) {
    const html = await response.text();
    const structuredDataScripts = [
      ...html.matchAll(/<script type="application\/ld\+json"([^>]*)>/gi),
    ];
    assert(
      structuredDataScripts.length > 0,
      route + ': JSON-LD structured data is missing',
    );
    assert(
      structuredDataScripts.every(([, attributes]) =>
        /\bnonce\s*=/.test(attributes),
      ),
      route + ': JSON-LD script does not carry the request nonce',
    );
  }

  if (route === '/api/public/status') {
    assert(response.status === 200, '/api/public/status: esperado 200');
    const payload = await response.json();
    assert(payload?.ok === true, '/api/public/status: payload inválido');
    assert(
      Array.isArray(payload?.components),
      '/api/public/status: componentes em falta',
    );
    assert(
      payload.components.length === 2,
      '/api/public/status: devem existir apenas dois componentes',
    );
    assert(
      payload.components.some((item) => item.id === 'api'),
      '/api/public/status: APIs da Silentra em falta',
    );
    assert(
      payload.components.some((item) => item.id === 'database'),
      '/api/public/status: base de dados em falta',
    );
  }

  if (route === '/api/health/database') {
    const payload = await response.json();
    const cacheControl = response.headers.get('cache-control') ?? '';
    assert(
      cacheControl.includes('no-store'),
      '/api/health/database: resposta deve ser no-store',
    );

    if (usesCiPlaceholderSupabase) {
      assert(
        response.status === 503 &&
          payload?.ok === false &&
          payload?.status === 'unhealthy',
        '/api/health/database: com credenciais CI fictícias deve indicar unhealthy/503',
      );
    } else {
      assert(
        response.status === 200,
        `/api/health/database: esperado 200, recebido ${response.status}`,
      );
      assert(payload?.ok === true, '/api/health/database: payload inválido');
      assert(payload?.status === 'healthy', '/api/health/database: status inválido');
    }
  }

  if (route === '/status') {
    assert(response.status === 307, `/status: esperado redirect 307, recebido ${response.status}`);
    assert(
      location === 'https://status.silentra.me' ||
        location === 'https://status.silentra.me/',
      `/status: destino inesperado ${location ?? '(em falta)'}`,
    );
  }

  if (route === '/api/health') {
    assert(
      response.status === 200,
      `/api/health: esperado 200, recebido ${response.status}`,
    );
    const payload = await response.json();
    assert(payload?.ok === true, '/api/health: payload inválido');
    assert(payload?.status === 'healthy', '/api/health: status inválido');
  }

  return { route, status: response.status, location };
}

async function main() {
  console.log(`Smoke QA: ${baseUrl}`);

  const results = [];
  for (const route of routes) {
    try {
      results.push(await checkRoute(route));
      const result = results.at(-1);
      console.log(
        `✓ ${result.route} (${result.status})${result.location ? ` -> ${result.location}` : ''}`,
      );
    } catch (error) {
      console.error(
        `✕ ${route}: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    }
  }

  if (process.exitCode === 1) throw new Error('Smoke QA falhou.');

  console.log(`\n${results.length}/${routes.length} rotas verificadas.`);
}

await main();
