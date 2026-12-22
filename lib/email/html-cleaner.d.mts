export type RemovableEmailElement = 'script' | 'style';
export function stripElementContent(
  html: string,
  tagName: RemovableEmailElement,
): string;
