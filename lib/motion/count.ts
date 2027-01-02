/**
 * Splits a figure that is already formatted for people ("1 240,50 €", "45%",
 * "€9.90", "3 / 5") so it can be counted up without losing its format. Returns null for
 * anything that is not a single figure: dates, times, ranges, names.
 */

const UNITS = new Set([
  'min',
  'h',
  'km',
  'pt',
  'pts',
  'pontos',
  'points',
  'eur',
  'dias',
  'days',
]);

const FIGURE = /^([^\d]*?)([-−]?)(\d(?:[\d.,\s'’]*\d)?)([^\d]*|\s+\/\s+\d+)$/;

export type CountableFigure = {
  value: number;
  format: (value: number) => string;
};

export function parseFigure(text: string): CountableFigure | null {
  const match = FIGURE.exec(text);
  if (!match) return null;

  const [, prefix, sign, digits, suffix] = match;
  if (/\p{L}/u.test(prefix)) return null;
  const unit = suffix.trim().toLowerCase();
  if (/\p{L}/u.test(unit) && !UNITS.has(unit)) return null;

  const decimal = /^(.*\d)([.,])(\d{1,2})$/.exec(digits);
  const whole = decimal ? decimal[1] : digits;
  const separator = decimal ? decimal[2] : '';
  const places = decimal ? decimal[3].length : 0;

  const groups = whole.split(/[^\d]/);
  if (groups.length > 1 && groups.slice(1).some((group) => group.length !== 3))
    return null;
  const groupMark = groups.length > 1 ? whole.charAt(groups[0].length) : '';
  const value = Number(`${groups.join('')}${decimal ? `.${decimal[3]}` : ''}`);
  if (!Number.isFinite(value)) return null;

  return {
    value: sign ? -value : value,
    format: (next) => {
      const [integer, fraction] = Math.abs(next).toFixed(places).split('.');
      const grouped = groupMark
        ? integer.replace(/\B(?=(\d{3})+$)/g, groupMark)
        : integer;
      const minus = next < 0 ? sign || '-' : '';
      return `${prefix}${minus}${grouped}${fraction ? `${separator}${fraction}` : ''}${suffix}`;
    },
  };
}
