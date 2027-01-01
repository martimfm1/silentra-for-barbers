import assert from 'node:assert/strict';
import {
  getPlanCardFeatures,
  getPlanCardHeading,
  type PlanCardCatalog,
} from '@/lib/billing/plan-presentation';
import { PLAN_FEATURES } from '@/lib/billing/plan-features';

const tiers = ['free', 'pro', 'team', 'enterprise'] as const;

assert.equal(getPlanCardHeading('free', 'pt'), 'Inclui');
assert.equal(getPlanCardHeading('pro', 'pt'), 'Tudo do plano Free, mais');
assert.equal(getPlanCardHeading('team', 'pt'), 'Tudo do plano Pro, mais');
assert.equal(
  getPlanCardHeading('enterprise', 'pt'),
  'Tudo do plano Equipa, mais',
);

for (const locale of ['pt', 'en'] as const) {
  const cards = tiers.map((tier) => getPlanCardFeatures(tier, { locale }));
  const lines = cards.flat();
  assert.equal(
    new Set(lines).size,
    lines.length,
    'Nenhuma linha pode aparecer em dois cartões.',
  );
  for (const key of PLAN_FEATURES.enterprise)
    assert.ok(!lines.includes(key), `Falta o texto público de ${key}.`);
}

// The Silentra Admin catalogue decides what each plan includes.
const seed = { label: 'Lista de espera e recuperação de vagas' };
const catalog: PlanCardCatalog = {
  free: [{ label: 'Agenda completa', featureKey: 'agenda' }],
  pro: [
    { label: 'Agenda completa', featureKey: 'agenda' },
    { ...seed, featureKey: 'waitlist' },
    { label: 'Segmentos de clientes', featureKey: 'customer_segments' },
  ],
  team: [
    { label: 'Agenda completa', featureKey: 'agenda' },
    { ...seed, featureKey: 'waitlist' },
    { label: 'Caixa à medida', featureKey: 'pos', description: 'com turnos' },
  ],
  enterprise: [
    { label: 'Agenda completa', featureKey: 'agenda' },
    { ...seed, featureKey: 'waitlist' },
    { label: 'Caixa à medida', featureKey: 'pos', description: 'com turnos' },
    { label: 'Gestor dedicado', featureKey: null },
  ],
};
const limits = [{ tier: 'pro', limit_key: 'barbers', limit_value: 8 }] as const;

assert.deepEqual(
  getPlanCardFeatures('pro', { locale: 'pt', catalog, limits }),
  [
    'Até 8 barbeiros, com convites para a equipa',
    'Lista de espera e recuperação automática de vagas canceladas',
  ],
);
assert.deepEqual(
  getPlanCardFeatures('team', { locale: 'pt', catalog }).slice(1),
  ['Caixa à medida: com turnos'],
);
assert.deepEqual(getPlanCardFeatures('enterprise', { locale: 'pt', catalog }), [
  'Barbeiros e localizações ilimitados',
  'Gestor dedicado',
]);

// A location limit changed in Silentra Admin must reach the card.
assert.equal(
  getPlanCardFeatures('pro', {
    locale: 'pt',
    limits: [
      ...limits,
      { tier: 'pro', limit_key: 'locations', limit_value: 2 },
    ],
  })[0],
  'Até 8 barbeiros, com convites para a equipa. Até 2 localizações',
);

console.log('✓ Plan cards list only what each plan adds');
