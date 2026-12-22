import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  'supabase/migrations/20261206183513_service_level_prepayments.sql',
  'utf8',
);
assert.ok(
  migration.includes('prepayment_enabled boolean not null default false'),
);
assert.ok(migration.includes("prepayment_scope text not null default 'all'"));
assert.ok(
  migration.includes("prepayment_amount_type text not null default 'full'"),
);
assert.ok(migration.includes('services_prepayment_amount_check'));
assert.ok(
  migration.includes(
    "v_prepayment_scope = 'new_clients' and not v_has_completed_history",
  ),
);
assert.ok(
  migration.includes(
    "v_prepayment_scope = 'returning_clients' and v_has_completed_history",
  ),
);
assert.ok(migration.includes('BOOKING_PREPAYMENT_REQUIRED'));
assert.ok(migration.includes('BOOKING_PREPAYMENT_NOT_CONFIGURED'));
assert.ok(
  migration.includes(
    'round(\n            v_service_price * v_prepayment_configured_amount / 100,\n            2',
  ),
);
assert.ok(
  migration.includes('v_payment_amount := v_prepayment_configured_amount'),
);
assert.ok(migration.includes('v_payment_amount > v_service_price'));
assert.ok(migration.includes("SET search_path TO ''"));

const servicePage = readFileSync('app/dashboard/servicos/page.tsx', 'utf8');
assert.ok(servicePage.includes('Exigir pré-pagamento neste serviço'));
assert.ok(servicePage.includes('Apenas novos clientes'));
assert.ok(servicePage.includes('Apenas clientes recorrentes'));
assert.ok(servicePage.includes('prepayment_amount_type'));
const serviceHook = readFileSync(
  'app/state/_hooks/dashboard/useServices.ts',
  'utf8',
);
assert.ok(serviceHook.includes('prepayment_enabled: prepaymentEnabled'));
assert.ok(
  serviceHook.includes(
    "prepayment_scope: editingService.prepayment_scope ?? 'all'",
  ),
);
assert.ok(serviceHook.includes('prepaymentAmount <= price'));

const bookingData = readFileSync(
  'app/api/shops/[id]/booking-data/route.ts',
  'utf8',
);
assert.ok(
  bookingData.includes(
    'prepaymentEnabled: service.prepayment_enabled === true',
  ),
);
assert.ok(
  bookingData.includes(
    "prepaymentAmountType: service.prepayment_amount_type ?? 'full'",
  ),
);

const bookingRoute = readFileSync('app/api/bookings/route.ts', 'utf8');
assert.ok(
  bookingRoute.includes(
    'prepayment_enabled,prepayment_scope,prepayment_amount_type,prepayment_amount',
  ),
);
assert.ok(
  bookingRoute.includes("const scope = item.prepayment_scope ?? 'all'"),
);
assert.ok(bookingRoute.includes('item.prepayment_enabled === true'));
assert.ok(bookingRoute.includes("scope === 'new_clients'"));
assert.ok(bookingRoute.includes("scope === 'returning_clients'"));
assert.ok(
  bookingRoute.includes(
    "const bookingStatus = isPrepayment ? 'prepayment_pending' : 'pending'",
  ),
);
assert.ok(bookingRoute.includes('p_status: bookingStatus'));
assert.ok(
  bookingRoute.includes(
    "createError?.message === 'BOOKING_PREPAYMENT_REQUIRED'",
  ),
);
assert.ok(bookingRoute.includes('expectedPrepaymentAmountCents'));
assert.ok(bookingRoute.includes('paymentAmountChanged'));
assert.ok(
  bookingRoute.includes(
    'Math.round(paymentAmount * 100) !== expectedPrepaymentAmountCents',
  ),
);
assert.ok(
  bookingRoute.includes(
    'As condições de pré-pagamento foram alteradas durante a reserva.',
  ),
);

const previewRoute = readFileSync(
  'app/api/bookings/customer-profile/route.ts',
  'utf8',
);
assert.ok(previewRoute.includes("action === 'prepayment-preview'"));
assert.ok(previewRoute.includes('findPublicBookingCustomer'));
assert.ok(previewRoute.includes("eq('status', 'completed')"));
assert.ok(
  previewRoute.includes('amount: Number((amountCents / 100).toFixed(2))'),
);

const drawer = readFileSync(
  'app/barbershops/components/booking-drawer-canonical.tsx',
  'utf8',
);
assert.ok(drawer.includes("action: 'prepayment-preview'"));
assert.ok(drawer.includes('prepaymentPolicyPending'));
assert.ok(drawer.includes('prepaymentActionSelected'));
assert.ok(drawer.includes('Pré-pagamento obrigatório'));
assert.ok(drawer.includes('prepayment: prepaymentActionSelected'));
assert.ok(
  drawer.includes('prepaymentIsMandatory && !manualPrepayment?.enabled'),
);

const dashboardServiceType = readFileSync(
  'types/dashboard/entities.ts',
  'utf8',
);
const marketplaceServiceType = readFileSync(
  'types/marketplace/shops.ts',
  'utf8',
);
for (const source of [dashboardServiceType, marketplaceServiceType]) {
  assert.ok(
    source.includes('prepayment_enabled') ||
      source.includes('prepaymentEnabled'),
  );
  assert.ok(
    source.includes('prepayment_amount_type') ||
      source.includes('prepaymentAmountType'),
  );
}

console.log('Service prepayment contracts passed.');
