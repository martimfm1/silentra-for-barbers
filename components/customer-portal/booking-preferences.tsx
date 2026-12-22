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
        className="flex min-h-24 items-center justify-center gap-2 text-base text-zinc-300"
        role="status"
      >
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />A carregar
        os teus dados…
      </div>
    );
  }

  const inputClassName =
    'mt-2 min-h-14 w-full rounded-xl border-2 border-white/15 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-500 outline-none transition focus:border-emerald-300 focus:ring-4 focus:ring-emerald-300/15';

  return (
    <div className="space-y-5">
      <p className="text-base leading-6 text-zinc-300">
        Guarda os teus dados uma vez. Nas próximas marcações, o formulário pode
        ficar preenchido automaticamente.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block min-w-0 sm:col-span-2">
          <span className="text-base font-semibold text-zinc-100">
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
          <span className="text-base font-semibold text-zinc-100">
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
          <span className="text-base font-semibold text-zinc-100">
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

      <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={preferences.autoFillEnabled}
            onChange={(event) =>
              update('autoFillEnabled', event.target.checked)
            }
            className="mt-1 size-5 shrink-0 accent-emerald-300"
          />
          <span>
            <span className="block text-base font-semibold text-zinc-100">
              Preencher automaticamente nas marcações
            </span>
            <span className="mt-1 block text-sm leading-5 text-zinc-300">
              Podes sempre alterar os dados antes de confirmar uma marcação.
            </span>
          </span>
        </label>
      </div>

      <div className="rounded-xl border border-white/10 bg-black/20 p-3">
        <p className="text-sm font-semibold text-zinc-300">Email da conta</p>
        <p className="mt-1 break-all text-base text-zinc-100">
          {preferences.email || 'Não disponível'}
        </p>
        <p className="mt-1 text-sm leading-5 text-zinc-400">
          O email é confirmado através da tua sessão e não precisa de ser
          preenchido em cada reserva.
        </p>
      </div>

      <button
        type="button"
        onClick={() => void save()}
        disabled={saving}
        className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-200 px-5 text-base font-bold text-zinc-950 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200/40 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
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
        className="text-sm leading-5 text-zinc-400"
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
