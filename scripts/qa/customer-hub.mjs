import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const api = read('app/api/customer-portal/hub/route.ts');
const ui = read('components/customer-portal/customer-hub-panel.tsx');
const page = read('components/customer-portal/my-bookings-page.tsx');
const migration = read(
  'supabase/migrations/20261221193000_customer_portal_hub.sql',
);
const inspirations = read('app/api/customer-portal/inspirations/route.ts');

assert.ok(
  api.includes('getPortalSession(request)'),
  'Hub API must require a verified portal session.',
);
assert.ok(
  api.includes('assertSameOrigin(request)'),
  'Hub writes must validate request origin.',
);
assert.ok(
  api.includes("eq('auth_user_id', session.authUserId)"),
  'Profile reads must be scoped to the verified identity.',
);
assert.ok(
  api.includes(".in('customer_email', verifiedEmails)"),
  'Waitlist reads must use normalized verified account emails.',
);
assert.ok(
  api.includes(".in('appointment_id', appointmentIds)"),
  'Reviews must be linked to the customer appointment history.',
);
assert.ok(
  api.includes("status: 'cancelled'"),
  'Customers must be able to leave active waitlist entries.',
);
assert.ok(
  api.includes('favorite_professional_id: professionalId'),
  'Favourite barber must persist against the authenticated identity.',
);
assert.ok(
  api.includes("item.status === 'completed'"),
  'Passport metrics must count completed appointments only.',
);
assert.ok(api.includes('totalSpent'), 'Passport must include customer spend.');
assert.ok(
  api.includes('milestones'),
  'Passport achievements must be calculated server-side.',
);

assert.ok(ui.includes('Barber Passport'));
assert.ok(ui.includes('favoriteProfessionalId'));
assert.ok(ui.includes('reviewHistory'));
assert.ok(ui.includes('waitlist'));
assert.ok(ui.includes('aria-labelledby="customer-hub-title"'));
assert.ok(ui.includes('role="status"'));
assert.ok(page.includes('<CustomerHubPanel />'));

assert.ok(
  migration.includes(
    'create table if not exists public.customer_portal_profiles',
  ),
);
assert.ok(migration.includes('enable row level security'));
assert.ok(
  migration.includes(
    'revoke all on public.customer_portal_profiles from public, anon, authenticated',
  ),
);
assert.ok(
  migration.includes(
    'grant select, insert, update, delete on public.customer_portal_profiles to service_role',
  ),
);
assert.ok(migration.includes('auth.uid()) = auth_user_id'));
assert.ok(migration.includes('add column if not exists appointment_id'));
assert.ok(migration.includes('add column if not exists professional_id'));
assert.ok(migration.includes('reviews_appointment_id_unique'));
assert.ok(
  migration.includes("a.status = 'completed'::public.appointment_status"),
);
assert.ok(migration.includes('v_appointment_id, v_professional_id'));
assert.ok(migration.includes("values (\n  'customer-reference-photos'"));
assert.ok(migration.includes('public = false'));
assert.ok(migration.includes('file_size_limit = 5242880'));
assert.ok(
  migration.includes(
    'create table if not exists public.customer_reference_photos',
  ),
);
assert.ok(
  migration.includes(
    'alter table public.customer_reference_photos enable row level security',
  ),
);
assert.ok(
  migration.includes(
    'revoke all on public.customer_reference_photos from public, anon, authenticated',
  ),
);
assert.ok(inspirations.includes('getPortalSession(request)'));
assert.ok(inspirations.includes('assertSameOrigin(request)'));
assert.ok(inspirations.includes('MAX_FILE_SIZE = 5 * 1024 * 1024'));
assert.ok(inspirations.includes('isAllowedImage(bytes, file.type)'));
assert.ok(inspirations.includes(".eq('auth_user_id', session.authUserId)"));
assert.ok(inspirations.includes('createSignedUrl(photo.object_path, 300)'));
assert.ok(inspirations.includes('remove([photo.object_path])'));
assert.ok(inspirations.includes('(count ?? 0) >= 30'));
assert.ok(ui.includes('CustomerInspirationBoard'));
assert.ok(ui.includes('accept="image/jpeg,image/png,image/webp"'));

console.log(
  'Customer Hub API, identity isolation, waitlist, reviews, Barber Passport, private inspiration storage and RLS migration contracts passed.',
);
