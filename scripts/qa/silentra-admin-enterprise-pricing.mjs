import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(path, 'utf8');
const [
  page,
  consoleSource,
  api,
  catalogApi,
  quoteCreateApi,
  quoteApi,
  contractApi,
  shopApi,
  commandCenter,
  navigation,
] = await Promise.all([
  read('app/silentra-admin/enterprise-pricing/page.tsx'),
  read('app/silentra-admin/enterprise-pricing/console.tsx'),
  read('app/api/silentra-admin/enterprise-pricing/overview/route.ts'),
  read('app/api/silentra-admin/enterprise-pricing/catalog/route.ts'),
  read('app/api/silentra-admin/enterprise-pricing/quotes/route.ts'),
  read('app/api/silentra-admin/enterprise-pricing/quotes/[quoteId]/route.ts'),
  read(
    'app/api/silentra-admin/enterprise-pricing/contracts/[contractId]/route.ts',
  ),
  read('app/api/silentra-admin/shop/route.ts'),
  read('app/_silentra-admin/command-center.tsx'),
  read('app/_silentra-admin/command-center.tsx'),
]);

assert.ok(page.includes("redirect('/silentra-admin')"));
assert.match(api, /requirePlatformAdmin\(\)/);
assert.match(api, /Cache-Control.*private, no-store/);
assert.match(api, /enterprise_contract_payments/);
assert.match(api, /enterprise_contract_invoices/);
assert.match(
  api,
  /const adjustments = inPeriod\(adjustmentsResult\.data \?\? \[\]\)/,
);
assert.match(api, /invoices, payments, adjustments, audit: recentAudit/);
assert.match(api, /enterprise_quote_events/);
assert.match(api, /receivedCents/);
assert.match(api, /row.paid_at \?\? row.created_at/);
assert.match(api, /invoicedCents/);
assert.match(api, /mrrCents/);
assert.match(api, /arrCents/);
assert.match(api, /enterprise_pricing_audit_logs/);
assert.match(catalogApi, /requirePlatformAdmin\(\)/);
assert.match(catalogApi, /create_catalog/);
assert.match(catalogApi, /create_version/);
assert.match(catalogApi, /save_component/);
assert.match(catalogApi, /set_component_status/);
assert.match(consoleSource, /Arquivar/);
assert.match(catalogApi, /save_discount/);
assert.match(catalogApi, /save_rule/);
assert.match(catalogApi, /publish_version/);
assert.match(consoleSource, /Guardar componente/);
assert.match(consoleSource, /Guardar desconto/);
assert.match(consoleSource, /Guardar regra/);
assert.match(consoleSource, /Publicar versão/);
assert.match(consoleSource, /Comparação com a versão publicada/);
assert.match(quoteCreateApi, /requirePlatformAdmin\(\)/);
assert.match(quoteCreateApi, /assertSameOrigin\(request\)/);
assert.match(quoteCreateApi, /calculateEnterprisePrice/);
assert.match(quoteCreateApi, /create_enterprise_quote_atomic/);
assert.match(consoleSource, /Criar proposta/);
assert.match(consoleSource, /Pré-visualizar preço/);
assert.match(quoteCreateApi, /b.action === 'preview'/);
assert.match(consoleSource, /Extras do catálogo/);
assert.match(quoteApi, /requirePlatformAdmin\(\)/);
assert.match(contractApi, /requirePlatformAdmin\(\)/);
assert.match(contractApi, /enterprise_contract_resources/);
assert.match(contractApi, /availableProfessionals/);
assert.match(contractApi, /availableLocations/);
assert.match(contractApi, /from\('professionals'\)/);
assert.match(contractApi, /from\('locations'\)/);
assert.match(contractApi, /enterprise_contract_amendments/);
assert.match(consoleSource, /Recursos contratados/);
assert.match(consoleSource, /Gestão individual de recursos/);
assert.match(consoleSource, /mutateContractResource/);
assert.match(consoleSource, /Associar ao contrato/);
assert.match(consoleSource, /Desativar/);
assert.match(consoleSource, /Reativar/);
assert.match(consoleSource, /Preços personalizados por componente/);
assert.match(consoleSource, /customPrices: revisionCustomPrices/);
assert.match(consoleSource, /revisionEditableComponents/);
assert.match(consoleSource, /Histórico/);
assert.match(consoleSource, /Registar fatura manual/);
assert.match(consoleSource, /Registar pagamento manual/);
assert.match(consoleSource, /Ajuste financeiro/);
assert.match(consoleSource, /Ajustes financeiros/);
assert.match(consoleSource, /Guardar ajuste/);
assert.match(consoleSource, /Aplicar adenda/);
assert.match(consoleSource, /Cancelar contrato/);
assert.match(consoleSource, /Idempotency-Key/);
assert.match(quoteApi, /enterprise_quote_approvals/);
assert.match(quoteApi, /prepare_enterprise_quote_conversion/);
assert.match(quoteApi, /approval_rejected/);
assert.match(quoteApi, /set_negotiating/);
assert.match(quoteApi, /create_version/);
assert.match(quoteApi, /create_enterprise_quote_version_atomic/);
assert.match(quoteApi, /randomBytes/);
assert.match(quoteApi, /createHash/);
assert.match(quoteApi, /sendEmail/);
assert.match(quoteApi, /public_token_expires_at/);
assert.match(consoleSource, /Enviar proposta/);
assert.match(consoleSource, /Link seguro da proposta/);
assert.match(quoteApi, /REVISION_EXTRA_COMPONENT_UNAVAILABLE/);
assert.match(consoleSource, /Recalcular e criar versão/);
assert.match(consoleSource, /Iniciar negociação/);
assert.match(shopApi, /enterprise_contracts/);
assert.match(shopApi, /enterprise_quotes/);
assert.match(shopApi, /currentVersion/);
assert.match(shopApi, /commercialHistory/);
assert.match(shopApi, /commercialAvailable/);
assert.match(commandCenter, /shopTab === 'commercial'/);
assert.match(commandCenter, /Profissionais faturáveis/);
assert.match(commandCenter, /Faturação e recebimentos/);
assert.match(commandCenter, /Extras contratados/);
assert.match(commandCenter, /Descontos aplicados/);
assert.match(commandCenter, /Histórico comercial/);
assert.match(consoleSource, /Receita faturada/);
assert.match(consoleSource, /Receita recebida/);
assert.match(consoleSource, /sem dados demonstrativos/i);
assert.match(consoleSource, /aria-label="Gestão comercial Enterprise"/);
assert.match(navigation, /Enterprise Pricing/);
console.log(
  'Silentra Admin Enterprise Pricing access, financial separation and navigation contracts passed.',
);
