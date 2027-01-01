'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useBarbershop } from '@/context/BarbershopContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SilentraLoading } from '@/components/ui/silentra-loading';
import { Switch } from '@/components/ui/switch';
import {
  SettingsPageHeader,
  SettingsToggleRow,
} from '@/app/dashboard/settings/_components/settings-primitives';

type Location = { id: string; name: string; slug: string; active: boolean };
type Service = { id: string; name: string; price: number; duration: number };
type Professional = { id: string; name: string };

type AvailabilityData = {
  location: { id: string; name: string };
  services: Service[];
  professionals: Professional[];
  settings: {
    restrictServices: boolean;
    restrictProfessionals: boolean;
    updatedAt: string | null;
  };
  serviceIds: string[];
  professionalIds: string[];
};

export default function LocationBookingAvailabilityPage() {
  const { barbershopId } = useBarbershop();
  const [requestedLocationId, setRequestedLocationId] = useState<string | null>(
    null,
  );
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [navigationParamsReady, setNavigationParamsReady] = useState(false);
  const { locale } = useLanguage();
  const { hasFeature, loading: featureLoading } = useFeatureAccess();
  const allowed = hasFeature('multi_location');
  const isEnglish = locale === 'en';
  const [locations, setLocations] = useState<Location[]>([]);
  const [locationId, setLocationId] = useState('');
  const [availability, setAvailability] = useState<AvailabilityData | null>(
    null,
  );
  const [restrictServices, setRestrictServices] = useState(false);
  const [restrictProfessionals, setRestrictProfessionals] = useState(false);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [professionalIds, setProfessionalIds] = useState<string[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [saving, setSaving] = useState(false);
  const autosaveAttemptRef = useRef<string | null>(null);
  const autosaveSaveRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRequestedLocationId(params.get('locationId'));
    setReturnTo(params.get('returnTo'));
    setNavigationParamsReady(true);
  }, []);

  const authHeaders = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error(
        isEnglish
          ? 'Your session expired. Sign in again.'
          : 'A sessão expirou. Inicia sessão novamente.',
      );
    }
    return { Authorization: `Bearer ${session.access_token}` };
  }, [isEnglish]);

  const loadLocations = useCallback(async () => {
    if (!barbershopId) return;
    setLoadingLocations(true);
    try {
      const headers = await authHeaders();
      const response = await fetch('/api/enterprise/locations', {
        headers,
        cache: 'no-store',
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to load locations');
      const active = ((json.locations ?? []) as Location[]).filter(
        (item) => item.active,
      );
      setLocations(active);
      setLocationId((current) =>
        requestedLocationId &&
        active.some((item) => item.id === requestedLocationId)
          ? requestedLocationId
          : current && active.some((item) => item.id === current)
            ? current
            : (active[0]?.id ?? ''),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Unable to load locations',
      );
    } finally {
      setLoadingLocations(false);
    }
  }, [authHeaders, barbershopId, requestedLocationId]);

  const loadAvailability = useCallback(
    async (requestedLocationId: string) => {
      if (!requestedLocationId) {
        setAvailability(null);
        return;
      }
      setLoadingAvailability(true);
      try {
        const headers = await authHeaders();
        const response = await fetch(
          `/api/enterprise/locations/${requestedLocationId}/booking-availability`,
          { headers, cache: 'no-store' },
        );
        const json = await response.json();
        if (!response.ok)
          throw new Error(json.error ?? 'Unable to load availability');
        const data = json as AvailabilityData;
        setAvailability(data);
        setRestrictServices(data.settings.restrictServices);
        setRestrictProfessionals(data.settings.restrictProfessionals);
        setServiceIds(data.serviceIds ?? []);
        setProfessionalIds(data.professionalIds ?? []);
      } catch (error) {
        setAvailability(null);
        toast.error(
          error instanceof Error
            ? error.message
            : 'Unable to load availability',
        );
      } finally {
        setLoadingAvailability(false);
      }
    },
    [authHeaders],
  );

  useEffect(() => {
    if (!featureLoading && allowed && barbershopId && navigationParamsReady)
      void loadLocations();
  }, [
    allowed,
    barbershopId,
    featureLoading,
    loadLocations,
    navigationParamsReady,
  ]);

  useEffect(() => {
    if (locationId) void loadAvailability(locationId);
    else setAvailability(null);
  }, [locationId, loadAvailability]);

  const selectedServices = useMemo(() => new Set(serviceIds), [serviceIds]);
  const selectedProfessionals = useMemo(
    () => new Set(professionalIds),
    [professionalIds],
  );

  function toggleService(id: string) {
    setServiceIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function toggleProfessional(id: string) {
    setProfessionalIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  async function save() {
    if (!locationId || !availability || saving) return;
    setSaving(true);
    try {
      const headers = await authHeaders();
      const response = await fetch(
        `/api/enterprise/locations/${locationId}/booking-availability`,
        {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            restrictServices,
            restrictProfessionals,
            serviceIds,
            professionalIds,
          }),
        },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Unable to save availability');
      autosaveAttemptRef.current = null;
      await loadAvailability(locationId);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isEnglish
            ? 'Could not save availability.'
            : 'Não foi possível guardar a disponibilidade.',
      );
    } finally {
      setSaving(false);
    }
  }

  const autosaveSnapshot = JSON.stringify({
    locationId,
    restrictServices,
    restrictProfessionals,
    serviceIds: [...serviceIds].sort(),
    professionalIds: [...professionalIds].sort(),
  });
  const availabilityDirty = Boolean(
    availability &&
    availability.location.id === locationId &&
    (restrictServices !== availability.settings.restrictServices ||
      restrictProfessionals !== availability.settings.restrictProfessionals ||
      JSON.stringify([...serviceIds].sort()) !==
        JSON.stringify([...availability.serviceIds].sort()) ||
      JSON.stringify([...professionalIds].sort()) !==
        JSON.stringify([...availability.professionalIds].sort())),
  );

  useEffect(() => {
    autosaveSaveRef.current = save;
  }, [save]);
  useEffect(() => {
    if (!availability || loadingAvailability || saving || !availabilityDirty)
      return;
    if (autosaveAttemptRef.current === autosaveSnapshot) return;

    const timeout = window.setTimeout(() => {
      autosaveAttemptRef.current = autosaveSnapshot;
      void autosaveSaveRef.current();
    }, 1800);

    return () => window.clearTimeout(timeout);
  }, [
    availability,
    availabilityDirty,
    autosaveSnapshot,
    loadingAvailability,
    saving,
  ]);

  if (featureLoading || loadingLocations) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <SilentraLoading />
      </div>
    );
  }

  if (!allowed) {
    return (
      <Card className="border-white/10 bg-[#191919]">
        <CardContent className="p-6 text-sm text-zinc-400">
          {isEnglish
            ? 'Location-specific booking is available with the Enterprise multi-location module.'
            : 'A disponibilidade por localização está disponível no módulo Enterprise multi-localização.'}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {returnTo?.startsWith('/dashboard/enterprise') ? (
            <Link
              href={returnTo}
              className="mb-3 inline-flex min-h-9 items-center gap-2 text-xs text-emerald-300 transition hover:text-emerald-200"
            >
              <ArrowLeft className="size-3.5" />
              {isEnglish
                ? 'Back to Enterprise dashboard'
                : 'Voltar ao dashboard Enterprise'}
            </Link>
          ) : null}
          <SettingsPageHeader
            title={
              isEnglish ? 'Booking by location' : 'Marcações por localização'
            }
            description={
              isEnglish
                ? 'Choose which services and professionals can receive bookings at each location.'
                : 'Escolhe que serviços e profissionais podem receber marcações em cada localização.'
            }
            backLabel={isEnglish ? 'Back to settings' : 'Voltar às definições'}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loadingAvailability || saving}
          onClick={() => void loadAvailability(locationId)}
        >
          <RefreshCw className="mr-2 size-4" />
          {isEnglish ? 'Refresh' : 'Atualizar'}
        </Button>
      </div>

      {locations.length === 0 ? (
        <Card className="border-white/10 bg-[#191919]">
          <CardContent className="space-y-2 p-6 text-sm text-zinc-400">
            <MapPin className="size-5 text-emerald-300" />
            <p>
              {isEnglish
                ? 'Create and activate at least one Enterprise location first.'
                : 'Cria e ativa primeiro pelo menos uma localização Enterprise.'}
            </p>
            <Link
              href="/dashboard/settings"
              className="text-emerald-300 hover:text-emerald-200"
            >
              {isEnglish ? 'Open settings' : 'Abrir definições'}
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="border-white/10 bg-[#191919]">
            <CardContent className="p-4">
              <label
                className="mb-2 block text-xs font-medium text-zinc-400"
                htmlFor="booking-location-select"
              >
                {isEnglish ? 'Location' : 'Localização'}
              </label>
              <select
                id="booking-location-select"
                value={locationId}
                onChange={(event) => setLocationId(event.target.value)}
                disabled={saving || loadingAvailability}
                className="min-h-11 w-full rounded-md border border-white/10 bg-zinc-900 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </CardContent>
          </Card>

          {loadingAvailability || !availability ? (
            <div className="flex min-h-40 items-center justify-center">
              <SilentraLoading />
            </div>
          ) : (
            <>
              <Card className="border-white/10 bg-[#191919]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-white">
                    {isEnglish
                      ? 'Services available here'
                      : 'Serviços disponíveis aqui'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <SettingsToggleRow
                    title={
                      isEnglish
                        ? 'Restrict services at this location'
                        : 'Restringir serviços nesta localização'
                    }
                    description={
                      isEnglish
                        ? 'Off means all active services are available. On means only checked services can be booked.'
                        : 'Desligado: todos os serviços ativos estão disponíveis. Ligado: só os serviços selecionados podem ser marcados.'
                    }
                    control={
                      <Switch
                        checked={restrictServices}
                        disabled={saving}
                        onCheckedChange={(checked) => {
                          setRestrictServices(checked);
                          if (checked && serviceIds.length === 0) {
                            setServiceIds(
                              availability.services.map((item) => item.id),
                            );
                          }
                        }}
                        aria-label={
                          isEnglish
                            ? 'Restrict services at this location'
                            : 'Restringir serviços nesta localização'
                        }
                      />
                    }
                  />
                  {availability.services.length === 0 ? (
                    <p className="text-sm text-zinc-400">
                      {isEnglish
                        ? 'No active services found.'
                        : 'Não existem serviços ativos.'}
                    </p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {availability.services.map((service) => (
                        <label
                          key={service.id}
                          className="flex min-h-12 items-center gap-3 rounded-md border border-white/10 bg-[#202020] px-3 py-2 text-sm text-zinc-200"
                        >
                          <input
                            type="checkbox"
                            checked={selectedServices.has(service.id)}
                            onChange={() => toggleService(service.id)}
                            disabled={!restrictServices || saving}
                            className="size-4 accent-emerald-400"
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {service.name}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-zinc-400">
                            {Number(service.duration ?? 0)} min
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-[#191919]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-white">
                    {isEnglish
                      ? 'Professionals available here'
                      : 'Profissionais disponíveis aqui'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <SettingsToggleRow
                    title={
                      isEnglish
                        ? 'Restrict professionals at this location'
                        : 'Restringir profissionais nesta localização'
                    }
                    description={
                      isEnglish
                        ? 'Off means all active professionals are available. On means only checked professionals can be booked.'
                        : 'Desligado: todos os profissionais ativos estão disponíveis. Ligado: só os profissionais selecionados podem receber marcações.'
                    }
                    control={
                      <Switch
                        checked={restrictProfessionals}
                        disabled={saving}
                        onCheckedChange={(checked) => {
                          setRestrictProfessionals(checked);
                          if (checked && professionalIds.length === 0) {
                            setProfessionalIds(
                              availability.professionals.map((item) => item.id),
                            );
                          }
                        }}
                        aria-label={
                          isEnglish
                            ? 'Restrict professionals at this location'
                            : 'Restringir profissionais nesta localização'
                        }
                      />
                    }
                  />
                  {availability.professionals.length === 0 ? (
                    <p className="text-sm text-zinc-400">
                      {isEnglish
                        ? 'No active professionals found.'
                        : 'Não existem profissionais ativos.'}
                    </p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {availability.professionals.map((professional) => (
                        <label
                          key={professional.id}
                          className="flex min-h-12 items-center gap-3 rounded-md border border-white/10 bg-[#202020] px-3 py-2 text-sm text-zinc-200"
                        >
                          <input
                            type="checkbox"
                            checked={selectedProfessionals.has(professional.id)}
                            onChange={() => toggleProfessional(professional.id)}
                            disabled={!restrictProfessionals || saving}
                            className="size-4 accent-emerald-400"
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {professional.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="space-y-2 border-t border-white/10 pt-4">
                <p className="text-xs leading-5 text-zinc-400">
                  {isEnglish
                    ? 'Changes affect new public bookings. Existing appointments remain assigned to their saved location.'
                    : 'As alterações afetam novas marcações públicas. As marcações existentes mantêm a localização guardada.'}
                </p>
                <p
                  className="text-xs text-zinc-500"
                  role="status"
                  aria-live="polite"
                >
                  {saving
                    ? isEnglish
                      ? 'Saving automatically…'
                      : 'A guardar automaticamente…'
                    : isEnglish
                      ? 'Changes are saved automatically.'
                      : 'As alterações são guardadas automaticamente.'}
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
