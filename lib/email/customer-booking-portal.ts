import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';

export class CustomerPortalEmailError extends Error {
  readonly provider: 'resend';
  readonly status: number | null;

  constructor(
    status: number | null,
    message = 'Customer portal email delivery failed.',
  ) {
    super(message);
    this.name = 'CustomerPortalEmailError';
    this.provider = 'resend';
    this.status = status;
  }
}

export async function sendCustomerPortalCodeEmail(email: string, code: string) {
  const result = await sendEmail({
    to: email,
    ...silentraEmail('customer-portal-code', { ACCESS_CODE: code }),
    senderPurpose: 'security',
    senderName: 'Silentra',
  });
  if (!result.success) {
    const status = /^RESEND_HTTP_(\d+)$/.exec(result.errorCode)?.[1];
    throw new CustomerPortalEmailError(
      status ? Number(status) : null,
      result.error,
    );
  }

  return { messageId: result.messageId ?? null };
}
