'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ChevronUp, Loader2, Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';
import type { Professional } from '@/types';

type ServiceOption = {
  id: string;
  name: string;
  duration: number;
  is_active: boolean;
};

function ProfessionalServiceCard({
  professional,
}: {
  professional: Professional;
}) {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [open, setOpen] = useState(false);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [restricted, setRestricted] = useState(false);
  const [acceptsMultipleServices, setAcceptsMultipleServices] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const panelId = `professional-services-${professional.id}`;
  const triggerId = `professional-services-trigger-${professional.id}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/professionals/${encodeURIComponent(professional.id)}/services`,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          data?.error || 'Não foi possível carregar os serviços.',
        );
      const nextServices = Array.isArray(data?.services) ? data.services : [];
      const nextIds = Array.isArray(data?.serviceIds) ? data.serviceIds : [];
      setServices(nextServices);
      setRestricted(data.restricted === true);
      setAcceptsMultipleServices(data.acceptsMultipleServices !== false);
      setSelectedIds(
        data.restricted === true
          ? nextIds
          : nextServices.map((service: ServiceOption) => service.id),
      );
      setLoaded(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os serviços.',
      );
    } finally {
      setLoading(false);
    }
  }, [professional.id]);

  useEffect(() => {
    if (open && !loaded) void load();
  }, [open, loaded, load]);

  const save = async () => {
    const activeSelectedIds = selectedIds.filter((id) =>
      services.some((service) => service.id === id && service.is_active),
    );
    if (restricted && activeSelectedIds.length === 0) {
      toast.error(
        isEnglish
          ? 'Select at least one active service or disable restrictions.'
          : 'Seleciona pelo menos um serviço ativo ou desativa as restrições.',
      );
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(
        `/api/professionals/${encodeURIComponent(professional.id)}/services`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceIds: restricted ? activeSelectedIds : [],
            acceptsMultipleServices,
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error || 'Não foi possível guardar.');
      setRestricted(data.restricted === true);
      setAcceptsMultipleServices(data.acceptsMultipleServices !== false);
      setSelectedIds(Array.isArray(data.serviceIds) ? data.serviceIds : []);
      toast.success(isEnglish ? 'Services updated.' : 'Serviços atualizados.');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível guardar.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025]">
      <button
        id={triggerId}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-14 w-full flex-row items-center justify-between gap-3 px-4 py-3 text-left [writing-mode:horizontal-tb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400"
      >
        <span className="flex min-w-0 flex-1 flex-row items-center gap-3 [writing-mode:horizontal-tb]">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
            <Scissors className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-zinc-100">
              {professional.name}
            </span>
            <span className="block text-xs text-zinc-500">
              {restricted
                ? isEnglish
                  ? `${selectedIds.length} assigned services`
                  : `${selectedIds.length} serviços atribuídos`
                : isEnglish
                  ? 'All services'
                  : 'Todos os serviços'}
            </span>
          </span>
        </span>
        {open ? (
          <ChevronUp
            aria-hidden="true"
            className="size-4 shrink-0 text-zinc-500"
          />
        ) : (
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-zinc-500"
          />
        )}
      </button>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={triggerId}
          aria-busy={loading || saving}
          className="space-y-3 border-t border-white/[0.07] p-4"
        >
          {loading ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 py-3 text-xs text-zinc-500"
            >
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              {isEnglish ? 'Loading services…' : 'A carregar serviços…'}
            </div>
          ) : services.length === 0 ? (
            <p
              role="status"
              className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-sm leading-5 text-zinc-400"
            >
              {isEnglish
                ? 'No services are available yet. Add an active service before configuring this professional.'
                : 'Ainda não existem serviços disponíveis. Adiciona um serviço ativo antes de configurar este profissional.'}
            </p>
          ) : (
            <>
              <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-white/[0.07] px-3 text-sm text-zinc-200">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {isEnglish
                      ? 'Accept multiple services per booking'
                      : 'Aceitar vários serviços na mesma marcação'}
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-500">
                    {isEnglish
                      ? 'Allow customers to combine services when booking this professional.'
                      : 'Permite que os clientes combinem serviços ao marcar com este profissional.'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={acceptsMultipleServices}
                  onChange={(event) =>
                    setAcceptsMultipleServices(event.target.checked)
                  }
                  className="size-4 h-4 w-4 min-h-4 min-w-4 shrink-0 accent-emerald-400"
                />
              </label>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/[0.07] px-3 text-sm text-zinc-200">
                <input
                  type="checkbox"
                  checked={restricted}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setRestricted(next);
                    if (next && selectedIds.length === 0)
                      setSelectedIds(services.map((service) => service.id));
                  }}
                  className="size-4 h-4 w-4 min-h-4 min-w-4 shrink-0 accent-emerald-400"
                />
                {isEnglish
                  ? 'Restrict this professional to selected services'
                  : 'Limitar este profissional aos serviços selecionados'}
              </label>
              {restricted ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {services.map((service) => (
                    <label
                      key={service.id}
                      className="flex min-h-11 items-center gap-3 rounded-xl border border-white/[0.06] px-3 py-2 text-sm text-zinc-300"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(service.id)}
                        disabled={
                          !service.is_active &&
                          !selectedIds.includes(service.id)
                        }
                        onChange={(event) =>
                          setSelectedIds((current) =>
                            event.target.checked
                              ? [...current, service.id]
                              : current.filter((id) => id !== service.id),
                          )
                        }
                        className="size-4 h-4 w-4 min-h-4 min-w-4 shrink-0 accent-emerald-400 disabled:opacity-40"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {service.name}
                        {!service.is_active ? (
                          <span className="ml-2 text-[10px] text-amber-400">
                            {isEnglish ? 'Inactive' : 'Inativo'}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                        {service.duration} min
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-xs leading-5 text-zinc-500">
                  {isEnglish
                    ? 'No restriction: this professional can receive any active service.'
                    : 'Sem restrições: este profissional pode receber qualquer serviço ativo.'}
                </p>
              )}
              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving || loading || services.length === 0}
                  className="min-h-10 bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  {saving ? (
                    <Loader2
                      aria-hidden="true"
                      className="mr-2 size-4 animate-spin"
                    />
                  ) : null}
                  {saving
                    ? isEnglish
                      ? 'Saving…'
                      : 'A guardar…'
                    : isEnglish
                      ? 'Save services'
                      : 'Guardar serviços'}
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ProfessionalServicesManager({
  professionals,
}: {
  professionals: Professional[];
}) {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  if (professionals.length === 0) return null;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-zinc-100">
          {isEnglish
            ? 'Professional capabilities'
            : 'Serviços por profissional'}
        </h2>
        <p className="mt-1 text-sm leading-5 text-zinc-500">
          {isEnglish
            ? 'Optionally limit which services each professional can perform. Existing professionals remain unrestricted by default.'
            : 'Define opcionalmente os serviços que cada profissional pode executar. Por defeito, os profissionais existentes continuam sem restrições.'}
        </p>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-2 xl:grid-cols-2">
        {professionals.map((professional) => (
          <ProfessionalServiceCard
            key={professional.id}
            professional={professional}
          />
        ))}
      </div>
    </section>
  );
}
