import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(file, 'utf8');

const [
  clientsPage,
  clientsCard,
  clientProfile,
  clientsListApi,
  clientDetailApi,
  clientNotesApi,
  clientsService,
  clientsHook,
  migration,
  dialog,
  sheet,
  bookingDrawer,
  dashboardSidebar,
  packageJson,
  crmMetricsMigration,
  clientTagsApi,
  crmTagsApi,
  clientHistoryMigration,
  agendaPage,
  historyIndexesMigration,
  posClientHistoryMigration,
  clientInsightsApi,
  clientVisitInsights,
  crmClientPage,
  crmInsightsMigration,
  clientProfileDialog,
  e2eScript,
] = await Promise.all([
  read('app/dashboard/clientes/page.tsx'),
  read('app/dashboard/_components/cards/ClientsListCard.tsx'),
  read('components/dashboard/client-details-dialog.tsx'),
  read('app/api/crm/clients/route.ts'),
  read('app/api/crm/clients/[clientId]/route.ts'),
  read('app/api/crm/clients/[clientId]/notes/route.ts'),
  read('app/dashboard/_services/clients.service.ts'),
  read('app/state/_hooks/dashboard/useClients.ts'),
  read(
    'supabase/migrations/20261101144257_restore_client_notes_for_customer_database.sql',
  ),
  read('components/ui/dialog.tsx'),
  read('components/ui/sheet.tsx'),
  read('app/barbershops/components/booking-drawer-canonical.tsx'),
  read('app/dashboard/_components/DashboardSidebar.tsx'),
  read('package.json'),
  read(
    'supabase/migrations/20261102114554_service_archiving_and_client_crm_metrics.sql',
  ),
  read('app/api/crm/clients/[clientId]/tags/route.ts'),
  read('app/api/crm/tags/route.ts'),
  read(
    'supabase/migrations/20261102115246_preserve_client_history_references.sql',
  ),
  read('app/dashboard/agenda/page.tsx'),
  read(
    'supabase/migrations/20261102115639_client_service_history_fk_indexes.sql',
  ),
  read('supabase/migrations/20261102120037_preserve_pos_client_history.sql'),
  read('app/api/crm/clients/[clientId]/insights/route.ts'),
  read('app/dashboard/_components/ClientVisitInsights.tsx'),
  read('app/dashboard/crm/[clientId]/page.tsx'),
  read('supabase/migrations/20261206213400_crm_client_visit_preferences.sql'),
  read('app/dashboard/_components/ClientProfileDialog.tsx'),
  read('scripts/e2e/booking-tenant-isolation.mjs'),
]);

// The standard clients page provides server-side search and pagination.
assert.match(clientsPage, /ClientDetailsDialog/);
assert.match(clientsPage, /CLIENTS_PAGE_SIZE = 50/);
assert.match(clientsPage, /\/api\/crm\/clients/);
assert.match(
  clientsPage,
  /Authorization: \`Bearer \$\{session\.access_token\}\`/,
);
assert.match(clientsPage, /onViewClient/);
assert.match(clientsPage, /const \[loadError, setLoadError\] = useState<string \| null>\(null\)/);
assert.match(clientsPage, /const \[hasLoadedClients, setHasLoadedClients\] = useState\(false\)/);
assert.match(clientsPage, /const lastBarbershopIdRef = useRef<string \| null \| undefined>\(undefined\)/);
assert.match(clientsPage, /lastBarbershopIdRef\.current !== currentBarbershopId/);
assert.match(clientsPage, /lastClientDialogBarbershopIdRef/);
assert.match(clientsPage, /setSelectedClientId\(null\)/);
assert.match(clientsPage, /setEditingClient\(null\)/);
assert.match(clientsPage, /setShowAddClientForm\(false\)/);
assert.match(clientsPage, /setClients\(\[\]\)/);
assert.match(clientsPage, /setHasLoadedClients\(true\)/);
assert.match(clientsPage, /loadError && !hasLoadedClients/);
assert.match(clientsPage, /isLoadingBarbershop \|\| loadingInitial/);
assert.match(clientsPage, /loadError && \(/);
assert.match(clientsPage, /role="alert"/);
assert.match(clientsPage, /onClick=\{\(\) => void fetchClients\(\)\}/);
assert.match(clientsPage, /clientsPage\.previousResultsHint/);
assert.match(clientsPage, /hasLoadedClientsRef\.current = false/);
assert.match(clientsPage, /requestController\.current\?\.abort\(\)/);
assert.match(clientsPage, /setLoadError\(message\)/);
assert.match(clientsCard, /onViewClient/);
assert.match(clientsCard, /currentPage/);
assert.match(clientsCard, /totalPages/);
assert.match(clientsCard, /viewProfile/);
assert.match(clientsCard, /min-h-11/);
assert.match(clientsCard, /common\.edit/);
assert.match(clientsCard, /common\.delete/);

// Profile shows customer data, booking history, summary metrics and staff notes.
assert.doesNotMatch(clientProfile, /<DialogContent className="relative /);
assert.match(clientProfile, /appointmentHistory/);
assert.match(clientProfile, /internalNotes/);
assert.match(clientProfile, /completedAppointments/);
assert.match(clientProfile, /totalSpent/);
assert.match(clientProfile, /client\.style_notes/);
assert.match(clientProfile, /client\.birth_date/);
assert.ok(
  clientProfile.includes(
    'const [loadRetryKey, setLoadRetryKey] = useState(0)',
  ),
);
assert.ok(
  clientProfile.includes('}, [clientId, open, t, loadRetryKey]);'),
  'Client profile loading must rerun when the user requests an in-dialog retry.',
);
assert.ok(
  clientProfile.includes('setLoadRetryKey((current) => current + 1)'),
  'Retry must refetch the client profile without changing client data.',
);
assert.ok(
  clientProfile.includes('role="alert"') &&
    clientProfile.includes('Try again') &&
    clientProfile.includes('Tentar novamente'),
  'Client profile errors must expose accessible retry copy in pt-PT and en-GB.',
);
assert.match(clientProfile, /async function addNote/);
assert.match(clientProfile, /\/api\/crm\/clients/);

// Search, profile and notes endpoints are scoped to the authenticated tenant.
assert.match(
  clientsListApi,
  /requireModuleContext\('clients', 'clients', req\)/,
);
assert.match(clientsListApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(clientsListApi, /\.eq\('role', 'client'\)/);
assert.match(clientsListApi, /name_complete\.ilike/);
assert.match(clientsListApi, /email\.ilike/);
assert.match(clientsListApi, /num_phone\.ilike/);
assert.match(clientsListApi, /get_crm_clients_page/);
assert.match(clientsListApi, /p_sort: sort/);
assert.match(clientsPage, /params\.set\('sort', sortBy\)/);
assert.match(clientsListApi, /appointment_count/);
assert.match(clientsListApi, /total_spent/);
assert.match(clientsCard, /value="visits"/);
assert.match(clientsCard, /value="spent"/);
assert.doesNotMatch(clientsCard, /wa\.me|tel:|mailto:/);
assert.match(clientsCard, /dashboard\/agenda\?clientId/);
assert.doesNotMatch(clientsCard, /navigator\.clipboard\.writeText/);
assert.match(agendaPage, /new URLSearchParams\(window\.location\.search\)/);
assert.match(agendaPage, /setBookingDialogOpen\(true\)/);
assert.match(
  clientDetailApi,
  /requireModuleContext\('clients', 'clients', req\)/,
);
assert.match(clientDetailApi, /\.eq\('barbershop_id', t\.barbershopId\)/);
assert.match(clientDetailApi, /\.eq\('client_id', clientId\)/);
assert.match(clientDetailApi, /\.from\('appointments'\)/);
assert.match(clientDetailApi, /\.from\('client_notes'\)/);
assert.match(clientDetailApi, /customer_tag_assignments/);
assert.match(clientDetailApi, /customer_tags/);
assert.match(clientProfile, /updateClientTag/);
assert.match(clientProfile, /completedAppointments\[0\]/);
assert.match(
  clientTagsApi,
  /requireModuleContext\('advanced_crm', 'clients', req\)/,
);
assert.match(clientTagsApi, /customer_tag_assignments/);
assert.match(clientTagsApi, /customer_tags/);
assert.match(crmTagsApi, /customer_tags/);
assert.match(crmMetricsMigration, /get_client_crm_metrics/);
assert.match(crmMetricsMigration, /p_barbershop_id/);
assert.match(crmMetricsMigration, /a\.barbershop_id = p_barbershop_id/);
assert.match(clientHistoryMigration, /appointments[\s\S]*?on delete restrict/i);
assert.match(clientHistoryMigration, /client_notes[\s\S]*?on delete restrict/i);
assert.match(
  clientHistoryMigration,
  /loyalty_transactions[\s\S]*?on delete restrict/i,
);
assert.match(
  clientHistoryMigration,
  /marketing_campaign_recipients[\s\S]*?on delete restrict/i,
);
assert.match(historyIndexesMigration, /client_notes_client_fk_idx/);
assert.match(historyIndexesMigration, /loyalty_transactions_client_fk_idx/);
assert.match(
  posClientHistoryMigration,
  /pos_transactions_client_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(
  posClientHistoryMigration,
  /booking_automation_outbox_client_id_fkey[\s\S]*?on delete restrict/i,
);
assert.match(
  clientNotesApi,
  /requireModuleContext\('clients', 'clients', req\)/,
);
assert.match(clientNotesApi, /author_id: tenant\.userId/);
assert.match(clientNotesApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(clientNotesApi, /allowedKeys: \['content'\]/);
assert.match(clientDetailApi, /get_client_crm_insights/);
assert.match(clientDetailApi, /insights: clientInsightsResult\.data/);
assert.match(clientInsightsApi, /requireModuleContext\('clients', 'clients', req\)/);
assert.match(clientInsightsApi, /\.eq\('barbershop_id', tenant\.barbershopId\)/);
assert.match(clientInsightsApi, /get_client_crm_insights/);
assert.match(clientInsightsApi, /p_barbershop_id: tenant\.barbershopId/);
assert.match(clientInsightsApi, /p_client_id: clientId/);
assert.match(crmInsightsMigration, /get_client_crm_insights/);
assert.match(crmInsightsMigration, /percentile_cont\(0\.5\)/);
assert.match(crmInsightsMigration, /completed_visit_count >= 3/);
assert.match(crmInsightsMigration, /expected_return_at/);
assert.match(crmInsightsMigration, /interval '1 day'/);
assert.match(crmInsightsMigration, /authenticated/);
assert.match(crmInsightsMigration, /to service_role/);
assert.match(clientVisitInsights, /returnStatus/);
assert.match(clientVisitInsights, /mostFrequentProfessional/);
assert.match(clientVisitInsights, /mostFrequentService/);
assert.match(clientVisitInsights, /topProducts/);
assert.match(clientVisitInsights, /visitInsightsMethodology/);
assert.match(clientProfileDialog, /ClientVisitInsights/);
assert.match(clientProfileDialog, /\/insights/);
assert.match(crmClientPage, /ClientVisitInsights/);
assert.match(crmClientPage, /json\.insights/);
assert.match(e2eScript, /CRM visit insights tenant isolation/);
assert.match(e2eScript, /returnStatus, 'insufficient_data'/);
assert.match(e2eScript, /medianIntervalDays, null/);

// Client editing persists style notes and retains the tenant-scoped profile data.
assert.match(clientsService, /style_notes\?: string/);
assert.match(clientsHook, /style_notes: editingClient\.style_notes/);

// The migration restores staff-only access to internal notes and enables RLS.
assert.match(migration, /create table if not exists public\.client_notes/i);
assert.match(
  migration,
  /alter table public\.client_notes enable row level security/i,
);
assert.match(migration, /client_notes_tenant_select/);
assert.match(migration, /client_notes_tenant_insert/);
assert.match(migration, /author_id = \(select auth\.uid\(\)\)/);
assert.match(migration, /client\.role = 'client'/);

// Shared dialogs and close controls use readable icons and larger touch targets.
assert.match(dialog, /size-10[\s\S]*?<IconX className="size-5"/);
assert.match(sheet, /size-10[\s\S]*?<IconX className="size-5"/);
assert.match(bookingDrawer, /<X className="size-5" aria-hidden="true" \/>/);
assert.match(dashboardSidebar, /size-10[\s\S]*?<X className="size-5"/);
assert.match(
  packageJson,
  /"qa:client-database": "node scripts\/qa\/client-database\.mjs"/,
);

console.log(
  '[CLIENT_DATABASE_QA] client search, profile history, tenant-scoped notes and close controls passed',
);
