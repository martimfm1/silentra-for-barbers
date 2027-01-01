import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  buildCachedPageCsp,
  isPublicPageCacheable,
  servesDefaultPublicPage,
} from '../../lib/public-page-cache';

const request = (headers: Record<string, string> = {}, url = '/', method = 'GET') =>
  new NextRequest(`https://barbers.silentra.me${url}`, { headers, method });
const consent = (analytics: boolean, marketing: boolean) =>
  `silentra_cookie_consent=${encodeURIComponent(
    JSON.stringify({
      version: 4,
      necessary: true,
      analytics,
      marketing,
      updatedAt: '2027-01-01T00:00:00.000Z',
    }),
  )}`;

// Only the default, anonymous page may come from the cache.
for (const headers of [
  {},
  { cookie: 'locale=pt' },
  { cookie: consent(false, false) },
] as Record<string, string>[]) {
  assert.equal(servesDefaultPublicPage(request(headers)), true);
}
for (const headers of [
  { cookie: 'locale=en' },
  { cookie: 'sb-project-auth-token=value' },
  { cookie: 'locale=pt; sb-project-auth-token.0=value' },
  { cookie: 'unknown=1' },
  { cookie: consent(true, false) },
  { cookie: consent(false, true) },
  { authorization: 'Bearer value' },
  { rsc: '1' },
  { 'next-action': 'value' },
] as Record<string, string>[]) {
  assert.equal(servesDefaultPublicPage(request(headers)), false);
}
assert.equal(servesDefaultPublicPage(request({}, '/?_rsc=a')), false);
assert.equal(servesDefaultPublicPage(request({}, '/?sem-cache=1')), false);
assert.equal(servesDefaultPublicPage(request({}, '/', 'POST')), false);

for (const path of ['/', '/plans', '/guias/reduzir-faltas-barbearia']) {
  assert.equal(isPublicPageCacheable(path), true);
}
for (const path of [
  '/login',
  '/registo',
  '/dashboard',
  '/checkout',
  '/my-bookings',
  '/onboarding',
  '/silentra-admin',
  '/barbershops/exemplo',
  '/agendadovictor',
  '/guias/a/b',
  '/api/health',
]) {
  assert.equal(isPublicPageCacheable(path), false, path);
}

const inline = 'self.__next_f.push([1,"a"])';
const scripts = `<script>${inline}</script><script src="/_next/a.js" async=""></script><script type="application/ld+json">{"a":1}</script>`;
void buildCachedPageCsp(scripts).then((csp) => {
  const hash = createHash('sha256').update(inline).digest('base64');
  assert.ok(csp.includes(`script-src 'self' 'sha256-${hash}' https:`));
  assert.equal(csp.match(/'sha256-/g)?.length, 1);
  assert.doesNotMatch(csp.split(';')[1], /unsafe-inline|unsafe-eval|nonce-/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /object-src 'none'/);
  console.log('PASS public page cache serves only the anonymous default page');
});
