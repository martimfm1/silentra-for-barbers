'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Globe2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import {
  SettingsEmptyState,
  SettingsPageHeader,
  SettingsSection,
} from '@/app/dashboard/settings/_components/settings-primitives';

type Location = { id: string; name: string; active: boolean };
type IntegrationEvent = {
  id: string;
  event_type: string;
  outcome: 'success' | 'warning' | 'error';
  error_code: string | null;
  location_id: string | null;
  appointment_id: string | null;
  created_at: string;
};
type Integration = {
  id: string;
  public_key: string;
  name: string;
  allowed_origins: string[];
  location_ids: string[];
  appearance: {
    mode?: 'auto' | 'light' | 'dark';
    accentColor?: string;
    borderRadius?: string;
  };
  active: boolean;
};

export default function BookingIntegrationsPage() {
  const { barbershopId } = useBarbershop();
  const { locale } = useLanguage();
  const { plan, loading: planLoading } = useFeatureAccess();
  const isEnglish = locale === 'en';
  const [locations, setLocations] = useState<Location[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [name, setName] = useState('');
  const [originsText, setOriginsText] = useState('');
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [appearanceMode, setAppearanceMode] = useState<
    'auto' | 'light' | 'dark'
  >('auto');
  const [accentColor, setAccentColor] = useState('#36E6A0');
  const [borderRadius, setBorderRadius] = useState('16px');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [eventsFor, setEventsFor] = useState<string | null>(null);
  const [events, setEvents] = useState<IntegrationEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [editingIntegrationId, setEditingIntegrationId] = useState<
    string | null
  >(null);
  const [draftOrigins, setDraftOrigins] = useState('');
  const [draftLocationIds, setDraftLocationIds] = useState<string[]>([]);
  const [savingConfiguration, setSavingConfiguration] = useState(false);
  const autosaveAttemptRef = useRef<string | null>(null);
  const saveConfigurationRef = useRef<
    (integration: Integration) => Promise<void>
  >(async () => {});
  const [testingIntegrationId, setTestingIntegrationId] = useState<
    string | null
  >(null);
  const [testResults, setTestResults] = useState<
    Record<
      string,
      {
        ready: boolean;
        checks: Array<{ id: string; ok: boolean; message: string }>;
      }
    >
  >({});

  const authHeaders = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token)
      throw new Error(
        isEnglish
          ? 'Session expired. Sign in again.'
          : 'A sessão expirou. Inicia sessão novamente.',
      );
    return { Authorization: `Bearer ${session.access_token}` };
  }, [isEnglish]);

  const load = useCallback(async () => {
    if (!barbershopId) return;
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [integrationsResponse, locationsResponse] = await Promise.all([
        fetch('/api/enterprise/booking-integrations', {
          headers,
          cache: 'no-store',
        }),
        fetch('/api/enterprise/locations', { headers, cache: 'no-store' }),
      ]);
      const [integrationsJson, locationsJson] = await Promise.all([
        integrationsResponse.json(),
        locationsResponse.json(),
      ]);
      if (!integrationsResponse.ok)
        throw new Error(
          integrationsJson.error ?? 'Unable to load integrations',
        );
      if (!locationsResponse.ok)
        throw new Error(locationsJson.error ?? 'Unable to load locations');
      setIntegrations((integrationsJson.integrations ?? []) as Integration[]);
      setLocations(
        ((locationsJson.locations ?? []) as Location[]).filter(
          (item) => item.active,
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not load integrations.'
            : 'Não foi possível carregar as integrações.',
      );
    } finally {
      setLoading(false);
    }
  }, [authHeaders, barbershopId, isEnglish]);

  useEffect(() => {
    if (!planLoading && plan === 'enterprise' && barbershopId) void load();
    else if (!planLoading && plan !== 'enterprise') setLoading(false);
  }, [barbershopId, load, plan, planLoading]);

  function toggleLocation(id: string) {
    setLocationIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  async function createIntegration() {
    if (saving) return;
    const origins = originsText
      .split(/[\n,]/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!name.trim() || origins.length === 0) {
      toast.error(
        isEnglish
          ? 'Add a name and at least one website origin.'
          : 'Indica um nome e pelo menos um domínio.',
      );
      return;
    }
    setSaving(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/booking-integrations', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          origins,
          locationIds,
          appearance: { mode: appearanceMode, accentColor, borderRadius },
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to create integration');
      setName('');
      setOriginsText('');
      setLocationIds([]);
      setAppearanceMode('auto');
      setAccentColor('#36E6A0');
      setBorderRadius('16px');
      toast.success(
        isEnglish ? 'Website integration created.' : 'Integração criada.',
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not create integration.'
            : 'Não foi possível criar a integração.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveAppearance(
    integration: Integration,
    appearance: Integration['appearance'],
  ) {
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/booking-integrations', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ integrationId: integration.id, appearance }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to update appearance');
      setIntegrations((current) =>
        current.map((item) =>
          item.id === integration.id ? json.integration : item,
        ),
      );
      toast.success(isEnglish ? 'Appearance saved.' : 'Aspeto guardado.');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save appearance.'
            : 'Não foi possível guardar o aspeto.',
      );
    }
  }

  function startEditing(integration: Integration) {
    setEditingIntegrationId(integration.id);
    setDraftOrigins(integration.allowed_origins.join('\n'));
    setDraftLocationIds(integration.location_ids);
  }

  async function saveConfiguration(integration: Integration) {
    if (savingConfiguration) return;
    const origins = draftOrigins
      .split(/[\n,]/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!origins.length) {
      toast.error(
        isEnglish
          ? 'Add at least one HTTPS origin.'
          : 'Adiciona pelo menos uma origem HTTPS.',
      );
      return;
    }
    setSavingConfiguration(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/booking-integrations', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          integrationId: integration.id,
          origins,
          locationIds: draftLocationIds,
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to save integration settings');
      setIntegrations((current) =>
        current.map((item) =>
          item.id === integration.id ? json.integration : item,
        ),
      );
      setDraftOrigins((current) =>
        current === draftOrigins ? origins.join('\n') : current,
      );
      setDraftLocationIds((current) =>
        JSON.stringify([...current].sort()) ===
        JSON.stringify([...draftLocationIds].sort())
          ? draftLocationIds
          : current,
      );
      autosaveAttemptRef.current = null;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save settings.'
            : 'Não foi possível guardar a configuração.',
      );
    } finally {
      setSavingConfiguration(false);
    }
  }

  useEffect(() => {
    saveConfigurationRef.current = saveConfiguration;
  }, [saveConfiguration]);
  const editingIntegration =
    integrations.find((item) => item.id === editingIntegrationId) ?? null;
  const normalizedDraftOrigins = draftOrigins
    .split(/[\n,]/)
    .map((value) => value.trim())
    .filter(Boolean);
  const configurationSnapshot = JSON.stringify({
    integrationId: editingIntegrationId,
    origins: normalizedDraftOrigins,
    locationIds: [...draftLocationIds].sort(),
  });
  const configurationDirty = Boolean(
    editingIntegration &&
    (JSON.stringify(normalizedDraftOrigins) !==
      JSON.stringify(editingIntegration.allowed_origins) ||
      JSON.stringify([...draftLocationIds].sort()) !==
        JSON.stringify([...editingIntegration.location_ids].sort())),
  );

  useEffect(() => {
    if (
      !editingIntegration ||
      loading ||
      savingConfiguration ||
      !configurationDirty ||
      !normalizedDraftOrigins.length
    )
      return;
    if (autosaveAttemptRef.current === configurationSnapshot) return;
    const timeout = window.setTimeout(() => {
      autosaveAttemptRef.current = configurationSnapshot;
      void saveConfigurationRef.current(editingIntegration);
    }, 1800);
    return () => window.clearTimeout(timeout);
  }, [
    configurationDirty,
    configurationSnapshot,
    editingIntegration,
    loading,
    normalizedDraftOrigins.length,
    savingConfiguration,
  ]);

  async function toggleActive(integration: Integration) {
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/booking-integrations', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          integrationId: integration.id,
          active: !integration.active,
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to update integration');
      setIntegrations((current) =>
        current.map((item) =>
          item.id === integration.id ? json.integration : item,
        ),
      );
      toast.success(
        isEnglish ? 'Integration updated.' : 'Integração atualizada.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not update integration.'
            : 'Não foi possível atualizar a integração.',
      );
    }
  }

  async function testIntegration(integration: Integration) {
    if (testingIntegrationId) return;
    setTestingIntegrationId(integration.id);
    try {
      const headers = await authHeaders();
      const response = await fetch(
        '/api/enterprise/booking-integrations/test',
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ integrationId: integration.id }),
        },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to test integration');
      setTestResults((current) => ({
        ...current,
        [integration.id]: {
          ready: json.ready === true,
          checks: json.checks ?? [],
        },
      }));
      if (json.ready)
        toast.success(
          isEnglish
            ? 'Integration configuration is ready.'
            : 'Configuração da integração válida.',
        );
      else
        toast.error(
          isEnglish
            ? 'Some integration checks need attention.'
            : 'A configuração precisa de atenção.',
        );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not test integration.'
            : 'Não foi possível testar a integração.',
      );
    } finally {
      setTestingIntegrationId(null);
    }
  }

  async function toggleEvents(integration: Integration) {
    if (eventsFor === integration.id) {
      setEventsFor(null);
      setEvents([]);
      return;
    }
    setEventsFor(integration.id);
    setEventsLoading(true);
    try {
      const headers = await authHeaders();
      const response = await fetch(
        `/api/enterprise/booking-integrations?eventsFor=${encodeURIComponent(integration.id)}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to load integration activity');
      setEvents((json.events ?? []) as IntegrationEvent[]);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not load activity.'
            : 'Não foi possível carregar a atividade.',
      );
      setEventsFor(null);
    } finally {
      setEventsLoading(false);
    }
  }

  async function copySnippet(key: string) {
    const snippet = `<div id="silentra-booking"></div>
<script async src="https://barbers.silentra.me/embed/v1.js"
  data-integration="${key}"
  data-target="#silentra-booking"
  data-height="860"></script>`;
    try {
      await navigator.clipboard.writeText(snippet);
      toast.success(
        isEnglish ? 'Embed code copied.' : 'Código de integração copiado.',
      );
    } catch {
      toast.error(
        isEnglish
          ? 'Could not access the clipboard.'
          : 'Não foi possível aceder à área de transferência.',
      );
    }
  }

  if (planLoading || loading)
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <SilentraLoading />
      </div>
    );

  if (plan !== 'enterprise') {
    return (
      <Card className="border-white/10 bg-[#191919]">
        <CardContent className="p-6 text-sm text-zinc-400">
          {isEnglish
            ? 'External website booking integrations are available on Enterprise.'
            : 'As integrações de marcação em websites externos estão disponíveis no plano Enterprise.'}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <SettingsPageHeader
        title={
          isEnglish
            ? 'Website booking integrations'
            : 'Integrações de marcação em websites'
        }
        description={
          isEnglish
            ? 'Add Silentra bookings to a website you already own. Your website stays as it is.'
            : 'Adiciona as marcações Silentra a um website que já tens. O teu website mantém-se como está.'
        }
        backLabel={isEnglish ? 'Back to settings' : 'Voltar às definições'}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
          >
            <RefreshCw className="mr-2 size-4" />
            {isEnglish ? 'Refresh' : 'Atualizar'}
          </Button>
        }
      />

      <SettingsSection
        title={isEnglish ? 'Connect a website' : 'Ligar um website'}
        contentClassName="space-y-4"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="integration-name"
              className="mb-2 block text-xs font-medium text-zinc-300"
            >
              {isEnglish ? 'Integration name' : 'Nome da integração'}
            </label>
            <Input
              id="integration-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={isEnglish ? 'Main website' : 'Website principal'}
              className="min-h-11 border-white/10 bg-[#202020]"
            />
          </div>
          <div>
            <label
              htmlFor="integration-origins"
              className="mb-2 block text-xs font-medium text-zinc-300"
            >
              {isEnglish ? 'Allowed website origins' : 'Domínios autorizados'}
            </label>
            <textarea
              id="integration-origins"
              value={originsText}
              onChange={(event) => setOriginsText(event.target.value)}
              rows={3}
              placeholder={'https://barbearia.pt\nhttps://www.barbearia.pt'}
              className="w-full rounded-md border border-white/10 bg-[#202020] px-3 py-2.5 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              {isEnglish
                ? 'Use exact HTTPS origins only, one per line. Do not include paths or wildcards.'
                : 'Usa apenas origens HTTPS exatas, uma por linha. Não incluas caminhos nem wildcards.'}
            </p>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-zinc-300">
              <MapPin className="size-3.5" />
              {isEnglish ? 'Available locations' : 'Localizações disponíveis'}
            </p>
            <p className="mb-2 text-xs text-zinc-400">
              {isEnglish
                ? 'Leave all unchecked to allow every active location.'
                : 'Deixa tudo desmarcado para permitir todas as localizações ativas.'}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {locations.map((location) => (
                <label
                  key={location.id}
                  className="flex min-h-11 items-center gap-3 rounded-md border border-white/10 bg-[#191919] px-3 text-sm text-zinc-200"
                >
                  <input
                    type="checkbox"
                    checked={locationIds.includes(location.id)}
                    onChange={() => toggleLocation(location.id)}
                    className="size-4 accent-emerald-400"
                  />
                  {location.name}
                </label>
              ))}
            </div>
            {locations.length === 0 && (
              <p className="text-xs text-zinc-400">
                {isEnglish
                  ? 'No active locations found.'
                  : 'Não foram encontradas localizações ativas.'}
              </p>
            )}
          </div>
          <div className="silentra-tile grid gap-3 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs text-zinc-400">
              {isEnglish ? 'Theme' : 'Tema'}
              <select
                value={appearanceMode}
                onChange={(event) =>
                  setAppearanceMode(
                    event.target.value as 'auto' | 'light' | 'dark',
                  )
                }
                className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] px-2 text-sm text-white"
              >
                <option value="auto">
                  {isEnglish ? 'System' : 'Automático'}
                </option>
                <option value="light">{isEnglish ? 'Light' : 'Claro'}</option>
                <option value="dark">{isEnglish ? 'Dark' : 'Escuro'}</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs text-zinc-400">
              {isEnglish ? 'Accent colour' : 'Cor de destaque'}
              <input
                type="color"
                value={accentColor}
                onChange={(event) => setAccentColor(event.target.value)}
                className="h-11 w-full cursor-pointer rounded-md border border-white/10 bg-[#202020] p-1"
              />
            </label>
            <label className="space-y-1.5 text-xs text-zinc-400">
              {isEnglish ? 'Corner radius' : 'Arredondamento'}
              <select
                value={borderRadius}
                onChange={(event) => setBorderRadius(event.target.value)}
                className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] px-2 text-sm text-white"
              >
                <option value="4px">4 px</option>
                <option value="8px">8 px</option>
                <option value="12px">12 px</option>
                <option value="16px">16 px</option>
                <option value="20px">20 px</option>
                <option value="24px">24 px</option>
              </select>
            </label>
          </div>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void createIntegration()}
            className="min-h-11 w-full sm:w-auto"
          >
            <Plus className="mr-2 size-4" />
            {saving
              ? isEnglish
                ? 'Creating…'
                : 'A criar…'
              : isEnglish
                ? 'Create integration'
                : 'Criar integração'}
          </Button>
        </div>
      </SettingsSection>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-white">
          {isEnglish ? 'Connected websites' : 'Websites ligados'}{' '}
          <span className="text-zinc-400">({integrations.length})</span>
        </h2>
        {integrations.length === 0 ? (
          <SettingsEmptyState
            title={
              isEnglish
                ? 'No websites connected'
                : 'Ainda não existem websites ligados'
            }
            description={
              isEnglish
                ? 'Create your first integration above to add Silentra bookings to your website.'
                : 'Cria a tua primeira integração acima para adicionares as marcações Silentra ao teu website.'
            }
          />
        ) : (
          integrations.map((integration) => (
            <Card key={integration.id} className="border-white/10 bg-[#191919]">
              <CardContent className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Globe2 className="size-4 text-emerald-300" />
                      <h3 className="break-words text-sm font-semibold text-white">
                        {integration.name}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${integration.active ? 'bg-emerald-400/10 text-emerald-300' : 'bg-[#292929] text-zinc-400'}`}
                      >
                        {integration.active
                          ? isEnglish
                            ? 'Active'
                            : 'Ativa'
                          : isEnglish
                            ? 'Disabled'
                            : 'Desativada'}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-xs text-zinc-400">
                      {integration.allowed_origins.join(' · ')}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {integration.location_ids.length
                        ? isEnglish
                          ? `${integration.location_ids.length} restricted locations`
                          : `${integration.location_ids.length} localizações selecionadas`
                        : isEnglish
                          ? 'All active locations'
                          : 'Todas as localizações ativas'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        editingIntegrationId === integration.id
                          ? setEditingIntegrationId(null)
                          : startEditing(integration)
                      }
                    >
                      {editingIntegrationId === integration.id
                        ? isEnglish
                          ? 'Cancel edit'
                          : 'Cancelar edição'
                        : isEnglish
                          ? 'Edit setup'
                          : 'Editar configuração'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleActive(integration)}
                    >
                      {integration.active
                        ? isEnglish
                          ? 'Disable'
                          : 'Desativar'
                        : isEnglish
                          ? 'Enable'
                          : 'Ativar'}
                    </Button>
                  </div>
                </div>
                {editingIntegrationId === integration.id && (
                  <div className="space-y-3 rounded-md border border-emerald-400/20 bg-emerald-400/[.03] p-3">
                    <label className="block space-y-1.5 text-xs text-zinc-300">
                      {isEnglish
                        ? 'Allowed HTTPS origins'
                        : 'Origens HTTPS autorizadas'}
                      <textarea
                        value={draftOrigins}
                        onChange={(event) =>
                          setDraftOrigins(event.target.value)
                        }
                        rows={3}
                        className="w-full rounded-lg border border-white/10 bg-[#202020] px-3 py-2 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      />
                    </label>
                    <div>
                      <p className="mb-2 text-xs font-medium text-zinc-300">
                        {isEnglish
                          ? 'Allowed locations'
                          : 'Localizações autorizadas'}
                      </p>
                      <p className="mb-2 text-xs text-zinc-400">
                        {isEnglish
                          ? 'Leave all unchecked to allow all active locations.'
                          : 'Deixa tudo desmarcado para permitir todas as localizações ativas.'}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {locations.map((location) => (
                          <label
                            key={location.id}
                            className="flex min-h-11 items-center gap-2 rounded-md border border-white/10 px-2 text-xs text-zinc-300"
                          >
                            <input
                              type="checkbox"
                              checked={draftLocationIds.includes(location.id)}
                              onChange={() =>
                                setDraftLocationIds((current) =>
                                  current.includes(location.id)
                                    ? current.filter((id) => id !== location.id)
                                    : [...current, location.id],
                                )
                              }
                              className="size-4 accent-emerald-400"
                            />
                            {location.name}
                          </label>
                        ))}
                      </div>
                    </div>
                    <p
                      className="text-xs text-zinc-500"
                      role="status"
                      aria-live="polite"
                    >
                      {savingConfiguration
                        ? isEnglish
                          ? 'Saving setup automatically…'
                          : 'A guardar configuração automaticamente…'
                        : isEnglish
                          ? 'Setup changes are saved automatically.'
                          : 'A configuração é guardada automaticamente.'}
                    </p>
                  </div>
                )}
                <div className="silentra-tile grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                  <label className="space-y-1 text-xs text-zinc-400">
                    {isEnglish ? 'Theme' : 'Tema'}
                    <select
                      value={integration.appearance?.mode ?? 'auto'}
                      onChange={(event) =>
                        void saveAppearance(integration, {
                          ...integration.appearance,
                          mode: event.target.value as 'auto' | 'light' | 'dark',
                        })
                      }
                      className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] px-2 text-sm text-white"
                    >
                      <option value="auto">
                        {isEnglish ? 'System' : 'Automático'}
                      </option>
                      <option value="light">
                        {isEnglish ? 'Light' : 'Claro'}
                      </option>
                      <option value="dark">
                        {isEnglish ? 'Dark' : 'Escuro'}
                      </option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    {isEnglish ? 'Accent colour' : 'Cor de destaque'}
                    <input
                      type="color"
                      aria-label={
                        isEnglish ? 'Accent colour' : 'Cor de destaque'
                      }
                      value={integration.appearance?.accentColor ?? '#36E6A0'}
                      onChange={(event) =>
                        void saveAppearance(integration, {
                          ...integration.appearance,
                          accentColor: event.target.value,
                        })
                      }
                      className="h-11 w-full cursor-pointer rounded-md border border-white/10 bg-[#202020] p-1"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    {isEnglish ? 'Radius' : 'Arredondamento'}
                    <select
                      value={integration.appearance?.borderRadius ?? '16px'}
                      onChange={(event) =>
                        void saveAppearance(integration, {
                          ...integration.appearance,
                          borderRadius: event.target.value,
                        })
                      }
                      className="min-h-11 w-full rounded-md border border-white/10 bg-[#202020] px-2 text-sm text-white"
                    >
                      <option value="4px">4 px</option>
                      <option value="8px">8 px</option>
                      <option value="12px">12 px</option>
                      <option value="16px">16 px</option>
                      <option value="20px">20 px</option>
                      <option value="24px">24 px</option>
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void testIntegration(integration)}
                    disabled={testingIntegrationId !== null}
                  >
                    <ShieldCheck className="mr-2 size-3.5" />
                    {testingIntegrationId === integration.id
                      ? isEnglish
                        ? 'Testing…'
                        : 'A testar…'
                      : isEnglish
                        ? 'Test setup'
                        : 'Testar configuração'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void copySnippet(integration.public_key)}
                    disabled={!integration.active}
                  >
                    <Copy className="mr-2 size-3.5" />
                    {isEnglish ? 'Copy embed code' : 'Copiar código'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void toggleEvents(integration)}
                  >
                    <RefreshCw className="mr-2 size-3.5" />
                    {eventsFor === integration.id
                      ? isEnglish
                        ? 'Hide activity'
                        : 'Ocultar atividade'
                      : isEnglish
                        ? 'Activity'
                        : 'Atividade'}
                  </Button>
                  <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                    <ShieldCheck className="size-3.5" />
                    {isEnglish ? 'Origin restricted' : 'Domínio protegido'}
                  </span>
                </div>
                {testResults[integration.id] && (
                  <div className="silentra-tile">
                    <p className="mb-2 text-xs font-semibold text-zinc-200">
                      {isEnglish
                        ? 'Configuration test'
                        : 'Teste de configuração'}{' '}
                      ·{' '}
                      {testResults[integration.id].ready
                        ? isEnglish
                          ? 'Ready'
                          : 'Pronta'
                        : isEnglish
                          ? 'Needs attention'
                          : 'Requer atenção'}
                    </p>
                    <ul className="space-y-1.5">
                      {testResults[integration.id].checks.map((check) => (
                        <li
                          key={check.id}
                          className="flex items-start gap-2 text-xs"
                        >
                          <span
                            className={
                              check.ok ? 'text-emerald-300' : 'text-rose-300'
                            }
                          >
                            {check.ok ? '✓' : '!'}
                          </span>
                          <span className="text-zinc-400">{check.message}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-zinc-400">
                      {isEnglish
                        ? 'This checks server-side configuration; it does not replace a real external-browser test.'
                        : 'Valida a configuração no servidor; não substitui um teste num browser externo real.'}
                    </p>
                  </div>
                )}
                {eventsFor === integration.id && (
                  <div className="silentra-tile">
                    <h4 className="mb-2 text-xs font-semibold text-zinc-200">
                      {isEnglish ? 'Recent activity' : 'Atividade recente'}
                    </h4>
                    {eventsLoading ? (
                      <p className="text-xs text-zinc-400">
                        {isEnglish
                          ? 'Loading activity…'
                          : 'A carregar atividade…'}
                      </p>
                    ) : events.length === 0 ? (
                      <p className="text-xs text-zinc-400">
                        {isEnglish
                          ? 'No events recorded yet.'
                          : 'Ainda não existem eventos registados.'}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {events.map((event) => (
                          <li
                            key={event.id}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2 last:border-0 last:pb-0"
                          >
                            <span className="text-xs text-zinc-300">
                              {event.event_type === 'booking.created'
                                ? isEnglish
                                  ? 'Booking created'
                                  : 'Marcação criada'
                                : event.event_type === 'booking.replayed'
                                  ? isEnglish
                                    ? 'Booking retry replayed'
                                    : 'Repetição de marcação recuperada'
                                  : event.event_type === 'booking.failed'
                                    ? isEnglish
                                      ? 'Booking failed'
                                      : 'Falha na marcação'
                                    : event.event_type}
                            </span>
                            <span className="text-xs text-zinc-400">
                              {new Date(event.created_at).toLocaleString(
                                isEnglish ? 'en-GB' : 'pt-PT',
                              )}
                            </span>
                            {event.error_code && (
                              <span className="w-full text-xs text-rose-300">
                                {event.error_code}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
