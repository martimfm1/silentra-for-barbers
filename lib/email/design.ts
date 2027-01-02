/**
 * Visual base shared by every Silentra for Barbers email.
 *
 * Each email is described as data (EmailDocument) and rendered here, so the
 * templates stored in Resend, the fallbacks sent by the app and the Supabase
 * Auth templates always look the same. See docs/EMAIL_DELIVERY.md.
 */

export type EmailLanguage = 'pt' | 'en';

export type EmailLink = { label: string; url: string };

export type EmailHelpItem = {
  title: string;
  text: string;
  links?: EmailLink[];
};

export type EmailPanel = {
  /** Small label above the main value. */
  label?: string;
  /** The one thing the reader came for: a time, a price, a code. */
  lead?: string;
  leadStyle?: 'display' | 'title' | 'code';
  /** One line directly below the main value. */
  sub?: string;
  rows?: Array<[label: string, value: string]>;
  /** Pre-escaped <tr> rows, rendered before `rows`. See renderPanelRows. */
  rowsHtml?: string;
  /** Pre-escaped content, such as a message written by the barbershop. */
  html?: string;
  /** Pre-escaped content below the rows. */
  htmlAfter?: string;
  /** Free text written by a person: line breaks are kept. */
  quote?: string;
  image?: { url: string; alt: string; size: number };
};

export type EmailDocument = {
  language: EmailLanguage;
  preheader: string;
  title: string;
  intro: string[];
  panel?: EmailPanel;
  /** What the reader must know before acting. Sits next to the action. */
  notice?: string;
  action?: EmailLink;
  links?: EmailLink[];
  help?: EmailHelpItem[];
  /** Who sent it and why it arrived. */
  reason: string;
  /** Who answers questions about this email. */
  support: 'silentra' | 'barbershop' | 'internal';
  unsubscribeUrl?: string;
};

export const EMAIL_SHELL_MARKER = 'data-silentra-email-shell="true"';

const SITE = 'https://barbers.silentra.me';
const SUPPORT_EMAIL = 'support@silentra.me';

const color = {
  page: '#101010',
  text: '#F5F5F5',
  body: '#C4C4C4',
  quiet: '#9A9A9A',
  line: '#2E2E2E',
  panel: '#F5F5F5',
  panelText: '#101010',
  panelQuiet: '#5A5A5A',
  panelLine: '#DADADA',
  accent: '#36E6A0',
} as const;

const FONT = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";

export function escapeEmailHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const esc = escapeEmailHtml;

/** Placeholders ({{{KEY}}}, {{ .Key }}) pass; anything else must be http(s) or mailto. */
function safeHref(url: string): string {
  const value = url.trim();
  return /^(?:https?:\/\/|mailto:|\{\{)/i.test(value) ? esc(value) : SITE;
}

function text(size: number, lineHeight: number, textColor: string, extra = '') {
  return `margin:0;font-family:${FONT};font-size:${size}px;line-height:${lineHeight}px;color:${textColor};${extra}`;
}

/** Label and value rows for the light panel. Values are escaped here. */
export function renderPanelRows(rows: Array<[string, string]>): string {
  return rows
    .map(
      ([label, value]) =>
        `<tr><td valign="top" width="36%" style="padding:12px 12px 12px 0;border-top:1px solid ${color.panelLine};font-family:${FONT};font-size:14px;line-height:20px;color:${color.panelQuiet}">${esc(label)}</td>` +
        `<td valign="top" style="padding:12px 0;border-top:1px solid ${color.panelLine};font-family:${FONT};font-size:14px;line-height:20px;color:${color.panelText};font-weight:600;word-break:break-word">${esc(value)}</td></tr>`,
    )
    .join('');
}

/** A titled group of rows, placed below the main rows of the panel. */
export function renderPanelSection(title: string, rows: Array<[string, string]>): string {
  return (
    `<h2 style="margin:32px 0 12px;font-family:${FONT};font-size:18px;line-height:24px;font-weight:600;letter-spacing:-0.3px;color:${color.panelText}">${esc(title)}</h2>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">${renderPanelRows(rows)}</table>`
  );
}

/** Paragraphs for messages that are shown inside the light panel. */
export function renderPanelParagraphs(body: string): string {
  return body
    .split(/\n\s*\n/)
    .filter((paragraph) => paragraph.trim())
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:26px;color:${color.panelText}">${esc(paragraph.trim()).replace(/\r?\n/g, '<br>')}</p>`,
    )
    .join('');
}

function renderPanel(panel: EmailPanel): string {
  const parts: string[] = [];
  if (panel.label)
    parts.push(
      `<p style="${text(14, 20, color.panelQuiet, 'padding-bottom:6px;')}">${esc(panel.label)}</p>`,
    );
  if (panel.lead) {
    const style = {
      display: text(46, 50, color.panelText, 'font-weight:600;letter-spacing:-1.8px;'),
      title: text(25, 32, color.panelText, 'font-weight:600;letter-spacing:-0.6px;'),
      code: text(38, 46, color.panelText, 'font-weight:600;letter-spacing:6px;word-break:break-all;'),
    }[panel.leadStyle ?? 'title'];
    parts.push(
      `<p class="lead-${panel.leadStyle ?? 'title'}" style="${style}">${esc(panel.lead)}</p>`,
    );
  }
  if (panel.sub)
    parts.push(
      `<p style="${text(17, 26, color.panelText, 'padding-top:4px;')}">${esc(panel.sub)}</p>`,
    );
  if (panel.image)
    parts.push(
      `<img src="${safeHref(panel.image.url)}" alt="${esc(panel.image.alt)}" width="${panel.image.size}" height="${panel.image.size}" border="0" style="display:block;width:${panel.image.size}px;height:${panel.image.size}px;max-width:100%;margin-top:20px;">`,
    );
  if (panel.quote)
    parts.push(
      `<div style="${text(16, 26, color.panelText, 'white-space:pre-line;word-break:break-word;')}">${esc(panel.quote)}</div>`,
    );
  if (panel.html)
    parts.push(
      `<div style="${text(16, 26, color.panelText, 'word-break:break-word;')}">${panel.html}</div>`,
    );
  const rows = (panel.rowsHtml ?? '') + renderPanelRows(panel.rows ?? []);
  if (rows)
    parts.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;${parts.length ? 'margin-top:22px;' : ''}border-collapse:collapse;">${rows}</table>`,
    );
  if (panel.htmlAfter)
    parts.push(
      `<div style="${text(15, 24, color.panelText, 'padding-bottom:10px;')}">${panel.htmlAfter}</div>`,
    );
  return `<tr><td style="padding:32px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="panel" bgcolor="${color.panel}" style="background-color:${color.panel};border-radius:20px;padding:28px 30px ${rows ? '18px' : '28px'};">${parts.join('')}</td></tr></table></td></tr>`;
}

function renderInlineLinks(links: EmailLink[]): string {
  return links
    .map(
      (link) =>
        `<a href="${safeHref(link.url)}" style="display:inline-block;margin-right:22px;padding:6px 0;font-family:${FONT};font-size:15px;line-height:22px;color:${color.text};text-decoration:underline;text-underline-offset:4px;">${esc(link.label)}</a>`,
    )
    .join('');
}

function renderHelp(items: EmailHelpItem[], title: string): string {
  const rows = items
    .map(
      (item) =>
        `<tr><td class="stack" valign="top" width="34%" style="padding:18px 20px 18px 0;border-top:1px solid ${color.line};"><p style="${text(15, 22, color.text, 'font-weight:600;')}">${esc(item.title)}</p></td>` +
        `<td class="stack stack-body" valign="top" style="padding:18px 0;border-top:1px solid ${color.line};"><p style="${text(15, 24, color.body)}">${esc(item.text)}</p>${item.links?.length ? `<div style="padding-top:6px;">${renderInlineLinks(item.links)}</div>` : ''}</td></tr>`,
    )
    .join('');
  return `<tr><td style="padding:48px 0 0;"><h2 style="${text(20, 28, color.text, 'font-weight:600;letter-spacing:-0.4px;padding-bottom:16px;')}">${esc(title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr>`;
}

function footerCopy(document: EmailDocument) {
  const en = document.language === 'en';
  const contact = {
    silentra: en
      ? 'Need a hand? Reply to this email and the Silentra team will answer.'
      : 'Precisas de ajuda? Responde a este email e a equipa da Silentra trata do assunto contigo.',
    barbershop: en
      ? 'Questions about the appointment, the service or the payment are answered by the barbershop. If something on the platform is not working, reply to this email.'
      : 'Dúvidas sobre a marcação, o serviço ou o pagamento são tratadas pela barbearia. Se alguma coisa na plataforma não funcionar, responde a este email.',
    internal: en
      ? 'Internal notice for the Silentra team. Do not forward it to customers.'
      : 'Aviso interno da equipa Silentra. Não o reencaminhes a clientes.',
  }[document.support];
  return {
    contact,
    help: { label: en ? 'Help centre' : 'Centro de ajuda', url: `${SITE}/help` },
    support: { label: SUPPORT_EMAIL, url: `mailto:${SUPPORT_EMAIL}` },
    privacy: { label: en ? 'Privacy' : 'Privacidade', url: `${SITE}/privacy` },
    terms: { label: en ? 'Terms' : 'Termos', url: `${SITE}/terms` },
    unsubscribe: en ? 'Unsubscribe' : 'Deixar de receber estes emails',
  };
}

function renderFooter(document: EmailDocument): string {
  const copy = footerCopy(document);
  const links = [
    ...(document.support === 'internal' ? [] : [copy.help, copy.support]),
    copy.privacy,
    copy.terms,
    ...(document.unsubscribeUrl
      ? [{ label: copy.unsubscribe, url: document.unsubscribeUrl }]
      : []),
  ]
    .map(
      (link) =>
        `<a href="${safeHref(link.url)}" style="display:inline-block;margin-right:18px;padding:5px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${color.body};text-decoration:underline;text-underline-offset:3px;">${esc(link.label)}</a>`,
    )
    .join('');
  return `<tr><td style="padding:48px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${color.line};padding:24px 0 0;">
<p style="${text(14, 22, color.body)}">${esc(copy.contact)}</p>
<p style="${text(13, 20, color.quiet, 'padding-top:10px;')}">${esc(document.reason)}</p>
<div style="padding-top:12px;">${links}</div>
</td></tr></table></td></tr>`;
}

function renderHeader(): string {
  return `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:4px;"><img src="${SITE}/logo.png" width="60" height="60" alt="" border="0" style="display:block;width:60px;height:60px;margin-left:-10px;"></td><td style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:600;letter-spacing:-0.2px;color:${color.text};"><a href="${SITE}" style="color:${color.text};text-decoration:none;">Silentra for Barbers</a></td></tr></table></td></tr>`;
}

/** Page, header and responsive rules around already rendered rows. */
export function renderEmailShell(input: {
  language: EmailLanguage;
  title: string;
  preheader: string;
  rows: string;
  headExtra?: string;
}): string {
  return `<!DOCTYPE html>
<html lang="${input.language === 'en' ? 'en' : 'pt-PT'}" dir="ltr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${esc(input.title)}</title>
<style>
@media only screen and (max-width:520px){
.page{padding:24px 20px 40px!important}
.title{font-size:31px!important;line-height:36px!important}
.panel{padding-left:22px!important;padding-right:22px!important}
.lead-code{font-size:32px!important;letter-spacing:4px!important}
.stack{display:block!important;width:100%!important;box-sizing:border-box!important;padding-right:0!important}
.stack-body{border-top:0!important;padding-top:0!important;margin-top:-10px!important}
.action a{display:block!important;text-align:center!important}
.action,.action table{width:100%!important}
}
</style>
${input.headExtra ?? ''}</head>
<body style="margin:0;padding:0;background-color:${color.page};-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:${color.page};">${esc(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${color.page}" style="background-color:${color.page};"><tr><td class="page" align="center" style="padding:40px 24px 56px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${EMAIL_SHELL_MARKER} style="width:100%;max-width:600px;text-align:left;">
${renderHeader()}
${input.rows}
</table>
</td></tr></table>
</body>
</html>`;
}

export function renderEmailTitle(title: string): string {
  return `<h1 class="title" style="${text(38, 43, '#FFFFFF', 'font-weight:600;letter-spacing:-1.4px;')}">${esc(title)}</h1>`;
}

export function renderEmailHtml(document: EmailDocument): string {
  const en = document.language === 'en';
  const rows: string[] = [
    `<tr><td style="padding:36px 0 0;">${renderEmailTitle(document.title)}${document.intro
      .map((line) => `<p style="${text(17, 27, color.body, 'padding-top:16px;')}">${esc(line)}</p>`)
      .join('')}</td></tr>`,
  ];
  if (document.panel) rows.push(renderPanel(document.panel));
  if (document.notice)
    rows.push(
      `<tr><td style="padding:24px 0 0;"><p style="${text(16, 25, color.text)}">${esc(document.notice)}</p></td></tr>`,
    );
  if (document.action)
    rows.push(
      `<tr><td class="action" style="padding:28px 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${color.accent}" style="background-color:${color.accent};border-radius:12px;"><a href="${safeHref(document.action.url)}" style="display:inline-block;padding:16px 26px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:${color.panelText};text-decoration:none;">${esc(document.action.label)}</a></td></tr></table></td></tr>`,
    );
  if (document.links?.length)
    rows.push(`<tr><td style="padding:14px 0 0;">${renderInlineLinks(document.links)}</td></tr>`);
  if (document.help?.length)
    rows.push(renderHelp(document.help, en ? 'Good to know' : 'O que precisas de saber'));
  rows.push(renderFooter(document));
  return renderEmailShell({
    language: document.language,
    title: document.title,
    preheader: document.preheader,
    rows: rows.join('\n'),
  });
}

/** Wraps a fragment that has no structured document (legacy senders). */
export function renderEmailFragment(input: {
  language: EmailLanguage;
  title: string;
  preheader: string;
  content: string;
  headExtra?: string;
}): string {
  const document: EmailDocument = {
    language: input.language,
    preheader: input.preheader,
    title: input.title,
    intro: [],
    reason:
      input.language === 'en'
        ? 'Automated email sent by Silentra for Barbers.'
        : 'Email automático enviado pela Silentra for Barbers.',
    support: 'silentra',
  };
  return renderEmailShell({
    ...input,
    rows: `<tr><td style="padding:36px 0 0;font-family:${FONT};font-size:16px;line-height:26px;color:${color.body};">${input.content}</td></tr>\n${renderFooter(document)}`,
  });
}

const TEXT_BREAKS: Record<string, string> = {
  br: '\n', '/tr': '\n', '/li': '\n', '/p': '\n\n', '/div': '\n\n', '/table': '\n\n',
  '/h2': '\n', '/h3': '\n', '/td': ' ', '/th': ' ',
};
const TEXT_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&',
};

/** Plain text of a fragment written by this app. Never used as HTML again. */
export function htmlToText(html: string): string {
  let output = '';
  let tag: string | null = null;
  for (const character of html) {
    if (tag === null && character === '<') tag = '';
    else if (tag !== null && character === '>') {
      output += TEXT_BREAKS[tag.trim().split(/[\s]/)[0].toLowerCase()] ?? '';
      tag = null;
    } else if (tag !== null) tag += character;
    else output += character;
  }
  return output
    .replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (entity) => TEXT_ENTITIES[entity])
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function renderEmailText(document: EmailDocument): string {
  const copy = footerCopy(document);
  const { panel } = document;
  const link = (item: EmailLink) => `${item.label}: ${item.url.replace(/^mailto:/, '')}`;
  const blocks: string[] = [document.title, ...document.intro];
  if (panel) {
    const lead = [
      panel.label ? `${panel.label}:` : '',
      [panel.lead, panel.sub].filter(Boolean).join(', '),
    ]
      .filter(Boolean)
      .join(' ');
    blocks.push(
      [
        lead,
        panel.quote ?? '',
        panel.html ? htmlToText(panel.html) : '',
        panel.rowsHtml ? htmlToText(panel.rowsHtml) : '',
        ...(panel.rows ?? []).map(([label, value]) => `${label}: ${value}`),
        panel.htmlAfter ? htmlToText(panel.htmlAfter) : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  if (document.notice) blocks.push(document.notice);
  if (document.action) blocks.push(link(document.action));
  if (document.links?.length) blocks.push(document.links.map(link).join('\n'));
  for (const item of document.help ?? [])
    blocks.push([item.title, item.text, ...(item.links ?? []).map(link)].join('\n'));
  blocks.push(
    copy.contact,
    document.reason,
    [
      'Silentra for Barbers',
      ...(document.support === 'internal' ? [] : [link(copy.help), SUPPORT_EMAIL]),
      ...(document.unsubscribeUrl ? [`${copy.unsubscribe}: ${document.unsubscribeUrl}`] : []),
    ].join('\n'),
  );
  return blocks.filter((block) => block.trim()).join('\n\n');
}
