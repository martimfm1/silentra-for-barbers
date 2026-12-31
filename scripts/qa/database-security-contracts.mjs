import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const read = (file) => readFile(join(root, file), 'utf8');

const initialHardening = await read(
  'supabase/migrations/20261101225911_harden_production_tenant_rls.sql',
);
const serviceRolePublicSchemaPrivileges = await read(
  'supabase/migrations/20261123102000_restore_service_role_public_schema_privileges.sql',
);
const serviceRoleUsersPrivileges = await read(
  'supabase/migrations/20261123100000_restore_service_role_users_privileges.sql',
);
const appointmentUpdateHardening = await read(
  'supabase/migrations/20261101230103_harden_appointment_update_rls.sql',
);
const enterpriseModuleReadHardening = await read(
  'supabase/migrations/20261206235000_scope_enterprise_module_reads.sql',
);
const privateHelperHardening = await read(
  'supabase/migrations/20261101230225_move_tenant_permission_helper_private.sql',
);
const loyaltyRedemptionHardening = await read(
  'supabase/migrations/20261101230417_fix_loyalty_redemption_api.sql',
);
const teamMemberHardening = await read(
  'supabase/migrations/20261101233345_harden_team_member_management_rpc.sql',
);
const internalTableHardening = await read(
  'supabase/migrations/20261101233354_revoke_internal_table_client_grants.sql',
);
const clientTableDdlPrivilegeHardening = await read(
  'supabase/migrations/20261206235900_revoke_client_table_ddl_privileges.sql',
);
const appointmentReferenceIndexes = await read(
  'supabase/migrations/20261101235218_add_appointment_reference_indexes.sql',
);
const rlsPolicyPerformance = await read(
  'supabase/migrations/20261101235220_optimize_rls_policy_initplans.sql',
);
const appointmentClientRpcHardening = await read(
  'supabase/migrations/20261105001000_enforce_client_permission_in_appointment_rpc.sql',
);

const crmAppointmentSyncIdFix = await read(
  'supabase/migrations/20261130123000_fix_crm_client_sync_profile_id.sql',
);
assert.ok(
  crmAppointmentSyncIdFix.includes(
    'insert into public.users (\n      id,\n      barbershop_id,\n      name_complete,\n      num_phone,\n      email,\n      role\n    )',
  ) && crmAppointmentSyncIdFix.includes('gen_random_uuid()'),
  'CRM customer rows created by appointment sync must receive a profile UUID without creating an Auth account.',
);
const servicesTablePrivileges = await read(
  'supabase/migrations/20261130102000_restore_services_table_privileges.sql',
);
const professionalsTablePrivileges = await read(
  'supabase/migrations/20261130114500_restore_professional_table_privileges.sql',
);
assert.ok(
  professionalsTablePrivileges.includes(
    'REVOKE ALL PRIVILEGES ON TABLE public.professionals FROM PUBLIC, anon',
  ),
  'Professional rows must not be readable or writable through the anonymous role.',
);
assert.ok(
  professionalsTablePrivileges.includes(
    'GRANT SELECT ON TABLE public.professionals TO authenticated',
  ),
  'Authenticated dashboard reads must be subject to the existing tenant-scoped professional RLS policies.',
);
assert.ok(
  professionalsTablePrivileges.includes(
    'GRANT ALL PRIVILEGES ON TABLE public.professionals TO service_role',
  ),
  'Trusted booking and backend operations must retain professional-table access.',
);
assert.ok(
  professionalsTablePrivileges.includes(
    "has_table_privilege('anon', 'public.professionals', 'SELECT')",
  ) &&
    professionalsTablePrivileges.includes(
      "has_table_privilege('anon', 'public.professionals', 'INSERT')",
    ) &&
    professionalsTablePrivileges.includes(
      "has_table_privilege('anon', 'public.professionals', 'UPDATE')",
    ) &&
    professionalsTablePrivileges.includes(
      "has_table_privilege('anon', 'public.professionals', 'DELETE')",
    ),
  'Anonymous professional access must be verified as revoked.',
);
assert.ok(
  professionalsTablePrivileges.includes(
    'REVOKE ALL PRIVILEGES ON TABLE public.professionals FROM PUBLIC, anon, authenticated',
  ) &&
    professionalsTablePrivileges.includes(
      "has_table_privilege('authenticated', 'public.professionals', 'SELECT')",
    ) &&
    professionalsTablePrivileges.includes(
      "OR has_table_privilege('authenticated', 'public.professionals', 'INSERT')",
    ) &&
    professionalsTablePrivileges.includes(
      "OR has_table_privilege('authenticated', 'public.professionals', 'UPDATE')",
    ) &&
    professionalsTablePrivileges.includes(
      "OR has_table_privilege('authenticated', 'public.professionals', 'DELETE')",
    ),
  'Authenticated professional access must stay read-only; writes go through the quota-checked API.',
);
assert.match(
  servicesTablePrivileges,
  /REVOKE ALL PRIVILEGES ON TABLE public\.services FROM PUBLIC/i,
  'Services must not inherit broad PUBLIC table privileges.',
);
assert.match(
  servicesTablePrivileges,
  /GRANT SELECT ON TABLE public\.services TO anon, authenticated/i,
  'Public storefront and authenticated dashboard reads require explicit SELECT table privileges.',
);
assert.match(
  servicesTablePrivileges,
  /GRANT INSERT, UPDATE, DELETE ON TABLE public\.services TO authenticated/i,
  'Authenticated service writes must be paired with the existing tenant-scoped RLS policies.',
);
assert.match(
  servicesTablePrivileges,
  /GRANT ALL PRIVILEGES ON TABLE public\.services TO service_role/i,
  'Trusted server-side service operations must retain full table access.',
);
assert.match(
  servicesTablePrivileges,
  /has_table_privilege\('anon',[\s\S]*'SELECT'[\s\S]*'INSERT'[\s\S]*'UPDATE'[\s\S]*'DELETE'/i,
  'The migration must verify public read-only access for anonymous callers.',
);

const bookingApi = await read('app/api/bookings/route.ts');
const multiServiceBookingMigration = await read(
  'supabase/migrations/20261221123000_multi_service_public_bookings.sql',
);
const publicBookingCustomerNoteMigration = await read(
  'supabase/migrations/20261223140000_public_booking_customer_note.sql',
);
const atomicBookingCustomerNoteMigration = await read(
  'supabase/migrations/20261223150000_atomic_booking_customer_note.sql',
);

assert.match(
  initialHardening,
  /revoke all privileges on table public\.appointments from anon/i,
  'Anonymous users must not have direct appointment table privileges.',
);
assert.match(
  initialHardening,
  /appointments_staff_read_tenant[\s\S]*has_barbershop_permission/i,
  'Appointment reads must be restricted to the current tenant and agenda permission.',
);
assert.match(
  initialHardening,
  /appointments_staff_insert_tenant[\s\S]*status in \('pending', 'scheduled'\)/i,
  'Direct authenticated appointment inserts must be tenant-checked and limited to initial states.',
);
assert.match(
  initialHardening,
  /revoke all privileges on table public\.users from anon/i,
  'Anonymous users must not have direct user/CRM table privileges.',
);
assert.match(
  serviceRoleUsersPrivileges,
  /grant all privileges on table public\.users to service_role/i,
  'Trusted server-side routes must retain full user/profile table access.',
);
assert.match(
  serviceRoleUsersPrivileges,
  /has_table_privilege\('service_role',[\s\S]*'SELECT'[\s\S]*'INSERT'[\s\S]*'UPDATE'[\s\S]*'DELETE'/i,
  'The service-role user grant must be verified for every required write/read operation.',
);
assert.match(
  serviceRolePublicSchemaPrivileges,
  /GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role/i,
  'Trusted backend access must be restored for existing public-schema tables.',
);
assert.match(
  serviceRolePublicSchemaPrivileges,
  /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public[\s\S]*GRANT ALL PRIVILEGES ON TABLES TO service_role/i,
  'Future public tables must inherit trusted service-role access.',
);
assert.match(
  serviceRolePublicSchemaPrivileges,
  /GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role/i,
  'Trusted backend access must include public-schema sequences.',
);
assert.match(
  serviceRolePublicSchemaPrivileges,
  /has_table_privilege\('service_role',[\s\S]*'public\.shops',[\s\S]*'INSERT'[\s\S]*'UPDATE'[\s\S]*'DELETE'/i,
  'The public storefront table must be verified for trusted backend reads and writes.',
);
assert.match(
  initialHardening,
  /grant update \([\s\S]*name_complete[\s\S]*birth_date[\s\S]*\) on table public\.users/i,
  'Authenticated users may only update safe profile/CRM fields.',
);
assert.doesNotMatch(
  initialHardening,
  /grant update \([^)]*\b(role|barbershop_id|id)\b/i,
  'Protected account/tenant columns must never be granted for client updates.',
);
assert.match(
  initialHardening,
  /barbershops_owner_admin_update[\s\S]*actor\.role in \('owner', 'admin'\)/i,
  'Barbershop writes must be restricted to its owner/admin.',
);
assert.doesNotMatch(
  initialHardening,
  /create policy[^;]+to public[^;]+for update/i,
  'No permissive public UPDATE policy may be recreated.',
);

assert.match(
  appointmentUpdateHardening,
  /appointments_staff_update_tenant[\s\S]*with check[\s\S]*has_barbershop_permission/i,
  'Appointment updates must remain restricted to the caller tenant and agenda permission.',
);
assert.match(
  appointmentUpdateHardening,
  /new\.barbershop_id is distinct from old\.barbershop_id/i,
  'An appointment tenant must not be reassigned by a direct update.',
);
assert.match(
  appointmentUpdateHardening,
  /new\.service_id is distinct from old\.service_id[\s\S]*new\.professional_id is distinct from old\.professional_id[\s\S]*new\.client_id is distinct from old\.client_id/i,
  'Changed appointment references must be checked against the same tenant.',
);

assert.match(
  privateHelperHardening,
  /create schema if not exists private/i,
  'The permission helper must live in a non-exposed schema.',
);
assert.match(
  privateHelperHardening,
  /create or replace function private\.has_barbershop_permission/i,
  'The private permission helper must exist.',
);
assert.match(
  privateHelperHardening,
  /grant usage on schema private to authenticated, service_role/i,
  'Only trusted authenticated/server roles should be allowed to resolve the private helper schema.',
);
assert.match(
  privateHelperHardening,
  /drop function if exists public\.has_barbershop_permission/i,
  'The previous public RPC must be removed.',
);

assert.match(
  loyaltyRedemptionHardening,
  /drop function if exists public\.redeem_loyalty_reward\([\s\S]*timestamptz\s*\)/i,
  'The obsolete five-argument redemption RPC must be removed.',
);
assert.match(
  loyaltyRedemptionHardening,
  /p_token_encrypted text[\s\S]*p_code_encrypted text/i,
  'The current redemption RPC must persist encrypted voucher recovery material.',
);
assert.match(
  loyaltyRedemptionHardening,
  /grant execute on function public\.redeem_loyalty_reward\([\s\S]*to service_role/i,
  'Only the server-side service role may execute the redemption RPC.',
);
assert.doesNotMatch(
  loyaltyRedemptionHardening,
  /to authenticated/i,
  'The redemption RPC must not be executable by authenticated users.',
);

assert.match(
  teamMemberHardening,
  /v_actor_role <> 'owner'[\s\S]*team_permission_required/i,
  'Only the tenant owner may change team roles and permissions.',
);
assert.match(
  teamMemberHardening,
  /p_permissions is not null and jsonb_typeof\(p_permissions\) <> 'object'/i,
  'Team permissions must be a JSON object.',
);
assert.match(
  teamMemberHardening,
  /jsonb_each\(v_permissions\)[\s\S]*jsonb_typeof\(permission_entry\.value\) <> 'boolean'/i,
  'Team permission values must be booleans.',
);
assert.match(
  teamMemberHardening,
  /permissions\.user_id = p_user_id[\s\S]*permissions\.barbershop_id = v_shop/i,
  'Removing a team member must scope permission cleanup to the same tenant.',
);
assert.match(
  teamMemberHardening,
  /v_target_role = 'client'[\s\S]*clients_are_not_team_members/i,
  'The team removal RPC must not detach CRM clients.',
);

assert.match(
  internalTableHardening,
  /pg_catalog\.to_regclass/i,
  'Internal table hardening must safely detect optional tables before changing privileges.',
);
for (const table of [
  'audit_logs',
  'email_queue',
  'notification_queue',
  'notification_subscriptions',
  'platform_settings',
  'rate_limits',
  'verification_tokens',
]) {
  assert.ok(
    internalTableHardening.includes(`'${table}'`),
    `Internal table hardening must include ${table}.`,
  );
}
assert.match(
  internalTableHardening,
  /REVOKE ALL ON TABLE public\.%I FROM public, anon, authenticated/i,
  'Existing internal tables must not be exposed to client roles.',
);
assert.match(
  internalTableHardening,
  /GRANT ALL ON TABLE public\.%I TO service_role/i,
  'Trusted server-side workers must retain access to internal tables.',
);

assert.match(
  appointmentReferenceIndexes,
  /create index if not exists appointments_client_id_fk_idx[\s\S]*on public\.appointments \(client_id\)/i,
  'Appointment client foreign keys must have a full leading-column B-tree index.',
);
assert.match(
  appointmentReferenceIndexes,
  /create index if not exists appointments_professional_id_fk_idx[\s\S]*on public\.appointments \(professional_id\)/i,
  'Appointment professional foreign keys must have a full leading-column B-tree index.',
);
assert.match(
  appointmentReferenceIndexes,
  /create index if not exists appointments_service_id_fk_idx[\s\S]*on public\.appointments \(service_id\)/i,
  'Appointment service foreign keys must have a full leading-column B-tree index.',
);
assert.match(
  appointmentReferenceIndexes,
  /drop index if exists public\.idx_appointments_management_token[\s\S]*drop index if exists public\.locations_parent_barbershop_idx[\s\S]*drop index if exists public\.locations_parent_barbershop_slug_idx[\s\S]*drop index if exists public\.loyalty_rewards_shop_idx[\s\S]*drop index if exists public\.marketing_campaigns_birthday_repair_idx/i,
  'Only the redundant indexes must be removed; canonical unique/constraint indexes must remain.',
);

assert.doesNotMatch(
  appointmentReferenceIndexes,
  /drop index if exists public\.idx_appointments_management_token_expires_at/i,
  'The independent appointment expiry index must be preserved.',
);

assert.doesNotMatch(
  appointmentReferenceIndexes,
  /where (client_id|professional_id|service_id) is not null/i,
  'Foreign-key coverage indexes must not be partial.',
);

assert.match(
  appointmentReferenceIndexes,
  /create index if not exists appointments_client_id_fk_idx[\s\S]*create index if not exists appointments_professional_id_fk_idx[\s\S]*create index if not exists appointments_service_id_fk_idx/i,
  'Appointment foreign-key references must have full B-tree indexes.',
);
assert.doesNotMatch(
  appointmentReferenceIndexes,
  /where client_id is not null|where professional_id is not null|where service_id is not null/i,
  'Foreign-key indexes must not be partial indexes.',
);
assert.match(
  rlsPolicyPerformance,
  /\(select auth\.uid\(\)\)/i,
  'RLS policies must cache auth.uid() per statement.',
);
assert.match(
  rlsPolicyPerformance,
  /select public\.get_my_barbershop_id\(\)/i,
  'RLS policies must cache tenant helper calls per statement.',
);
assert.match(
  rlsPolicyPerformance,
  /drop policy if exists reviews_public_read[\s\S]*drop policy if exists "Leitura pública de serviços"/i,
  'Redundant public SELECT policies must be removed without removing the canonical public policy.',
);
assert.match(
  rlsPolicyPerformance,
  /drop policy if exists subscriptions_select_own[\s\S]*create policy subscriptions_select_own[\s\S]*or barbershop_id =/i,
  'Subscription SELECT policies must be consolidated without changing either access path.',
);

assert.match(
  rlsPolicyPerformance,
  /create policy "Permitir update de serviços da barbearia"[\s\S]*using \(\(select public\.get_my_barbershop_id\(\)\)\s*(?:::uuid)?\s*=/i,
  'Service write policies must cache the tenant helper per statement.',
);
assert.doesNotMatch(
  rlsPolicyPerformance,
  /get_my_barbershop_id\(\)\)\s*=\s*\(barbershop_id\)::text/i,
  'Service tenant checks must compare UUID columns as UUIDs.',
);

assert.match(
  rlsPolicyPerformance,
  /create policy marketing_campaigns_staff_read[\s\S]*select public\.get_my_barbershop_id\(\)/i,
  'Marketing tenant policies must cache the tenant helper per statement.',
);

assert.match(
  publicBookingCustomerNoteMigration,
  /add column if not exists customer_note text[\s\S]*char_length\(customer_note\) <= 500/i,
  'Public booking notes must be stored in a bounded appointment column.',
);

assert.match(
  atomicBookingCustomerNoteMigration,
  /create_multi_service_booking_atomic[\s\S]*p_customer_note text[\s\S]*set customer_note = nullif\(btrim\(p_customer_note\), ''\)/i,
  'Public booking notes must be written in the same transaction as the appointment.',
);
assert.match(
  atomicBookingCustomerNoteMigration,
  /create_multi_service_booking_for_integration_atomic[\s\S]*p_customer_note text[\s\S]*to service_role/i,
  'Integration booking notes must use a service-role-only atomic RPC.',
);

assert.match(
  bookingApi,
  /create_multi_service_booking_with_quantities_atomic/,
  'Public booking must use the quantity-aware atomic booking RPC.',
);
assert.match(
  bookingApi,
  /create_multi_service_booking_for_integration_with_quantities_atomic/,
  'Integrated public booking must use the idempotent quantity-aware atomic RPC.',
);
assert.match(
  multiServiceBookingMigration,
  /revoke all on function public\.create_multi_service_booking_atomic\([\s\S]*?grant execute on function public\.create_multi_service_booking_atomic\([\s\S]*?to service_role/i,
  'Atomic multi-service booking RPC must remain service-role-only.',
);
assert.match(
  multiServiceBookingMigration,
  /revoke all on function public\.create_multi_service_booking_for_integration_atomic\([\s\S]*?grant execute on function public\.create_multi_service_booking_for_integration_atomic\([\s\S]*?to service_role/i,
  'Integrated atomic multi-service booking RPC must remain service-role-only.',
);

assert.match(
  appointmentClientRpcHardening,
  /private\.has_barbershop_permission\([\s\S]*array\['clients'\]::text\[\]/i,
  'The SECURITY DEFINER appointment-to-CRM RPC must enforce the tenant clients permission internally.',
);
assert.match(
  appointmentClientRpcHardening,
  /revoke all on function public\.add_client_from_completed_appointment\(uuid, uuid\)[\s\S]*grant execute on function public\.add_client_from_completed_appointment\(uuid, uuid\)\s*to authenticated/i,
  'The appointment-to-CRM RPC must remain authenticated-only.',
);
assert.match(
  appointmentClientRpcHardening,
  /set search_path = ''/i,
  'The SECURITY DEFINER appointment-to-CRM RPC must use an empty search_path.',
);

const barbershopReadHardening = await read(
  'supabase/migrations/20261122154328_restrict_public_barbershop_read.sql',
);
const barbershopDashboardView = await read(
  'supabase/migrations/20261230233000_create_tenant_scoped_barbershop_dashboard_settings_view.sql',
);
const barbershopDashboardRls = await read(
  'supabase/migrations/20261230234500_enforce_rls_on_barbershop_dashboard_view.sql',
);
const publicProfileResolver = await read('lib/barbershops/public-profile.ts');
const enterpriseLandingPage = await read('app/site/[slug]/page.tsx');
const publicBookingAvailability = await read(
  'app/api/shops/[id]/booking-data/route.ts',
);
const barbershopSettingsService = await read(
  'app/dashboard/_services/barbershop.service.ts',
);
const legacyClientsService = await read(
  'app/dashboard/_services/clients.service.ts',
);
const barbershopLocationRoute = await read(
  'app/api/barbershops/[barbershopId]/location/route.ts',
);

assert.ok(
  barbershopReadHardening.includes(
    'revoke all privileges on table public.barbershops from anon, authenticated;',
  ),
  'Direct Data API table grants must be removed before least-privilege grants are restored.',
);
assert.ok(
  barbershopReadHardening.includes('revoke all privileges (') &&
    barbershopReadHardening.includes(
      ') on table public.barbershops from anon, authenticated;',
    ),
  'Existing column-level grants must also be revoked.',
);
assert.ok(
  barbershopReadHardening.includes('grant select (') &&
    barbershopReadHardening.includes(
      ') on table public.barbershops to authenticated;',
    ),
  'Authenticated dashboard reads must be limited to an explicit column allowlist.',
);
assert.ok(
  barbershopReadHardening.includes(
    'grant update (address) on table public.barbershops to authenticated;',
  ),
  'The only direct client-side barbershop table update must be the tenant-checked location address.',
);
assert.ok(
  barbershopReadHardening.includes(
    'drop policy if exists barbershops_public_read on public.barbershops;',
  ),
  'The unconditional public read policy must be removed.',
);
assert.ok(
  barbershopReadHardening.includes(
    'create policy barbershops_authenticated_tenant_read',
  ) &&
    barbershopReadHardening.includes('to authenticated') &&
    barbershopReadHardening.includes('actor.id = (select auth.uid())') &&
    barbershopReadHardening.includes('actor.barbershop_id = barbershops.id'),
  'Authenticated reads must be limited to staff belonging to the exact current tenant.',
);
assert.ok(
  !barbershopReadHardening.includes('to anon'),
  'No anonymous Data API read policy may be recreated for barbershops.',
);
assert.ok(
  publicProfileResolver.includes('createAdminClient()'),
  'Public profile resolution must remain on the server-side service client.',
);
assert.ok(
  enterpriseLandingPage.includes('createAdminClient()'),
  'Enterprise landing-page reads must remain server-side after public Data API access is removed.',
);
assert.ok(
  publicBookingAvailability.includes('createAdminClient()'),
  'Public availability must continue through the validated server-side endpoint.',
);
assert.ok(
  !legacyClientsService.includes(".from('barbershops')"),
  'The legacy customer service must not retain broad direct barbershop config reads or writes.',
);
assert.ok(
  barbershopSettingsService.includes(
    ".from('barbershop_dashboard_settings' as any)",
  ) &&
    barbershopSettingsService.includes('.select(') &&
    barbershopDashboardView.includes('with (security_barrier = true)') &&
    barbershopDashboardView.includes('actor.id = (select auth.uid())') &&
    barbershopDashboardView.includes('actor.barbershop_id = b.id') &&
    barbershopDashboardView.includes(
      'revoke all on table public.barbershop_dashboard_settings from public, anon, authenticated;',
    ) &&
    barbershopDashboardView.includes(
      '(select private.current_session_meets_mfa_assurance())',
    ) &&
    barbershopDashboardView.includes(
      'grant select on table public.barbershop_dashboard_settings to authenticated;',
    ) &&
    barbershopDashboardRls.includes('security_invoker = true'),
  'The dashboard settings service must use the explicit-column, tenant-scoped, MFA-protected authenticated settings view.',
);
assert.ok(
  !barbershopSettingsService.includes(".select('*')"),
  'The dashboard settings service must not depend on SELECT *.',
);
assert.ok(
  barbershopLocationRoute.includes('profile?.barbershop_id !== barbershopId') &&
    barbershopLocationRoute.includes(
      "!['owner', 'admin'].includes(profile.role)",
    ) &&
    barbershopLocationRoute.includes(".from('barbershops')") &&
    barbershopLocationRoute.includes('.update({ address })'),
  'The address-only direct update must check the authenticated tenant and owner/admin role.',
);

const publicBookingCreateRoute = await read('app/api/bookings/route.ts');
const publicDirectoryRoute = await read('app/api/shops/route.ts');
const publicSlotsRoute = await read('app/api/shops/[id]/slots/route.ts');
const privateMbwaySettingsRoute = await read(
  'app/api/barbershops/mbway-settings/route.ts',
);

const selectGrantStart = barbershopReadHardening.indexOf('grant select (');
const selectGrantEnd = barbershopReadHardening.indexOf(
  ') on table public.barbershops to authenticated;',
  selectGrantStart,
);
assert.ok(selectGrantStart >= 0 && selectGrantEnd > selectGrantStart);
const selectGrant = barbershopReadHardening.slice(
  selectGrantStart,
  selectGrantEnd,
);
assert.ok(
  !selectGrant.includes('mbway_phone'),
  'The private MB WAY destination must not be readable by every authenticated staff member.',
);
assert.ok(
  privateMbwaySettingsRoute.includes(
    "!['owner', 'admin'].includes(profile.role)",
  ) &&
    privateMbwaySettingsRoute.includes(
      ".select('mbway_enabled, mbway_phone')",
    ) &&
    privateMbwaySettingsRoute.includes(".eq('id', profile.barbershop_id)"),
  'The MB WAY destination must be served only after owner/admin authorization and scoped to the authenticated tenant.',
);
assert.ok(
  !barbershopSettingsService.includes('mbway_enabled, mbway_phone') &&
    barbershopSettingsService.includes(
      "fetch('/api/barbershops/mbway-settings'",
    ),
  'Dashboard config must not read mbway_phone directly from the broad tenant SELECT grant.',
);
assert.ok(
  publicBookingCreateRoute.includes('const admin = createAdminClient()') &&
    publicBookingCreateRoute.includes('await admin') &&
    !publicBookingCreateRoute.includes('createClient'),
  'Public booking creation must resolve barbershop, service and block data server-side.',
);
assert.ok(
  publicDirectoryRoute.includes('const admin = createAdminClient()') &&
    !publicDirectoryRoute.includes('createClient') &&
    publicDirectoryRoute.includes(
      ".eq('barbershops.is_public_in_directory', true)",
    ),
  'The public directory must use server-side reads and keep its public-directory visibility filter.',
);
assert.ok(
  publicSlotsRoute.includes('createAdminClient()') &&
    publicSlotsRoute.includes('await admin') &&
    !publicSlotsRoute.includes('createClient'),
  'Public booking slots must not depend on anonymous SELECT from barbershops.',
);

assert.ok(
  publicBookingAvailability.includes(
    'mbwayPhone: manualPrepaymentEnabled ? mbwayPhone :',
  ) &&
    publicBookingAvailability.includes(
      'whatsappPhone: manualPrepaymentEnabled ? whatsappPhone :',
    ),
  'Public booking availability must not return payment destination numbers when MB WAY prepayment is unavailable.',
);

assert.match(
  clientTableDdlPrivilegeHardening,
  /revoke truncate, references, trigger[\s\S]*on all tables in schema public[\s\S]*from public, anon, authenticated/i,
  'Public, anonymous and authenticated roles must not retain table-level TRUNCATE, REFERENCES or TRIGGER privileges.',
);
assert.match(
  clientTableDdlPrivilegeHardening,
  /information_schema\.column_privileges[\s\S]*privilege_type = 'REFERENCES'[\s\S]*execute format\([\s\S]*revoke references/i,
  'Column-level REFERENCES grants must also be revoked.',
);
assert.match(
  clientTableDdlPrivilegeHardening,
  /alter default privileges for role postgres in schema public[\s\S]*revoke truncate, references, trigger[\s\S]*on tables from public, anon, authenticated/i,
  'Postgres-created public tables must not inherit client DDL privileges.',
);
assert.match(
  clientTableDdlPrivilegeHardening,
  /has_table_privilege\([\s\S]*'TRUNCATE'[\s\S]*'REFERENCES'[\s\S]*'TRIGGER'/i,
  'The migration must fail if client table-level DDL privileges remain.',
);
assert.match(
  clientTableDdlPrivilegeHardening,
  /has_column_privilege\([\s\S]*'REFERENCES'/i,
  'The migration must fail if client column-level REFERENCES privileges remain.',
);
assert.match(
  clientTableDdlPrivilegeHardening,
  /from public, anon, authenticated/i,
  'The revocation must include inherited PUBLIC permissions as well as direct API-role grants.',
);
assert.doesNotMatch(
  clientTableDdlPrivilegeHardening,
  /revoke (?:all|select|insert|update|delete)[\s\S]*on all tables/i,
  'The hardening must not remove normal application read/write privileges.',
);

const enterpriseReadPolicies = [
  [
    /create policy pos_transactions_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['pos'\]::text\[\]/i,
    'POS transaction reads must require the POS permission.',
  ],
  [
    /create policy pos_transaction_items_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['pos'\]::text\[\]/i,
    'POS item reads must inherit POS permission from their parent transaction.',
  ],
  [
    /create policy inventory_products_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['pos', 'inventory'\]::text\[\]/i,
    'The browser POS catalogue must be readable only with POS or inventory permission.',
  ],
  [
    /create policy inventory_movements_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['inventory'\]::text\[\]/i,
    'Inventory movement reads must require inventory permission.',
  ],
  [
    /create policy commissions_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['commissions'\]::text\[\]/i,
    'Commission reads must require commissions permission.',
  ],
  [
    /create policy marketplace_orders_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['pos'\]::text\[\]/i,
    'Marketplace order reads must require POS permission.',
  ],
  [
    /create policy marketplace_order_items_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['pos'\]::text\[\]/i,
    'Marketplace order item reads must inherit POS permission from their parent order.',
  ],
  [
    /create policy locations_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['team'\]::text\[\]/i,
    'Location reads must require team permission.',
  ],
  [
    /create policy location_members_staff_read[\s\S]*private\.has_barbershop_permission[\s\S]*array\['team'\]::text\[\]/i,
    'Location membership reads must require team permission.',
  ],
];
for (const [pattern, message] of enterpriseReadPolicies) {
  assert.match(enterpriseModuleReadHardening, pattern, message);
}
assert.match(
  enterpriseModuleReadHardening,
  /revoke all privileges on table[\s\S]*from public, anon, authenticated/i,
  'Enterprise table writes must be revoked from API client roles.',
);
assert.match(
  enterpriseModuleReadHardening,
  /grant select on table[\s\S]*to authenticated/i,
  'Authenticated browser reads must remain available only through module-scoped SELECT policies.',
);
assert.match(
  enterpriseModuleReadHardening,
  /alter default privileges for role postgres in schema public[\s\S]*revoke all on tables from public, anon, authenticated/i,
  'Postgres-created public tables must not inherit client access.',
);
assert.match(
  enterpriseModuleReadHardening,
  /alter default privileges for role postgres in schema public[\s\S]*revoke all on sequences from public, anon, authenticated/i,
  'Postgres-created public sequences must not inherit client access.',
);
assert.match(
  enterpriseModuleReadHardening,
  /supabase_admin[\s\S]*separately authorized admin change/i,
  'Supabase-admin-owned defaults must remain an explicit privileged follow-up, not a silently assumed migration capability.',
);
assert.match(
  enterpriseModuleReadHardening,
  /has_column_privilege[\s\S]*column-level write privileges/i,
  'The migration must fail if column-level client writes remain.',
);
assert.match(
  enterpriseModuleReadHardening,
  /has_table_privilege\([\s\S]*'service_role'[\s\S]*'INSERT'[\s\S]*'UPDATE'[\s\S]*'DELETE'/i,
  'Trusted service-role writers must remain available.',
);
assert.doesNotMatch(
  enterpriseModuleReadHardening,
  /get_my_barbershop_id\(\)/i,
  'Enterprise financial and location read policies must not rely on tenant membership alone.',
);


const pgNetSchemaHardening = await read(
  'supabase/migrations/20261228025825_reinstall_pg_net_in_extensions_schema.sql',
);
assert.match(
  pgNetSchemaHardening,
  /LOCK TABLE net\.http_request_queue, net\._http_response IN ACCESS EXCLUSIVE MODE/i,
  'pg_net must be quiesced while its schema is recreated.',
);
assert.match(
  pgNetSchemaHardening,
  /IF EXISTS \(SELECT 1 FROM net\.http_request_queue\)[\s\S]*refusing to recreate/i,
  'The pg_net migration must refuse to discard pending requests.',
);
assert.match(
  pgNetSchemaHardening,
  /CREATE TEMP TABLE pg_net_http_response_backup[\s\S]*to_jsonb\(response_row\)/i,
  'Existing pg_net diagnostic responses must be preserved during the schema move.',
);
assert.match(
  pgNetSchemaHardening,
  /DROP EXTENSION pg_net;[\s\S]*CREATE EXTENSION pg_net WITH SCHEMA extensions/i,
  'pg_net must be reinstalled in the dedicated extensions schema.',
);

const productionRpcReconciliation = await read(
  'supabase/migrations/20261228025702_reconcile_production_rpc_hardening.sql',
);
for (const functionName of [
  'complete_barbershop_onboarding',
  'create_barbershop_onboarding',
  'enterprise_accept_team_invite',
  'enterprise_create_team_invite',
  'get_my_barbershop_id',
  'is_admin',
  'join_barbershop_with_invite',
  'list_barbershop_members',
  'revoke_barbershop_invite',
  'set_barbershop_avatar_url',
  'sync_barber_professional',
  'update_barbershop_config',
  'update_barbershop_mbway_settings',
]) {
  assert.ok(
    productionRpcReconciliation.includes(`CREATE OR REPLACE FUNCTION public.${functionName}(`),
    `Production RPC reconciliation must include ${functionName}.`,
  );
}
assert.equal(
  (productionRpcReconciliation.match(/SET search_path TO ''/g) ?? []).length,
  14,
  'Every reconciled SECURITY DEFINER RPC must use an empty search_path.',
);

const anonymousMarketplaceReadHardening = await read(
  'supabase/migrations/20261228025539_persist_anonymous_marketplace_and_internal_read_hardening.sql',
);
assert.match(
  anonymousMarketplaceReadHardening,
  /REVOKE SELECT ON TABLE public\.%I FROM anon/i,
  'Internal tenant tables must not retain anonymous SELECT privileges.',
);
assert.match(
  anonymousMarketplaceReadHardening,
  /has_table_privilege\([\s\S]*'anon'[\s\S]*'SELECT'[\s\S]*RAISE EXCEPTION/i,
  'The anonymous SELECT revocation must fail closed if any table remains exposed.',
);
for (const table of [
  'advanced_report_configs',
  'automation_rules',
  'automation_runs',
  'barbershop_billing_accounts',
  'customer_segments',
  'customer_tag_assignments',
  'customer_tags',
  'customers',
  'loyalty_accounts',
  'loyalty_redemptions',
  'loyalty_settings',
  'marketing_campaign_recipients',
  'marketing_campaigns',
  'marketing_delivery_events',
  'marketplace_order_events',
  'schedule_blocks',
  'staff_permissions',
  'subscription_requests',
  'subscriptions',
]) {
  assert.ok(
    anonymousMarketplaceReadHardening.includes(`'${table}'`),
    `Anonymous SELECT hardening must include ${table}.`,
  );
}
assert.match(
  anonymousMarketplaceReadHardening,
  /public_profile_enabled IS TRUE[\s\S]*is_active IS TRUE[\s\S]*slug IS NOT NULL/i,
  'Public marketplace reads must require an enabled, active listing with a slug.',
);
assert.doesNotMatch(
  anonymousMarketplaceReadHardening,
  /REVOKE ALL[\s\S]*FROM authenticated/i,
  'Anonymous marketplace hardening must not remove authenticated application access.',
);


const removedMemberScopeCleanup = await read(
  'supabase/migrations/20261228031410_harden_removed_member_scope_cleanup.sql',
);
assert.match(
  removedMemberScopeCleanup,
  /pg_advisory_xact_lock[\s\S]*enterprise_member_scope_locations[\s\S]*enterprise_permission_overrides[\s\S]*enterprise_member_scopes/i,
  'Removing a team member must serialize against invite admissions and delete Enterprise role scopes and overrides.',
);
assert.match(
  removedMemberScopeCleanup,
  /location_member_permissions[\s\S]*location_members[\s\S]*where barbershop_id = v_shop[\s\S]*and user_id = p_user_id/i,
  'Removing a team member must delete location memberships and permissions before unlinking the tenant profile.',
);
assert.match(
  removedMemberScopeCleanup,
  /update public\.users[\s\S]*set barbershop_id = null[\s\S]*where member\.id = p_user_id[\s\S]*and member\.barbershop_id = v_shop/i,
  'Member removal must be tenant-scoped and must not mutate a profile that has already joined a different shop.',
);
assert.match(
  removedMemberScopeCleanup,
  /update public\.professionals[\s\S]*set active = false[\s\S]*where professional\.barbershop_id = v_shop[\s\S]*and professional\.user_id = p_user_id/i,
  'Removing a member must deactivate only that tenant professional record.',
);
assert.equal(
  (removedMemberScopeCleanup.match(/SET search_path TO ''/g) ?? []).length,
  1,
  'The replaced SECURITY DEFINER member-removal RPC must retain an empty search_path.',
);

const legacyInviteConcurrencyHardening = await read(
  'supabase/migrations/20261228031148_harden_legacy_invite_and_onboarding_seat_races.sql',
);
assert.match(
  legacyInviteConcurrencyHardening,
  /create or replace function public\.create_barbershop_invite_v2[\s\S]*pg_advisory_xact_lock[\s\S]*get_effective_team_seat_count[\s\S]*enterprise_team_invites/i,
  'Legacy invite creation must share canonical team-seat accounting and serialize against Enterprise reservations.',
);
assert.match(
  legacyInviteConcurrencyHardening,
  /create or replace function public\.join_barbershop_with_invite[\s\S]*pg_advisory_xact_lock[\s\S]*get_effective_team_seat_count[\s\S]*enterprise_team_invites[\s\S]*and barbershop_id is null/i,
  'Legacy invite acceptance must enforce the canonical seat limit, respect Enterprise reservations, and prevent concurrent cross-shop membership changes.',
);
assert.match(
  legacyInviteConcurrencyHardening,
  /create or replace function public\.complete_barbershop_onboarding[\s\S]*where id = auth\.uid\(\)[\s\S]*and barbershop_id is null/i,
  'Onboarding completion must not overwrite a shop membership created by a concurrent request.',
);
assert.equal(
  (legacyInviteConcurrencyHardening.match(/SET search_path TO ''/g) ?? []).length,
  3,
  'All replaced SECURITY DEFINER functions must retain an empty search_path.',
);

console.log(
  '[DATABASE_SECURITY_QA] tenant RLS, privileged RPCs, invite quotas, internal table grants and loyalty redemption contracts passed',
);

const rlsInertClientDmlHardening = await read(
  'supabase/migrations/20261207000500_revoke_rls_inert_client_dml.sql',
);
assert.match(
  rlsInertClientDmlHardening,
  /relrowsecurity[\s\S]*from pg_catalog\.pg_class[\s\S]*RLS must remain enabled/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /pg_policy[\s\S]*polpermissive[\s\S]*polcmd in \('[*]', 'a', 'w', 'd'\)[\s\S]*review before revoking DML/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /revoke insert, update, delete on table[\s\S]*from public, anon, authenticated/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /information_schema\.column_privileges[\s\S]*privilege_type in \('INSERT', 'UPDATE'\)[\s\S]*revoke %s \(%I\)/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /alter default privileges for role postgres in schema public[\s\S]*revoke insert, update, delete[\s\S]*on tables from public, anon, authenticated/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /array\['anon', 'authenticated'\][\s\S]*has_table_privilege\([\s\S]*v_role[\s\S]*v_privilege/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /has_table_privilege\([\s\S]*'service_role'[\s\S]*'INSERT'[\s\S]*'UPDATE'[\s\S]*'DELETE'/i,
);
assert.match(
  rlsInertClientDmlHardening,
  /has_column_privilege[\s\S]*'INSERT'[\s\S]*'UPDATE'/i,
);
assert.doesNotMatch(
  rlsInertClientDmlHardening,
  /revoke (?:all|select)[\s\S]*on table/i,
);
for (const table of [
  'advanced_report_configs',
  'automation_rules',
  'automation_runs',
  'barbershop_billing_accounts',
  'commissions',
  'customer_segments',
  'customer_tag_assignments',
  'customer_tags',
  'customers',
  'inventory_movements',
  'inventory_products',
  'location_members',
  'locations',
  'marketing_campaign_recipients',
  'marketing_delivery_events',
  'marketplace_order_events',
  'marketplace_order_items',
  'marketplace_orders',
  'pos_transaction_items',
  'pos_transactions',
  'staff_permissions',
  'subscription_requests',
  'subscriptions',
]) {
  assert.ok(
    rlsInertClientDmlHardening.includes(`'${table}'`),
    `Missing target table ${table}`,
  );
}

const privateRpcRefactor = await read(
  'supabase/migrations/20261229003000_move_authenticated_security_definer_rpcs_to_private.sql',
);
assert.match(
  privateRpcRefactor,
  /CREATE OR REPLACE FUNCTION public\.%I\([\s\S]*SECURITY INVOKER/i,
  'Authenticated public RPCs must remain stable SECURITY INVOKER wrappers.',
);
assert.match(
  privateRpcRefactor,
  /FUNCTION private\.%I\(/i,
  'Privileged RPC implementations must be copied into the private schema.',
);
assert.match(
  privateRpcRefactor,
  /REVOKE USAGE ON SCHEMA private FROM PUBLIC, anon[\s\S]*GRANT USAGE ON SCHEMA private TO authenticated, service_role/i,
  'Anonymous callers must not access the private implementation schema.',
);
assert.match(
  privateRpcRefactor,
  /REVOKE CREATE ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role[\s\S]*REVOKE USAGE ON SCHEMA private FROM PUBLIC, anon[\s\S]*GRANT USAGE ON SCHEMA private TO authenticated, service_role/i,
  'Only trusted database owners may create objects in the private implementation schema.',
);
assert.match(
  privateRpcRefactor,
  /REVOKE ALL PRIVILEGES ON FUNCTION %s FROM PUBLIC, anon[\s\S]*GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role/i,
  'Private implementations must be callable only by authenticated and trusted server roles.',
);
assert.match(
  privateRpcRefactor,
  /v_private_count<>25[\s\S]*v_wrapper_count<>25[\s\S]*v_bad_signature_pairs<>0[\s\S]*v_public_definers<>0[\s\S]*v_bad_private<>0[\s\S]*v_bad_wrappers<>0/i,
  'The migration must fail if the private RPC inventory, signatures, or security contracts are incomplete.',
);
for (const functionName of [
  'add_client_from_completed_appointment',
  'complete_barbershop_onboarding',
  'create_barbershop_invite_v2',
  'create_barbershop_onboarding',
  'create_barbershop_onboarding_with_defaults',
  'create_barbershop_onboarding_with_weekly_schedule',
  'enterprise_accept_team_invite',
  'enterprise_create_team_invite',
  'enterprise_revoke_team_invite',
  'enterprise_set_member_access',
  'enterprise_set_permission_override',
  'get_my_barbershop_id',
  'is_admin',
  'join_barbershop_with_invite',
  'list_barbershop_members',
  'remove_barbershop_member',
  'revoke_barbershop_invite',
  'set_barbershop_avatar_url',
  'set_barbershop_directory_visibility',
  'set_barbershop_weekly_schedule',
  'set_manual_booking_auto_confirmation',
  'set_professional_weekly_schedule',
  'update_barbershop_config',
  'update_barbershop_mbway_settings',
  'update_barbershop_member',
]) {
  assert.ok(
    privateRpcRefactor.includes("'" + functionName + "'"),
    'Private RPC refactor must include ' + functionName + '.',
  );
}
