const EMAIL_SHELL_MARKER = 'data-silentra-email-shell="true"';

function normalizeInlineStyle(style: string): string {
  return style
    .split(';')
    .map((declaration) => {
      const separator = declaration.indexOf(':');
      if (separator < 0) return declaration;

      const property = declaration.slice(0, separator).trim().toLowerCase();
      let value = declaration.slice(separator + 1).trim();

      if (property === 'background' || property === 'background-color') {
        value = value.replace(
          /#(?:ffffff|fff|f4f4f5|f4f2ed|fafafa|f8fafc|f5f5f5)\b/gi,
          '#1c1c1c',
        );
      } else if (property === 'color') {
        value = value
          .replace(/#18181b\b/gi, '#f5f5f5')
          .replace(/#111111\b/gi, '#f5f5f5')
          .replace(/#27272a\b/gi, '#eeeeee')
          .replace(/#3f3f46\b/gi, '#b0b0b0')
          .replace(/#52525b\b/gi, '#b0b0b0')
          .replace(/#71717a\b/gi, '#858585');
      } else if (property.startsWith('border') || property === 'outline') {
        value = value.replace(
          /#(?:e4e4e7|e7e3db|d4d4d8|d1d5db|e5e7eb)\b/gi,
          '#303030',
        );
      }

      return declaration.slice(0, separator + 1) + value;
    })
    .join(';');
}


function unwrapSingleRootDiv(fragment: string): string {
  const opening = /^<div\b[^>]*>/i.exec(fragment);
  if (!opening) return fragment;

  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = opening[0].length;
  let depth = 1;
  let match: RegExpExecArray | null;

  while ((match = tags.exec(fragment))) {
    if (/^<\/div/i.test(match[0])) depth -= 1;
    else if (!/\/\s*>$/.test(match[0])) depth += 1;

    if (depth === 0) {
      return fragment.slice(match.index + match[0].length).trim()
        ? fragment
        : fragment.slice(opening[0].length, match.index).trim();
    }
  }

  return fragment;
}

function extractEmailBody(html: string): string {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  const fragment = bodyMatch?.[1] ?? html;

  return unwrapSingleRootDiv(fragment.trim()
    
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, '')
    .replace(/<\/?html\b[^>]*>/gi, '')
    .replace(/<\/?body\b[^>]*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, '')
    // Constrain legacy fixed-width email tables to the shared mobile card.
    .replace(/\bwidth=(["'])(?:5[6-9]\d|[6-9]\d{2,})\1/gi, 'width="100%"')
    // A main element commonly represents the old email's outer card.
    // The shared shell now owns that card, so keep its content only.
    .replace(/<main\b[^>]*>/gi, '<div>')
    .replace(/<\/main\s*>/gi, '</div>')
    // Keep white CTA buttons intact while recolouring legacy light layouts.
    .replace(/<([a-z][a-z0-9:-]*)\b[^>]*>/gi, (tagMarkup, tagName: string) => {
      if (tagName.toLowerCase() === 'a') return tagMarkup;
      return tagMarkup.replace(
        /style=(["'])([\s\S]*?)\1/i,
        (_match: string, quote: string, style: string) =>
          'style=' + quote + normalizeInlineStyle(style) + quote,
      );
    })
    .trim());
}

/**
 * Adds the shared Silentra identity to every transactional and automated
 * email sent through Brevo. Individual email content and actions stay owned
 * by their respective templates.
 */
export function renderSilentraEmail(html: string): string {
  if (html.includes(EMAIL_SHELL_MARKER)) return html;

  const language = /<html\b[^>]*\blang=["']en(?:-|["'])/i.test(html)
    ? 'en'
    : 'pt-PT';
  const isEnglish = language === 'en';
  const content = extractEmailBody(html);

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>Silentra</title>
</head>
<body style="margin:0;padding:0;background-color:#0b0b0b;font-family:Arial,Helvetica,sans-serif;color:#f5f5f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0b0b0b;">
    <tr>
      <td align="center" style="padding:48px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" ${EMAIL_SHELL_MARKER} style="max-width:560px;background-color:#141414;border:1px solid #292929;border-radius:16px;overflow:hidden;">
          <tr>
            <td align="center" style="padding:36px 30px 28px;">
              <div style="font-size:23px;font-weight:800;letter-spacing:4px;color:#ffffff;">SILENTRA</div>
              <div style="margin-top:8px;font-size:10px;font-weight:600;letter-spacing:3px;color:#858585;text-transform:uppercase;">FOR BARBERS</div>
            </td>
          </tr>
          <tr><td style="padding:0 36px;"><div style="height:1px;background-color:#292929;"></div></td></tr>
          <tr>
            <td style="padding:34px 32px 38px;">
              ${content}
            </td>
          </tr>
          <tr><td style="padding:0 36px;"><div style="height:1px;background-color:#292929;"></div></td></tr>
          <tr>
            <td align="center" style="padding:28px 30px 32px;">
              <p style="margin:0 0 12px;font-size:12px;color:#777777;">${isEnglish ? 'Built to simplify. Designed to grow.' : 'Criado para simplificar. Pensado para crescer.'}</p>
              <p style="margin:0 0 15px;font-size:11px;color:#666666;">© ${new Date().getFullYear()} Silentra. ${isEnglish ? 'All rights reserved.' : 'Todos os direitos reservados.'}</p>
              <p style="margin:0;font-size:11px;color:#666666;">
                <a href="https://silentra.me" style="color:#aaaaaa;text-decoration:none;">silentra.me</a>
                &nbsp;·&nbsp;
                <a href="mailto:support@silentra.me" style="color:#aaaaaa;text-decoration:none;">${isEnglish ? 'Support' : 'Suporte'}</a>
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:24px 0 0;font-size:10px;line-height:1.7;color:#555555;text-align:center;">
          ${isEnglish ? 'This is an automated email from Silentra for Barbers. Please do not reply directly to this message.' : 'Este é um email automático da Silentra for Barbers. Por favor, não respondas diretamente a esta mensagem.'}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
