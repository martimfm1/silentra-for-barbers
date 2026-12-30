import 'server-only';

import { getTwilioNotificationsConfiguration } from '@/lib/notifications/twilio/config';

export type TwilioDeliveryResult =
  | { status: 'disabled' | 'not_configured' }
  | {
      status: 'accepted';
      messageSid: string;
      providerStatus: string | null;
    }
  | {
      status: 'rejected' | 'unknown';
      errorCode: string;
    };

type TwilioMessageResponse = {
  sid?: string;
  status?: string;
  code?: number;
};

function isE164(value: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(value);
}

function asWhatsAppAddress(value: string): string {
  const phone = value.startsWith('whatsapp:')
    ? value.slice('whatsapp:'.length)
    : value;
  return `whatsapp:${phone}`;
}

export type TwilioSubaccountCredentials = {
  accountSid: string;
  authToken: string;
};

async function createTwilioMessage(
  fields: URLSearchParams,
  subaccount?: TwilioSubaccountCredentials,
): Promise<TwilioDeliveryResult> {
  const config = getTwilioNotificationsConfiguration();

  if (!config.enabled) {
    return config.configured
      ? { status: 'disabled' }
      : { status: 'not_configured' };
  }

  const accountSid = subaccount?.accountSid || config.accountSid;
  const authToken = subaccount?.authToken || config.authToken;
  if (!accountSid || !authToken) {
    return { status: 'not_configured' };
  }

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization:
            'Basic ' +
            Buffer.from(
              `${accountSid}:${authToken}`,
            ).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: fields.toString(),
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
      },
    );

    const payload = (await response.json().catch(() => ({}))) as
      | TwilioMessageResponse
      | Record<string, unknown>;

    if (!response.ok) {
      const code =
        typeof (payload as TwilioMessageResponse).code === 'number'
          ? String((payload as TwilioMessageResponse).code)
          : `HTTP_${response.status}`;
      // 408/429/5xx can be ambiguous at the provider boundary. Never send an
      // SMS fallback when Twilio may already have accepted the WhatsApp.
      if (
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500
      ) {
        return { status: 'unknown', errorCode: `TWILIO_${code}` };
      }
      return { status: 'rejected', errorCode: `TWILIO_${code}` };
    }

    const messageSid = (payload as TwilioMessageResponse).sid;
    if (!messageSid) {
      return { status: 'unknown', errorCode: 'TWILIO_RESPONSE_MISSING_SID' };
    }

    return {
      status: 'accepted',
      messageSid,
      providerStatus:
        typeof (payload as TwilioMessageResponse).status === 'string'
          ? (payload as TwilioMessageResponse).status!
          : null,
    };
  } catch {
    // Network failures are ambiguous: Twilio may have accepted the message.
    // Do not automatically retry with a new request or log recipient/content.
    return { status: 'unknown', errorCode: 'TWILIO_NETWORK_OUTCOME_UNKNOWN' };
  }
}

/**
 * Send an approved WhatsApp Utility template.
 *
 * The sender must be resolved by trusted server-side code. Do not accept
 * arbitrary sender addresses from browser input. For customer-owned senders,
 * use credentials belonging to that customer's Twilio subaccount.
 */
export async function sendTwilioWhatsAppTemplate(input: {
  to: string;
  contentSid: string;
  contentVariables?: Record<string, string>;
  from?: string;
  /** Resolved by trusted server-side code from secure secret storage. */
  subaccount?: TwilioSubaccountCredentials;
  statusCallback?: string;
}): Promise<TwilioDeliveryResult> {
  const config = getTwilioNotificationsConfiguration();
  if (!config.enabled) {
    return config.configured
      ? { status: 'disabled' }
      : { status: 'not_configured' };
  }

  const to = input.to.trim();
  const from = (
    input.from || (input.subaccount ? '' : config.whatsappFrom) || ''
  ).trim();
  if (
    !isE164(to.replace(/^whatsapp:/, '')) ||
    !isE164(from.replace(/^whatsapp:/, '')) ||
    !/^HX[a-f0-9]{32}$/i.test(input.contentSid)
  ) {
    return { status: 'rejected', errorCode: 'TWILIO_INVALID_WHATSAPP_INPUT' };
  }

  const fields = new URLSearchParams({
    To: asWhatsAppAddress(to),
    From: asWhatsAppAddress(from),
    ContentSid: input.contentSid,
  });
  if (input.statusCallback) {
    fields.set('StatusCallback', input.statusCallback);
  }
  if (input.contentVariables) {
    fields.set('ContentVariables', JSON.stringify(input.contentVariables));
  }

  return createTwilioMessage(fields, input.subaccount);
}

/**
 * Send a transactional SMS. The tenant-aware dispatcher reserves Pro credits
 * and calculates the segment count before this transport is called.
 */
export async function sendTwilioSms(input: {
  to: string;
  body: string;
  from?: string;
  messagingServiceSid?: string;
  /** Resolved by trusted server-side code from secure secret storage. */
  subaccount?: TwilioSubaccountCredentials;
  statusCallback?: string;
}): Promise<TwilioDeliveryResult> {
  const config = getTwilioNotificationsConfiguration();
  if (!config.enabled) {
    return config.configured
      ? { status: 'disabled' }
      : { status: 'not_configured' };
  }

  if (!isE164(input.to.trim()) || !input.body.trim()) {
    return { status: 'rejected', errorCode: 'TWILIO_INVALID_SMS_INPUT' };
  }

  const fields = new URLSearchParams({
    To: input.to.trim(),
    Body: input.body,
  });
  if (input.statusCallback) {
    fields.set('StatusCallback', input.statusCallback);
  }

  const messagingServiceSid =
    input.messagingServiceSid ||
    (input.subaccount ? undefined : config.smsMessagingServiceSid);
  const from = input.from || (input.subaccount ? undefined : config.smsFrom);

  if (messagingServiceSid) {
    fields.set('MessagingServiceSid', messagingServiceSid);
  } else if (from) {
    if (!isE164(from)) {
      return { status: 'not_configured' };
    }
    fields.set('From', from);
  } else {
    return { status: 'not_configured' };
  }

  return createTwilioMessage(fields, input.subaccount);
}
