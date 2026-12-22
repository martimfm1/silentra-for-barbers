'use client';

import { useEffect, useState } from 'react';
import { Check, Crown } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import {
  SettingsPageHeader,
  SettingsSection,
} from '@/app/dashboard/settings/_components/settings-primitives';

type Preference = {
  brand: 'barbers' | 'silentra';
  plan: 'free' | 'pro' | 'enterprise';
  canChoose: boolean;
};

export function AppIconSettings() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [preference, setPreference] = useState<Preference | null>(null);
  const [selected, setSelected] = useState<'barbers' | 'silentra'>('barbers');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/pwa/icon-preference', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Não foi possível carregar a preferência.');
        return (await response.json()) as Preference;
      })
      .then((data) => {
        if (!active) return;
        setPreference(data);
        setSelected(data.brand);
      })
      .catch(() => {
        if (active)
          toast.error(
            isEnglish
              ? 'Could not load app icon settings.'
              : 'Não foi possível carregar as definições do ícone.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEnglish]);

  async function save(brand: 'barbers' | 'silentra') {
    setSaving(true);
    try {
      const response = await fetch('/api/pwa/icon-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ brand }),
      });
      const result = (await response.json()) as {
        error?: string;
        brand?: 'barbers' | 'silentra';
      };
      if (!response.ok || !result.brand)
        throw new Error(result.error || 'Não foi possível guardar.');
      setSelected(result.brand);
      setPreference((current) =>
        current ? { ...current, brand: result.brand! } : current,
      );
      // The dynamic manifest reads the HttpOnly preference cookie on the next request.
      const manifestLink = document.querySelector<HTMLLinkElement>(
        'link[rel="manifest"]',
      );
      if (manifestLink) {
        const current = new URL(manifestLink.href);
        current.searchParams.set('v', String(Date.now()));
        manifestLink.href = current.toString();
      }
      const appleLink = document.querySelector<HTMLLinkElement>(
        'link[rel="apple-touch-icon"]',
      );
      if (appleLink)
        appleLink.href =
          brand === 'silentra'
            ? '/icons/silentra-180.webp'
            : '/apple-touch-icon.png';
      toast.success(
        isEnglish ? 'App identity saved.' : 'Identidade da aplicação guardada.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível guardar.',
      );
    } finally {
      setSaving(false);
    }
  }

  const currentPlan = preference?.plan ?? 'free';

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 space-y-6 px-4 py-6 sm:px-6">
      <SettingsPageHeader
        title={isEnglish ? 'App icon' : 'Ícone da aplicação'}
        description={
          isEnglish
            ? 'Choose the identity shown when the PWA is installed.'
            : 'Escolhe a identidade apresentada quando instalas a PWA.'
        }
        backLabel={isEnglish ? 'Back to settings' : 'Voltar às definições'}
      />
      <SettingsSection
        title={
          isEnglish ? 'Home screen identity' : 'Identidade no ecrã inicial'
        }
        description={
          isEnglish
            ? 'This preference is saved in this browser and applies to the next installation.'
            : 'Esta preferência fica guardada neste browser e aplica-se à próxima instalação.'
        }
        contentClassName="space-y-4"
      >
        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-white/5 motion-reduce:animate-none" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save('barbers')}
              aria-pressed={selected === 'barbers'}
              className={`flex min-h-24 min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${selected === 'barbers' ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-white/[.02] hover:bg-white/[.05]'}`}
            >
              <img
                src="/icon-192.png"
                alt=""
                className="size-16 rounded-2xl object-cover"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Silentra for Barbers</span>
                <span className="block text-xs text-zinc-400">
                  {isEnglish
                    ? 'Barbershop platform'
                    : 'Plataforma para barbearias'}
                </span>
              </span>
              {selected === 'barbers' ? (
                <Check className="size-5 text-emerald-300" />
              ) : null}
            </button>
            <button
              type="button"
              disabled={saving || !preference?.canChoose}
              onClick={() => void save('silentra')}
              aria-pressed={selected === 'silentra'}
              className={`flex min-h-24 min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${selected === 'silentra' ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-white/[.02] hover:bg-white/[.05]'} ${!preference?.canChoose ? 'cursor-not-allowed opacity-55' : ''}`}
            >
              <img
                src="/icons/silentra-192.webp"
                alt=""
                className="size-16 rounded-2xl object-cover"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden';
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Silentra</span>
                <span className="block text-xs text-zinc-400">
                  {isEnglish
                    ? 'Main Silentra identity'
                    : 'Identidade principal da Silentra'}
                </span>
                {!preference?.canChoose ? (
                  <span className="mt-1 flex items-center gap-1 text-xs text-amber-300">
                    <Crown className="size-3" />
                    {isEnglish
                      ? 'Available from Pro'
                      : 'Disponível a partir do Pro'}
                  </span>
                ) : null}
              </span>
              {selected === 'silentra' && preference?.canChoose ? (
                <Check className="size-5 text-emerald-300" />
              ) : null}
            </button>
          </div>
        )}
        <div className="rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-zinc-400">
          {isEnglish
            ? 'After changing the icon, remove the old home-screen shortcut and install the PWA again. iPhone/iPad: Safari → Share → Add to Home Screen. Android: browser menu → Install app.'
            : 'Depois de alterar o ícone, remove o atalho antigo do ecrã inicial e instala novamente a PWA. iPhone/iPad: Safari → Partilhar → Adicionar ao ecrã principal. Android: menu do browser → Instalar aplicação.'}
        </div>
        <p className="text-xs text-zinc-400">
          {isEnglish ? 'Current plan:' : 'Plano atual:'}{' '}
          <span className="font-medium capitalize text-zinc-300">
            {currentPlan}
          </span>
        </p>
      </SettingsSection>
    </div>
  );
}
