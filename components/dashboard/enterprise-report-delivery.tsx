'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Loader2, Mail, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/LanguageContext';

type Frequency = 'daily' | 'weekly' | 'monthly';
type LocationOption = { id: string; name: string; timezone?: string };
type Settings = {
  enabled: boolean;
  frequency: Frequency;
  recipients: string[];
  locationIds: string[];
  timezone: string;
  updatedAt: string | null;
};

const SURFACE =
  'border-white/[0.08] bg-zinc-950/55 shadow-[0_12px_40px_rgba(0,0,0,0.12)]';

export function EnterpriseReportDelivery() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const text = useCallback(
    (pt: string, en: string) => (isEnglish ? en : pt),
    [isEnglish],
  );
  const [settings, setSettings] = useState<Settings>({
    enabled: false,
    frequency: 'weekly',
    recipients: [],
    locationIds: [],
    timezone: 'Europe/Lisbon',
    updatedAt: null,
  });
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [recipientText, setRecipientText] = useState('');
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/enterprise/report-delivery', {
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ??
            text(
              'Não foi possível carregar as definições.',
              'Could not load delivery settings.',
            ),
        );
      setCanManage(result.canManage === true);
      if (result.canManage === true && result.settings) {
        setSettings(result.settings as Settings);
        setRecipientText((result.settings.recipients ?? []).join(', '));
        setLocations(result.locations ?? []);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text('Erro inesperado.', 'Unexpected error.'),
      );
    } finally {
      setLoading(false);
    }
  }, [text]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleLocation = (id: string, checked: boolean) => {
    setSettings((current) => ({
      ...current,
      locationIds: checked
        ? [...new Set([...current.locationIds, id])]
        : current.locationIds.filter((value) => value !== id),
    }));
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    const recipients = recipientText
      .split(/[;,\n]/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    try {
      const response = await fetch('/api/enterprise/report-delivery', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          enabled: settings.enabled,
          frequency: settings.frequency,
          recipients,
          locationIds: settings.locationIds,
          timezone: settings.timezone.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error ??
            text(
              'Não foi possível guardar as definições.',
              'Could not save delivery settings.',
            ),
        );
      setSettings(result.settings as Settings);
      setRecipientText((result.settings.recipients ?? []).join(', '));
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text('Erro inesperado.', 'Unexpected error.'),
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading || !canManage) return null;

  return (
    <Card className={SURFACE + ' rounded-2xl'}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-white">
          <Mail className="size-4 text-emerald-300" />
          {text('Relatórios periódicos por email', 'Scheduled email reports')}
        </CardTitle>
        <p className="text-xs leading-5 text-zinc-500">
          {text(
            'Recebe um resumo operacional da organização, limitado às localizações selecionadas. Os emails não incluem dados pessoais nem previsões.',
            'Receive an operational summary for the organisation, limited to selected locations. Emails contain no personal data or forecasts.',
          )}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px]">
          <label className="space-y-1.5 text-xs text-zinc-400">
            {text('Destinatários', 'Recipients')}
            <textarea
              value={recipientText}
              onChange={(event) => {
                setRecipientText(event.target.value);
                setSaved(false);
              }}
              rows={2}
              placeholder="direcao@empresa.pt, financeiro@empresa.pt"
              className="w-full resize-y rounded-xl border border-white/10 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none ring-emerald-300/30 placeholder:text-zinc-600 focus:ring-2"
            />
            <span className="block text-[10px] text-zinc-600">
              {text(
                'Até 10 endereços, separados por vírgula ou ponto e vírgula.',
                'Up to 10 addresses, separated by commas or semicolons.',
              )}
            </span>
          </label>
          <div className="space-y-3">
            <label className="block space-y-1.5 text-xs text-zinc-400">
              {text('Frequência', 'Frequency')}
              <select
                value={settings.frequency}
                onChange={(event) => {
                  setSettings((current) => ({
                    ...current,
                    frequency: event.target.value as Frequency,
                  }));
                  setSaved(false);
                }}
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              >
                <option value="daily">{text('Diário', 'Daily')}</option>
                <option value="weekly">{text('Semanal', 'Weekly')}</option>
                <option value="monthly">{text('Mensal', 'Monthly')}</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs text-zinc-400">
              {text('Fuso horário (IANA)', 'Timezone (IANA)')}
              <input
                value={settings.timezone}
                onChange={(event) => {
                  setSettings((current) => ({
                    ...current,
                    timezone: event.target.value,
                  }));
                  setSaved(false);
                }}
                placeholder="Europe/Lisbon"
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none ring-emerald-300/30 focus:ring-2"
              />
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-zinc-300">
              {text('Localizações incluídas', 'Included locations')}
            </p>
            <span className="text-[10px] text-zinc-600">
              {settings.locationIds.length} / {locations.length}
            </span>
          </div>
          {locations.length ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {locations.map((location) => (
                <label
                  key={location.id}
                  className="flex min-w-0 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-xs text-zinc-300"
                >
                  <input
                    type="checkbox"
                    checked={settings.locationIds.includes(location.id)}
                    onChange={(event) =>
                      toggleLocation(location.id, event.target.checked)
                    }
                    className="size-4 accent-emerald-400"
                  />
                  <span className="truncate">{location.name}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-3 text-xs text-zinc-500">
              {text(
                'A organização ainda utiliza a localização principal sem divisões adicionais.',
                'The organisation currently uses its primary location without additional branches.',
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(event) => {
                setSettings((current) => ({
                  ...current,
                  enabled: event.target.checked,
                }));
                setSaved(false);
              }}
              className="size-4 accent-emerald-400"
            />
            {text('Ativar envio automático', 'Enable automatic delivery')}
          </label>
          <Button
            type="button"
            onClick={() => void save()}
            disabled={saving || (!recipientText.trim() && settings.enabled)}
            className="h-9 bg-emerald-300 text-xs font-semibold text-zinc-950 hover:bg-emerald-200"
          >
            {saving ? (
              <Loader2 className="mr-2 size-3.5 animate-spin" />
            ) : (
              <Save className="mr-2 size-3.5" />
            )}
            {text('Guardar definições', 'Save settings')}
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-xs text-emerald-300">
            {text('Definições guardadas.', 'Settings saved.')}
          </p>
        ) : null}
        <p className="flex items-start gap-2 text-[10px] leading-5 text-zinc-600">
          <CalendarClock className="mt-0.5 size-3.5 shrink-0" />
          {text(
            'Os envios são processados diariamente de manhã. Os relatórios semanais são enviados à segunda-feira e os mensais no primeiro dia do mês.',
            'Deliveries are processed each morning. Weekly reports are sent on Monday and monthly reports on the first day of the month.',
          )}
        </p>
      </CardContent>
    </Card>
  );
}
