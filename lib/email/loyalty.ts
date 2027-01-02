import { getPublicAppUrl } from '@/lib/email/calendar-link';
import { silentraEmail } from '@/lib/email/templates';
import { sendEmail as sendTransactionalEmail, type EmailSenderPurpose } from '@/lib/email/transport';

type LoyaltyEmailError = { status: number | null };
export class LoyaltyEmailDeliveryError
  extends Error
  implements LoyaltyEmailError
{
  readonly status: number | null;

  constructor(
    status: number | null,
    message = 'Loyalty email delivery failed.',
  ) {
    super(message);
    this.name = 'LoyaltyEmailDeliveryError';
    this.status = status;
  }
}

async function sendEmail(input: {
  email: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
  templateId?: string;
  templateVariables?: Record<string, string>;
  senderPurpose?: EmailSenderPurpose;
  barbershopId?: string | null;
  barbershopName?: string;
}) {
  const result = await sendTransactionalEmail({
    to: input.email,
    subject: input.subject,
    htmlContent: input.htmlContent,
    textContent: input.textContent,
    templateId: input.templateId,
    templateVariables: input.templateVariables,
    senderPurpose: input.senderPurpose ?? 'transactional',
    barbershopId: input.barbershopId,
    senderName: input.barbershopName,
  });
  if (!result.success) {
    const status = /^RESEND_HTTP_(\d+)$/.exec(result.errorCode)?.[1];
    throw new LoyaltyEmailDeliveryError(
      status ? Number(status) : null,
      result.error,
    );
  }
}

export async function sendLoyaltyCodeEmail(
  email: string,
  code: string,
  barbershopName: string,
  language: 'pt' | 'en' = 'pt',
): Promise<void> {
  await sendEmail({
    email,
    ...silentraEmail(
      'loyalty-access-code',
      { BARBERSHOP_NAME: barbershopName, ACCESS_CODE: code },
      { language },
    ),
    senderPurpose: 'security',
  });
}

type LoyaltyRedemptionEmailInput = {
  email: string;
  customerName: string | null;
  barbershopId: string | null;
  barbershopName: string;
  rewardName: string;
  rewardDescription: string | null;
  pointsCost: number;
  remainingPoints: number;
  code: string;
  qrPayload: string;
  expiresAt: string;
  language?: 'pt' | 'en';
};

export async function sendLoyaltyRedemptionEmail(
  input: LoyaltyRedemptionEmailInput,
): Promise<void> {
  const isEnglish = input.language === 'en';
  const expiryLabel = new Intl.DateTimeFormat(isEnglish ? 'en-GB' : 'pt-PT', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(input.expiresAt));

  await sendEmail({
    email: input.email,
    barbershopId: input.barbershopId,
    barbershopName: input.barbershopName,
    ...silentraEmail(
      'loyalty-voucher',
      {
        CUSTOMER_NAME: input.customerName?.trim() || (isEnglish ? 'there' : 'cliente'),
        BARBERSHOP_NAME: input.barbershopName,
        REWARD_NAME: input.rewardName,
        REWARD_DESCRIPTION:
          input.rewardDescription ||
          (isEnglish ? 'Loyalty reward' : 'Recompensa de fidelização'),
        POINTS_COST: input.pointsCost,
        REMAINING_POINTS: input.remainingPoints,
        QR_CODE_URL: `${getPublicAppUrl()}/api/loyalty/redemption/qr?token=${encodeURIComponent(input.qrPayload)}`,
        REDEMPTION_CODE: input.code,
        EXPIRES_AT: expiryLabel,
      },
      { language: input.language },
    ),
  });
}
