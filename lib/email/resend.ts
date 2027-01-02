export type ResendEmailResult =
  | { success: true; messageId?: string; deduplicated?: boolean }
  | { success: false; error: string; errorCode: string };

export type ResendEmailTag = {
  name: string;
  value: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidIdempotencyKey(value: string | undefined) {
  return value === undefined || (value.length >= 1 && value.length <= 256);
}

function getResendApiKey() {
  const key = process.env.RESEND_API_KEY?.trim();
  return key || null;
}

export function isResendEmailConfigured(): boolean {
  return Boolean(getResendApiKey());
}

function getReplayFlag(response: Response) {
  return response.headers.get('idempotent-replayed') === 'true';
}

function getResendErrorCode(status: number, data: unknown) {
  const name = data && typeof data === 'object' && 'name' in data
    ? String((data as { name?: unknown }).name ?? '')
    : '';
  if (status === 409 && name === 'concurrent_idempotent_requests') return 'RESEND_IDEMPOTENCY_CONCURRENT';
  if (status === 409 && name === 'invalid_idempotent_request') return 'RESEND_IDEMPOTENCY_CONFLICT';
  return `RESEND_HTTP_${status}`;
}

function getResendError(data: unknown) {
  if (!data || typeof data !== 'object') return 'Resend email request failed.';
  const record = data as { message?: unknown; name?: unknown };
  return typeof record.message === 'string'
    ? record.message
    : typeof record.name === 'string'
      ? record.name
      : 'Resend email request failed.';
}

/**
 * Sends a published Resend template. The template supplies its subject and
 * HTML; the shared transport can override sender and reply-to by purpose.
 */
const RESEND_TEMPLATE_IDS: Record<string, string> = {
  'auth-password-reset': '15939f75-2941-490b-9862-536a68b2a21e',
  'security-shop-deletion': '17bc20d3-ffde-48ad-a66e-e584eafd28da',
  'loyalty-voucher': 'b508d233-21ba-4c20-bf0c-7e16dbbae59f',
  'loyalty-access-code': 'ef25f201-6fc3-4f25-bd7d-99be90a7219c',
  'customer-portal-code': '6e609344-8f4d-403f-ab66-9a73c49a794d',
  'admin-order-review': '1962aa21-6b62-42cd-b52e-54470552c4cc',
  'new-booking-alert': 'dc140a23-672c-4937-bc45-3e1800e5f905',
  'customer-feedback': 'a3126978-7166-4b28-b697-720669ba977f',
  'appointment-update': '587e0ed0-3c22-4045-9eb5-dbca466c8846',
  'appointment-cancellation': 'ba8b785d-509a-46bf-a58f-ecc78caa21a3',
  'booking-pending-confirmation': '506e7a45-2020-467d-b5a0-87fafc31de83',
  'booking-confirmation': '6ac87d25-2cb4-42f4-a342-66f520ffe513',
  'mbway-payment-request': '4d59a88f-3192-4c65-a5fa-ad6cb76fa5b2',
  'mbway-payment-reported': '4aa3e479-9bd1-48f4-8949-46519671b300',
  'mbway-payment-expired': '6079d072-50dd-4550-9dd5-f523bafd9aaa',
  'mbway-payment-rejected': '02193158-2f91-4f51-8ef3-b98356a61d46',
  'subscription-renewal-notice': 'a2d899e6-caf0-4af8-a4e7-26f64eefaa20',
  'payment-confirmation': '50acc6aa-924d-47ed-b0df-2f3792f9e535',
  'subscription-rejected': '7c45a801-7023-4154-bf4c-e586c6d47b12',
  'free-trial-activation': '96dbf489-39a0-44fe-a438-62eed2ec4008',
  'subscription-active': '35076b6f-b59b-45a0-bb04-83fc6f0b1796',
  'subscription-payment-ready': 'e1403057-e971-4755-92de-6d3772d853c2',
  'appointment-reminder': '1c6d50f4-8068-4eaf-922f-180896505bbc',
  'booking-waitlist-offer': 'c059ab89-6cbc-4467-8e29-12e00516055b',
  'enterprise-periodic-report': '173c8e00-8b7a-457f-b1aa-8cb177cf6f8e',
  'marketing-campaign': '54923811-6e68-4934-b6be-0d1e6fdea132',
  'support-notification': 'e1f46f58-f14c-48be-a79a-a253323d8988',
  'team-appointment-change': 'c81b1271-0e5d-47cb-8795-6378acda411b',
  'enterprise-team-invitation': '082fd813-e3d8-4182-863f-d0fb0c340e7f',
  'enterprise-quote-request': '33998e94-3112-452d-8985-29bdf4be71f4',
  'marketplace-order-receipt': '258b0725-5908-4c06-80d2-cd8a5f4f3e63',
  'marketplace-order-status': '3bac062b-8b3c-4dd8-b0a3-c1f0b9d1103c',
  'custom-marketing-automation': 'f9b6bc53-69dd-4def-b718-3a3a34ecd339',
  'team-account-setup-invitation': 'b3ef7424-5d2a-4895-8b67-c27894c1c474',
};

/** Resend id of a template. The ones created by the site are addressed by alias. */
export const resendTemplateId = (alias: string) => RESEND_TEMPLATE_IDS[alias] ?? alias;

const RESEND_TEMPLATE_HTML_VARIABLES = new Set([
  'BODY_HTML',
  'DETAIL_ROWS_HTML',
  'EMAIL_BODY_HTML',
  'ORDER_ITEMS_HTML',
  'OVERVIEW_ROWS_HTML',
  'REPORT_SECTIONS_HTML',
]);

function sanitizeResendTemplateVariables(
  variables: Record<string, string | number> | undefined,
) {
  if (!variables) return undefined;
  return Object.fromEntries(
    Object.entries(variables).map(([key, value]) => {
      if (typeof value !== 'string' || RESEND_TEMPLATE_HTML_VARIABLES.has(key)) {
        return [key, value] as const;
      }
      const escaped = /(?:URL|LINK)$/i.test(key)
        // Percent-encoded, so the same value works in the HTML and plain text parts.
        ? value.replace(/[<>"']/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
        : value.replace(/[<>]/g, (char) => char === '<' ? '&lt;' : '&gt;');
      return [key, escaped] as const;
    }),
  );
}

export async function sendResendTemplateEmail(input: {
  to: string;
  templateId: string;
  variables?: Record<string, string | number>;
  from?: string;
  tags?: ResendEmailTag[];
  replyTo?: string | string[];
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; content: string }>;
}): Promise<ResendEmailResult> {
  const templateId = resendTemplateId(input.templateId);
  const recipient = input.to.trim();
  if (
    !EMAIL_PATTERN.test(recipient) ||
    !templateId.trim() ||
    !isValidIdempotencyKey(input.idempotencyKey)
  ) {
    return {
      success: false,
      error: 'Email recipient, template and idempotency key must be valid.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  const apiKey = getResendApiKey();
  if (!apiKey) {
    return {
      success: false,
      error: 'Resend is not configured.',
      errorCode: 'RESEND_CONFIGURATION_MISSING',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Silentra-for-Barbers/1.0',
        ...(input.idempotencyKey
          ? { 'Idempotency-Key': input.idempotencyKey }
          : {}),
      },
      body: JSON.stringify({
        to: [recipient],
        template: {
          id: templateId,
          ...(input.variables ? { variables: sanitizeResendTemplateVariables(input.variables) } : {}),
        },
        ...(input.from ? { from: input.from } : {}),
        ...(input.tags?.length ? { tags: input.tags } : {}),
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        ...(input.attachments?.length ? { attachments: input.attachments.map(({ filename, content }) => ({ filename, content })) } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const data = await response.json().catch(() => null) as
      | { id?: string }
      | null;

    if (!response.ok) {
      return {
        success: false,
        error: getResendError(data),
        errorCode: getResendErrorCode(response.status, data),
      };
    }

    return {
      success: true,
      messageId: data?.id,
      deduplicated: getReplayFlag(response),
    };
  } catch (error) {
    console.error('[RESEND_EMAIL_ERROR]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
      errorCode: 'RESEND_NETWORK_ERROR',
    });
    return {
      success: false,
      error: 'Unable to send email.',
      errorCode: 'RESEND_NETWORK_ERROR',
    };
  }
}

export type ResendRawEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from: string;
  replyTo?: string;
  tags?: ResendEmailTag[];
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; content: string }>;
};

/** Sends a one-off email through Resend when a flow still renders its own HTML. */
export async function sendResendEmail(
  input: ResendRawEmailInput,
): Promise<ResendEmailResult> {
  const recipient = input.to.trim();
  if (
    !EMAIL_PATTERN.test(recipient) ||
    !input.subject.trim() ||
    !input.html.trim() ||
    !input.from.trim() ||
    (input.replyTo && !EMAIL_PATTERN.test(input.replyTo.trim())) ||
    !isValidIdempotencyKey(input.idempotencyKey)
  ) {
    return {
      success: false,
      error: 'Email recipient, sender, subject and content must be valid.',
      errorCode: 'EMAIL_INPUT_INVALID',
    };
  }

  const apiKey = getResendApiKey();
  if (!apiKey) {
    return {
      success: false,
      error: 'Resend is not configured.',
      errorCode: 'RESEND_CONFIGURATION_MISSING',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(input.idempotencyKey
          ? { 'Idempotency-Key': input.idempotencyKey }
          : {}),
      },
      body: JSON.stringify({
        from: input.from,
        to: [recipient],
        subject: input.subject,
        html: input.html,
        ...(input.text ? { text: input.text } : {}),
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        ...(input.tags?.length ? { tags: input.tags } : {}),
        ...(input.attachments?.length
          ? {
              attachments: input.attachments.map((attachment) => ({
                filename: attachment.filename,
                content: attachment.content,
              })),
            }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json().catch(() => null) as
      | { id?: string }
      | null;
    if (!response.ok) {
      return {
        success: false,
        error: getResendError(data),
        errorCode: `RESEND_HTTP_${response.status}`,
      };
    }
    return {
      success: true,
      messageId: data?.id,
      deduplicated: getReplayFlag(response),
    };
  } catch (error) {
    console.error('[RESEND_EMAIL_ERROR]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
      errorCode: 'RESEND_NETWORK_ERROR',
    });
    return {
      success: false,
      error: 'Unable to send email.',
      errorCode: 'RESEND_NETWORK_ERROR',
    };
  }
}
