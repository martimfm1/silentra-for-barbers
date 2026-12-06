import { renderSilentraEmail } from '@/lib/email/silentra-template';
export type EmailAttachment = { content: string; name: string };
export type EmailSenderPurpose = 'transactional' | 'support' | 'billing';
export type EmailReplyTo = { email: string; name?: string };
export type EmailSendResult =
  | { success: true; messageId?: string; deduplicated?: boolean }
  | { success: false; error: string; errorCode: string };

type BrevoSenderConfig = {
  apiKey: string;
  senderEmail: string;
  replyTo: EmailReplyTo;
  senderName: string;
};

const DEFAULT_SENDERS: Record<
  EmailSenderPurpose,
  { email: string; name: string; replyTo: EmailReplyTo }
> = {
  transactional: {
    email: 'noreply@silentra.me',
    name: 'Silentra',
    replyTo: { email: 'support@silentra.me', name: 'Silentra Support' },
  },
  support: {
    email: 'support@silentra.me',
    name: 'Silentra Support',
    replyTo: { email: 'support@silentra.me', name: 'Silentra Support' },
  },
  billing: {
    email: 'billing@silentra.me',
    name: 'Silentra Billing',
    replyTo: { email: 'billing@silentra.me', name: 'Silentra Billing' },
  },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getBrevoConfig(
  purpose: EmailSenderPurpose = 'transactional',
): BrevoSenderConfig {
  const defaults = DEFAULT_SENDERS[purpose];
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEnvironmentVariable =
    purpose === 'transactional'
      ? 'BREVO_TRANSACTIONAL_FROM_EMAIL'
      : purpose === 'support'
        ? 'BREVO_SUPPORT_FROM_EMAIL'
        : 'BREVO_BILLING_FROM_EMAIL';
  const replyToEnvironmentVariable =
    purpose === 'billing'
      ? 'BREVO_BILLING_REPLY_TO_EMAIL'
      : 'BREVO_SUPPORT_REPLY_TO_EMAIL';
  const senderEmail =
    process.env[senderEnvironmentVariable]?.trim() || defaults.email;
  const replyToEmail =
    process.env[replyToEnvironmentVariable]?.trim() || defaults.replyTo.email;

  if (
    !apiKey ||
    !EMAIL_PATTERN.test(senderEmail) ||
    !EMAIL_PATTERN.test(replyToEmail)
  ) {
    throw new Error('Brevo email configuration is invalid or incomplete.');
  }

  return {
    apiKey,
    senderEmail,
    replyTo: { email: replyToEmail, name: defaults.replyTo.name },
    senderName: defaults.name,
  };
}

export function isBrevoEmailConfigured(
  purpose: EmailSenderPurpose = 'transactional',
): boolean {
  try {
    getBrevoConfig(purpose);
    return true;
  } catch {
    return false;
  }
}

function sanitizeSenderName(name: string) {
  return (
    name
      .replace(/[<>\r\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70) || 'Silentra'
  );
}

export async function sendBrevoEmail(input: {
  to: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
  senderName?: string;
  senderPurpose?: EmailSenderPurpose;
  replyTo?: string | EmailReplyTo;
  attachments?: EmailAttachment[];
  contactPixelTrackingConsent?: boolean;
  /** Stable UUID reused only when retrying the exact same transactional email. */
  idempotencyKey?: string;
}): Promise<EmailSendResult> {
  if (
    !input.to ||
    !EMAIL_PATTERN.test(input.to.trim()) ||
    !input.subject ||
    !input.htmlContent
  ) {
    return {
      success: false,
      error: 'Email recipient, subject and content are required.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  if (input.idempotencyKey && !UUID_PATTERN.test(input.idempotencyKey)) {
    return {
      success: false,
      error: 'Email idempotency key must be a UUID.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  const purpose = input.senderPurpose ?? 'transactional';
  let config: BrevoSenderConfig;
  try {
    config = getBrevoConfig(purpose);
  } catch {
    return {
      success: false,
      error: 'Brevo is not configured.',
      errorCode: 'BREVO_CONFIGURATION_MISSING',
    };
  }

  const replyTo =
    typeof input.replyTo === 'string'
      ? { email: input.replyTo, name: config.replyTo.name }
      : (input.replyTo ?? config.replyTo);
  if (!EMAIL_PATTERN.test(replyTo.email.trim())) {
    return {
      success: false,
      error: 'Reply-to email address is invalid.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.apiKey,
      },
      body: JSON.stringify({
        sender: {
          name: sanitizeSenderName(
            input.senderName ??
              process.env.BREVO_FROM_NAME ??
              config.senderName,
          ),
          email: config.senderEmail,
        },
        replyTo: {
          email: replyTo.email.trim(),
          ...(replyTo.name
            ? { name: sanitizeSenderName(replyTo.name) }
            : {}),
        },
        to: [
          {
            email: input.to.trim(),
            ...(input.toName ? { name: input.toName } : {}),
            ...(input.contactPixelTrackingConsent === undefined
              ? {}
              : {
                  contactPixelTrackingConsent:
                    input.contactPixelTrackingConsent,
                }),
          },
        ],
        subject: input.subject,
        ...(input.idempotencyKey
          ? { headers: { idempotencyKey: input.idempotencyKey } }
          : {}),
        htmlContent: renderSilentraEmail(input.htmlContent, input.subject),
        ...(input.textContent ? { textContent: input.textContent } : {}),
        ...(input.attachments?.length
          ? {
              attachment: input.attachments.map((attachment) => ({
                content: attachment.content,
                name: attachment.name,
              })),
            }
          : {}),
      }),
    });

    const data = (await response.json().catch(() => null)) as
      | { messageId?: string; message?: string; code?: string }
      | null;

    if (!response.ok) {
      // Brevo rejects a repeated idempotency key without sending again.
      // Treat that response as an accepted previous delivery so the outbox
      // can finish the same event instead of retrying it indefinitely.
      if (input.idempotencyKey && data?.code === 'duplicate_parameter') {
        return { success: true, deduplicated: true };
      }
      return {
        success: false,
        error: data?.message ?? 'Brevo email request failed.',
        errorCode: `BREVO_HTTP_${response.status}`,
      };
    }

    return { success: true, messageId: data?.messageId };
  } catch (error) {
    console.error('[BREVO_EMAIL_ERROR]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
      errorCode: 'BREVO_NETWORK_ERROR',
    });
    return {
      success: false,
      error: 'Unable to send email.',
      errorCode: 'BREVO_NETWORK_ERROR',
    };
  }
}
