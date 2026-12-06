import process from 'node:process';

const baseUrl = (process.env.QA_BASE_URL || 'http://127.0.0.1:3000').replace(
  /\/$/,
  '',
);

const routes = [
  '/',
  '/login',
  '/api/health',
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
    headers: { 'User-Agent': 'Silentra-QA-Smoke/1.0' },
  });

  const location = response.headers.get('location');
  const allowedRedirect = expectedPrivateRedirects.has(route) && location;

  assert(response.status < 500, `${route}: respondeu ${response.status}`);

  assert(
    response.status === 200 ||
      allowedRedirect ||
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
        csp.includes("frame-ancestors 'self'"),
      '/: Content-Security-Policy não restringe handlers inline e framing',
    );
    const trustedTypesReportOnly =
      response.headers.get('content-security-policy-report-only') ?? '';
    assert(
      trustedTypesReportOnly.includes("require-trusted-types-for 'script'") &&
        trustedTypesReportOnly.includes('trusted-types nextjs nextjs#bundler'),
      '/: Trusted Types deve estar em Report-Only enquanto React não suporta enforcement em segurança',
    );
    assert(
      response.headers.get('x-frame-options') === 'SAMEORIGIN',
      '/: X-Frame-Options SAMEORIGIN ausente',
    );
    assert(
      (response.headers.get('cache-control') ?? '').includes('no-store'),
      '/: HTML com nonce não pode ser partilhado em cache',
    );

    const html = await response.text();
    assert(
      html.includes(`id="google-consent-mode-bootstrap" nonce="${nonce}"`) &&
        html.includes(`id="marketplace-tracking-token-bootstrap" nonce="${nonce}"`) &&
        html.includes(`nonce="${nonce}"`),
      '/: scripts inline não receberam o nonce do pedido',
    );
    const scripts = [...html.matchAll(/<script\\b([^>]*)>/gi)];
    const executableInlineScriptsWithoutNonce = scripts.filter(([, attributes]) => {
      const isExternal = /\\bsrc\\s*=/.test(attributes);
      const hasNonce = /\\bnonce\\s*=/.test(attributes);
      return !isExternal && !hasNonce;
    });
    assert(
      executableInlineScriptsWithoutNonce.length === 0,
      '/: existem scripts inline sem nonce, incluindo scripts de hidratação',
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
