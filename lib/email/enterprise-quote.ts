import type { SupabaseClient } from '@supabase/supabase-js';
import { silentraEmail } from '@/lib/email/templates';
import { sendEmail } from '@/lib/notifications';

/** Sends the private link of an Enterprise quote to its recipient. */
export async function sendEnterpriseQuoteEmail(
  admin: SupabaseClient,
  input: {
    quoteId: string;
    barbershopId: string;
    recipientEmail: string;
    url: string;
    expiresAt: string;
  },
) {
  const [{ data: shop }, { data: quote }] = await Promise.all([
    admin.from('barbershops').select('name').eq('id', input.barbershopId).maybeSingle(),
    admin.from('enterprise_quotes').select('quote_number').eq('id', input.quoteId).maybeSingle(),
  ]);
  const email = silentraEmail('enterprise-quote-ready', {
    ORGANIZATION_NAME: shop?.name?.trim() || 'tua organização',
    QUOTE_REFERENCE: quote?.quote_number
      ? `Proposta n.º ${quote.quote_number}`
      : 'Proposta Enterprise',
    VALID_UNTIL: new Intl.DateTimeFormat('pt-PT', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Europe/Lisbon',
    }).format(new Date(input.expiresAt)),
    QUOTE_URL: input.url,
  });
  return sendEmail(
    { email: input.recipientEmail },
    {
      subject: email.subject,
      body: email.textContent,
      html: email.htmlContent,
      templateId: email.templateId,
      templateVariables: email.templateVariables,
      senderName: 'Silentra for Barbers',
      senderPurpose: 'billing',
    },
  );
}
