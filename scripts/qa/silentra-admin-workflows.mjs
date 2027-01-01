import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  commandCenter,
  e2e,
  planAdmin,
  supportInbox,
  communicationsConsole,
  changelogConsole,
  highRiskConsole,
  highRiskRoute,
  customWebsitesAdmin,
  enterprisePricingConsole,
  provisioningAdmin,
  validation,
  planCatalogRoute,
  planDetailRoute,
  characteristicRoute,
  capabilityRoute,
  provisioningRoute,
  professionalManagementRoute,
  memberManagementRoute,
  clientManagementRoute,
  organizationRoute,
  planAssignmentRoute,
  runtimeFeatures,
  featureAccess,
  moduleAuthorization,
  quotaService,
  useSubscription,
  useFeatureAccess,
  billingSummary,
  migrationCatalog,
  migrationHardening,
  migrationOffer,
  migrationScheduleProvisioning,
  migrationProfessionalManagement,
  migrationProfessionalSettings,
  migrationMemberRevocation,
  migrationClientProfile,
  migrationAuthLookup,
  publicPlanCatalogRoute,
  pricingSection,
  planComparison,
] = await Promise.all([
  readFile('app/_silentra-admin/command-center.tsx', 'utf8'),
  readFile('scripts/e2e/platform-admin-operations.mjs', 'utf8'),
  readFile('app/_silentra-admin/plan-catalog-admin.tsx', 'utf8'),
  readFile('app/_silentra-admin/support-inbox.tsx', 'utf8'),
  readFile('app/_silentra-admin/communications-console.tsx', 'utf8'),
  readFile('app/_silentra-admin/changelog-console.tsx', 'utf8'),
  readFile('app/_silentra-admin/high-risk-console.tsx', 'utf8'),
  readFile('app/api/silentra-admin/high-risk/route.ts', 'utf8'),
  readFile('app/silentra-admin/websites/custom-websites-admin.tsx', 'utf8'),
  readFile('app/silentra-admin/enterprise-pricing/console.tsx', 'utf8'),
  readFile('app/_silentra-admin/assisted-provisioning-admin.tsx', 'utf8'),
  readFile('lib/validation.ts', 'utf8'),
  readFile('app/api/silentra-admin/plan-catalog/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/plan-catalog/[planId]/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/plan-catalog/[planId]/characteristics/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/plan-catalog/capabilities/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/provisioning/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/professionals/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/members/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/clients/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/shop/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/plan/route.ts', 'utf8'),
  readFile('lib/billing/runtime-plan-features.ts', 'utf8'),
  readFile('services/billing/feature-access.service.ts', 'utf8'),
  readFile('services/modules/authorization.ts', 'utf8'),
  readFile('services/billing/quota.service.ts', 'utf8'),
  readFile('hooks/useSubscription.ts', 'utf8'),
  readFile('hooks/useFeatureAccess.ts', 'utf8'),
  readFile('app/api/stripe/billing-summary/route.ts', 'utf8'),
  readFile('supabase/migrations/20261225180000_silentra_admin_plan_catalog_and_assisted_provisioning.sql', 'utf8'),
  readFile('supabase/migrations/20261225183000_silentra_admin_provisioning_and_plan_assignment_hardening.sql', 'utf8'),
  readFile('supabase/migrations/20261225184000_admin_provisioning_catalog_offer_wrapper.sql', 'utf8'),
  readFile('supabase/migrations/20261225223000_admin_provisioning_weekly_schedule.sql', 'utf8'),
  readFile('supabase/migrations/20261225224500_platform_admin_professional_management.sql', 'utf8'),
  readFile('supabase/migrations/20261229000700_silentra_admin_professional_settings.sql', 'utf8'),
  readFile('supabase/migrations/20261225230000_platform_admin_member_access_revocation.sql', 'utf8'),
  readFile('supabase/migrations/20261225232000_platform_admin_client_profile_management.sql', 'utf8'),
  readFile('supabase/migrations/20261225190000_platform_admin_auth_user_lookup.sql', 'utf8'),
  readFile('app/api/public/plan-catalog/route.ts', 'utf8'),
  readFile('components/hero/pricing-section.tsx', 'utf8'),
  readFile('components/billing/plan-comparison.tsx', 'utf8'),
]);

assert.match(commandCenter, /PlanCatalogAdmin/);
assert.match(commandCenter, /AssistedProvisioningAdmin/);
assert.match(
  commandCenter,
  /type Section =\s*[\s\S]*?\| 'plans'[\s\S]*?\| 'provisioning'/,
  'The Admin navigation section union must include plan management and assisted provisioning.',
);
assert.match(
  commandCenter,
  /type NavItem = \{\s*id: Section;/,
  'Admin navigation items must use the typed section union.',
);
assert.match(commandCenter, /const navGroups: NavGroup\[\] = \[/);
assert.match(commandCenter, /id: 'plans',\s*label:/);
assert.match(commandCenter, /id: 'provisioning',\s*label:/);
assert.match(commandCenter, /const openProvisioning = useCallback/);
assert.match(commandCenter, /onClick=\{\(\) => openProvisioning\(\)\}/);
assert.doesNotMatch(commandCenter, /openProvisioning\(client\.email/);
assert.match(commandCenter, /onClick=\{\(\) => setSection\('plans'\)\}/);
assert.doesNotMatch(commandCenter, /GrowthConsole|Growth Intelligence|section === 'growth'/);
assert.match(commandCenter, /bg-\[#101010\]/);
assert.match(publicPlanCatalogRoute, /eq\('is_public', true\)/);
assert.match(publicPlanCatalogRoute, /characteristics_configured/);
assert.match(pricingSection, /api\/public\/plan-catalog/);
assert.match(pricingSection, /additionalOffers\.map/);
assert.match(pricingSection, /features=\{featureList\('free'\)\}/);
assert.match(pricingSection, /features=\{featureList\('pro'\)\}/);
assert.match(pricingSection, /features=\{featureList\('enterprise'\)\}/);
assert.match(pricingSection, /characteristicsConfigured/);
assert.match(planComparison, /isFeatureIncluded/);
assert.match(planComparison, /getLimit\(item, (?:'barbers'|row\.key)\)/);
assert.match(pricingSection, /characteristicsConfigured/);
assert.match(pricingSection, /!english \? systemOffer/);
assert.match(commandCenter, /bg-\[#191919\]/);

for (const source of [planCatalogRoute, planDetailRoute, characteristicRoute, capabilityRoute, provisioningRoute, planAssignmentRoute]) {
  assert.match(source, /requirePlatformAdmin\(\)/, 'Admin endpoints must enforce platform-admin access.');
}
for (const source of [planDetailRoute, characteristicRoute, capabilityRoute, provisioningRoute, planAssignmentRoute]) {
  assert.match(source, /assertSameOrigin\(request\)/, 'Mutating admin endpoints must validate request origin.');
}

assert.match(planCatalogRoute, /platform_plan_catalog/);
assert.match(planCatalogRoute, /platform_plan_characteristics/);
assert.match(planCatalogRoute, /platform_plan_profile_features/);
assert.match(planCatalogRoute, /platform_feature_catalog/);
assert.match(planCatalogRoute, /pricingMode/);
assert.match(planDetailRoute, /archived_at/);
assert.match(planDetailRoute, /is_system/);
assert.match(planDetailRoute, /body\.isPublic === false/);
assert.match(planDetailRoute, /body\.isActive === false/);
assert.match(planDetailRoute, /nextMode === 'quote'/);
assert.match(planAdmin, /disabled=\{Boolean\(draft\.is_system\)\}/);
assert.match(planAdmin, /disabled=\{Boolean\(draft\.is_system\)\}/);
assert.match(characteristicRoute, /platform_admin_replace_plan_characteristics/);
assert.match(capabilityRoute, /platform_plan_profile_features/);
assert.match(capabilityRoute, /platform_plan_profile_limits/);
assert.match(planAdmin, /Guardar matriz/);
assert.match(planAdmin, /Guardar características/);
assert.match(planAdmin, /Adicionar característica/);
assert.match(planAdmin, /Deixar de vender/);
assert.match(planAdmin, /características comerciais/i);
assert.match(planAdmin, /histórico e as barbearias já associadas mantêm-se/);
assert.match(planAdmin, /Sem capacidade técnica associada/);
assert.match(planAdmin, /Não ativam\s+funcionalidades\s+automaticamente/);
assert.match(planAdmin, /matriz de capacidades técnicas/i);
assert.match(planAdmin, /não cria por si só um novo\s+produto Stripe/);

assert.match(provisioningAdmin, /Criar conta e enviar convite/);
assert.match(provisioningAdmin, /Associar conta existente/);
assert.match(provisioningAdmin, /initialEmail/);
assert.match(provisioningAdmin, /normalizedInitialEmail/);
assert.match(commandCenter, /AssistedProvisioningAdmin initialEmail=""/);
assert.match(provisioningAdmin, /planCatalogId/);
assert.match(provisioningAdmin, /EMAIL_PATTERN\.test\(normalizedEmail\)/);
assert.ok(validation.includes('export const EMAIL_PATTERN = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;'));
assert.match(provisioningRoute, /EMAIL_PATTERN\.test\(email\)/);
assert.match(provisioningRoute, /\.eq\('email', email\)\s*\.limit\(2\)/);
assert.match(provisioningRoute, /PROFILE_LOOKUP_AMBIGUOUS/);
assert.match(provisioningRoute, /Foram encontrados vários perfis Silentra/);
assert.match(provisioningAdmin, /Adicionar o primeiro serviço agora/);
assert.match(provisioningAdmin, /3\. Horário semanal/);
assert.match(provisioningAdmin, /weeklySchedule/);
assert.match(provisioningRoute, /p_weekly_schedule: weeklyScheduleValue/);
assert.match(provisioningRoute, /validateWeeklySchedule\(weeklyScheduleValue, 'pt'\)/);
assert.match(migrationScheduleProvisioning, /public\.is_valid_weekly_schedule\(p_weekly_schedule\)/);
assert.match(migrationScheduleProvisioning, /WEEKLY_SCHEDULE_REQUIRES_OPEN_DAY/);
assert.match(e2e, /closedScheduleRpc/);
assert.match(e2e, /WEEKLY_SCHEDULE_REQUIRES_OPEN_DAY/);
assert.doesNotMatch(commandCenter, /min-h-(?:8|9|10)\b/);
assert.doesNotMatch(provisioningAdmin, /min-h-(?:8|9|10)\b/);
for (const [moduleName, source] of [
  ['catálogo de planos', planAdmin],
  ['suporte', supportInbox],
  ['comunicações', communicationsConsole],
  ['changelog', changelogConsole],
  ['zona de alto risco', highRiskConsole],
  ['websites personalizados', customWebsitesAdmin],
  ['preços Enterprise', enterprisePricingConsole],
]) {
  assert.doesNotMatch(
    source,
    /min-h-(?:8|9|10)\b/,
    'Os alvos de toque de ' + moduleName + ' devem ter pelo menos 44 px.',
  );
}
assert.match(migrationScheduleProvisioning, /update public\.barbershops[\s\S]*weekly_schedule = p_weekly_schedule/);
assert.match(migrationScheduleProvisioning, /to service_role/);
assert.match(commandCenter, /barbershops\//);
assert.match(commandCenter, /Gerir barbearia/);
assert.match(commandCenter, /details\.professionals\.map/);
assert.doesNotMatch(commandCenter, /ClientAccount|loadClients|saveClientProfile|selectedClient|id: 'clients'/);
assert.doesNotMatch(commandCenter, /details\.owner|details\.commercial|details\.metrics/);
assert.match(commandCenter, /details\.members\.map/);
assert.doesNotMatch(
  commandCenter,
  /member\.(?:email|name_complete|phone|num_phone|commission_percentage)|professional\.commission_percentage/,
  'The organization member list must not expose personal or commission data.',
);

assert.match(organizationRoute, /requirePlatformAdmin\(\)/);
assert.match(organizationRoute, /select\('id,name,slug,address,phone,allow_online_bookings,is_public_in_directory'\)/);
assert.match(organizationRoute, /select\('id,name,active'\)/);
assert.doesNotMatch(organizationRoute, /membersResult|from\('appointments'\)|commission_percentage|num_phone|\.select\([^\n]*(?:email|user_id|name_complete)/);

assert.match(professionalManagementRoute, /requirePlatformAdmin\(\)/);
assert.match(professionalManagementRoute, /assertSameOrigin\(request\)/);
assert.match(professionalManagementRoute, /platform_admin_update_barbershop_professional/);
assert.match(
  migrationProfessionalSettings,
  /insert into public\.audit_logs \([\s\S]*?barbershop_id, actor_id, actor_type, actor_name/i,
  'Professional audit events must be tenant-scoped and identify the admin actor.',
);
assert.match(migrationProfessionalSettings, /'admin'/);
assert.match(professionalManagementRoute, /select\('id,name,active,weekly_schedule,buffer_minutes,accepts_multiple_services'\)/);
assert.doesNotMatch(professionalManagementRoute, /commission_percentage|\buser_id\b|name_complete|num_phone|\.select\([^\n]*email/);

assert.match(clientManagementRoute, /consulta e edição de dados pessoais de clientes está desativada/);
assert.doesNotMatch(clientManagementRoute, /from\('users'\)|platform_admin_update_client_profile|name_complete|num_phone|\.select\([^\n]*email/);
assert.doesNotMatch(e2e, /global client directory/);
assert.match(e2e, /Customer PII endpoints are denied/);

assert.match(memberManagementRoute, /requirePlatformAdmin\(\)/);
assert.match(memberManagementRoute, /assertSameOrigin\(request\)/);
assert.match(memberManagementRoute, /platform_admin_remove_barbershop_member/);
assert.match(memberManagementRoute, /export const GET/);
assert.match(memberManagementRoute, /select\('id,role'\)/);
assert.match(memberManagementRoute, /select\('user_id,name,active'\)/);
assert.doesNotMatch(
  memberManagementRoute,
  /select\([^\n]*(?:email|name_complete|num_phone|commission_percentage)/,
  'The platform-admin member directory must not expose personal or commission data.',
);
assert.match(migrationMemberRevocation, /platform_admin_remove_barbershop_member/);
assert.match(migrationMemberRevocation, /OWNER_ACCESS_IMMUTABLE/);
assert.match(migrationMemberRevocation, /enterprise_member_scopes/);
assert.match(migrationMemberRevocation, /enterprise_member_scope_locations/);
assert.match(migrationMemberRevocation, /enterprise_permission_overrides/);
assert.match(migrationMemberRevocation, /barbershop_member_permissions/);
assert.match(migrationMemberRevocation, /staff_permissions/);
assert.match(migrationMemberRevocation, /enterprise_team_invites/);
assert.match(migrationMemberRevocation, /platform\.team_member\.access_revoked/);
assert.match(migrationMemberRevocation, /to service_role/);

assert.ok(
  provisioningRoute.indexOf("validateWeeklySchedule(weeklyScheduleValue, 'pt')") <
    provisioningRoute.indexOf('admin.auth.admin.generateLink'),
  'Reject an invalid opening-hours setup before creating an auth identity or sending an invitation.',
);
assert.equal((provisioningAdmin.match(/setPhone\(e\.target\.value\)/g) ?? []).length, 1, 'O telefone deve ter um único campo no formulário.');
assert.match(provisioningAdmin, /type FormEvent/);
assert.match(provisioningAdmin, /Não criamos nem definimos uma palavra-passe/);
assert.match(provisioningRoute, /admin\.auth\.admin\.generateLink/);
assert.match(provisioningRoute, /platform_admin_create_barbershop_for_owner_with_catalog/);
assert.ok(
  provisioningRoute.indexOf('const { data: offer') < provisioningRoute.indexOf('admin.auth.admin.generateLink'),
  'Validate selected commercial offer before creating an auth account or sending an invitation.',
);
assert.match(provisioningRoute, /p_owner_name: ownerName/);
assert.match(provisioningRoute, /admin\.deleteUser/);
assert.match(provisioningRoute, /ACCOUNT_ALREADY_LINKED/);
assert.match(provisioningRoute, /ACCOUNT_ROLE_NOT_ELIGIBLE/);
assert.match(provisioningRoute, /select\('id,barbershop_id,email,role'\)/);
assert.match(provisioningRoute, /existingRole/);
assert.match(migrationHardening, /OWNER_ROLE_NOT_ELIGIBLE/);
assert.match(migrationHardening, /lower\(coalesce\(v_owner\.role,'client'\)\) not in \('client','owner'\)/);
assert.match(provisioningRoute, /accountMode/);
assert.match(provisioningRoute, /platform_admin_find_auth_user_by_email/);
assert.match(provisioningRoute, /accountRecoveredFromAuth/);
assert.match(provisioningRoute, /export const GET/);
assert.match(provisioningRoute, /getAuthCallbackUrl\(request,\s*'\/reset-password'\)/);
assert.match(provisioningAdmin, /Verificar/);
assert.match(provisioningAdmin, /auth_without_profile/);
assert.match(migrationAuthLookup, /platform_admin_find_auth_user_by_email/);
assert.match(migrationAuthLookup, /auth\.users/);
assert.match(migrationAuthLookup, /SECURITY DEFINER/i);
assert.match(migrationAuthLookup, /REVOKE ALL/i);
assert.match(migrationAuthLookup, /GRANT EXECUTE/i);
assert.match(highRiskRoute, /platform_admin_find_auth_user_by_email/);
assert.match(highRiskRoute, /!profile\.auth_user_id && profile\.email/);
assert.doesNotMatch(highRiskRoute, /profile\.auth_user_id \|\| profile\.id/);
assert.match(highRiskRoute, /matches\.length !== 1/);
assert.match(planAssignmentRoute, /set_barbershop_plan_catalog_assignment/);
assert.match(planAssignmentRoute, /actor_id: user\.id/);
assert.match(planAssignmentRoute, /actor_type: 'admin'/);

assert.match(runtimeFeatures, /platform_plan_has_feature/);
assert.match(runtimeFeatures, /platform_plan_profile_limits/);
assert.match(runtimeFeatures, /if \(!data\) return getPlanLimit\(plan, limit\)/);
assert.match(migrationHardening, /when 'free' then 1/);
assert.match(migrationHardening, /when 'pro' then 5/);
assert.match(runtimeFeatures, /LEGACY_FEATURE_KEYS/);
assert.match(featureAccess, /hasBarbershopPlanFeature/);
assert.match(moduleAuthorization, /hasBarbershopPlanFeature/);
assert.match(quotaService, /getBarbershopPlanLimit/);
assert.match(useSubscription, /featuresConfigured/);
assert.match(useFeatureAccess, /featuresConfigured \? dynamicFeatures/);
assert.match(billingSummary, /getBarbershopPlanFeatures/);
assert.match(billingSummary, /featuresConfigured: true/);

for (const requirement of [
  'platform_plan_catalog',
  'platform_feature_catalog',
  'platform_plan_profile_features',
  'platform_plan_profile_limits',
  'platform_plan_characteristics',
  'platform_admin_create_barbershop_for_owner',
  'platform_plan_has_feature',
  'platform_plan_get_limit',
  'barbershop_plan_assignments',
  'plan_catalog_id',
]) {
  assert.ok(migrationCatalog.includes(requirement), 'Missing admin catalogue schema: ' + requirement);
}
assert.match(migrationHardening, /platform_admin_create_barbershop_for_owner/);
assert.match(migrationHardening, /auth\.users/);
assert.match(migrationHardening, /v_owner_name,50,true/);
assert.doesNotMatch(migrationHardening, /v_owner_name,100,true/);
assert.match(migrationHardening, /get_effective_team_limit/);
assert.match(
  migrationHardening,
  /create or replace function public\.create_professional_with_plan_quota\([\s\S]*?v_limit := public\.get_effective_team_limit\(p_barbershop_id\)/,
  'The atomic professional-creation RPC must use the effective, admin-configurable barbershop quota.',
);
assert.match(
  migrationHardening,
  /v_count >= v_limit[\s\S]*?PROFESSIONAL_LIMIT_REACHED/,
  'The atomic professional-creation RPC must reject creation at the configured quota.',
);
assert.match(
  migrationHardening,
  /pg_advisory_xact_lock[\s\S]*?p_barbershop_id[\s\S]*?insert into public\.professionals/,
  'Professional quota read and insert must remain serialized per barbershop.',
);
assert.match(
  migrationHardening,
  /revoke all on function public\.create_professional_with_plan_quota[\s\S]*?to service_role/,
  'Only the service role may execute the privileged professional-creation RPC.',
);
assert.match(migrationHardening, /set_barbershop_plan_catalog_assignment/);
assert.match(migrationHardening, /platform_admin_replace_plan_characteristics/);
assert.match(migrationCatalog, /characteristics_configured boolean not null default false/);
assert.match(migrationHardening, /characteristics_configured=true/);
assert.match(provisioningRoute, /platform_admin_create_barbershop_for_owner_with_catalog/);
assert.match(migrationOffer, /platform_admin_create_barbershop_for_owner_with_catalog/);
assert.match(migrationOffer, /p_owner_name/);

console.log('Silentra Admin plans, capabilities and assisted provisioning contracts passed.');

const provisioningPaymentRoute = await readFile(
  'app/api/silentra-admin/provisioning/payment/route.ts',
  'utf8',
);
const financeConsole = await readFile(
  'app/_silentra-admin/platform-admin-console.tsx',
  'utf8',
);
assert.match(provisioningAdmin, /promotionCode/);
assert.match(provisioningAdmin, /paymentLink/);
assert.match(provisioningAdmin, /provisioning\/payment/);
assert.match(provisioningPaymentRoute, /ManualPaymentService\.createRequest/);
assert.match(provisioningPaymentRoute, /ManualPaymentService\.sendPayment/);
assert.match(provisioningPaymentRoute, /assertSameOrigin\(request\)/);
assert.match(provisioningPaymentRoute, /requirePlatformAdmin\(\)/);
assert.match(provisioningRoute, /p_plan: 'free'/);
assert.match(financeConsole, /id: 'payments'/);
assert.match(financeConsole, /id: 'payment_requests'/);
assert.match(financeConsole, /id: 'renewals'/);
