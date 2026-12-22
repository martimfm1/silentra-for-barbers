import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const route = readFileSync('app/api/enterprise/pos/catalog/route.ts', 'utf8');
const page = readFileSync('app/dashboard/pos/page.tsx', 'utf8');

assert.match(route, /requireModuleContext\(\s*'pos',\s*'pos',\s*request/);
assert.ok(
  (route.match(/\.eq\('barbershop_id', barbershopId\)/g) ?? []).length >= 6,
  'products, clients, location service assignments, and booking restrictions must all be tenant-scoped',
);
assert.match(route, /\.eq\('parent_barbershop_id', barbershopId\)/);
assert.match(route, /resolveLocationAccessScope/);
assert.match(route, /canAccessLocation/);
assert.match(route, /productsQuery\.eq\('location_id', locationId\)/);
assert.doesNotMatch(route, /location_id\.is\.null,location_id\.eq/);
assert.match(route, /locations: locations/);
assert.match(route, /from\('location_services'\)/);
assert.match(route, /\.eq\('location_id', locationId\)/);
assert.match(route, /assignedServiceIds/);
assert.match(route, /servicesQuery\.in\('id', assignedServiceIds\)/);
assert.match(route, /\.eq\('active', true\)/);
assert.match(route, /\.eq\('is_active', true\)/);
assert.match(route, /\.eq\('role', 'client'\)/);
assert.match(route, /select\('id,name_complete,num_phone'\)/);
assert.doesNotMatch(route, /email/);
assert.match(route, /Cache-Control': 'private, no-store'/);
assert.match(route, /\.limit\(1_000\)/);
assert.match(route, /\.limit\(500\)/);
assert.match(page, /\/api\/enterprise\/pos\/catalog/);
assert.match(page, /const locationQuery = locationId/);
assert.match(page, /const resolvedLocationId/);
assert.match(page, /historyQuery/);
assert.ok(page.includes('/api/enterprise/pos/catalog${query}'));
assert.doesNotMatch(page, /\.from\('inventory_products'\)/);
assert.doesNotMatch(page, /\.from\('services'\)/);
assert.doesNotMatch(page, /\.from\('users'\)/);
assert.match(page, /setCatalogFilter/);
assert.match(page, /aria-pressed=\{catalogFilter/);
assert.match(page, /filteredClients/);
assert.match(page, /Search by name or phone/);
assert.match(page, /id="pos-catalog-search"/);
assert.match(
  page,
  /aria-label=\{locale === 'pt' \? 'Pesquisar produtos e serviços'/,
);
assert.match(
  page,
  /focus-visible:ring-offset-2 focus-visible:ring-offset-background/,
);
assert.match(page, /role="status" aria-live="polite"/);
assert.match(page, /role="status" aria-live="polite"[\s\S]*?loadingCatalog/);
assert.match(page, /role="status" aria-live="polite"[\s\S]*?emptyCart/);

console.log(
  'POS catalog API QA passed: authenticated tenant-scoped catalog and browser isolation.',
);

assert.match(route, /from\('location_booking_settings'\)/);
assert.match(route, /from\('location_booking_services'\)/);
assert.match(route, /bookingSettings\?\.restrict_services/);
assert.match(route, /restrictedServiceIds/);
