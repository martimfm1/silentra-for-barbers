import { EMAIL_SHELL_MARKER, renderEmailFragment, renderEmailTitle } from './design';
import { stripElementContent } from './html-cleaner.mjs';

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

function unwrapRootDivs(fragment: string): string {
  let content = fragment.trim();
  for (let depth = 0; depth < 4; depth += 1) {
    const unwrapped = unwrapSingleRootDiv(content);
    if (unwrapped === content) break;
    content = unwrapped.trim();
  }
  return content;
}

function extractHeadStyles(html: string): string {
  return [...html.matchAll(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi)]
    .map((match) => match[0])
    .join('\n');
}

function normalizeEmailMarkup(fragment: string): string {
  return fragment
    .replace(/\bwidth=(["'])(?:5[6-9]\d|[6-9]\d{2,})\1/gi, 'width="100%"')
    .replace(/<main\b[^>]*>/gi, '<div>')
    .replace(/<\/main\s*>/gi, '</div>')
    .replace(
      /<([a-z][a-z0-9:-]*)\b[^>]*>/gi,
      (tagMarkup, tagName: string, offset: number, source: string) => {
        const normalizedTag = tagName.toLowerCase();
        const closingTag = '</' + normalizedTag + '>';
        const closingIndex = ['td', 'div'].includes(normalizedTag)
          ? source.toLowerCase().indexOf(closingTag, offset + tagMarkup.length)
          : -1;
        const innerContent =
          closingIndex >= 0
            ? source.slice(offset + tagMarkup.length, closingIndex)
            : '';
        const isStandaloneActionCell =
          normalizedTag === 'td' &&
          /^\s*<a\b[\s\S]*?<\/a>\s*$/i.test(innerContent);

        let normalizedMarkup = tagMarkup.replace(
          /\b(bgcolor|background)=(["'])(#[0-9a-f]{3,8}|white)\2/gi,
          (match: string, attribute: string, quote: string, value: string) => {
            const isLight =
              /^(?:white|#fff|#ffffff|#f4f4f5|#f4f2ed|#fafafa|#f8fafc|#f5f5f5)$/i.test(
                value,
              );
            return isLight && !isStandaloneActionCell
              ? attribute + '=' + quote + '#1c1c1c' + quote
              : match;
          },
        );

        normalizedMarkup = normalizedMarkup.replace(
          /style=(["'])([\s\S]*?)\1/i,
          (_match: string, quote: string, style: string) => {
            let normalizedStyle = normalizeInlineStyle(style);
            const isButtonLink =
              normalizedTag === 'a' &&
              /padding\s*:/i.test(style) &&
              /text-decoration\s*:\s*none/i.test(style) &&
              /font-weight\s*:/i.test(style);
            if (isButtonLink) {
              normalizedStyle +=
                ';background-color:#ffffff;color:#111111;border-radius:8px';
            }
            return 'style=' + quote + normalizedStyle + quote;
          },
        );

        return normalizedMarkup;
      },
    );
}

function extractEmailBody(html: string): {
  content: string;
  styles: string;
  preheader: string;
} {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  const fragment = bodyMatch?.[1] ?? html;
  const styles = extractHeadStyles(html);
  const cleanedFragment = fragment
    .trim()
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, '')
    .replace(/<\/?html\b[^>]*>/gi, '')
    .replace(/<\/?body\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, '');
  const preheaderMatch = cleanedFragment.match(
    /<(div|span)\b[^>]*(?:display\s*:\s*none|mso-hide\s*:\s*all)[^>]*>[\s\S]*?<\/\1\s*>/i,
  );
  const preheader = preheaderMatch ? preheaderMatch[0] : '';
  const contentFragment = preheaderMatch
    ? cleanedFragment.replace(preheaderMatch[0], '')
    : cleanedFragment;

  const withoutActiveContent = stripElementContent(
    stripElementContent(contentFragment, 'script'),
    'style',
  );

  return {
    content: unwrapRootDivs(normalizeEmailMarkup(withoutActiveContent).trim()),
    styles,
    preheader,
  };
}

/**
 * Adds the shared Silentra identity to emails that do not use one of the
 * templates in lib/email/templates. Finished emails pass through untouched.
 */
export function renderSilentraEmail(html: string, subject: string): string {
  if (html.includes(EMAIL_SHELL_MARKER)) return html;

  const extracted = extractEmailBody(html);
  const title = subject.trim() || 'Silentra for Barbers';
  const preheader = extracted.preheader.replace(/<[^>]*>/g, '').trim();
  return renderEmailFragment({
    language: /<html\b[^>]*\blang=["']en(?:-|["'])/i.test(html) ? 'en' : 'pt',
    title,
    preheader: preheader || title,
    content: /<h[1-6]\b/i.test(extracted.content)
      ? extracted.content
      : `${renderEmailTitle(title)}${extracted.content}`,
    headExtra: extracted.styles,
  });
}
