'use client';

import { usePathname, useRouter } from 'next/navigation';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  SupportedLocale,
  TranslationCatalog,
  TranslationTree,
} from '@/lib/locale-translations';

type Locale = SupportedLocale;

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, variables?: Record<string, unknown>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined,
);

function resolveTranslation(
  translations: TranslationTree,
  path: string,
): string | undefined {
  const value = path.split('.').reduce<unknown>((current, key) => {
    if (
      current &&
      typeof current === 'object' &&
      Object.prototype.hasOwnProperty.call(current, key)
    ) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, translations);

  return typeof value === 'string' ? value : undefined;
}

function interpolate(value: string, variables?: Record<string, unknown>) {
  if (!variables) return value;
  return Object.entries(variables).reduce(
    (result, [key, val]) => result.replaceAll(`{${key}}`, String(val)),
    value,
  );
}

export function LanguageProvider({
  children,
  initialLocale = 'pt',
  initialTranslations,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
  initialTranslations: TranslationCatalog;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [translations, setTranslations] =
    useState<TranslationCatalog>(initialTranslations);

  // The locale cookie and server-provided catalogue change together after a
  // router refresh, keeping client and server-rendered copy in sync.
  useEffect(() => {
    setLocaleState(initialLocale);
    setTranslations(initialTranslations);
  }, [initialLocale, initialTranslations]);

  useEffect(() => {
    let active = true;
    const saved = window.localStorage.getItem('locale');
    const hasSavedPreference = saved === 'pt' || saved === 'en';

    if (hasSavedPreference && saved !== initialLocale) {
      document.cookie = `locale=${saved}; Path=/; Max-Age=31536000; SameSite=Lax`;
      router.refresh();
    }

    const isBarbershopWorkspace =
      pathname === '/dashboard' ||
      pathname.startsWith('/dashboard/') ||
      pathname === '/onboarding' ||
      pathname.startsWith('/onboarding/') ||
      pathname === '/silentra-admin' ||
      pathname.startsWith('/silentra-admin/');

    const syncBarbershopLanguage = async () => {
      // A language selected and saved in this browser takes precedence over
      // the barbershop default. The shop language is only the initial default.
      if (hasSavedPreference) return;
      if (!isBarbershopWorkspace) return;

      try {
        // Supabase is loaded only inside authenticated workspaces. Public
        // marketing visitors do not need the database client for locale setup.
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || !active) return;

        const { data: profile } = await supabase
          .from('users')
          .select('barbershop_id,role')
          .eq('id', user.id)
          .maybeSingle();
        if (
          !profile?.barbershop_id ||
          ![
            'owner',
            'admin',
            'manager',
            'receptionist',
            'staff',
            'barber',
            'professional',
          ].includes(profile.role) ||
          !active
        ) {
          return;
        }

        const { data: shop } = await supabase
          .from('barbershops')
          .select('default_language')
          .eq('id', profile.barbershop_id)
          .maybeSingle();
        if (!active) return;

        const preferred =
          shop?.default_language === 'en'
            ? 'en'
            : shop?.default_language === 'pt'
              ? 'pt'
              : null;
        if (preferred) {
          window.localStorage.setItem('locale', preferred);
          document.cookie = `locale=${preferred}; Path=/; Max-Age=31536000; SameSite=Lax`;
          if (preferred !== initialLocale) router.refresh();
        }
      } catch {
        // Keep the saved browser preference if the profile cannot be loaded.
      }
    };

    void syncBarbershopLanguage();
    return () => {
      active = false;
    };
  }, [initialLocale, pathname, router]);

  useEffect(() => {
    document.documentElement.lang = locale === 'pt' ? 'pt-PT' : 'en';
    document.documentElement.dir = 'ltr';
  }, [locale]);

  const setLocale = (newLocale: Locale) => {
    window.localStorage.setItem('locale', newLocale);
    document.cookie = `locale=${newLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;
    router.refresh();
  };

  const t = useMemo(
    () => (path: string, variables?: Record<string, unknown>) => {
      const fallbackLocale = locale === 'pt' ? 'en' : 'pt';
      const translated =
        resolveTranslation(translations[locale], path) ??
        resolveTranslation(translations[fallbackLocale], path);
      // Never expose internal translation keys to customers. If neither
      // locale contains a key, render nothing until the copy is supplied.
      if (translated === undefined) return '';
      return interpolate(translated, variables);
    },
    [locale, translations],
  );

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context)
    throw new Error('useLanguage deve ser usado dentro de um LanguageProvider');
  return context;
}
