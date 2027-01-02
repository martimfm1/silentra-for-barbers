import { renderPanelParagraphs } from '@/lib/email/design';
import { silentraEmail } from '@/lib/email/templates';

/** Campaign and birthday emails a barbershop sends to its own customers. */
export function renderMarketingEmail(input: {
  subject: string;
  title: string;
  body: string;
  shopName: string;
  bookingUrl: string;
  unsubscribeUrl: string;
  kind?: 'birthday' | 'campaign';
}) {
  return silentraEmail('marketing-campaign', {
    CAMPAIGN_SUBJECT: input.subject,
    SHOP_NAME: input.shopName,
    CAMPAIGN_TITLE: input.title,
    CAMPAIGN_INTRO:
      input.kind === 'birthday'
        ? 'Recebeste esta mensagem pelo teu aniversário, porque autorizaste comunicações por email.'
        : 'Recebeste esta mensagem porque autorizaste comunicações por email.',
    BODY_HTML: renderPanelParagraphs(input.body),
    BOOKING_URL: input.bookingUrl,
    UNSUBSCRIBE_URL: input.unsubscribeUrl,
  });
}
