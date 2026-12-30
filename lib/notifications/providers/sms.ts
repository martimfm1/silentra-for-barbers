import type {
  NotificationMessage,
  NotificationRecipient,
  NotificationResult,
} from '@/lib/notifications/types';

/**
 * Legacy generic SMS transport intentionally stays disabled.
 * Transactional SMS must go through the tenant-aware Twilio dispatcher so
 * Pro entitlements, segment credits, idempotency and audit records are applied.
 */
export async function sendSms(
  _recipient: NotificationRecipient,
  _message: NotificationMessage,
): Promise<NotificationResult> {
  return {
    success: false,
    channel: 'sms',
    skipped: true,
    error:
      'SMS delivery is disabled on the legacy transport. Use the tenant-aware Twilio notification dispatcher.',
  };
}
