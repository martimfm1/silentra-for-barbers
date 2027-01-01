'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

type Preferences = {
  email: string;
  fullName: string;
  phone: string;
  birthDate: string;
  autoFillEnabled: boolean;
};

const EMPTY_PREFERENCES: Preferences = {
  email: '',
  fullName: '',
  phone: '',
  birthDate: '',
  autoFillEnabled: true,
};

export function CustomerBookingPreferences() {
  const [preferences, setPreferences] =
    useState<Preferences>(EMPTY_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/customer-portal/preferences', {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            data.error || 'Não foi possível carregar as preferências.',
          );
        return data as Partial<Preferences>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPreferences({
          email: data.email ?? '',
          fullName: data.fullName ?? '',
          phone: data.phone ?? '',
          birthDate: data.birthDate ?? '',
          autoFillEnabled: data.autoFillEnabled !== false,
        });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          toast.error(
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar as preferências.',
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      const response = await fetch('/api/customer-portal/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          fullName: preferences.fullName,
          phone: preferences.phone,
          birthDate: preferences.birthDate,
          autoFillEnabled: preferences.autoFillEnabled,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível guardar as preferências.',
        );
      setPreferences((current) => ({
        ...current,
        email: data.email ?? current.email,
        fullName: data.fullName ?? current.fullName,
        phone: data.phone ?? current.phone,
        birthDate: data.birthDate ?? '',
        autoFillEnabled: data.autoFillEnabled !== false,
      }));
      setSaved(true);
      toast.success('Dados para marcações guardados.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar as preferências.',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div
        className="flex min-h-24 items-center justify-center gap-2 text-base text-[var(--text-primary)]"
        role="status"
      >
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />A carregar
        os teus dados…
      </div>
    );
  }

  const inputClassName =
    'mt-2 min-h-14 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none transition focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)]';

  return (
    <div className="space-y-5">
      <p className="text-base leading-6 text-[var(--text-primary)]">
        Guarda os teus dados uma vez. Nas próximas marcações, o formulário pode
        ficar preenchido automaticamente.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block min-w-0 sm:col-span-2">
          <span className="text-base font-semibold text-[var(--text-primary)]">
            Nome completo
          </span>
          <input
            autoComplete="name"
            maxLength={80}
            value={preferences.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            placeholder="O teu nome"
            className={inputClassName}
          />
        </label>
        <label className="block min-w-0">
          <span className="text-base font-semibold text-[var(--text-primary)]">
            Telemóvel
          </span>
          <input
            autoComplete="tel"
            inputMode="tel"
            maxLength={30}
            value={preferences.phone}
            onChange={(event) => update('phone', event.target.value)}
            placeholder="+351 900 000 000"
            className={inputClassName}
          />
        </label>
        <label className="block min-w-0">
          <span className="text-base font-semibold text-[var(--text-primary)]">
            Data de nascimento
          </span>
          <input
            type="date"
            autoComplete="bday"
            value={preferences.birthDate}
            onChange={(event) => update('birthDate', event.target.value)}
            className={inputClassName}
          />
        </label>
      </div>

      <div className="silentra-panel">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={preferences.autoFillEnabled}
            onChange={(event) =>
              update('autoFillEnabled', event.target.checked)
            }
            className="mt-1 size-5 shrink-0 accent-[#36E6A0]"
          />
          <span>
            <span className="block text-base font-semibold text-[var(--text-primary)]">
              Preencher automaticamente nas marcações
            </span>
            <span className="mt-1 block text-sm leading-5 text-[var(--text-primary)]">
              Podes sempre alterar os dados antes de confirmar uma marcação.
            </span>
          </span>
        </label>
      </div>

      <div className="silentra-tile">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          Email da conta
        </p>
        <p className="mt-1 break-all text-base text-[var(--text-primary)]">
          {preferences.email || 'Não disponível'}
        </p>
        <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
          O email é confirmado através da tua sessão e não precisa de ser
          preenchido em cada reserva.
        </p>
      </div>

      <button
        type="button"
        onClick={() => void save()}
        disabled={saving}
        className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-5 text-base font-semibold text-[#101010] transition hover:bg-[#9AF2C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {saving ? (
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        ) : saved ? (
          <CheckCircle2 className="size-5" aria-hidden="true" />
        ) : (
          <Save className="size-5" aria-hidden="true" />
        )}
        {saving ? 'A guardar…' : saved ? 'Guardado' : 'Guardar dados'}
      </button>
      <p
        className="text-sm leading-5 text-[var(--text-secondary)]"
        role="status"
        aria-live="polite"
      >
        {saved
          ? 'As tuas preferências estão guardadas.'
          : 'Os teus dados só são usados para facilitar as tuas marcações.'}
      </p>
    </div>
  );
}
