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
 * Sends a published Resend template. The template owns its sender, reply-to,
 * subject and HTML; callers provide only validated recipient data and tags.
 */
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
  const recipient = input.to.trim();
  if (
    !EMAIL_PATTERN.test(recipient) ||
    !input.templateId.trim() ||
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
          id: input.templateId,
          ...(input.variables ? { variables: input.variables } : {}),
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
