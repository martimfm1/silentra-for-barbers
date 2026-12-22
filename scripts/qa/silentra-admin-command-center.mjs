import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  page,
  commandCenter,
  legacyPage,
  highRiskPage,
  highRiskConsole,
  highRiskApi,
  moderationApi,
  shopApi,
  migration,
  purgeMigration,
] = await Promise.all([
  readFile('app/silentra-admin/page.tsx', 'utf8'),
  readFile('app/_silentra-admin/command-center.tsx', 'utf8'),
  readFile('app/silentra-admin/console/page.tsx', 'utf8'),
  readFile('app/silentra-admin/high-risk/page.tsx', 'utf8'),
  readFile('app/_silentra-admin/high-risk-console.tsx', 'utf8'),
  readFile('app/api/silentra-admin/high-risk/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/moderation/route.ts', 'utf8'),
  readFile('app/api/silentra-admin/shop/route.ts', 'utf8'),
  readFile(
    'supabase/migrations/20261213223421_silentra_admin_control_plane.sql',
    'utf8',
  ),
  readFile(
    'supabase/migrations/20261214115816_admin_delete_tenant_purge_dependencies.sql',
    'utf8',
  ),
]);

assert.match(page, /getPlatformAdminContext/);
assert.match(page, /if \(!context\)/);
assert.match(page, /SilentraAdminCommandCenter/);
assert.match(page, /redirect\('\/silentra-admin\/console\?/);
assert.match(legacyPage, /getPlatformAdminContext/);
assert.match(legacyPage, /PlatformAdminConsole/);
assert.match(highRiskPage, /getPlatformAdminContext/);
assert.match(highRiskPage, /HighRiskConsole/);

for (const label of [
  'Visão geral',
  'Organizações',
  'Moderação',
  'Incidentes',
  'Zona de alto risco',
  'Prioridades operacionais',
  'Desempenho comercial',
  'Erros HTTP recentes',
]) {
  assert.ok(
    commandCenter.includes(label),
    'Missing command center feature: ' + label,
  );
}
assert.match(commandCenter, /\/api\/silentra-admin\/moderation/);
assert.match(commandCenter, /reason\.trim\(\)\.length < 8/);
assert.match(commandCenter, /aria-label="Navegação da Silentra Admin"/);
assert.match(commandCenter, /\/silentra-admin\/reports/);
assert.match(commandCenter, /\/silentra-admin\/manutencao/);

assert.match(shopApi, /allow_online_bookings,is_public_in_directory/);
assert.match(moderationApi, /assertSameOrigin\(request\)/);
assert.match(moderationApi, /requirePlatformAdmin\(\)/);
assert.match(moderationApi, /platform_admin_set_barbershop_moderation/);
assert.match(moderationApi, /p_actor_user_id: user\.id/);

assert.match(highRiskApi, /assertSameOrigin\(request\)/);
assert.match(highRiskApi, /requirePlatformAdmin\(\)/);
assert.match(highRiskApi, /consumePublicRateLimit/);
assert.match(highRiskApi, /APAGAR PERMANENTEMENTE/);
assert.match(highRiskApi, /admin_delete_barbershop/);
assert.match(highRiskApi, /admin\.auth\.admin\.deleteUser/);
assert.match(highRiskApi, /role !== 'client'/);
assert.match(highRiskApi, /ownedShops/);
assert.match(highRiskApi, /profile_anonymization_succeeded/);
assert.match(highRiskApi, /stripe\.subscriptions\.cancel/);

for (const requirement of [
  'platform_admin_set_barbershop_moderation',
  'admin_delete_barbershop',
  'SECURITY DEFINER',
  'REVOKE ALL',
  'GRANT EXECUTE',
  'audit_logs',
  'platform_admin_action',
  "set_config('app.allow_tenant_purge', 'on', true)",
  'pos_transaction_refunds',
  'commission_adjustments',
  'inventory_purchase_items',
  'inventory_stock_transfers',
]) {
  assert.ok(
    migration.toLowerCase().includes(requirement.toLowerCase()),
    'Missing database safeguard: ' + requirement,
  );
}

for (const requirement of [
  'delete from public.pos_transaction_refund_items',
  'delete from public.pos_transaction_refund_payments',
  'delete from public.marketplace_order_items',
  'delete from public.inventory_movements',
  'delete from public.commission_rules',
  'delete from public.inventory_products',
  "set_config('app.allow_tenant_purge', 'on', true)",
]) {
  assert.ok(
    purgeMigration.toLowerCase().includes(requirement.toLowerCase()),
    'Missing tenant purge dependency: ' + requirement,
  );
}

for (const requirement of [
  'APAGAR PERMANENTEMENTE',
  'Motivo obrigatório',
  'eligible',
  'delete_customer_account',
  'delete_barbershop',
  'Não existe botão de anular',
]) {
  assert.ok(
    highRiskConsole.includes(requirement),
    'Missing high-risk UX safeguard: ' + requirement,
  );
}

console.log(
  'Silentra Admin command center and high-risk safety contract passed.',
);
