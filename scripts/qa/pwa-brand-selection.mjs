import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const access = read('lib/pwa/brand.ts');
const preference = read('app/api/pwa/icon-preference/route.ts');
const manifest = read('app/api/pwa/manifest/route.ts');
const settings = read('app/dashboard/settings/app-icon/settings.tsx');
const metadata = read('lib/site-metadata.ts');
const rootLayout = read('app/layout.tsx');
const settingsSearch = read('app/dashboard/settings/settings-search.tsx');

assert.ok(access.includes("plan === 'pro' || plan === 'enterprise'"));
assert.ok(access.includes("['active', 'trialing']"));
assert.ok(access.includes('barbershop_plan_assignments'));
assert.ok(access.includes('Fail closed'));
assert.ok(preference.includes('assertSameOrigin(request)'));
assert.ok(preference.includes('access.canChoose'));
assert.ok(preference.includes('status: 403'));
assert.ok(preference.includes('httpOnly: true'));
assert.ok(manifest.includes('resolvePwaBrandAccess(request)'));
assert.ok(manifest.includes("canChoose ? requested : 'barbers'"));
assert.ok(manifest.includes("'Cache-Control': 'private, no-store, max-age=0'"));
assert.ok(manifest.includes("'/icons/silentra-192.webp'") === false); // icon paths are centralized in lib/pwa/brand.ts
assert.ok(access.includes("'/icons/silentra-192.webp'"));
assert.ok(access.includes("'/icons/silentra-512.webp'"));
assert.ok(access.includes("'/icons/silentra-180.webp'"));
assert.ok(access.includes("type: 'image/webp'"));
assert.ok(settings.includes("save('barbers')"));
assert.ok(settings.includes("save('silentra')"));
assert.ok(settings.includes("'/icons/silentra-180.webp'"));
assert.ok(!settings.includes("'/icons/silentra-180.png'"));
assert.ok(access.includes("type: 'image/png'"));
assert.ok(
  settings.includes('Available from Pro') &&
    settings.includes('Disponível a partir do Pro'),
);
assert.ok(metadata.includes("manifest: '/api/pwa/manifest'"));
assert.ok(
  rootLayout.includes(
    "import { PwaBranding } from '@/components/pwa-branding'",
  ),
);
assert.ok(rootLayout.includes('<PwaBranding />'));
assert.ok(settingsSearch.includes("href: '/dashboard/settings/app-icon'"));

console.log('PWA brand selection contracts passed.');
