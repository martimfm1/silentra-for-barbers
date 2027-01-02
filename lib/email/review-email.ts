import { sendEmail } from '@/lib/email/transport';
import { silentraEmail } from '@/lib/email/templates';

export interface BookingReviewRequestEmailPayload {
  to: string;
  clientName: string;
  serviceName: string;
  barbershopId: string | null;
  barbershopName: string;
  reviewUrl: string;
  language?: 'pt' | 'en';
}

export type ReviewEmailResponse =
  { success: true; messageId?: string } | { success: false; error: string };

export async function sendBookingReviewRequestEmail(
  payload: BookingReviewRequestEmailPayload,
): Promise<ReviewEmailResponse> {
  const result = await sendEmail({
    to: payload.to,
    toName: payload.clientName,
    ...silentraEmail(
      'customer-feedback',
      {
        CLIENT_NAME: payload.clientName,
        BARBERSHOP_NAME: payload.barbershopName,
        SERVICE_NAME: payload.serviceName,
        REVIEW_URL: payload.reviewUrl,
      },
      { language: payload.language },
    ),
    senderPurpose: 'transactional',
    senderName: payload.barbershopName,
    barbershopId: payload.barbershopId,
  });
  if (!result.success) {
    console.error('[RESEND_REVIEW_SEND_ERROR]', result.errorCode);
    return { success: false, error: result.error };
  }
  return { success: true, messageId: result.messageId };
}
