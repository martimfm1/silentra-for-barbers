'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import {
  AddressAutocomplete,
  type AddressSuggestion,
} from '@/components/location/address-autocomplete';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { barbershopService } from '@/app/dashboard/_services/barbershop.service';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';

export function SettingsLocationPanel({
  barbershopId,
}: {
  barbershopId: string;
}) {
  const { t } = useLanguage();
  const [address, setAddress] = useState('');
  const [selected, setSelected] = useState<AddressSuggestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorBarbershopId, setLoadErrorBarbershopId] = useState<
    string | null
  >(null);
  const [loadedBarbershopId, setLoadedBarbershopId] = useState<string | null>(
    null,
  );
  const [retryKey, setRetryKey] = useState(0);
  const lastSuccessfulBarbershopIdRef = useRef<string | null>(null);
  const autosaveAttemptRef = useRef<string | null>(null);
  const autosaveSaveRef = useRef<() => Promise<void>>(async () => {});
  const isCurrentBarbershopLoaded = loadedBarbershopId === barbershopId;
  const hasCurrentBarbershopLoadError =
    loadError !== null && loadErrorBarbershopId === barbershopId;

  useEffect(() => {
    let active = true;
    const isInitialLoad =
      lastSuccessfulBarbershopIdRef.current !== barbershopId;

    if (isInitialLoad) {
      setLoading(true);
      setAddress('');
      setSelected(null);
      autosaveAttemptRef.current = null;
      setLoadedBarbershopId(null);
    }
    setLoadError(null);
    setLoadErrorBarbershopId(null);

    void (async () => {
      try {
        const result = await barbershopService.getConfig(barbershopId);
        if (!active) return;
        if (result.error || !result.data) {
          throw result.error ?? new Error(t('settingsPage.loadFailed'));
        }

        setAddress(result.data.address ?? '');
        setSelected(null);
        lastSuccessfulBarbershopIdRef.current = barbershopId;
        setLoadedBarbershopId(barbershopId);
      } catch (error: unknown) {
        if (!active) return;
        console.error('[Settings Location Load Error]:', error);
        setLoadError(
          error instanceof Error ? error.message : t('settingsPage.loadFailed'),
        );
        setLoadErrorBarbershopId(barbershopId);
      } finally {
        if (active && isInitialLoad) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [barbershopId, retryKey, t]);

  const handleSelect = (suggestion: AddressSuggestion) => {
    setAddress(suggestion.fullAddress || suggestion.streetWithNumber);
    setSelected(suggestion);
  };

  const save = async () => {
    if (!selected) {
      toast.error(
        'Escolha uma morada sugerida para atualizar também a posição no mapa.',
      );
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        `/api/barbershops/${barbershopId}/location`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            address: selected.fullAddress || address,
            latitude: selected.lat,
            longitude: selected.lng,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || 'Não foi possível atualizar a localização.',
        );
      setAddress((current) =>
        current === address ? data.address || address : current,
      );
      setSelected((current) => (current === selected ? null : current));
      autosaveAttemptRef.current = null;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar a localização.',
      );
    } finally {
      setSaving(false);
    }
  };

  const autosaveSnapshot = selected
    ? JSON.stringify({
        barbershopId,
        address,
        latitude: selected.lat,
        longitude: selected.lng,
      })
    : null;

  useEffect(() => {
    if (loading || saving || !selected || !autosaveSnapshot) return;
    if (autosaveAttemptRef.current === autosaveSnapshot) return;

    const timeout = window.setTimeout(() => {
      autosaveAttemptRef.current = autosaveSnapshot;
      void autosaveSaveRef.current();
    }, 1800);

    return () => window.clearTimeout(timeout);
  }, [autosaveSnapshot, loading, saving, selected]);

  useEffect(() => {
    autosaveSaveRef.current = save;
  }, [save]);

  if (
    loading ||
    (!isCurrentBarbershopLoaded && !hasCurrentBarbershopLoadError)
  ) {
    return (
      <Card className="border-white/10 bg-[#191919]" aria-busy="true">
        <CardContent className="space-y-3 p-5" aria-busy="true">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full max-w-sm" />
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-10 w-2/3 rounded-md" />
        </CardContent>
      </Card>
    );
  }

  if (hasCurrentBarbershopLoadError && !isCurrentBarbershopLoaded) {
    return (
      <Card className="border-amber-300/20 bg-amber-300/[0.04]">
        <CardContent className="flex min-h-32 flex-col items-center justify-center gap-3 p-5 text-center">
          <div role="alert" className="flex flex-col items-center gap-2">
            <AlertTriangle
              className="size-6 text-amber-200"
              aria-hidden="true"
            />
            <p className="text-sm text-muted-foreground">{loadError}</p>
          </div>
          <Button
            variant="outline"
            onClick={() => setRetryKey((key) => key + 1)}
          >
            <RefreshCw className="mr-2 size-4" aria-hidden="true" />
            {t('common.retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-white/10 bg-[#191919]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg text-zinc-100">
          {' '}
          Morada e localização
        </CardTitle>
        <CardDescription className="text-xs leading-5 text-zinc-400">
          Pesquisa a morada correta e escolhe o resultado certo. A posição
          guardada é usada no mapa e na ordenação por proximidade.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasCurrentBarbershopLoadError && isCurrentBarbershopLoaded && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-md border border-amber-300/20 bg-amber-300/[0.04] p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-xs leading-5 text-muted-foreground">
              {loadError}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRetryKey((key) => key + 1)}
              className="shrink-0"
            >
              <RefreshCw className="mr-2 size-3.5" aria-hidden="true" />
              {t('common.retry')}
            </Button>
          </div>
        )}
        <AddressAutocomplete
          value={address}
          onChange={(value) => {
            setAddress(value);
            setSelected(null);
          }}
          onSelect={handleSelect}
          inputId="settings-location-address"
          ariaLabel="Morada da barbearia"
          placeholder="Pesquisa a rua, número ou código postal…"
          className="border-white/10 bg-[#202020]"
        />

        {selected ? (
          <div className="flex items-start gap-3 rounded-md border border-[var(--border-subtle)] bg-[#202020] p-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-100">
                Morada confirmada
              </p>
              <p className="mt-1 text-xs leading-5 text-zinc-400">
                {selected.fullAddress}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Coordenadas: {selected.lat.toFixed(5)},{' '}
                {selected.lng.toFixed(5)}
              </p>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-xs text-zinc-400">
            <Search className="size-3.5" /> Comece a escrever e escolha uma
            sugestão para obter uma posição precisa.
          </p>
        )}

        <p className="text-xs text-zinc-400" role="status" aria-live="polite">
          {saving
            ? 'A guardar localização automaticamente…'
            : 'A localização é guardada automaticamente após selecionares uma sugestão.'}
        </p>
      </CardContent>
    </Card>
  );
}
