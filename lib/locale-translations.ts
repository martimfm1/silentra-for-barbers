import { pt } from '@/app/locales/pt';
import { en } from '@/app/locales/en';
import { ptCopy } from '@/app/locales/pt-copy';
import { enCopy } from '@/app/locales/en-copy';

export type SupportedLocale = 'pt' | 'en';
export type TranslationTree = Record<string, unknown>;

function mergeTranslations(
  base: TranslationTree,
  overrides: TranslationTree,
): TranslationTree {
  const result: TranslationTree = { ...base };

  for (const [key, value] of Object.entries(overrides)) {
    const current = result[key];
    if (
      current &&
      typeof current === 'object' &&
      !Array.isArray(current) &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      result[key] = mergeTranslations(
        current as TranslationTree,
        value as TranslationTree,
      );
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Resolve the active locale on the server and merge missing entries from the
 * other locale as a fallback. Only one complete dictionary is serialized to
 * the browser, reducing the initial RSC payload.
 */
export function getTranslationsForLocale(
  locale: SupportedLocale,
): TranslationTree {
  const primary =
    locale === 'pt'
      ? mergeTranslations(pt as TranslationTree, ptCopy as TranslationTree)
      : mergeTranslations(en as TranslationTree, enCopy as TranslationTree);
  const fallback =
    locale === 'pt'
      ? mergeTranslations(en as TranslationTree, enCopy as TranslationTree)
      : mergeTranslations(pt as TranslationTree, ptCopy as TranslationTree);

  return mergeTranslations(fallback, primary);
}
