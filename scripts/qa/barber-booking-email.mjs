import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [
  bookingRoute,
  notification,
  packageJson,
  workflow,
  cancellationRoute,
  cancellationEmail,
  dashboardActions,
  appointmentsHook,
  customerPortalAppointments,
  appointmentChangeNotifications,
  emailTransport,
  rescheduleRoute,
  confirmationRoute,
  appointmentEmailRoute,
  appointmentReminderRoute,
  appointmentAutomations,
  appointmentCompletionRoute,
  appointmentDetailDialog,
  customerEmailCopy,
] = await Promise.all([
  readFile('app/api/bookings/route.ts', 'utf8'),
  readFile('lib/email/barber-booking-notification.ts', 'utf8'),
  readFile('package.json', 'utf8').then(JSON.parse),
  readFile('.github/workflows/ci.yml', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/cancel/route.ts', 'utf8'),
  readFile('lib/email/appointment-cancellation.ts', 'utf8'),
  readFile('components/dashboard/appointment-actions.tsx', 'utf8'),
  readFile('app/state/_hooks/dashboard/useAppointments.ts', 'utf8'),
  readFile(
    'app/api/customer-portal/appointments/[appointmentId]/route.ts',
    'utf8',
  ),
  readFile('lib/email/appointment-change-notifications.ts', 'utf8'),
  readFile('lib/email/resend.ts', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/reschedule/route.ts', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/confirm/route.ts', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/email/route.ts', 'utf8'),
  readFile('app/api/cron/appointment-reminders/route.ts', 'utf8'),
  readFile('lib/automations/dispatch-appointment.ts', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/complete/route.ts', 'utf8'),
  readFile('components/dashboard/appointment-detail-dialog.tsx', 'utf8'),
  readFile('lib/email/templates/customer.ts', 'utf8'),
]);
assert.match(bookingRoute, /notifyBarbersOfNewBooking\(/);
assert.match(bookingRoute, /professionalId:\s*normalizedProfessionalId/);
assert.match(
  bookingRoute,
  /status:\s*appointment\.status === 'scheduled' \? 'confirmed' : 'pending'/,
);
assert.match(notification, /\.eq\('barbershop_id', input\.barbershopId\)/);
assert.match(notification, /\.eq\('role', 'barber'\)/);
assert.match(notification, /sendEmail\(/);
assert.match(notification, /default_language/);
assert.match(notification, /input\.customerPhone/);
assert.match(notification, /input\.customerEmail/);
assert.match(notification, /silentraEmail\(\s*'new-booking-alert'/);
assert.match(customerPortalAppointments, /event: 'cancelled'/);
assert.match(customerPortalAppointments, /event: 'rescheduled'/);
assert.match(customerPortalAppointments, /barberEmailsSent/);
assert.match(appointmentChangeNotifications, /sendEmail\(/);
assert.match(appointmentChangeNotifications, /sendWebPushToUsers\(/);
assert.match(appointmentChangeNotifications, /O cliente cancelou a marcação/);
assert.match(appointmentChangeNotifications, /O horário ficou novamente disponível/);
assert.match(appointmentChangeNotifications, /O cliente atualizou a marcação/);
assert.match(appointmentChangeNotifications, /A barbearia atualizou a marcação/);
assert.match(appointmentChangeNotifications, /excludedEmails\.has/);
assert.match(
  appointmentChangeNotifications,
  /idempotencyKey: createEmailIdempotencyKey/,
);
assert.match(cancellationRoute, /requireTenantAuthorization\(request, ROLES\)/);
assert.match(cancellationRoute, /\.update\([\s\S]*?status: 'cancelled'/);
assert.match(cancellationRoute, /cancelled_at: cancelledAt/);
assert.match(cancellationRoute, /sendAppointmentCancellationEmail\(/);
assert.match(cancellationRoute, /emailSent: emailResult\?\.success \?\? false/);
assert.match(cancellationRoute, /emailSkipped: !customerEmail/);
assert.doesNotMatch(cancellationRoute, /clientResult\.data\?\.email/);
assert.match(
  rescheduleRoute,
  /const recipientEmail =[\s\S]*appointment\.manual_email\?\.trim\(\)\.toLowerCase\(\)[\s\S]*client\?\.email\?\.trim\(\)\.toLowerCase\(\)/,
);
assert.match(rescheduleRoute, /notificationSkipped: !recipientEmail/);
assert.match(rescheduleRoute, /client\?\.email/);
assert.match(
  confirmationRoute,
  /const recipientEmail = appointment\.manual_email\?\.trim\(\)\.toLowerCase\(\) \|\| null/,
);
assert.match(
  confirmationRoute,
  /\.eq\('status', 'pending'\)[\s\S]*?if \(!confirmedAppointment\)[\s\S]*?alreadyConfirmed: true/,
);
assert.match(
  confirmationRoute,
  /if \(isPrepaymentReview\) \{\s*void dispatchAppointmentAutomations\('booking_created'/,
);
assert.doesNotMatch(confirmationRoute, /clientRelation\?\.email/);
assert.match(
  appointmentEmailRoute,
  /const email = appointment\.manual_email\?\.trim\(\)\.toLowerCase\(\) \|\| ''/,
);
assert.doesNotMatch(appointmentEmailRoute, /clientResult\.data\?\.email/);
assert.match(appointmentEmailRoute, /emailSkipped: true/);
assert.match(appointmentsHook, /const resendBookingEmail = useCallback/);
assert.match(
  appointmentsHook,
  /\/api\/appointments\/\$\{encodeURIComponent\(appointmentId\)\}\/email/,
);
assert.match(appointmentsHook, /result\?\.emailSent !== true/);
assert.match(appointmentDetailDialog, /onResendBookingEmail/);
assert.match(appointmentDetailDialog, /const canResendBookingEmail/);
assert.match(
  appointmentDetailDialog,
  /\['pending', 'scheduled'\]\.includes\(appointment\.status\)/,
);
assert.match(appointmentDetailDialog, /appointment\.manual_email\?\.trim\(\)/);
assert.match(appointmentDetailDialog, /Reenviar email/);
assert.match(
  appointmentReminderRoute,
  /const recipient = appointment\.manual_email\?\.trim\(\)\.toLowerCase\(\) \|\| ''/,
);
assert.doesNotMatch(appointmentReminderRoute, /client\?\.email/);
assert.match(
  appointmentCompletionRoute,
  /const customerEmail = appointment\.manual_email\?\.trim\(\)\.toLowerCase\(\) \|\| ''/,
);
assert.doesNotMatch(
  appointmentCompletionRoute,
  /customerEmail = client\?\.email/,
);
assert.doesNotMatch(appointmentAutomations, /client\?\.email/);
assert.match(customerEmailCopy, /A tua marcação foi cancelada pela barbearia/);
assert.match(
  customerEmailCopy,
  /Your appointment was cancelled by the barbershop/,
);
assert.match(cancellationEmail, /sendEmail\(/);
assert.match(cancellationRoute, /reasonCode:[\s\S]*emailResult\.errorCode/);
assert.match(emailTransport, /RESEND_CONFIGURATION_MISSING/);
assert.match(emailTransport, /EMAIL_INPUT_INVALID/);
assert.match(emailTransport, /RESEND_HTTP_\$\{response\.status\}/);
assert.match(emailTransport, /RESEND_NETWORK_ERROR/);
assert.doesNotMatch(
  cancellationRoute.slice(
    cancellationRoute.indexOf('[APPOINTMENT_CANCELLATION_EMAIL_FAILED]'),
    cancellationRoute.indexOf('// Keep optional marketing automations'),
  ),
  /(?:email|to):\\s*customerEmail/,
  'Cancellation email failure logs must not expose recipient addresses.',
);
assert.match(dashboardActions, /Cancelar marcação/);
assert.match(dashboardActions, /customer will receive an email/);
assert.doesNotMatch(
  dashboardActions,
  /Eliminar esta marcação|Delete this booking|Trash2/,
);
const cancelHandler = appointmentsHook.slice(
  appointmentsHook.indexOf('const handleCancelBooking'),
  appointmentsHook.indexOf('\n\n  return {'),
);
assert.match(cancelHandler, /\/api\/appointments\//);
assert.match(cancelHandler, /payload\.emailSent/);
assert.doesNotMatch(cancelHandler, /appointmentService\.delete/);
assert.equal(
  packageJson.scripts['qa:barber-booking-email'],
  'node scripts/qa/barber-booking-email.mjs',
);
assert.match(packageJson.scripts.qa, /pnpm qa:barber-booking-email/);
assert.match(
  workflow,
  /name: Barber booking email contracts\s+run: pnpm qa:barber-booking-email/,
);
assert.match(
  confirmationRoute,
  /if \(isPrepaymentReview\)\s*\{\s*void dispatchAppointmentAutomations\('booking_created'/,
  'Only validated MB WAY prepayments may dispatch booking_created during confirmation; regular bookings already dispatched it at creation.',
);
assert.match(
  appointmentReminderRoute,
  /select\('name,address,phone,default_language,auto_reminders,auto_reminders_two_hours'\)/,
  'The reminder worker must load the two-hour reminder preference.',
);
assert.match(
  appointmentReminderRoute,
  /reminderType === '2h' && shop\.auto_reminders_two_hours !== true/,
  'A queued two-hour reminder must be skipped when that preference is disabled.',
);
assert.match(emailTransport, /idempotencyKey\?: string/);
assert.match(
  emailTransport,
  /'Idempotency-Key': input\.idempotencyKey/,
);
assert.match(emailTransport, /getReplayFlag\(response\)/);
assert.match(appointmentReminderRoute, /idempotencyKey: event\.id/);
assert.match(
  appointmentReminderRoute,
  /if \(result\.deduplicated\) deduplicated \+= 1/,
);
assert.match(
  appointmentReminderRoute,
  /await complete\(\);[\s\S]*?sendWebPushToCustomerEmail/,
);

// Transactional notification delivery must be auditable per channel without PII.
const [
  appointmentActivityModule,
  appointmentActivityRoute,
  notificationRetryRoute,
  manualCustomerPushRoute,
  manualCustomerEmailRoute,
  pushProvider,
] = await Promise.all([
  readFile('lib/appointments/activity.ts', 'utf8'),
  readFile('app/api/appointments/[appointmentId]/activity/route.ts', 'utf8'),
  readFile(
    'app/api/appointments/[appointmentId]/notifications/retry/route.ts',
    'utf8',
  ),
  readFile(
    'app/api/appointments/[appointmentId]/notifications/customer/route.ts',
    'utf8',
  ),
  readFile('app/api/appointments/[appointmentId]/email/route.ts', 'utf8'),
  readFile('lib/notifications/providers/push.ts', 'utf8'),
]);
assert.match(appointmentActivityModule, /classifyEmailDelivery/);
assert.match(appointmentActivityModule, /RESEND_NETWORK_ERROR/);
assert.match(appointmentActivityModule, /httpStatus >= 500/);
assert.match(appointmentActivityModule, /return 'unknown'/);
assert.match(appointmentActivityModule, /'notification_delivery'/);
assert.match(
  appointmentActivityModule,
  /recordAppointmentNotificationDelivery/,
);
assert.match(appointmentActivityModule, /summarizeCustomerWebPushDelivery/);
assert.match(
  appointmentActivityModule,
  /notificationChannel:[\s\S]*notificationStatus:[\s\S]*notificationProvider:/,
);
const deliveryWriter = appointmentActivityModule.slice(
  appointmentActivityModule.indexOf(
    'export async function recordAppointmentNotificationDelivery',
  ),
);
assert.doesNotMatch(
  deliveryWriter,
  /recipientEmail|customerEmail|phone:|htmlContent|payload:/,
);
assert.match(appointmentActivityRoute, /notificationChannel/);
assert.match(appointmentActivityRoute, /notificationSubscriptionCount/);
assert.match(appointmentDetailDialog, /appointment\.notification_delivery/);
assert.match(appointmentDetailDialog, /Aceite pelo fornecedor/);
assert.match(appointmentDetailDialog, /No active subscription/);
assert.match(appointmentDetailDialog, /providerDetail/);
assert.match(appointmentDetailDialog, /notificationErrorCode/);
assert.match(appointmentDetailDialog, /Código: \$\{errorCode\}/);
assert.match(appointmentActivityModule, /unknownCustomerWebPushDelivery/);
assert.match(appointmentActivityModule, /noRecipientCustomerWebPushDelivery/);
assert.match(
  bookingRoute,
  /email\s*\?\s*unknownCustomerWebPushDelivery\(\)\s*:\s*noRecipientCustomerWebPushDelivery\(\)/,
);
assert.match(pushProvider, /configured: boolean/);
assert.match(pushProvider, /subscriptions: number \| null/);
assert.match(pushProvider, /lookupFailed: true/);
assert.match(bookingRoute, /recordAppointmentNotificationDelivery\(admin/);
assert.match(confirmationRoute, /recordAppointmentNotificationDelivery\(admin/);
assert.match(
  cancellationRoute,
  /recordAppointmentNotificationDelivery\(tenant\.admin/,
);
assert.match(rescheduleRoute, /recordAppointmentNotificationDelivery\(admin/);
assert.match(
  appointmentReminderRoute,
  /recordAppointmentNotificationDelivery\(admin/,
);
assert.match(
  manualCustomerPushRoute,
  /recordAppointmentNotificationDelivery\(tenant\.admin/,
);
assert.match(
  manualCustomerEmailRoute,
  /recordAppointmentNotificationDelivery\(admin/,
);
assert.match(
  notificationRetryRoute,
  /\.neq\('action', 'appointment\.notification_delivery'\)/,
);
assert.match(notificationRetryRoute, /status: 'unknown'/);

console.log('Barber booking email contracts passed.');
