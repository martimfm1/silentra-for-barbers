/** Fixed decimals with the separator of the interface language (4,5 in PT, 4.5 in EN). */
export function formatDecimal(
  value: number,
  locale: string | undefined,
  digits: number,
) {
  const fixed = value.toFixed(digits);
  return locale?.startsWith('en') ? fixed : fixed.replace('.', ',');
}
