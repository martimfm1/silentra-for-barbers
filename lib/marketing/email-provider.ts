import { sendEmail } from '@/lib/email/transport';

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
  subject: string;
  html: string;
  senderName?: string;
  templateVariables?: Record<string, string | number>;
}): Promise<MarketingSendResult> {
  const result = await sendEmail({
    to: input.to,
    toName: input.toName,
    subject: input.subject,
    htmlContent: input.html,
    templateId: 'marketing-campaign',
    templateVariables: input.templateVariables,
    senderName: input.senderName,
    senderPurpose: 'transactional',
  });
  return result.success
    ? { success: true, messageId: result.messageId }
    : { success: false, error: result.error };
}
