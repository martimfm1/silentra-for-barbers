import { pt } from '@/app/locales/pt';
import { en } from '@/app/locales/en';
import { ptCopy } from '@/app/locales/pt-copy';
import { enCopy } from '@/app/locales/en-copy';

export type SupportedLocale = 'pt' | 'en';
export type TranslationTree = Record<string, unknown>;
export type TranslationCatalog = Record<SupportedLocale, TranslationTree>;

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
 * Keep the full translation catalogue on the server and pass it to the
 * LanguageProvider as serialized data, rather than bundling locale modules
 * into every visitor's initial JavaScript.
 */
export function getTranslationCatalog(): TranslationCatalog {
  return {
    pt: mergeTranslations(pt as TranslationTree, ptCopy as TranslationTree),
    en: mergeTranslations(en as TranslationTree, enCopy as TranslationTree),
  };
}
