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
assert.match(
  drawer,
  /prepaymentIsMandatory\s*&&\s*!manualPrepayment\?\.enabled/,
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


const lifecycleMigration = readFileSync(
  'supabase/migrations/20261231120000_mbway_payment_reporting_lifecycle.sql',
  'utf8',
);
assert.ok(lifecycleMigration.includes('payment_reported_at timestamptz'));
assert.ok(lifecycleMigration.includes("payment_status = 'awaiting_review'"));
assert.ok(lifecycleMigration.includes('payment_reported_at is null'));
assert.ok(lifecycleMigration.includes('payment_expires_at <= pg_catalog.now()'));
assert.ok(
  lifecycleMigration.includes('APPOINTMENT_PAYMENT_REPORT_SERVER_ONLY'),
);
assert.ok(
  lifecycleMigration.includes("'appointment.payment_reported'"),
);
assert.ok(
  lifecycleMigration.includes('new.payment_reported_at is null'),
);
assert.ok(
  lifecycleMigration.includes('a.payment_reported_at is null'),
);

const paymentReportRoute = readFileSync(
  'app/api/customer-portal/appointments/[appointmentId]/report-payment/route.ts',
  'utf8',
);
assert.ok(paymentReportRoute.includes('getPortalSession(request)'));
assert.ok(paymentReportRoute.includes('session.emails.includes'));
assert.ok(paymentReportRoute.includes(".eq('payment_method', 'mbway')"));
assert.ok(paymentReportRoute.includes(".eq('payment_status', 'awaiting_review')"));
assert.ok(paymentReportRoute.includes(".is('payment_reported_at', null)"));
assert.ok(paymentReportRoute.includes(".gt('payment_expires_at', nowIso)"));
assert.ok(paymentReportRoute.includes(".gt('date_hour', nowIso)"));
assert.ok(paymentReportRoute.includes("templateId: 'mbway-payment-reported'"));
assert.ok(paymentReportRoute.includes('notifyBarbersOfReportedMbwayPayment'));
assert.ok(paymentReportRoute.includes('/my-bookings/appointments?appointmentId='));

const barberPaymentEmail = readFileSync(
  'lib/email/mbway-payment-reported-notification.ts',
  'utf8',
);
assert.ok(barberPaymentEmail.includes('O cliente já comunicou o pagamento'));
assert.ok(barberPaymentEmail.includes('mbway_payment_reported_barber'));
assert.ok(barberPaymentEmail.includes('mbway-reported-barber-'));
assert.ok(barberPaymentEmail.includes('/dashboard/agenda?appointmentId='));
assert.ok(barberPaymentEmail.includes('Validar pagamento'));
assert.ok(barberPaymentEmail.includes(".from('location_members')"));
assert.ok(barberPaymentEmail.includes('locationId'));
assert.ok(barberPaymentEmail.includes('timeZone'));
assert.ok(barberPaymentEmail.includes('locationName'));

const notificationTypes = readFileSync('lib/appointments/activity.ts', 'utf8');
assert.ok(notificationTypes.includes("| 'mbway_payment_reported_barber'"));

const paymentConfirmRoute = readFileSync(
  'app/api/appointments/[appointmentId]/confirm/route.ts',
  'utf8',
);
assert.ok(paymentConfirmRoute.includes('payment_reported_at'));
assert.ok(paymentConfirmRoute.includes('!paymentWasReported'));
assert.ok(paymentConfirmRoute.includes("new Date(appointment.date_hour).getTime() <= Date.now()"));
assert.ok(paymentConfirmRoute.includes("payment_status: 'confirmed'"));

const expiryRoute = readFileSync(
  'app/api/cron/mbway-prepayment-expiry/route.ts',
  'utf8',
);
assert.ok(expiryRoute.includes("rpc('expire_manual_mbway_prepayments')"));
assert.ok(expiryRoute.includes("templateId: 'mbway-payment-expired'"));
assert.ok(expiryRoute.includes('MAX_EMAIL_ATTEMPTS = 5'));

const bookingRouteLifecycle = readFileSync('app/api/bookings/route.ts', 'utf8');
assert.ok(bookingRouteLifecycle.includes("templateId: 'mbway-payment-request'"));
assert.ok(bookingRouteLifecycle.includes('mbway-request-'));
assert.ok(bookingRouteLifecycle.includes('payment_reported_at'));

const rejectedRoute = readFileSync(
  'app/api/appointments/[appointmentId]/cancel/route.ts',
  'utf8',
);
assert.ok(rejectedRoute.includes("templateId: 'mbway-payment-rejected'"));
assert.ok(rejectedRoute.includes("payment_status: 'rejected'"));

const customerBookings = readFileSync(
  'components/customer-portal/my-bookings-page.tsx',
  'utf8',
);
assert.ok(customerBookings.includes('reportMbwayPayment'));
assert.ok(customerBookings.includes('Já efetuei o pagamento'));
assert.ok(customerBookings.includes('paymentReportedAt'));
assert.ok(customerBookings.includes('customer-appointment-'));
assert.ok(customerBookings.includes('section === \'appointments\''));

const customerHome = readFileSync('components/customer-portal/customer-home-panel.tsx', 'utf8');
assert.ok(customerHome.includes('Já efetuei o pagamento'));
assert.ok(customerHome.includes('onReportPayment'));

const barberAgenda = readFileSync(
  'components/dashboard/appointment-detail-dialog.tsx',
  'utf8',
);
assert.ok(barberAgenda.includes('appointment.payment_reported_at'));
assert.ok(barberAgenda.includes('Boolean(appointment.payment_reported_at)'));
assert.ok(barberAgenda.includes('!appointmentStartHasPassed'));

const dashboardAgenda = readFileSync('app/dashboard/agenda/page.tsx', 'utf8');
assert.ok(dashboardAgenda.includes("url.searchParams.get('appointmentId')"));
assert.ok(dashboardAgenda.includes('setSelectedAppointment(appointment)'));

const emailTemplates = readFileSync('lib/email/resend.ts', 'utf8');
for (const alias of [
  'mbway-payment-request',
  'mbway-payment-reported',
  'mbway-payment-expired',
  'mbway-payment-rejected',
]) {
  assert.ok(emailTemplates.includes(alias));
}

assert.ok(!drawer.includes('whatsappProofUrl'));
assert.ok(!drawer.includes('sendProofWhatsApp'));

console.log('Service and MB WAY payment lifecycle contracts passed.');
