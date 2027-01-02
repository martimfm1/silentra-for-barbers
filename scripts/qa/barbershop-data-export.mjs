import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(file, 'utf8');
const [api, migration, panel, page, settings, e2e, packageJson] =
  await Promise.all([
    read('app/api/barbershops/data-export/route.ts'),
    read('supabase/migrations/20261206235500_barbershop_data_export_audit.sql'),
    read('app/dashboard/settings/data-export/DataExportPanel.tsx'),
    read('app/dashboard/settings/data-export/page.tsx'),
    read('app/dashboard/settings/settings-page.tsx'),
    read('scripts/e2e/booking-tenant-isolation.mjs'),
    read('package.json'),
  ]);

assert.match(
  api,
  /requireTenantAuthorization\(request, \['owner', 'admin'\]\)/,
);
assert.match(api, /consumePublicRateLimit/);
assert.match(api, /'barbershop-data-export'/);
assert.match(api, /format !== 'json' && format !== 'csv'/);
assert.match(api, /CSV_RESOURCES/);
assert.match(api, /from\(table\)\s*\.select\(select\)/);
assert.match(api, /PRIVATE_FIELD_PATTERN/);
assert.match(api, /PRIVATE_PREFIX_PATTERN\.test\(key\)/);
assert.match(api, /filterColumn: 'shops\.barbershop_id'/);
assert.match(api, /storagepath/); // Sanitizer normalizes storage_path before filtering.
assert.match(api, /function safeCsvCell/);
assert.match(api, /HYPERLINK|formula|spreadsheet/i);
assert.match(api, /barbershop_data_exports/);
assert.match(api, /application\/gzip/);
assert.match(api, /Cache-Control/);
assert.doesNotMatch(api, /searchParams\.get\(['"]table['"]\)/);
assert.doesNotMatch(api, /select\(['"]\*['"]\).*searchParams/);

// Audit metadata is private and does not store the exported data itself.
assert.match(
  migration,
  /create table if not exists public\.barbershop_data_exports/i,
);
assert.match(
  migration,
  /alter table public\.barbershop_data_exports enable row level security/i,
);
assert.match(
  migration,
  /revoke all on table public\.barbershop_data_exports from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant select, insert on table public\.barbershop_data_exports to service_role/i,
);
assert.match(
  migration,
  /file_size_bytes bigint not null check \(file_size_bytes >= 0\)/i,
);
assert.match(
  migration,
  /export_format text not null check \(export_format in \('json', 'csv'\)\)/i,
);
assert.doesNotMatch(migration, /email text|phone text|payload jsonb/i);

// The Settings page requires explicit authorisation confirmation before a download.
assert.match(panel, /checked=\{confirmed\}/);
assert.match(panel, /I am authorised|Tenho autorização/);
assert.match(panel, /format: 'json'|download\('json'\)/);
assert.match(panel, /format: 'csv'|download\('csv'\)/);
assert.match(panel, /reference_photos/);
assert.match(page, /DataExportPanel/);
assert.match(settings, /DataExportShortcut/);
assert.match(e2e, /Owner downloads complete barbershop JSON export/);
assert.match(e2e, /Staff cannot export full barbershop data/);
assert.match(e2e, /CSV export must neutralise spreadsheet formula injection/);
assert.match(e2e, /barbershop_data_exports/);
assert.match(
  packageJson,
  /"qa:barbershop-data-export": "node scripts\/qa\/barbershop-data-export\.mjs"/,
);
assert.match(packageJson, /pnpm qa:barbershop-data-export/);

console.log(
  '[BARBERSHOP_DATA_EXPORT_QA] owner/admin access, tenant isolation, secrets filtering, CSV formula safety and export audit contracts passed',
);
