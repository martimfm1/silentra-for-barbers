import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(file, 'utf8');
const [
  collectionApi,
  photoApi,
  imageNormalizer,
  webpSanitizer,
  component,
  crmPage,
  migration,
  en,
  pt,
  e2e,
  packageJson,
] = await Promise.all([
  read('app/api/crm/clients/[clientId]/reference-photos/route.ts'),
  read('app/api/crm/clients/[clientId]/reference-photos/[photoId]/route.ts'),
  read('lib/images/normalize.ts'),
  read('lib/images/webp.ts'),
  read('app/dashboard/_components/ClientReferencePhotos.tsx'),
  read('app/dashboard/crm/[clientId]/page.tsx'),
  read('supabase/migrations/20261206234004_crm_client_reference_photos.sql'),
  read('app/locales/en.ts'),
  read('app/locales/pt.ts'),
  read('scripts/e2e/booking-tenant-isolation.mjs'),
  read('package.json'),
]);

// Every route requires advanced CRM entitlement, staff permission and tenant context.
assert.match(
  collectionApi,
  /requireModuleContext\('advanced_crm', 'clients', req\)/,
);
assert.match(
  photoApi,
  /requireModuleContext\('advanced_crm', 'clients', req\)/,
);
assert.match(collectionApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(photoApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(collectionApi, /\.eq\('role', 'client'\)/);
assert.match(collectionApi, /consentConfirmed/);
assert.match(
  collectionApi,
  /consentMethod !== 'verbal' && consentMethod !== 'written'/,
);
assert.match(collectionApi, /hasValidImageSignature/);
assert.match(collectionApi, /isUploadedFile/);
assert.match(collectionApi, /CRM_REFERENCE_PHOTOS_IMAGE_DECODE_ERROR/);
assert.match(collectionApi, /normalizeImageToWebp/);
assert.match(collectionApi, /rejectAnimated: true/);
assert.match(collectionApi, /ImageNormalizationError/);
assert.doesNotMatch(collectionApi, /import sharp from 'sharp'/);
assert.match(imageNormalizer, /import\('sharp'\)/);
assert.match(imageNormalizer, /stripWebpMetadata/);
assert.match(webpSanitizer, /EXIF, XMP, ICC profiles, C2PA\/JUMBF/);
assert.match(webpSanitizer, /WEBP_METADATA_FLAGS/);
assert.match(collectionApi, /MAX_FILE_BYTES = 2 \* 1024 \* 1024/);
assert.match(collectionApi, /SIGNED_URL_SECONDS = 300/);
assert.match(
  collectionApi,
  /createSignedUrl\(photo\.storage_path, SIGNED_URL_SECONDS\)/,
);
assert.match(collectionApi, /cacheControl: '0'/);
assert.match(collectionApi, /withdrawn_at/);
assert.match(collectionApi, /withdrawn_by: tenant\.userId/);
assert.match(photoApi, /\.eq\('client_id', clientId\)/);
assert.doesNotMatch(collectionApi, /getPublicUrl|\/object\/public\//);
assert.doesNotMatch(photoApi, /getPublicUrl|\/object\/public\//);

// The bucket is private; only the service role can reach the metadata tables.
assert.match(migration, /public = false/);
assert.match(migration, /file_size_limit,[\s\S]*?2097152/);
assert.match(migration, /array\['image\/webp'\]/);
assert.match(
  migration,
  /alter table public\.client_reference_photo_consents enable row level security/i,
);
assert.match(
  migration,
  /alter table public\.client_reference_photos enable row level security/i,
);
assert.match(
  migration,
  /revoke all on table public\.client_reference_photos from public, anon, authenticated/i,
);
assert.match(
  migration,
  /grant select, insert, update, delete on table public\.client_reference_photos to service_role/i,
);
assert.match(migration, /client_reference_photo_one_active_consent_idx/);
assert.match(migration, /unique index[\s\S]*?where withdrawn_at is null/i);
assert.match(
  migration,
  /foreign key \(consent_id, barbershop_id, client_id\)/i,
);
assert.match(migration, /pg_advisory_xact_lock/);
assert.match(migration, /CRM_REFERENCE_PHOTO_LIMIT_CLIENT/);
assert.match(migration, /20 \* 1024 \* 1024/);
assert.match(migration, /256 \* 1024 \* 1024/);

// Both the page and its interface provide explicit consent and deletion controls.
assert.match(crmPage, /ClientReferencePhotos clientId=\{client\.id\}/);
assert.match(component, /consentConfirmed/);
assert.match(component, /referencePhotosWithdrawConfirm/);
assert.match(component, /method: 'DELETE'/);
assert.match(component, /signedUrl/);
assert.match(component, /unoptimized/);
assert.match(en, /referencePhotosConsentConfirm/);
assert.match(pt, /referencePhotosConsentConfirm/);
assert.match(pt, /retirado/);
assert.match(e2e, /CRM reference photo tenant isolation/);
assert.match(e2e, /Reference photo upload must require explicit consent/);
assert.match(e2e, /afterWithdrawal\.consentGranted, false/);
assert.match(
  packageJson,
  /"qa:client-reference-photos": "node scripts\/qa\/client-reference-photos\.mjs"/,
);
assert.match(
  packageJson,
  /pnpm qa:client-database && pnpm qa:client-reference-photos &&/,
);

console.log(
  '[CRM_REFERENCE_PHOTOS_QA] private storage, explicit consent, withdrawal, deletion, limits and tenant isolation contracts passed',
);
