function isTagBoundary(character) {
  return (
    character === undefined ||
    character === '>' ||
    character === '/' ||
    character.trim() === ''
  );
}

function findTagStart(lowercaseHtml, prefix, fromIndex) {
  let index = lowercaseHtml.indexOf(prefix, fromIndex);
  while (index !== -1) {
    if (isTagBoundary(lowercaseHtml[index + prefix.length])) return index;
    index = lowercaseHtml.indexOf(prefix, index + prefix.length);
  }
  return -1;
}

function findTagEnd(html, startIndex) {
  let quote = null;
  for (let index = startIndex; index < html.length; index += 1) {
    const character = html[index];
    if (quote !== null) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (character === '>') return index;
  }
  return -1;
}

/** Removes complete raw-text script/style elements, including malformed whitespace closers. */
export function stripElementContent(html, tagName) {
  if (tagName !== 'script' && tagName !== 'style') {
    throw new TypeError('Only script and style elements can be removed.');
  }
  const lowercaseHtml = html.toLowerCase();
  const openingPrefix = '<' + tagName;
  const closingPrefix = '</' + tagName;
  let cursor = 0;
  let result = '';

  while (cursor < html.length) {
    const openingStart = findTagStart(lowercaseHtml, openingPrefix, cursor);
    if (openingStart === -1) return result + html.slice(cursor);
    const openingEnd = findTagEnd(html, openingStart);
    if (openingEnd === -1) return result + html.slice(cursor, openingStart);
    const closingStart = findTagStart(
      lowercaseHtml,
      closingPrefix,
      openingEnd + 1,
    );
    if (closingStart === -1) return result + html.slice(cursor, openingStart);
    const closingEnd = findTagEnd(html, closingStart);
    if (closingEnd === -1) return result + html.slice(cursor, openingStart);
    result += html.slice(cursor, openingStart);
    cursor = closingEnd + 1;
  }
  return result + html.slice(cursor);
}
