import 'server-only';

export type TwilioNotificationsConfiguration = {
  enabled: boolean;
  configured: boolean;
  ready: boolean;
  accountSid: string | null;
  authToken: string | null;
  smsMessagingServiceSid: string | null;
  smsFrom: string | null;
  whatsappFrom: string | null;
};

const REQUIRED_WHATSAPP_TEMPLATE_ENV = [
  'TWILIO_WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION_PT',
  'TWILIO_WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION_EN',
  'TWILIO_WHATSAPP_TEMPLATE_BOOKING_REQUEST_PT',
  'TWILIO_WHATSAPP_TEMPLATE_BOOKING_REQUEST_EN',
  'TWILIO_WHATSAPP_TEMPLATE_REMINDER_24H_PT',
  'TWILIO_WHATSAPP_TEMPLATE_REMINDER_24H_EN',
  'TWILIO_WHATSAPP_TEMPLATE_REMINDER_2H_PT',
  'TWILIO_WHATSAPP_TEMPLATE_REMINDER_2H_EN',
  'TWILIO_WHATSAPP_TEMPLATE_CANCELLATION_PT',
  'TWILIO_WHATSAPP_TEMPLATE_CANCELLATION_EN',
  'TWILIO_WHATSAPP_TEMPLATE_RESCHEDULED_PT',
  'TWILIO_WHATSAPP_TEMPLATE_RESCHEDULED_EN',
] as const;

function hasValidEncryptionKey(): boolean {
  const value = process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY?.trim() ?? '';
  const decoded = /^[a-f0-9]{64}$/i.test(value)
    ? Buffer.from(value, 'hex')
    : Buffer.from(value, 'base64');
  return decoded.length === 32;
}

function hasValidCallbackUrl(): boolean {
  try {
    const callback = new URL(getTwilioStatusCallbackBase());
    return (
      callback.protocol === 'https:' &&
      Boolean(callback.hostname) &&
      !callback.username &&
      !callback.password &&
      !callback.search &&
      !callback.hash &&
      callback.pathname === '/api/webhooks/twilio/status'
    );
  } catch {
    return false;
  }
}

function hasValidWhatsappTemplates(): boolean {
  return REQUIRED_WHATSAPP_TEMPLATE_ENV.every((key) =>
    /^HX[a-f0-9]{32}$/i.test(process.env[key]?.trim() ?? ''),
  );
}

export function getTwilioNotificationsConfiguration(): TwilioNotificationsConfiguration {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || null;
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || null;
  const rawMessagingServiceSid =
    process.env.TWILIO_SMS_MESSAGING_SERVICE_SID?.trim() || null;
  const smsMessagingServiceSid =
    rawMessagingServiceSid && /^MG[0-9a-f]{32}$/i.test(rawMessagingServiceSid)
      ? rawMessagingServiceSid
      : null;
  const smsFrom = process.env.TWILIO_SMS_FROM?.trim() || null;
  const whatsappFrom = process.env.TWILIO_WHATSAPP_FROM?.trim() || null;
  const configured = Boolean(
    accountSid && /^AC[0-9a-f]{32}$/i.test(accountSid) && authToken,
  );
  const smsSenderConfigured = Boolean(
    smsMessagingServiceSid ||
      (smsFrom && /^\+[1-9]\d{6,14}$/.test(smsFrom)),
  );
  const ready =
    configured &&
    Boolean(whatsappFrom && /^\+[1-9]\d{6,14}$/.test(whatsappFrom)) &&
    hasValidWhatsappTemplates() &&
    smsSenderConfigured &&
    hasValidEncryptionKey() &&
    hasValidCallbackUrl();
  const explicitlyEnabled =
    process.env.SILENTRA_TWILIO_NOTIFICATIONS_ENABLED?.trim().toLowerCase() ===
    'true';

  return {
    enabled: explicitlyEnabled && ready,
    configured,
    ready,
    accountSid,
    authToken,
    smsMessagingServiceSid,
    smsFrom,
    whatsappFrom,
  };
}

export function areTwilioNotificationsEnabled(): boolean {
  return getTwilioNotificationsConfiguration().enabled;
}

/**
 * Resolve the externally reachable callback URL without introducing a
 * duplicate slash when NEXT_PUBLIC_SITE_URL contains a trailing slash.
 */
export function getTwilioStatusCallbackBase(): string {
  const explicit = process.env.TWILIO_STATUS_CALLBACK_URL?.trim();
  if (explicit) return explicit;

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'https://barbers.silentra.me';
  return new URL('/api/webhooks/twilio/status', origin).toString();
}
