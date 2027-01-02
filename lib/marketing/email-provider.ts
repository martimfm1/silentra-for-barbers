import { sendEmail } from '@/lib/email/transport';
import type { renderMarketingEmail } from '@/lib/marketing/email-template';

export type MarketingSendResult =
  | { success: true; messageId?: string }
  | { success: false; error: string };

export async function sendSms(_input: {
  to: string;
  content: string;
  sender?: string;
}): Promise<MarketingSendResult> {
  return {
    success: false,
    error: 'SMS delivery is paused: Resend does not provide SMS. Configure a separate SMS provider before re-enabling this channel.',
  };
}

export async function sendMarketingEmail(input: {
  to: string;
  toName?: string;
  senderName?: string;
  barbershopId: string;
  /** From renderMarketingEmail, sent with the 'marketing-campaign' template. */
  email: ReturnType<typeof renderMarketingEmail>;
}): Promise<MarketingSendResult> {
  const result = await sendEmail({
    to: input.to,
    toName: input.toName,
    ...input.email,
    senderName: input.senderName,
    barbershopId: input.barbershopId,
    senderPurpose: 'marketing',
  });
  return result.success
    ? { success: true, messageId: result.messageId }
    : { success: false, error: result.error };
}
