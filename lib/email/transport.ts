import { renderSilentraEmail } from '@/lib/email/silentra-template';
import { sendResendEmail, sendResendTemplateEmail, isResendEmailConfigured as isResendConfigured } from '@/lib/email/resend';

export type EmailAttachment = { content: string; name: string };
export type EmailSenderPurpose = 'transactional' | 'security' | 'support' | 'billing';
export type EmailReplyTo = { email: string; name?: string };
export type EmailSendResult =
  | { success: true; messageId?: string; deduplicated?: boolean }
  | { success: false; error: string; errorCode: string };

const DEFAULT_SENDERS: Record<
  EmailSenderPurpose,
  { email: string; name: string; replyTo: EmailReplyTo }
> = {
  transactional: {
    email: 'noreply@silentra.me',
    name: 'Silentra for Barbers',
    replyTo: { email: 'support@silentra.me', name: 'Silentra for Barbers | Support' },
  },
  security: {
    email: 'security@silentra.me',
    name: 'Silentra for Barbers | Security',
    replyTo: { email: 'support@silentra.me', name: 'Silentra for Barbers | Support' },
  },
  support: {
    email: 'support@silentra.me',
    name: 'Silentra for Barbers | Support',
    replyTo: { email: 'support@silentra.me', name: 'Silentra for Barbers | Support' },
  },
  billing: {
    email: 'billing@silentra.me',
    name: 'Silentra for Barbers | Billing',
    replyTo: { email: 'support@silentra.me', name: 'Silentra for Barbers | Support' },
  },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeSenderName(name: string) {
  return name.replace(/[<>\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'Silentra for Barbers';
}

/** Resend rejects template values above this size. */
const TEMPLATE_VALUE_LIMIT = 2_000;

/**
 * The template in Resend is missing, unpublished or does not accept these
 * values. Nothing was sent, so the email rendered by the app can go instead.
 */
const TEMPLATE_REJECTED = new Set(['RESEND_HTTP_404', 'RESEND_HTTP_422']);

function fitsTemplate(variables: Record<string, string | number> = {}) {
  return Object.values(variables).every(
    (value) => String(value).length <= TEMPLATE_VALUE_LIMIT,
  );
}

export const senderAddress = (purpose: EmailSenderPurpose) => ({
  from: `${DEFAULT_SENDERS[purpose].name} <${DEFAULT_SENDERS[purpose].email}>`,
  replyTo: DEFAULT_SENDERS[purpose].replyTo.email,
});

export function isResendEmailConfigured(): boolean {
  return isResendConfigured();
}

export async function sendEmail(input: {
  to: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  templateId?: string;
  templateVariables?: Record<string, string | number>;
  textContent?: string;
  senderName?: string;
  senderPurpose?: EmailSenderPurpose;
  replyTo?: string | EmailReplyTo;
  attachments?: EmailAttachment[];
  contactPixelTrackingConsent?: boolean;
  idempotencyKey?: string;
}): Promise<EmailSendResult> {
  const purpose = input.senderPurpose ?? 'transactional';
  const defaults = DEFAULT_SENDERS[purpose];
  const replyTo = typeof input.replyTo === 'string'
    ? { email: input.replyTo, name: defaults.replyTo.name }
    : (input.replyTo ?? defaults.replyTo);

  if (
    !input.to ||
    !EMAIL_PATTERN.test(input.to.trim()) ||
    !input.subject?.trim() ||
    !input.htmlContent?.trim() ||
    !EMAIL_PATTERN.test(replyTo.email.trim())
  ) {
    return {
      success: false,
      error: 'Email recipient, subject, content and reply-to must be valid.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  let idempotencyKey = input.idempotencyKey;
  if (input.templateId && fitsTemplate(input.templateVariables)) {
    const result = await sendResendTemplateEmail({
      to: input.to,
      templateId: input.templateId,
      ...(input.templateVariables ? { variables: input.templateVariables } : {}),
      from: `${defaults.name} <${defaults.email}>`,
      replyTo: replyTo.email.trim(),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(input.attachments?.length ? { attachments: input.attachments.map(({ content, name }) => ({ content, filename: name })) } : {}),
      tags: [
        { name: 'provider', value: 'resend' },
        { name: 'category', value: purpose },
      ],
    });
    if (result.success || !TEMPLATE_REJECTED.has(result.errorCode)) return result;
    console.error('[EMAIL_TEMPLATE_REJECTED]', {
      templateId: input.templateId,
      errorCode: result.errorCode,
    });
    // A different request needs its own key.
    if (idempotencyKey) idempotencyKey = `${idempotencyKey.slice(0, 247)}:rendered`;
  }

  return sendResendEmail({
    to: input.to,
    subject: input.subject,
    html: renderSilentraEmail(input.htmlContent, input.subject),
    ...(input.textContent ? { text: input.textContent } : {}),
    from: `${sanitizeSenderName(input.senderName ?? defaults.name)} <${defaults.email}>`,
    replyTo: replyTo.email.trim(),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    ...(input.attachments?.length
      ? { attachments: input.attachments.map(({ content, name }) => ({ content, filename: name })) }
      : {}),
    tags: [
      { name: 'provider', value: 'resend' },
      { name: 'category', value: purpose },
    ],
  });
}
