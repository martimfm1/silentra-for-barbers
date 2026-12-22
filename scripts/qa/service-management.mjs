import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');

const [
  migration,
  catalogueCustomizationMigration,
  serviceCard,
  servicePage,
  serviceHook,
  serviceRepository,
  bookingApi,
  bookingDataApi,
  publicApi,
  publicV1Api,
  agendaPage,
  posCatalogApi,
  serviceTypes,
  referenceMigration,
  linkedRecordsMigration,
  historyIndexesMigration,
  validateConstraintsMigration,
  manualAppointmentsApi,
  mobileServicesApi,
  crmPlansApi,
  loyaltyApi,
  marketingApi,
  salesPage,
  enterpriseLandingPage,
  publicBarbershopPage,
  publicBarbershopApi,
] = await Promise.all([
  read(
    'supabase/migrations/20261102114554_service_archiving_and_client_crm_metrics.sql',
  ),
  read('supabase/migrations/20261213100000_service_catalog_customization.sql'),
  read('app/dashboard/_components/cards/ServicesListCard.tsx'),
  read('app/dashboard/servicos/page.tsx'),
  read('app/state/_hooks/dashboard/useServices.ts'),
  read('app/dashboard/_services/services.service.ts'),
  read('app/api/bookings/route.ts'),
  read('app/api/shops/[id]/booking-data/route.ts'),
  read('app/api/public/barbershops/[slug]/route.ts'),
  read('app/api/v1/public/barbershops/[slug]/route.ts'),
  read('app/agendadovictor/page.tsx'),
  read('app/api/enterprise/pos/catalog/route.ts'),
  read('types/dashboard/entities.ts'),
  read(
    'supabase/migrations/20261102115012_preserve_service_appointment_references.sql',
  ),
  read(
    'supabase/migrations/20261102115559_preserve_service_linked_records.sql',
  ),
  read(
    'supabase/migrations/20261102115639_client_service_history_fk_indexes.sql',
  ),
  read('supabase/migrations/20261102115816_validate_service_constraints.sql'),
  read('app/api/appointments/route.ts'),
  read('app/api/mobile/services/route.ts'),
  read('app/api/crm/clients/[clientId]/plans/route.ts'),
  read('app/api/loyalty/earning-rules/route.ts'),
  read('app/api/marketing/campaigns/automation/route.ts'),
  read('app/barbershops/[slug]/vendas/page.tsx'),
  read('app/site/[slug]/page.tsx'),
  read('app/barbershops/[slug]/page.tsx'),
  read('app/api/public/barbershops/[slug]/route.ts'),
]);

assert.match(
  migration,
  /add column if not exists is_active boolean not null default true/i,
);
assert.match(migration, /services_price_non_negative/);
assert.match(migration, /services_duration_valid/);
assert.match(migration, /get_client_crm_metrics/);
assert.match(migration, /appointment_count/);
assert.match(migration, /total_spent/);
assert.match(migration, /last_visit/);
assert.match(referenceMigration, /on delete restrict/i);
assert.match(
  referenceMigration,
  /validate constraint appointments_service_id_fkey/i,
);
assert.match(
  linkedRecordsMigration,
  /loyalty_earning_rules_service_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(
  linkedRecordsMigration,
  /pos_transaction_items_service_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(
  linkedRecordsMigration,
  /marketing_campaigns_birthday_reward_service_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(historyIndexesMigration, /loyalty_earning_rules_service_fk_idx/);
assert.match(historyIndexesMigration, /pos_transaction_items_service_fk_idx/);
assert.match(
  validateConstraintsMigration,
  /validate constraint services_price_non_negative/i,
);
assert.match(
  validateConstraintsMigration,
  /validate constraint services_duration_valid/i,
);

assert.match(serviceCard, /statusFilter/);
assert.match(serviceCard, /'active' \| 'inactive'/);
assert.match(serviceCard, /handleToggleServiceActive/);
assert.match(serviceCard, /service\.is_active === false/);
assert.match(serviceCard, /averagePrice/);
assert.match(serviceCard, /averageDuration/);
assert.match(
  servicePage,
  /handleToggleServiceActive=\{handleToggleServiceActive\}/,
);
assert.match(serviceHook, /price < 0/);
assert.match(serviceHook, /duration > 1440/);
assert.match(serviceHook, /const nextIsActive = service\.is_active === false;/);
assert.match(serviceHook, /is_active: nextIsActive/);
assert.match(serviceRepository, /linkedAppointments/);
assert.match(serviceRepository, /SERVICE_HAS_BOOKINGS/);
assert.match(serviceTypes, /is_active\?: boolean/);
assert.match(serviceTypes, /description\?: string \| null/);
assert.match(serviceTypes, /category\?: string \| null/);
assert.match(serviceTypes, /color\?: string \| null/);
assert.match(
  catalogueCustomizationMigration,
  /add column if not exists description text/i,
);
assert.match(
  catalogueCustomizationMigration,
  /add column if not exists category varchar\(80\)/i,
);
assert.match(catalogueCustomizationMigration, /services_color_hex_check/);
assert.match(
  catalogueCustomizationMigration,
  /services_description_length_check/,
);
assert.match(
  serviceHook,
  /description: newServiceData\.description\.trim\(\) \|\| null/,
);
assert.match(
  serviceHook,
  /category: newServiceData\.category\.trim\(\) \|\| null/,
);
assert.match(serviceHook, /color: \/\^#\[0-9A-Fa-f\]\{6\}\$\//);
assert.match(serviceCard, /new-service-description/);
assert.match(serviceCard, /new-service-category/);
assert.match(serviceCard, /new-service-color/);
assert.match(servicePage, /edit-service-description/);
assert.match(servicePage, /edit-service-category/);
assert.match(servicePage, /edit-service-color/);
assert.match(enterpriseLandingPage, /service\.description/);
assert.match(enterpriseLandingPage, /service\.category/);
assert.match(
  enterpriseLandingPage,
  /description, category, color, price, duration, popular/,
);
assert.match(
  publicBarbershopPage,
  /description, category, color, price, duration, popular/,
);
assert.match(
  publicBarbershopApi,
  /description, category, color, price, duration, popular/,
);
assert.match(serviceTypes, /buffer_minutes\?: number/);
assert.match(serviceRepository, /buffer_minutes/);
assert.match(serviceHook, /bufferMinutes > 120/);
assert.match(serviceHook, /buffer_minutes: bufferMinutes/);
assert.match(serviceCard, /new-service-buffer/);
assert.match(servicePage, /edit-service-buffer/);
assert.match(servicePage, /const hasLoadedServicesRef = useRef\(false\)/);
assert.match(
  servicePage,
  /const \[hasLoadedServices, setHasLoadedServices\] = useState\(false\)/,
);
assert.match(servicePage, /setHasLoadedServices\(true\)/);
assert.match(servicePage, /setLoadError\(t\('servicesPage\.loadError'\)\)/);
assert.match(servicePage, /loadError && !hasLoadedServices/);
assert.match(servicePage, /role="alert"/);
assert.match(servicePage, /onClick=\{\(\) => void fetchServices\(\)\}/);
assert.match(servicePage, /hasLoadedServicesRef\.current = true/);

assert.match(bookingDataApi, /service\.buffer_minutes/);
assert.match(bookingDataApi, /reservedDuration/);
assert.match(
  bookingApi,
  /selectedServices\.reduce\(\(total, item\) => total \+ Math\.max\(0, Number\(item\.buffer_minutes \?\? 0\)\), 0\)/,
);
assert.match(bookingApi, /selectedProfessional\?\.buffer_minutes/);
assert.match(
  bookingApi,
  /const requestedEnd = requestedStart \+ durationMinutes \+ bufferMinutes/,
);

for (const source of [
  bookingApi,
  bookingDataApi,
  publicApi,
  publicV1Api,
  agendaPage,
  posCatalogApi,
  manualAppointmentsApi,
  crmPlansApi,
  loyaltyApi,
  marketingApi,
  salesPage,
]) {
  assert.match(source, /is_active/);
}
assert.match(bookingApi, /\.eq\('is_active', true\)/);
assert.match(bookingDataApi, /\.eq\('is_active', true\)/);
assert.match(publicApi, /\.eq\('is_active', true\)/);
assert.match(publicV1Api, /\.eq\('is_active', true\)/);
assert.match(manualAppointmentsApi, /\.eq\('is_active', true\)/);
assert.match(crmPlansApi, /\.eq\('is_active', true\)/);
assert.match(loyaltyApi, /\.eq\('is_active', true\)/);
assert.match(marketingApi, /\.eq\('is_active', true\)/);
assert.match(salesPage, /\.eq\('is_active', true\)/);
assert.match(mobileServicesApi, /body\.is_active/);

console.log(
  '[SERVICE_MANAGEMENT_QA] archiving, filtering, validation and booking history protection passed',
);
