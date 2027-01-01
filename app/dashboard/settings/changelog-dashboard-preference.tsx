'use client';

import { useEffect, useState } from 'react';

import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Switch } from '@/components/ui/switch';

export function ChangelogDashboardPreference() {
  const { locale } = useLanguage();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const isEnglish = locale === 'en';

  useEffect(() => {
    let active = true;
    fetch('/api/dashboard/changelog-preferences', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('PREFERENCES_LOAD_FAILED');
        return response.json() as Promise<{ dashboardEnabled?: boolean }>;
      })
      .then((preferences) => {
        if (active) setEnabled(preferences.dashboardEnabled === true);
      })
      .catch(() => {
        if (active)
          toast.error(
            isEnglish
              ? 'Could not load update preferences.'
              : 'Não foi possível carregar as preferências de novidades.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEnglish]);

  async function changeEnabled(next: boolean) {
    if (saving) return;
    const previous = enabled;
    setEnabled(next);
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/changelog-preferences', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dashboardEnabled: next }),
      });
      if (!response.ok) throw new Error('PREFERENCES_SAVE_FAILED');
      toast.success(
        isEnglish
          ? 'Dashboard preference saved.'
          : 'Preferência da dashboard guardada.',
      );
    } catch {
      setEnabled(previous);
      toast.error(
        isEnglish
          ? 'Could not save this preference.'
          : 'Não foi possível guardar esta preferência.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="silentra-panel"
      aria-labelledby="changelog-dashboard-preference-title"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3
            id="changelog-dashboard-preference-title"
            className="text-sm font-semibold text-zinc-100"
          >
            {isEnglish
              ? 'Product updates on dashboard'
              : 'Novidades na dashboard'}
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-400">
            {isEnglish
              ? 'Optionally show the changelog banner and latest updates on your dashboard. Disabled by default.'
              : 'Se quiseres, mostra o banner e as últimas atualizações do Changelog na tua dashboard. Desativado por defeito.'}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(value) => void changeEnabled(value)}
          disabled={loading || saving}
          aria-label={
            isEnglish
              ? 'Show product updates on dashboard'
              : 'Mostrar novidades na dashboard'
          }
        />
      </div>
      <p
        className="mt-3 text-xs text-zinc-400"
        role="status"
        aria-live="polite"
      >
        {loading
          ? isEnglish
            ? 'Loading preference…'
            : 'A carregar preferência…'
          : enabled
            ? isEnglish
              ? 'Enabled for your account.'
              : 'Ativado apenas para a tua conta.'
            : isEnglish
              ? 'Hidden from your dashboard.'
              : 'Oculto na tua dashboard.'}
      </p>
    </section>
  );
}
