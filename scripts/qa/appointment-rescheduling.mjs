import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  detailDialog,
  agendaPage,
  rescheduleRoute,
  customerPortalRoute,
  appointmentChangeNotifications,
  globalStyles,
] = await Promise.all([
  readFile('components/dashboard/appointment-detail-dialog.tsx', 'utf8'),
  readFile('app/dashboard/agenda/page.tsx', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/reschedule/route.ts', 'utf8'),
  readFile(
    'app/api/customer-portal/appointments/[appointmentId]/route.ts',
    'utf8',
  ),
  readFile('lib/brevo/appointment-change-notifications.ts', 'utf8'),
  readFile('app/globals.css', 'utf8'),
]);

assert.match(
  detailDialog,
  /appointment\.status === 'pending' \|\|\s*appointment\.status === 'scheduled'/,
);
assert.match(detailDialog, /type="date"/);
assert.match(detailDialog, /type="time"/);
assert.match(
  detailDialog,
  /onReschedule\(\s*appointment\.id,\s*editDate,\s*editTime,\s*editServiceId,\s*editProfessionalId,\s*editLocationId,\s*editReason\.trim\(\),?\s*\)/,
);
assert.match(detailDialog, /editServiceId/);
assert.match(detailDialog, /editProfessionalId/);
assert.match(detailDialog, /editLocationId/);
assert.match(detailDialog, /editReason\.trim\(\)\.length < 3/);
assert.match(
  detailDialog,
  /const requiresLocationChangeReason =\s*appointment\.status !== 'completed' &&\s*editLocationId !== \(appointment\.location_id \?\? ''\)/,
);
assert.match(detailDialog, /required=\{requiresLocationChangeReason\}/);
assert.match(
  detailDialog,
  /if \(requiresLocationChangeReason && editReason\.trim\(\)\.length < 3\) return/,
);
assert.match(detailDialog, /!hasScheduleChanges/);
assert.match(detailDialog, /reschedule-reason-/);
assert.match(detailDialog, /silentra-datetime-input/);
assert.match(detailDialog, /grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2/);
assert.match(detailDialog, /active:from-emerald-100/);
assert.match(
  detailDialog,
  /focus-visible:ring-4 focus-visible:ring-emerald-200\/25/,
);
assert.match(globalStyles, /\.silentra-datetime-input\s*\{/);
assert.match(globalStyles, /max-inline-size:\s*100%/);
assert.match(globalStyles, /::-webkit-date-and-time-value/);
assert.match(globalStyles, /::-webkit-calendar-picker-indicator/);
assert.match(globalStyles, /@supports \(\-webkit-touch-callout:\s*none\)/);
assert.match(globalStyles, /::-webkit-datetime-edit-text/);
assert.match(globalStyles, /direction:\s*ltr/);
assert.ok(
  globalStyles.includes(
    ":is(input[type='date'], input[type='time'], input[type='datetime-local']",
  ),
);
assert.match(
  appointmentChangeNotifications,
  /input\.previousServiceName \?\? ''/,
);
assert.match(appointmentChangeNotifications, /input\.locationAddress \?\? ''/);
assert.match(appointmentChangeNotifications, /excludeEmails\?: string\[\]/);
assert.match(appointmentChangeNotifications, /excludedEmails\.has/);
assert.match(
  rescheduleRoute,
  /excludeEmails: recipientEmail \? \[recipientEmail\] : \[\]/,
);
assert.match(
  customerPortalRoute,
  /excludeEmails: session\.email \? \[session\.email\] : \[\]/,
);
assert.match(
  appointmentChangeNotifications,
  /idempotencyKey: createEmailIdempotencyKey/,
);
assert.match(detailDialog, /reschedule-service-/);
assert.match(detailDialog, /reschedule-professional-/);
assert.match(detailDialog, /appointment\.service_price/);
assert.match(detailDialog, /A marcação mantém-se pendente/);
assert.match(detailDialog, /A marcação mantém-se confirmada/);

assert.match(
  agendaPage,
  /\/api\/appointments\/\$\{encodeURIComponent\(appointmentId\)\}\/reschedule/,
);
assert.match(agendaPage, /method: 'PATCH'/);
assert.match(agendaPage, /payload\.notificationSent/);
assert.match(agendaPage, /onReschedule={handleRescheduleAppointment}/);
assert.match(agendaPage, /locationId: locationId \|\| null/);
assert.match(agendaPage, /reason,/);

assert.match(rescheduleRoute, /\.in\('status', \['pending', 'scheduled'\]\)/);
assert.match(
  rescheduleRoute,
  /allowedKeys: \['date', 'time', 'serviceId', 'professionalId', 'locationId', 'reason'\]/,
);
assert.match(rescheduleRoute, /reason\.length < 3/);
assert.match(rescheduleRoute, /reschedule_appointment_for_location_atomic/);
assert.match(rescheduleRoute, /reschedule_appointment_for_location_atomic/);
assert.match(rescheduleRoute, /p_expected_date_hour: appointment\.date_hour/);
assert.match(
  rescheduleRoute,
  /p_expected_location_id: appointment\.location_id/,
);
assert.match(rescheduleRoute, /p_location_id: nextLocationId/);
assert.match(rescheduleRoute, /p_reason: reason/);
assert.match(rescheduleRoute, /service_id: nextServiceId/);
assert.match(rescheduleRoute, /service_price: Number\(selectedService\.price/);
assert.match(
  rescheduleRoute,
  /previousProfessionalId: appointment\.professional_id/,
);
assert.match(rescheduleRoute, /p_professional_id: nextProfessionalId/);
assert.match(rescheduleRoute, /service_price: Number\(selectedService\.price/);
assert.match(rescheduleRoute, /serviceChanged \?/);
assert.match(
  rescheduleRoute,
  /previousProfessionalId: appointment\.professional_id/,
);
assert.match(rescheduleRoute, /professional_id: nextProfessionalId/);
assert.match(rescheduleRoute, /appointmentsShareProfessionalCapacity\(/);
assert.match(rescheduleRoute, /selectedService\.duration/);
assert.match(rescheduleRoute, /selectedProfessional\?\.name/);
assert.match(rescheduleRoute, /sendCustomerAppointmentRescheduledEmail\(/);
assert.match(rescheduleRoute, /shop\?\.default_language === 'en'/);
assert.match(
  customerPortalRoute,
  /allowedKeys: \['date', 'slot', 'serviceId', 'professionalId'\]/,
);
assert.match(customerPortalRoute, /event: 'rescheduled'/);
assert.match(customerPortalRoute, /previousDateHour: appointment\.date_hour/);
assert.match(
  customerPortalRoute,
  /getAvailability\(admin, appointment, date, nextServiceId, nextProfessionalId\)/,
);
assert.match(customerPortalRoute, /service_id: nextServiceId/);
assert.match(customerPortalRoute, /p_service_price: serviceChanged/);
assert.match(
  customerPortalRoute,
  /previousProfessionalId: appointment\.professional_id/,
);
assert.match(
  customerPortalRoute,
  /p_expected_customer_reschedule_count: rescheduleCount/,
);
assert.match(customerPortalRoute, /p_actor_type: 'customer'/);
assert.match(customerPortalRoute, /p_service_price: serviceChanged/);
assert.match(
  customerPortalRoute,
  /previousProfessionalId: appointment\.professional_id/,
);
assert.match(customerPortalRoute, /professional_id: nextProfessionalId/);
assert.match(customerPortalRoute, /sendCustomerAppointmentRescheduledEmail\(/);
assert.match(customerPortalRoute, /BOOKING_SERVICE_NOT_AVAILABLE/);
assert.match(
  appointmentChangeNotifications,
  /sendCustomerAppointmentRescheduledEmail/,
);
assert.match(appointmentChangeNotifications, /Your appointment was updated/);
assert.match(appointmentChangeNotifications, /A tua marcação foi atualizada/);
assert.match(appointmentChangeNotifications, /previousProfessionalId/);
assert.match(
  appointmentChangeNotifications,
  /Os detalhes da tua marcação foram atualizados/,
);
assert.match(appointmentChangeNotifications, /PREVIOUS TIME/);
assert.match(appointmentChangeNotifications, /HORÁRIO ANTERIOR/);
assert.match(rescheduleRoute, /updated\.status === 'scheduled'/);
assert.match(rescheduleRoute, /notificationSent/);

console.log('Appointment rescheduling contracts passed.');

const customerPortalPage = await readFile(
  'components/customer-portal/my-bookings-page.tsx',
  'utf8',
);
const customerBookingsPt = await readFile('app/locales/pt.ts', 'utf8');
assert.match(customerBookingsPt, /\"pending\": \"À espera de confirmação\"/);
assert.match(
  customerBookingsPt,
  /\"pending\": \"O teu pedido foi recebido[\s\S]*horário só fica confirmado/,
);
assert.match(customerPortalPage, /statusDescription\(item\.status,\s*copy\)/);
assert.match(customerPortalPage, /statusTone\(details\.status\)/);
assert.match(
  customerPortalPage,
  /load\(options: \{ showLoading\?: boolean; silent\?: boolean \}/,
);
assert.match(
  customerBookingsPt,
  /\"staleDataError\": \"Não foi possível atualizar as marcações\. Os últimos dados carregados continuam visíveis\./,
);
assert.match(customerBookingsPt, /\"retry\": \"Tentar novamente\"/);
assert.match(customerPortalPage, /setUpcoming\(\(items\) =>/);
assert.match(customerPortalPage, /status: 'cancelled'/);
assert.match(customerPortalPage, /data\.dateHour/);
assert.match(
  customerPortalPage,
  /void load\(\{ showLoading: false, silent: true \}\)/,
);
assert.match(customerPortalPage, /availabilityError/);
assert.match(
  customerBookingsPt,
  /\"cancellationReason\": \"Motivo do cancelamento\"/,
);
assert.match(customerPortalPage, /type ServiceOption/);
assert.match(customerPortalPage, /type ProfessionalOption/);
assert.match(customerPortalPage, /\?options=1/);
assert.match(customerPortalPage, /serviceId: editServiceId/);
assert.match(customerPortalPage, /professionalId: editProfessionalId/);
assert.match(customerPortalPage, /setEditServiceId/);
assert.match(customerPortalPage, /setEditProfessionalId/);
assert.match(
  customerBookingsPt,
  /\"updateBookingDescription\": \"Atualiza os detalhes da marcação/,
);
assert.match(customerPortalPage, /details\.servicePrice/);

console.log('Customer portal booking state and recovery contracts passed.');
