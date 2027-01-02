import { resendTemplateId } from '@/lib/email/resend';
import { EMAIL_TEMPLATES, resendTemplate, type EmailTemplateAlias } from '@/lib/email/templates';
import { senderAddress } from '@/lib/email/transport';

/**
 * The templates in the repository are the source of truth. Publishing one
 * replaces what is stored in Resend, and every email sent from then on uses it.
 */
export type PublishTemplateResult = { ok: true; created: boolean } | { ok: false; error: string };

export const isEmailTemplateAlias = (value: unknown): value is EmailTemplateAlias =>
  typeof value === 'string' && Object.hasOwn(EMAIL_TEMPLATES, value);

async function resend(method: 'PATCH' | 'POST', path: string, body?: unknown) {
  // Resend allows a limited number of requests per second: wait and try again.
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`https://api.resend.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Silentra-for-Barbers/1.0',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429 && attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
      continue;
    }
    const data = (await response.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null;
    return { ok: response.ok, status: response.status, data };
  }
}

type ResendResponse = Awaited<ReturnType<typeof resend>>;

function describe({ status, data }: ResendResponse) {
  if (status === 401 || status === 403)
    return 'A chave do Resend usada pelo site só permite enviar emails. Cria uma chave com acesso total no Resend e atualiza RESEND_API_KEY.';
  return `O Resend recusou o modelo (${status}): ${data?.message ?? data?.name ?? 'sem detalhe'}`;
}

/** Updates the template in Resend, or creates it, and publishes it. */
export async function publishResendTemplate(
  alias: EmailTemplateAlias,
): Promise<PublishTemplateResult> {
  if (!process.env.RESEND_API_KEY?.trim())
    return { ok: false, error: 'O Resend não está configurado neste site.' };

  const template = resendTemplate(alias);
  const sender = senderAddress(template.sender);
  const content = {
    subject: template.subject,
    html: template.html,
    text: template.text,
    from: sender.from,
    reply_to: sender.replyTo,
    variables: template.variables.map(({ key, type, fallbackValue }) => ({
      key,
      type,
      ...(fallbackValue === undefined ? {} : { fallback_value: fallbackValue }),
    })),
  };

  const id = resendTemplateId(alias);
  // The name is left out on purpose: changing it gives the template a new alias.
  let saved = await resend('PATCH', `/templates/${id}`, content);
  const created = saved.status === 404 && id === alias;
  if (created)
    saved = await resend('POST', '/templates', { ...content, name: template.name, alias });
  if (!saved.ok) return { ok: false, error: describe(saved) };

  const published = await resend('POST', `/templates/${saved.data?.id ?? id}/publish`);
  return published.ok ? { ok: true, created } : { ok: false, error: describe(published) };
}
