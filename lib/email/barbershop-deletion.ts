import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';

export async function sendBarbershopDeletionCodeEmail(input: {
  email: string;
  code: string;
  barbershopName: string;
  language: 'pt' | 'en';
}) {
  const result = await sendEmail({
    to: input.email,
    ...silentraEmail(
      'security-shop-deletion',
      { BARBERSHOP_NAME: input.barbershopName, ACCESS_CODE: input.code },
      { language: input.language },
    ),
    senderPurpose: 'security',
    contactPixelTrackingConsent: false,
  });
  if (!result.success) throw new Error('DELETION_EMAIL_DELIVERY_FAILED');
}
