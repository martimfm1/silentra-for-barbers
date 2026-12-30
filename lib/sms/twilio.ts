export type SmsSendResult =
  | { success: true; messageId: string }
  | { success: false; error: string };

/**
 * Legacy direct Twilio SMS transport intentionally disabled.
 * All transactional sends must use the tenant-scoped notification service.
 */
export async function sendSms(
  _to: string,
  _body: string,
  _options?: { senderName?: string },
): Promise<SmsSendResult> {
  return {
    success: false,
    error:
      'SMS delivery is disabled on the legacy transport. Use the tenant-aware Twilio notification dispatcher.',
  };
}
