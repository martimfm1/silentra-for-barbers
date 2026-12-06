const SMS_PHONE_ALLOWED = /^\+?[0-9]{6,32}$/;

/**
 * Canonical form used for SMS consent lookups and Brevo recipients.
 * Preserve an international "+" prefix and discard visual separators only.
 */
export function normalizeSmsPhone(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value.trim().replace(/[\s().-]/g, '');
  if (!SMS_PHONE_ALLOWED.test(normalized)) return null;
  return normalized;
}
