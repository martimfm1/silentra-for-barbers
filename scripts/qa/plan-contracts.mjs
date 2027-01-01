import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const featuresPath = path.join(root, 'lib', 'billing', 'plan-features.ts');
const source = fs.readFileSync(featuresPath, 'utf8');
const sidebarSource = ['DashboardSidebar.tsx', 'dashboard-plan-navigation.ts']
  .map((file) =>
    fs.readFileSync(
      path.join(root, 'app', 'dashboard', '_components', file),
      'utf8',
    ),
  )
  .join('\n');
const dashboardPageSource = fs.readFileSync(
  path.join(root, 'app', 'dashboard', 'page.tsx'),
  'utf8',
);
const waitlistPageSource = fs.readFileSync(
  path.join(root, 'app', 'dashboard', 'espera', 'page.tsx'),
  'utf8',
);
const planComparisonSource = fs.readFileSync(
  path.join(root, 'components', 'billing', 'plan-comparison.tsx'),
  'utf8',
);
const pricingCardsSource = fs.readFileSync(
  path.join(root, 'components', 'hero', 'pricing-section.tsx'),
  'utf8',
);
const plansPageSource = fs.readFileSync(
  path.join(root, 'app', 'plans', 'page.tsx'),
  'utf8',
);
const directoryDefaultsMigration = fs.readFileSync(
  path.join(
    root,
    'supabase',
    'migrations',
    '20261103202133_directory_visibility_default_free.sql',
  ),
  'utf8',
);
const directoryMigration = fs.readFileSync(
  path.join(
    root,
    'supabase',
    'migrations',
    '20261105000312_plan_override_directory_visibility_and_direct_links.sql',
  ),
  'utf8',
);
const barbershopPlanServiceSource = fs.readFileSync(
  path.join(root, 'services', 'billing', 'barbershop-stripe.service.ts'),
  'utf8',
);
const publicProfileSource = fs.readFileSync(
  path.join(root, 'lib', 'barbershops', 'public-profile.ts'),
  'utf8',
);
const billingSummarySource = fs.readFileSync(
  path.join(root, 'app', 'api', 'stripe', 'billing-summary', 'route.ts'),
  'utf8',
);
const subscriptionHookSource = fs.readFileSync(
  path.join(root, 'hooks', 'useSubscription.ts'),
  'utf8',
);
const teamInviteRouteSource = fs.readFileSync(
  path.join(root, 'app', 'api', 'team', 'invite', 'route.ts'),
  'utf8',
);
const professionalsRouteSource = fs.readFileSync(
  path.join(
    root,
    'app',
    'api',
    'barbershops',
    '[barbershopId]',
    'professionals',
    'route.ts',
  ),
  'utf8',
);
const teamMembersRouteSource = fs.readFileSync(
  path.join(root, 'app', 'api', 'team', 'members', 'route.ts'),
  'utf8',
);
const ownerTeamRoleMigrationSource = fs.readFileSync(
  path.join(
    root,
    'supabase',
    'migrations',
    '20270101140000_owner_team_role_and_plan_rules.sql',
  ),
  'utf8',
);
const freeTeamInviteMigrationSource = fs.readFileSync(
  path.join(
    root,
    'supabase',
    'migrations',
    '20261224130000_restrict_free_team_invites.sql',
  ),
  'utf8',
);

function expect(pattern, message) {
  assert.match(source, pattern, message);
}

expect(
  /\[PLANS\.FREE\]: \{ barbers: 1, locations: 1 \}/,
  'Free deve permitir apenas 1 barbeiro.',
);
expect(
  /\[PLANS\.PRO\]: \{ barbers: 5, locations: 1 \}/,
  'Pro deve ter limite de 5 barbeiros.',
);
expect(
  /\[PLANS\.ENTERPRISE\]: \{ barbers: UNLIMITED, locations: UNLIMITED \}/,
  'Enterprise deve ser ilimitado.',
);
expect(
  /team_management/,
  'Gestão de equipa deve permanecer disponível no sistema de features.',
);
assert.equal(
  (teamInviteRouteSource.match(/access\.plan === 'free'/g) ?? []).length,
  3,
  'O plano Free não pode consultar, criar ou revogar convites através da API.',
);
assert.match(
  professionalsRouteSource,
  /create_professional_with_plan_quota/,
  'A criação de profissionais deve usar a RPC transacional que aplica a quota.',
);
assert.match(
  professionalsRouteSource,
  /const limit = await getBarbershopPlanLimit\(barbershopId, access\.plan, 'barbers'\)[\s\S]*?Number\(count \?\? 0\) >= limit/,
  'O caminho de compatibilidade deve aplicar o limite real do plano da barbearia.',
);
assert.match(
  professionalsRouteSource,
  /access\.userId !== user\.id/,
  'A quota de profissionais deve usar o plano do mesmo utilizador autenticado.',
);
assert.match(
  professionalsRouteSource,
  /canManageProfessionals\([\s\S]*?barbershopId[\s\S]*?authorization\.allowed/,
  'A gestão de profissionais deve validar autorização no tenant da rota.',
);
assert.match(
  freeTeamInviteMigrationSource,
  /v_plan = 'free'[\s\S]*?TEAM_INVITES_REQUIRE_PAID_PLAN/,
  'O RPC de convites deve bloquear o plano Free mesmo quando chamado diretamente.',
);
assert.match(
  ownerTeamRoleMigrationSource,
  /not in \('pro', 'enterprise'\)[\s\S]*?OWNER_ROLE_REQUIRES_PAID_PLAN/,
  'Só o Pro e o Enterprise podem dar outra função ao proprietário.',
);
assert.match(
  ownerTeamRoleMigrationSource,
  /before delete or update of active, user_id, barbershop_id on public\.professionals[\s\S]*?protect_owner_professional/,
  'O perfil de barbeiro do proprietário deve estar protegido em todos os planos.',
);
assert.match(
  teamMembersRouteSource,
  /body\.userId === user\.id[\s\S]*?updateOwnerTeamRole/,
  'A API da equipa deve tratar a função do próprio proprietário à parte.',
);
expect(
  /directory_visibility/,
  'A opção de ocultar a barbearia do diretório deve permanecer identificada como feature Pro.',
);
expect(
  /manual_mbway_prepayment/,
  'Pré-pagamento MB WAY deve permanecer como feature Pro.',
);
expect(
  /waitlist/,
  'A lista de espera deve estar definida no catálogo de funcionalidades.',
);
assert.match(
  source,
  /waitlist[^\]]*\]/s,
  'A lista de espera deve estar atribuída a um plano.',
);
assert.match(
  planComparisonSource,
  /features: \[[^\]]*'waitlist'/s,
  'A comparação de planos deve apresentar a lista de espera.',
);
assert.match(
  planComparisonSource,
  /features: \['directory_visibility', 'landing_page', 'custom_website'\]/,
  'A comparação deve apresentar a gestão da visibilidade no diretório.',
);
assert.match(
  pricingCardsSource,
  /Lista de espera e recuperação automática de vagas canceladas/,
  'O cartão Enterprise deve anunciar a lista de espera.',
);
assert.match(
  pricingCardsSource,
  /Automações de email e pré-pagamento manual MB WAY/,
  'O cartão Pro deve apresentar o pré-pagamento manual MB WAY.',
);
assert.match(
  pricingCardsSource,
  /Controlo de visibilidade no diretório/,
  'O cartão Pro deve apresentar o controlo de visibilidade no diretório.',
);
assert.match(
  pricingCardsSource,
  /Lembretes automáticos por email/,
  'O cartão Pro deve identificar os lembretes por email.',
);
assert.match(
  plansPageSource,
  /A Silentra não cobra comissão por cada marcação, em nenhum plano/,
  'A página de planos deve explicar que não existe comissão por marcação.',
);
assert.match(
  plansPageSource,
  /reservar sem criar conta/,
  'A página de planos deve explicar que os clientes não precisam de conta.',
);
assert.match(
  plansPageSource,
  /Não disponibilizamos lembretes por WhatsApp ou SMS/,
  'A página de planos não deve prometer canais de lembrete indisponíveis.',
);
assert.match(
  plansPageSource,
  /O Free inclui 1 barbeiro, o Pro inclui até 5 barbeiros e o Enterprise permite barbeiros ilimitados/,
  'A página de planos deve refletir os limites de equipa reais.',
);
assert.match(
  waitlistPageSource,
  /hasFeature\('waitlist'\)/,
  'A página de lista de espera deve estar bloqueada para planos inferiores.',
);

assert.match(
  source,
  /export function getMinimumPlanForFeature/,
  'Os requisitos mínimos de plano devem ser resolvidos a partir do catálogo central.',
);
assert.doesNotMatch(
  sidebarSource,
  /FeaturePlanBadge/,
  'A navegação deve apresentar apenas secções; as badges pertencem às funcionalidades.',
);
assert.doesNotMatch(
  dashboardPageSource,
  /FeaturePlanBadge/,
  'Os atalhos da página inicial não devem apresentar badges de plano.',
);
assert.match(
  source,
  /if \(\(FREE_FEATURES as readonly string\[\]\)\.includes\(canonicalFeature\)\) \{\s*return null;/,
  'Funcionalidades gratuitas não devem receber badges de upgrade.',
);
assert.match(
  directoryDefaultsMigration,
  /alter column is_public_in_directory set default true/i,
  'A presença no diretório deve estar ativa por defeito.',
);
assert.match(
  directoryMigration,
  /get_effective_billing_plan_for_barbershop\(p_barbershop_id\)/i,
  'A visibilidade deve utilizar o resolver comum que reconhece os overrides Pro e Enterprise.',
);
assert.match(
  directoryMigration,
  /restore_directory_visibility_after_plan_assignment/i,
  'As alterações aos overrides administrativos devem sincronizar a visibilidade.',
);
assert.match(
  directoryMigration,
  /grant execute on function public\.set_barbershop_directory_visibility\(uuid, uuid, boolean\)\s+to authenticated, service_role/i,
  'A atualização autenticada da visibilidade deve continuar permitida.',
);
assert.match(
  directoryMigration,
  /auth\.uid\(\) <> p_actor_user_id/,
  'A RPC da visibilidade deve validar o utilizador autenticado.',
);
assert.match(
  directoryMigration,
  /security definer\s+set search_path = ''/i,
  'As funções SECURITY DEFINER devem usar search_path vazio.',
);
assert.match(
  publicProfileSource,
  /return plan === 'pro' \|\| plan === 'enterprise'/,
  'O URL público personalizado deve estar disponível em Pro e Enterprise.',
);
assert.match(
  barbershopPlanServiceSource,
  /const subscriptionOverride = subscription\?\.plan_override \?\? null/,
  'Os overrides explícitos de subscrição, incluindo Free, devem ter precedência.',
);
assert.match(
  barbershopPlanServiceSource,
  /await this\.reconcileSubscription\(barbershopId, subscription\)/,
  'As subscrições Stripe normais devem continuar a reconciliar o estado antes da autorização.',
);
assert.match(
  barbershopPlanServiceSource,
  /rpc\(\s*'get_effective_billing_plan_for_barbershop'/,
  'As permissões da dashboard devem usar o mesmo plano efetivo da base de dados.',
);
assert.match(
  billingSummarySource,
  /const subscriptionOverride = subscription\?\.plan_override \?\? null/,
  'O resumo de faturação deve respeitar todos os overrides explícitos, incluindo Free.',
);
assert.match(
  subscriptionHookSource,
  /planSource === 'admin' \|\| planSource === 'subscription_override'/,
  'Os flags isPro/isBusiness devem reconhecer overrides de subscrição como direitos administrativos.',
);
assert.match(
  publicProfileSource,
  /public_profile_enabled: shop\?\.public_profile_enabled !== false/,
  'A disponibilidade do link direto deve ser independente da presença no diretório.',
);
assert.match(
  publicProfileSource,
  /is_public_in_directory: barbershop\.is_public_in_directory !== false/,
  'O perfil deve expor separadamente o estado da visibilidade no diretório.',
);
assert.doesNotMatch(
  publicProfileSource,
  /barbershop\.is_public_in_directory === false\) return null/,
  'Ocultar a barbearia do diretório não pode quebrar o link direto.',
);
console.log(
  '✓ Plan limits, feature badges e directory visibility contracts OK',
);
