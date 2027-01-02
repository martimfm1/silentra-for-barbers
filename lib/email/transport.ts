import { getBarbershopContactEmail } from '@/lib/email/barbershop-contact';
import { renderSilentraEmail } from '@/lib/email/silentra-template';
import { sendResendEmail, sendResendTemplateEmail, isResendEmailConfigured as isResendConfigured } from '@/lib/email/resend';

export type EmailAttachment = { content: string; name: string };
export type EmailSenderPurpose = 'transactional' | 'security' | 'support' | 'billing' | 'marketing';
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
  // Campaigns have their own subdomain, so that spam complaints about them weigh
  // less on the delivery of booking emails.
  marketing: {
    email: 'campanhas@novidades.silentra.me',
    name: 'Silentra for Barbers',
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
  return name.replace(/[<>()[\]\\,;:@"\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50).trim();
}

/** Customers recognise the barbershop; "via Silentra" says who sends it. */
function senderDisplayName(
  input: { barbershopId?: string | null; senderName?: string },
  fallback: string,
) {
  const shopName = input.barbershopId ? sanitizeSenderName(input.senderName ?? '') : '';
  return shopName ? `${shopName} via Silentra` : fallback;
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

type SendEmailInput = {
  to: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  templateId?: string;
  templateVariables?: Record<string, string | number>;
  textContent?: string;
  /**
   * Set it on emails from a barbershop to its customers: they show the
   * barbershop's name and replies go to its contact email.
   */
  barbershopId?: string | null;
  /** Name of the barbershop. Only used together with `barbershopId`. */
  senderName?: string;
  senderPurpose?: EmailSenderPurpose;
  replyTo?: string | EmailReplyTo;
  attachments?: EmailAttachment[];
  contactPixelTrackingConsent?: boolean;
  idempotencyKey?: string;
};

export async function sendEmail(input: SendEmailInput): Promise<EmailSendResult> {
  const result = await deliverEmail(input);
  if (
    input.senderPurpose !== 'marketing' ||
    result.success ||
    result.errorCode !== 'RESEND_HTTP_403'
  ) return result;

  // The campaign subdomain is not verified, or this API key cannot use it.
  // Nothing was sent, so the campaign goes from the main domain instead.
  console.error('[EMAIL_MARKETING_DOMAIN_UNAVAILABLE]');
  return deliverEmail({ ...input, senderPurpose: 'transactional' });
}

async function deliverEmail(input: SendEmailInput): Promise<EmailSendResult> {
  const purpose = input.senderPurpose ?? 'transactional';
  const defaults = DEFAULT_SENDERS[purpose];
  const from = `${senderDisplayName(input, defaults.name)} <${defaults.email}>`;
  const requestedReplyTo = input.replyTo
    ?? (input.barbershopId ? await getBarbershopContactEmail(input.barbershopId) : null)
    ?? defaults.replyTo;
  const replyTo = typeof requestedReplyTo === 'string'
    ? { email: requestedReplyTo }
    : requestedReplyTo;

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
      from,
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
    from,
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
