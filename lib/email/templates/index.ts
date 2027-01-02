import {
  htmlToText,
  renderEmailHtml,
  renderEmailText,
  type EmailDocument,
  type EmailLanguage,
} from '@/lib/email/design';
import { accountTemplates } from './account';
import { billingTemplates } from './billing';
import { customerTemplates } from './customer';
import type { EmailTemplate, EmailValues } from './define';
import { growthTemplates } from './growth';
import { teamTemplates } from './team';

const templates = {
  ...customerTemplates,
  ...teamTemplates,
  ...accountTemplates,
  ...billingTemplates,
  ...growthTemplates,
};

export type EmailTemplateAlias = keyof typeof templates;

export const EMAIL_TEMPLATES: Record<EmailTemplateAlias, EmailTemplate> = templates;

/** Shown in plain text when an older deployment does not send the text twin. */
const TEXT_FALLBACK = 'Vê o conteúdo completo na versão formatada deste email.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const HTML_VARIABLE = /_HTML$/;
const twin = (key: string) => key.replace(HTML_VARIABLE, '_TEXT');

const isEmpty = (value: string | undefined) => !value?.trim() || value.trim() === '—';

function build(
  alias: EmailTemplateAlias,
  values: EmailValues,
  language: EmailLanguage,
): { subject: string; document: EmailDocument } {
  const template = EMAIL_TEMPLATES[alias];
  const translate = (pt: string, en: string) => (language === 'en' ? en : pt);
  return {
    subject: template.subject(values, translate),
    document: { language, ...template.document(values, translate) },
  };
}

/**
 * Everything sendEmail needs for one of the platform emails: the finished
 * email, and the Resend template with its variables when there is one.
 *
 * Templates in Resend are in Portuguese, so other languages are always sent
 * with the HTML rendered here.
 */
export function silentraEmail(
  alias: EmailTemplateAlias,
  values: Record<string, string | number>,
  options: { language?: EmailLanguage; useTemplate?: boolean } = {},
): {
  subject: string;
  htmlContent: string;
  textContent: string;
  templateId?: string;
  templateVariables?: Record<string, string>;
} {
  const language = options.language ?? 'pt';
  const { variables } = EMAIL_TEMPLATES[alias];
  const resolved: EmailValues = {};
  for (const [key, fallback] of Object.entries(variables))
    resolved[key] = String(values[key] ?? fallback ?? '');
  // Nobody can read a full UUID out loud: the first block identifies it.
  if (UUID.test(resolved.APPOINTMENT_ID ?? ''))
    resolved.APPOINTMENT_ID = resolved.APPOINTMENT_ID.slice(0, 8).toUpperCase();

  const { subject, document } = build(alias, resolved, language);
  if (document.panel?.rows)
    document.panel = {
      ...document.panel,
      rows: document.panel.rows.filter(([, value]) => !isEmpty(value)),
    };

  const email = {
    subject: subject.replace(/\s+/g, ' ').trim(),
    htmlContent: renderEmailHtml(document),
    textContent: renderEmailText(document),
  };
  if (language !== 'pt' || options.useTemplate === false) return email;

  const templateVariables = { ...resolved };
  for (const key of Object.keys(resolved))
    if (HTML_VARIABLE.test(key)) templateVariables[twin(key)] = htmlToText(resolved[key]);
  return { ...email, templateId: alias, templateVariables };
}

/** The same email with Resend placeholders, ready to be stored in Resend. */
export function resendTemplate(alias: EmailTemplateAlias) {
  const template = EMAIL_TEMPLATES[alias];
  const values = Object.fromEntries(
    Object.keys(template.variables).map((key) => [key, `{{{${key}}}}`]),
  );
  const { subject, document } = build(alias, values, 'pt');
  const variables: Array<{ key: string; type: 'string'; fallbackValue?: string }> = [];
  for (const [key, fallback] of Object.entries(template.variables)) {
    variables.push({
      key,
      type: 'string',
      ...(fallback === null ? {} : { fallbackValue: fallback }),
    });
    if (HTML_VARIABLE.test(key))
      variables.push({
        key: twin(key),
        type: 'string',
        fallbackValue: fallback === null ? TEXT_FALLBACK : fallback,
      });
  }
  for (const key of template.unused ?? [])
    variables.push({ key, type: 'string', fallbackValue: '—' });
  return {
    alias,
    name: template.name,
    sender: template.sender,
    subject,
    html: renderEmailHtml(document),
    text: renderEmailText(document).replace(/\{\{\{(\w+)_HTML\}\}\}/g, '{{{$1_TEXT}}}'),
    variables,
  };
}
