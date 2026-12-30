import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { getTwilioNotificationsConfiguration } from '@/lib/notifications/twilio/config';
import {
  decryptTwilioSecret,
  encryptTwilioSecret,
} from '@/lib/notifications/twilio/crypto';
import type { TwilioSubaccountCredentials } from '@/lib/notifications/providers/twilio';

type AdminClient = ReturnType<typeof createAdminClient>;

function sanitizeWhatsAppTemplates(value: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return result;
  }

  for (const [key, candidate] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (
      /^[a-z0-9_]{1,60}$/.test(key) &&
      typeof candidate === 'string' &&
      /^HX[a-f0-9]{32}$/i.test(candidate)
    ) {
      result[key] = candidate;
    }
  }

  return result;
}

export type ResolvedTwilioSender = {
  mode: 'central' | 'custom';
  accountSid: string;
  authToken: string;
  whatsappFrom: string | null;
  whatsappTemplates: Record<string, string>;
  smsFrom: string | null;
  smsMessagingServiceSid: string | null;
};

export async function resolveTwilioSender(
  admin: AdminClient,
  barbershopId: string,
): Promise<ResolvedTwilioSender | null> {
  const { data: customSender, error } = await admin
    .from('notification_senders')
    .select(
      'provider_account_sid,whatsapp_from,whatsapp_templates,sms_from,sms_messaging_service_sid,auth_token_ciphertext,auth_token_iv,auth_token_tag',
    )
    .eq('barbershop_id', barbershopId)
    .eq('status', 'active')
    .maybeSingle();

  if (error) throw new Error('Could not resolve the barbershop notification sender.');

  if (customSender) {
    const { data: plan, error: planError } = await admin.rpc(
      'get_effective_billing_plan_for_barbershop',
      { p_barbershop_id: barbershopId },
    );
    if (planError) {
      throw new Error('Could not verify the barbershop plan for its WhatsApp sender.');
    }

    if (plan === 'pro' || plan === 'enterprise') {
      const authToken = decryptTwilioSecret({
        ciphertext: customSender.auth_token_ciphertext,
        iv: customSender.auth_token_iv,
        tag: customSender.auth_token_tag,
      });
      return {
        mode: 'custom',
        accountSid: customSender.provider_account_sid,
        authToken,
        whatsappFrom: customSender.whatsapp_from,
        whatsappTemplates: sanitizeWhatsAppTemplates(
          customSender.whatsapp_templates,
        ),
        smsFrom: customSender.sms_from,
        smsMessagingServiceSid: customSender.sms_messaging_service_sid,
      };
    }
  }

  const central = getTwilioNotificationsConfiguration();
  if (!central.configured || !central.accountSid || !central.authToken) {
    return null;
  }

  return {
    mode: 'central',
    accountSid: central.accountSid,
    authToken: central.authToken,
    whatsappFrom: central.whatsappFrom,
    whatsappTemplates: {},
    smsFrom: central.smsFrom,
    smsMessagingServiceSid: central.smsMessagingServiceSid,
  };
}

export async function resolveTwilioAuthTokenForAccount(
  admin: AdminClient,
  accountSid: string,
): Promise<string | null> {
  const central = getTwilioNotificationsConfiguration();
  if (central.accountSid === accountSid) return central.authToken;

  const { data, error } = await admin
    .from('notification_senders')
    .select('auth_token_ciphertext,auth_token_iv,auth_token_tag')
    .eq('provider_account_sid', accountSid)
    .maybeSingle();

  if (error || !data) return null;
  try {
    return decryptTwilioSecret({
      ciphertext: data.auth_token_ciphertext,
      iv: data.auth_token_iv,
      tag: data.auth_token_tag,
    });
  } catch {
    return null;
  }
}

export function asTwilioSubaccountCredentials(
  sender: ResolvedTwilioSender,
): TwilioSubaccountCredentials | undefined {
  return sender.mode === 'custom'
    ? { accountSid: sender.accountSid, authToken: sender.authToken }
    : undefined;
}


/**
 * Stores a newly provisioned subaccount sender in a non-active state.
 * Only a trusted Embedded Signup completion handler should call this helper.
 */
export async function storeTenantTwilioSender(
  admin: AdminClient,
  input: {
    barbershopId: string;
    accountSid: string;
    authToken: string;
    wabaId?: string | null;
    whatsappFrom?: string | null;
    whatsappTemplates?: Record<string, string>;
    smsMessagingServiceSid?: string | null;
    smsFrom?: string | null;
  },
): Promise<void> {
  const { data: plan, error: planError } = await admin.rpc(
    'get_effective_billing_plan_for_barbershop',
    { p_barbershop_id: input.barbershopId },
  );
  if (planError || !['pro', 'enterprise'].includes(String(plan))) {
    throw new Error('A ligação WhatsApp própria requer o plano Pro ou Enterprise.');
  }

  if (!/^AC[0-9a-f]{32}$/i.test(input.accountSid)) {
    throw new Error('Invalid Twilio subaccount SID.');
  }
  if (!input.whatsappFrom || !/^\+[1-9]\d{6,14}$/.test(input.whatsappFrom)) {
    throw new Error('A valid WhatsApp sender number is required.');
  }
  const whatsappTemplates = sanitizeWhatsAppTemplates(
    input.whatsappTemplates ?? {},
  );
  if (
    input.smsFrom &&
    !/^\+[1-9]\d{6,14}$/.test(input.smsFrom)
  ) {
    throw new Error('Invalid SMS sender number.');
  }
  if (
    input.smsMessagingServiceSid &&
    !/^MG[0-9a-f]{32}$/i.test(input.smsMessagingServiceSid)
  ) {
    throw new Error('Invalid SMS Messaging Service SID.');
  }

  const encrypted = encryptTwilioSecret(input.authToken);
  const { error } = await admin.from('notification_senders').upsert(
    {
      barbershop_id: input.barbershopId,
      provider_account_sid: input.accountSid,
      waba_id: input.wabaId ?? null,
      whatsapp_from: input.whatsappFrom ?? null,
      whatsapp_templates: whatsappTemplates,
      sms_messaging_service_sid: input.smsMessagingServiceSid ?? null,
      sms_from: input.smsFrom ?? null,
      auth_token_ciphertext: encrypted.ciphertext,
      auth_token_iv: encrypted.iv,
      auth_token_tag: encrypted.tag,
      status: 'pending',
      connected_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'barbershop_id' },
  );

  if (error) throw new Error('Could not store the Twilio sender connection.');
}

/**
 * Activates a sender only after the external onboarding flow has verified it.
 * The caller must enforce the required Meta/Twilio ownership checks.
 */
export async function activateTenantTwilioSender(
  admin: AdminClient,
  barbershopId: string,
): Promise<void> {
  const { data: plan, error: planError } = await admin.rpc(
    'get_effective_billing_plan_for_barbershop',
    { p_barbershop_id: barbershopId },
  );
  if (planError || !['pro', 'enterprise'].includes(String(plan))) {
    throw new Error('A ligação WhatsApp própria requer o plano Pro ou Enterprise.');
  }

  const { data: pending, error: pendingError } = await admin
    .from('notification_senders')
    .select('whatsapp_from,whatsapp_templates')
    .eq('barbershop_id', barbershopId)
    .eq('status', 'pending')
    .maybeSingle();

  if (pendingError || !pending) {
    throw new Error('Não existe uma ligação Twilio pendente para esta barbearia.');
  }
  if (
    !pending.whatsapp_from ||
    !/^\+[1-9]\d{6,14}$/.test(pending.whatsapp_from)
  ) {
    throw new Error('A ligação precisa de um remetente WhatsApp válido.');
  }

  const templates = sanitizeWhatsAppTemplates(pending.whatsapp_templates);
  const requiredTemplates = [
    'booking_confirmation_pt',
    'booking_confirmation_en',
    'booking_request_pt',
    'booking_request_en',
    'reminder_24h_pt',
    'reminder_24h_en',
    'reminder_2h_pt',
    'reminder_2h_en',
    'cancellation_pt',
    'cancellation_en',
    'rescheduled_pt',
    'rescheduled_en',
  ];
  const missingTemplates = requiredTemplates.filter((key) => !templates[key]);
  if (missingTemplates.length) {
    throw new Error(
      'A ligação não pode ser ativada. Faltam templates Utility aprovados: ' +
        missingTemplates.join(', '),
    );
  }

  const { data, error } = await admin
    .from('notification_senders')
    .update({
      status: 'active',
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('barbershop_id', barbershopId)
    .eq('status', 'pending')
    .not('whatsapp_from', 'is', null)
    .select('barbershop_id')
    .maybeSingle();

  if (error || !data) {
    throw new Error('The pending Twilio sender could not be activated.');
  }
}

/**
 * Disconnects a sender without deleting its credential record immediately.
 * Keeping the encrypted token allows in-flight Twilio callbacks to be verified.
 */
export async function disconnectTenantTwilioSender(
  admin: AdminClient,
  barbershopId: string,
): Promise<void> {
  const { error } = await admin
    .from('notification_senders')
    .update({
      status: 'disconnected',
      updated_at: new Date().toISOString(),
    })
    .eq('barbershop_id', barbershopId);

  if (error) throw new Error('Could not disconnect the Twilio sender.');
}
