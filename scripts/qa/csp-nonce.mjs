import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(file, 'utf8');
const proxy = read('proxy.ts');
const supabaseProxy = read('lib/supabase/proxy.ts');
const layout = read('app/layout.tsx');
const nextConfig = read('next.config.ts');

assert.match(proxy, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/);
assert.match(proxy, /script-src-attr 'none'/);
assert.match(proxy, /frame-ancestors 'self'/);
assert.match(proxy, /isEmbeddableBookingPage/);
assert.match(proxy, /return \^\\\/barbershops\\\/\[\^/);
assert.match(proxy, /response\.headers\.set\('Cache-Control', 'private, no-store'\)/);
assert.match(proxy, /response\.headers\.set\('Content-Security-Policy', contentSecurityPolicy\)/);
assert.match(proxy, /securityRequestHeaders\.set\('x-nonce', nonce\)/);
assert.match(proxy, /securityRequestHeaders\.set\('Content-Security-Policy', contentSecurityPolicy\)/);
assert.match(proxy, /proxySupabase\(request, securityRequestHeaders\)/);
assert.match(proxy, /source: '\/\(\(\?!api\/\|_next\/static\|_next\/image\|favicon\.ico\|\.\*\\\\\.\)\.\*\)'/);
assert.match(proxy, /next-router-prefetch/);
assert.match(proxy, /purpose/);
assert.match(proxy, /if \(pathname\.startsWith\('\/api\/'\)\)/);
assert.match(proxy, /return await proxySupabase\(request\)/);

assert.match(supabaseProxy, /securityRequestHeaders\?: Headers/);
assert.match(supabaseProxy, /securityRequestHeaders\?\.forEach/);
assert.match(supabaseProxy, /response = createNextResponse\(\)/);

assert.match(layout, /import \{ cookies, headers \} from 'next\/headers'/);
assert.match(layout, /headers\(\)/);
assert.match(layout, /requestHeaders\.get\('x-nonce'\)/);
assert.match(layout, /id="google-consent-mode-bootstrap"[\s\S]*?nonce=\{nonce\}/);
assert.match(layout, /id="marketplace-tracking-token-bootstrap"[\s\S]*?nonce=\{nonce\}/);
assert.match(layout, /id="global-session-cache-reset"[\s\S]*?nonce=\{nonce\}/);
assert.match(layout, /<Script id="whop-pixel" strategy="afterInteractive" nonce=\{nonce\}>/);
assert.match(layout, /<GoogleTagManager gtmId=\{GOOGLE_TAG_MANAGER_ID\} nonce=\{nonce\} \/>/);

assert.match(nextConfig, /frame-ancestors 'none'/);
assert.match(nextConfig, /source: '\/barbershops\/:slug\/review\/claim'/);
assert.match(nextConfig, /source: '\/marketplace\/track\/:path\*'/);
assert.match(nextConfig, /source: '\/dashboard\/:path\*'/);
assert.match(nextConfig, /key: 'X-Frame-Options', value: 'DENY'/);

console.log('[CSP_NONCE_QA] nonce propagation, API bypass, embedding exception and no-store policy verified.');
