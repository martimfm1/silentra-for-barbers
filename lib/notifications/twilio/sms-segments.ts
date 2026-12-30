const GSM_7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_7_EXTENSION = new Set(['^', '{', '}', '\\', '[', ']', '~', '|', '€', '\f']);

function gsmSeptetLength(value: string): number | null {
  let total = 0;
  for (const character of value) {
    if (GSM_7_BASIC.includes(character)) {
      total += 1;
    } else if (GSM_7_EXTENSION.has(character)) {
      total += 2;
    } else {
      return null;
    }
  }
  return total;
}

export function countSmsSegments(value: string): number {
  const content = value.trim();
  if (!content) return 0;

  const septets = gsmSeptetLength(content);
  if (septets !== null) {
    return septets <= 160 ? 1 : Math.ceil(septets / 153);
  }

  const units = [...content].reduce(
    (total, character) => total + (character.codePointAt(0)! > 0xffff ? 2 : 1),
    0,
  );
  return units <= 70 ? 1 : Math.ceil(units / 67);
}
