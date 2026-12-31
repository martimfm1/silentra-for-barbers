import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  profileRoute,
  bookingService,
  clientsService,
  drawer,
  helper,
  customerLookupMigration,
  packageJson,
  workflow,
  bookingRoute,
  integrationRoute,
] = await Promise.all([
  readFile('app/api/bookings/customer-profile/route.ts', 'utf8'),
  readFile('app/dashboard/_services/appointments.service.ts', 'utf8'),
  readFile('app/dashboard/_services/clients.service.ts', 'utf8'),
  readFile('app/barbershops/components/booking-drawer-canonical.tsx', 'utf8'),
  readFile('lib/bookings/public-customer-profile.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261113174709_booking_customer_profile_lookup.sql',
    'utf8',
  ),
  readFile('package.json', 'utf8').then(JSON.parse),
  readFile('.github/workflows/ci.yml', 'utf8'),
  readFile('app/api/bookings/route.ts', 'utf8'),
  readFile('app/api/v1/booking-integrations/[publicKey]/bookings/route.ts', 'utf8'),
]);

assert.match(
  profileRoute,
  /from\('shops'\)[\s\S]*?select\('barbershop_id,is_active'\)[\s\S]*?\.eq\('id', shopId\)/,
);
assert.match(profileRoute, /barbershopId:\s*shop\.barbershop_id/);
assert.ok(profileRoute.includes('lookup_public_booking_customer'));
assert.ok(profileRoute.includes('verifyLookupToken'));
assert.ok(profileRoute.includes('createDecipheriv'));
assert.ok(profileRoute.includes('createCipheriv'));
assert.ok(profileRoute.includes('consume_public_rate_limit'));
assert.ok(
  profileRoute.includes(".eq('barbershop_id', tokenPayload.barbershopId)"),
);
assert.ok(
  customerLookupMigration.includes('where (select count(*) from matches) = 1'),
);
assert.ok(customerLookupMigration.includes('public.users'));
assert.ok(customerLookupMigration.includes('from public, anon, authenticated'));
assert.ok(customerLookupMigration.includes('to service_role'));
assert.match(helper, /\.eq\('barbershop_id', input\.barbershopId\)/);
assert.match(helper, /normalizePublicBookingPhone/);
assert.ok(profileRoute.includes("findPublicBookingCustomer({"));
assert.ok(profileRoute.includes('lookupToken'));
assert.ok(profileRoute.includes('verifyLookupToken(lookupToken)'));
assert.ok(profileRoute.includes('normalizePublicBookingPhone(phone)'));
assert.equal(helper.includes('findPublicBookingCustomerByPhone'), false);
assert.ok(profileRoute.includes('customerEmailHint'));
assert.ok(profileRoute.includes('maskCustomerEmail'));
assert.ok(drawer.includes('customerEmailHint'));
assert.ok(drawer.includes('customerProfileLookupToken ?'));
assert.ok(drawer.includes('customerTermsAccepted: termsAccepted'));
assert.ok(drawer.includes("lookupBy: 'phone'"));
assert.equal(drawer.includes('setCustomerLookupField'), false);
assert.ok(drawer.includes('customerDetailsEditing'));
assert.ok(drawer.includes('Boolean(profile.name?.trim())'));
assert.ok(drawer.includes('Encontrámos o teu perfil, mas faltam dados. Completa os campos abaixo.'));
assert.ok(drawer.includes('customerProfileLookupToken'));
assert.ok(drawer.includes('customerTermsAccepted: termsAccepted'));
assert.ok(drawer.includes('Aceito a Política de Reservas'));
assert.ok(drawer.includes('checked={termsAccepted}'));
assert.ok(drawer.includes('customerDetailsVisible'));
assert.ok(drawer.includes('customerProfileReady'));
assert.equal(drawer.includes('O teu perfil foi reconhecido. Vamos utilizar os dados guardados na barbearia para esta marcação.'), false);
assert.ok(drawer.includes("t('bookingDrawer.profileAutofilled')"));
assert.ok(drawer.includes('!customerProfileReady ||'));
assert.ok(drawer.includes('customerProfileEmailHint'));
assert.ok(drawer.includes('customerProfileHasBirthDate'));
assert.ok(drawer.includes('repositionInputs={false}'));
assert.ok(drawer.includes('type="tel"'));
assert.equal(drawer.includes("t('bookingDrawer.profileIdle')"), false);
assert.equal(drawer.includes('Aceito receber emails de marketing desta barbearia.'), false);
assert.equal(drawer.includes('customerMarketingEmailConsent: marketingEmailConsent'), false);
assert.ok(
  drawer.indexOf('Um ou mais serviços podem exigir pré-pagamento') < drawer.indexOf('Aceito a Política de Reservas'),
  'MB WAY prepayment must sit above the Booking Policy checkbox.',
);
assert.ok(
  drawer.indexOf('Aceito a Política de Reservas') < drawer.lastIndexOf('sticky bottom-0 z-10 -mx-4 mt-5 border-t'),
);
assert.ok(drawer.includes("customerState === 'suggestion'"));
assert.ok(drawer.includes('confirmCustomerProfile'));
assert.ok(drawer.includes('declineCustomerProfile'));
assert.ok(drawer.includes('profileSuggestionEmail'));
assert.ok(drawer.includes('profileSuggestionPhone'));
assert.ok(profileRoute.includes('customerName: displayCustomerName || null'));
assert.ok(profileRoute.includes('hasEmail:'));
assert.ok(profileRoute.includes('hasBirthDate:'));
assert.equal(profileRoute.includes('email: customer.email ??'), false);
assert.ok(bookingRoute.includes('customerTermsAccepted !== true'));
assert.ok(bookingRoute.includes('bookingTermsAcceptedAt:'));
assert.ok(bookingRoute.includes('verifyPublicBookingCustomerLookupToken'));
assert.ok(integrationRoute.includes("'customerProfileLookupToken'"));
assert.ok(integrationRoute.includes("'customerTermsAccepted'"));
assert.ok(profileRoute.includes('.slice(0, 80)'));
assert.ok(drawer.includes('customerSuggestion?.customerName'));
assert.ok(drawer.includes('profileSuggestionCustomer'));
assert.ok(drawer.includes('profileSuggestionNameUnavailable'));

assert.equal(drawer.includes("from '@/components/ui/dialog'"), false);
assert.equal(drawer.includes('<Dialog'), false);
assert.ok(drawer.includes('aria-busy={customerProfileConfirming}'));
assert.ok(drawer.includes('confirmationTimedOut = true'));
assert.ok(drawer.includes('}, 15_000)'));
assert.ok(drawer.includes('Confirmation timed out. Please try again.'));
assert.ok(drawer.includes('dismissible={!customerProfileConfirming}'));
assert.ok(drawer.includes('if (!open && !customerProfileConfirming) onClose();'));
assert.ok(drawer.includes('setCustomerProfileConfirming(true)'));
assert.ok(drawer.includes('setCustomerProfileConfirming(false)'));
assert.ok(
  drawer.includes('{!waitlistOnly && customerSuggestion && ('),
  'The customer identity confirmation must render inline in the booking drawer.',
);
assert.ok(
  drawer.includes(
    "setName(profile.name?.trim() || customerSuggestion.customerName || '')",
  ),
);
assert.match(
  bookingService,
  /\.eq\('barbershop_id', payload\.barbershop_id\)[\s\S]*?\.eq\('role', 'client'\)[\s\S]*?\.eq\('email', clientEmail\)/,
);
assert.match(bookingService, /client_id: resolvedClientId/);
assert.match(
  clientsService,
  /\.eq\('barbershop_id', resolvedBarbershopId\)[\s\S]*?\.eq\('role', 'client'\)/,
);
assert.match(
  clientsService,
  /Já existe um cliente com este email ou telemóvel nesta barbearia/,
);
assert.equal(
  packageJson.scripts['qa:client-matching'],
  'node scripts/qa/client-matching.mjs',
);
assert.match(packageJson.scripts.qa, /pnpm qa:client-matching/);
assert.match(
  workflow,
  /name: Client matching and tenant isolation contracts\s+run: pnpm qa:client-matching/,
);

console.log(
  'Client matching contracts passed: identity confirmation stays inside the booking drawer and customer lookup remains scoped to the selected barbershop.',
);
