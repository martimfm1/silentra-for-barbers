'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Plus, Save, X } from 'lucide-react';

type Tier = 'free' | 'pro' | 'team' | 'enterprise';
type PricingMode = 'free' | 'manual' | 'quote';
type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  tier: Tier;
  pricing_mode: PricingMode;
  monthly_price_eur: number | null;
  yearly_price_eur: number | null;
  is_public: boolean;
  is_active: boolean;
  is_system: boolean;
  display_order: number;
};
type Feature = {
  feature_key: string;
  label: string;
  category: string;
  minimum_tier: Tier;
  is_enforced: boolean;
};
type Characteristic = {
  label: string;
  description: string;
  feature_key: string | null;
  included: boolean;
  display_order: number;
};
type MatrixProfile = {
  features: Record<string, boolean>;
  limits: { barbers: number | null; locations: number | null };
};
type Matrix = Record<Tier, MatrixProfile>;
type CatalogPayload = {
  plans: Plan[];
  characteristics: Array<Characteristic & { id: string; plan_id: string }>;
  features: Feature[];
  limits: Array<{
    tier: Tier;
    limit_key: 'barbers' | 'locations';
    limit_value: number | null;
  }>;
  profileFeatures: Array<{ tier: Tier; feature_key: string; enabled: boolean }>;
};

const tiers: Tier[] = ['free', 'pro', 'team', 'enterprise'];
const tierLabel: Record<Tier, string> = {
  free: 'Free',
  pro: 'Pro',
  team: 'Equipa',
  enterprise: 'Enterprise',
};
const surface = 'silentra-panel';
const field =
  'min-h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)]';
const muted = 'text-sm leading-5 text-[var(--text-secondary)]';

function emptyMatrix(): Matrix {
  return {
    free: { features: {}, limits: { barbers: 1, locations: 1 } },
    pro: { features: {}, limits: { barbers: 5, locations: 1 } },
    team: { features: {}, limits: { barbers: 10, locations: 1 } },
    enterprise: { features: {}, limits: { barbers: null, locations: null } },
  };
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function priceLabel(value: number | null, mode: PricingMode) {
  if (mode === 'quote') return 'Sob orçamento';
  if (mode === 'free') return 'Gratuito';
  if (value === null) return '—';
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

async function parseResponse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

export default function PlanCatalogAdmin() {
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [matrix, setMatrix] = useState<Matrix>(emptyMatrix);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [draft, setDraft] = useState<Partial<Plan> | null>(null);
  const [characteristics, setCharacteristics] = useState<Characteristic[]>([]);
  const [view, setView] = useState<'offers' | 'capabilities'>('offers');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/silentra-admin/plan-catalog', {
        cache: 'no-store',
      });
      const data = (await parseResponse(response)) as CatalogPayload & {
        ok: boolean;
      };
      setCatalog(data);
      const next = emptyMatrix();
      for (const tier of tiers) {
        for (const feature of data.features)
          next[tier].features[feature.feature_key] = false;
      }
      for (const item of data.profileFeatures)
        next[item.tier].features[item.feature_key] = item.enabled;
      for (const item of data.limits)
        next[item.tier].limits[item.limit_key] = item.limit_value;
      setMatrix(next);
      setSelectedPlanId((current) =>
        current && data.plans.some((plan) => plan.id === current)
          ? current
          : (data.plans[0]?.id ?? ''),
      );
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error ? error.message : 'Erro ao carregar catálogo.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedPlan = useMemo(
    () => catalog?.plans.find((plan) => plan.id === selectedPlanId) ?? null,
    [catalog, selectedPlanId],
  );

  useEffect(() => {
    if (!catalog || !selectedPlan) {
      setCharacteristics([]);
      return;
    }
    setCharacteristics(
      catalog.characteristics
        .filter((item) => item.plan_id === selectedPlan.id)
        .sort((a, b) => a.display_order - b.display_order)
        .map(
          ({ label, description, feature_key, included, display_order }) => ({
            label,
            description,
            feature_key,
            included,
            display_order,
          }),
        ),
    );
  }, [catalog, selectedPlanId]);

  function startCreate() {
    setSelectedPlanId('');
    setDraft({
      slug: '',
      name: '',
      description: '',
      tier: 'pro',
      pricing_mode: 'manual',
      monthly_price_eur: 9.9,
      yearly_price_eur: 118.8,
      is_public: true,
      is_active: true,
      display_order: 100,
    });
    setCharacteristics([]);
    setFeedback(null);
  }

  function startEdit(plan: Plan) {
    setSelectedPlanId(plan.id);
    setDraft({ ...plan });
    setFeedback(null);
  }

  async function savePlan() {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      const body = {
        slug: draft.slug,
        name: draft.name,
        description: draft.description ?? '',
        tier: draft.tier,
        pricingMode: draft.pricing_mode,
        monthlyPrice:
          draft.pricing_mode === 'free' ? 0 : draft.monthly_price_eur,
        yearlyPrice: draft.pricing_mode === 'free' ? 0 : draft.yearly_price_eur,
        isPublic: draft.is_public,
        isActive: draft.is_active,
        displayOrder: draft.display_order ?? 100,
      };
      const response = await fetch(
        draft.id
          ? '/api/silentra-admin/plan-catalog/' + draft.id
          : '/api/silentra-admin/plan-catalog',
        {
          method: draft.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const data = await parseResponse(response);
      const saved = data.plan as Plan;
      setSelectedPlanId(saved.id);
      setDraft({ ...saved });
      await load();
      setFeedback({
        type: 'success',
        text:
          'Oferta guardada. O perfil técnico continua associado a ' +
          tierLabel[saved.tier] +
          '.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Não foi possível guardar a oferta.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function archivePlan(plan: Plan) {
    if (plan.is_system) {
      setFeedback({
        type: 'error',
        text: 'Os três perfis base não podem ser removidos. Podes ocultá-los da página pública.',
      });
      return;
    }
    if (
      !window.confirm(
        'Deixar de vender a oferta “' +
          plan.name +
          '”? A oferta será arquivada e retirada de novas atribuições; o histórico e as barbearias já associadas mantêm-se.',
      )
    )
      return;
    setSaving(true);
    try {
      const response = await fetch(
        '/api/silentra-admin/plan-catalog/' + plan.id,
        { method: 'DELETE' },
      );
      await parseResponse(response);
      setDraft(null);
      setSelectedPlanId('');
      await load();
      setFeedback({
        type: 'success',
        text: 'Oferta arquivada. As subscrições existentes mantêm o perfil de acesso.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Não foi possível arquivar a oferta.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveCharacteristics() {
    if (!selectedPlan) return;
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/plan-catalog/' +
          selectedPlan.id +
          '/characteristics',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: characteristics.map((item, index) => ({
              label: item.label,
              description: item.description,
              featureKey: item.feature_key,
              included: item.included,
              displayOrder: index * 10,
            })),
          }),
        },
      );
      await parseResponse(response);
      await load();
      setFeedback({
        type: 'success',
        text: 'Características comerciais guardadas.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Não foi possível guardar as características.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveMatrix() {
    if (!catalog) return;
    setSaving(true);
    setFeedback(null);
    try {
      const profiles = tiers.map((tier) => ({
        tier,
        features: matrix[tier].features,
        limits: matrix[tier].limits,
      }));
      const response = await fetch(
        '/api/silentra-admin/plan-catalog/capabilities',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profiles }),
        },
      );
      await parseResponse(response);
      await load();
      setFeedback({
        type: 'success',
        text: 'Matriz de acesso guardada. A alteração aplica-se às barbearias com esse perfil.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Não foi possível guardar a matriz.',
      });
    } finally {
      setSaving(false);
    }
  }

  function updateProfileFeature(tier: Tier, key: string, value: boolean) {
    setMatrix((current) => ({
      ...current,
      [tier]: {
        ...current[tier],
        features: { ...current[tier].features, [key]: value },
      },
    }));
  }

  function updateProfileLimit(
    tier: Tier,
    key: 'barbers' | 'locations',
    raw: string,
  ) {
    const value = raw === '' ? null : Number(raw);
    setMatrix((current) => ({
      ...current,
      [tier]: {
        ...current[tier],
        limits: {
          ...current[tier].limits,
          [key]:
            value === null || (Number.isInteger(value) && value >= 0)
              ? value
              : current[tier].limits[key],
        },
      },
    }));
  }

  const groupedFeatures = useMemo(() => {
    const groups = new Map<string, Feature[]>();
    for (const feature of catalog?.features ?? []) {
      const items = groups.get(feature.category) ?? [];
      items.push(feature);
      groups.set(feature.category, items);
    }
    return [...groups.entries()];
  }, [catalog]);

  if (loading && !catalog) {
    return (
      <section className={surface + ' text-sm text-[var(--text-secondary)]'}>
        A carregar planos, características e limites…
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Planos e características
          </h2>
          <p className={muted + ' mt-2 max-w-3xl'}>
            Cria ofertas para apresentar aos clientes e gere separadamente as
            capacidades técnicas dos três perfis reais da plataforma.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView('offers')}
            className={
              'min-h-11 rounded-[var(--silentra-radius-control)] px-3 text-sm font-semibold ' +
              (view === 'offers'
                ? 'bg-[#202020] text-[var(--text-primary)]'
                : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]')
            }
          >
            Ofertas
          </button>
          <button
            type="button"
            onClick={() => setView('capabilities')}
            className={
              'min-h-11 rounded-[var(--silentra-radius-control)] px-3 text-sm font-semibold ' +
              (view === 'capabilities'
                ? 'bg-[#202020] text-[var(--text-primary)]'
                : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]')
            }
          >
            Capacidades técnicas
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020]"
          >
            Atualizar
          </button>
        </div>
      </div>

      {feedback ? (
        <p
          role="status"
          className={
            'silentra-tile text-sm ' +
            (feedback.type === 'success'
              ? 'border-transparent bg-[#F5F5F5] text-[#101010]'
              : 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]')
          }
        >
          {feedback.text}
        </p>
      ) : null}

      {view === 'offers' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(17rem,.75fr)_minmax(0,1.5fr)]">
          <section className={surface + ''}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Ofertas existentes
                </h3>
                <p className={muted + ' mt-1'}>
                  {catalog?.plans.length ?? 0} ofertas ativas no catálogo.
                </p>
              </div>
              <button
                type="button"
                onClick={startCreate}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-3 text-sm font-semibold text-[#101010] hover:bg-[#9AF2C7]"
              >
                <Plus className="size-3.5" />
                Nova
              </button>
            </div>
            <div className="mt-4 grid gap-2">
              {(catalog?.plans ?? []).map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => startEdit(plan)}
                  className={
                    'rounded-[var(--silentra-radius-control)] border p-3 text-left transition ' +
                    (selectedPlanId === plan.id
                      ? 'border-[#F5F5F5] bg-[#202020]'
                      : 'border-[var(--border-subtle)] bg-[#101010] hover:bg-[#202020]')
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {plan.name}
                    </span>
                    <span className="shrink-0 text-sm text-[var(--text-secondary)]">
                      {tierLabel[plan.tier]}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {plan.pricing_mode === 'quote'
                      ? 'Sob orçamento'
                      : plan.pricing_mode === 'free'
                        ? 'Gratuito'
                        : priceLabel(
                            plan.monthly_price_eur,
                            plan.pricing_mode,
                          ) + ' / mês'}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    {plan.is_system ? 'Perfil base' : 'Oferta personalizada'}
                    <span>·</span>
                    {plan.is_public ? 'Pública' : 'Privada'}
                    {!plan.is_active ? '· Inativa' : ''}
                  </div>
                </button>
              ))}
            </div>
            <div className="silentra-tile mt-4">
              <p className="text-sm font-semibold text-[#FCD58A]">
                Limite comercial
              </p>
              <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                As ofertas personalizadas usam um dos perfis técnicos Free, Pro
                ou Enterprise. Criar uma oferta não cria por si só um novo
                produto Stripe nem uma nova categoria de subscrição.
              </p>
            </div>
          </section>

          <div className="space-y-4">
            {draft ? (
              <section className={surface + ''}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {draft.id ? 'Editar oferta' : 'Criar oferta'}
                    </h3>
                    <p className={muted + ' mt-1'}>
                      Os preços comerciais são informativos até existir uma
                      configuração de cobrança correspondente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    aria-label="Fechar editor"
                    className="flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[#202020]"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className={muted}>Nome da oferta</span>
                    <input
                      className={field}
                      value={draft.name ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          name: e.target.value,
                          slug: draft.id ? draft.slug : slugify(e.target.value),
                        })
                      }
                      placeholder="Ex.: Barbers Plus"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className={muted}>Identificador</span>
                    <input
                      className={field}
                      value={draft.slug ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, slug: slugify(e.target.value) })
                      }
                      placeholder="barbers-plus"
                      disabled={Boolean(draft.id)}
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className={muted}>Perfil técnico</span>
                    <select
                      className={field}
                      value={draft.tier ?? 'free'}
                      onChange={(e) =>
                        setDraft({ ...draft, tier: e.target.value as Tier })
                      }
                      disabled={Boolean(draft.id && draft.is_system)}
                    >
                      {tiers.map((tier) => (
                        <option key={tier} value={tier}>
                          {tierLabel[tier]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className={muted}>Modelo comercial</span>
                    <select
                      className={field}
                      value={draft.pricing_mode ?? 'manual'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          pricing_mode: e.target.value as PricingMode,
                          monthly_price_eur:
                            e.target.value === 'free'
                              ? 0
                              : draft.monthly_price_eur,
                          yearly_price_eur:
                            e.target.value === 'free'
                              ? 0
                              : draft.yearly_price_eur,
                        })
                      }
                    >
                      <option value="free">Gratuito</option>
                      <option value="manual">Preço manual</option>
                      <option value="quote">Sob orçamento</option>
                    </select>
                  </label>
                  <label className="space-y-1.5 sm:col-span-2">
                    <span className={muted}>Descrição</span>
                    <textarea
                      rows={2}
                      className={field + ' py-3'}
                      value={draft.description ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, description: e.target.value })
                      }
                    />
                  </label>
                  {draft.pricing_mode === 'manual' ? (
                    <>
                      <label className="space-y-1.5">
                        <span className={muted}>Preço mensal (€)</span>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          step="0.01"
                          className={field}
                          value={draft.monthly_price_eur ?? ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              monthly_price_eur:
                                e.target.value === ''
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span className={muted}>Preço anual (€)</span>
                        <input
                          type="number"
                          min="0"
                          max="100000"
                          step="0.01"
                          className={field}
                          value={draft.yearly_price_eur ?? ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              yearly_price_eur:
                                e.target.value === ''
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    </>
                  ) : null}
                  <label className="space-y-1.5">
                    <span className={muted}>Ordem de apresentação</span>
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      className={field}
                      value={draft.display_order ?? 100}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          display_order: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <div className="flex flex-wrap items-end gap-4 pb-2">
                    <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={draft.is_public ?? true}
                        disabled={Boolean(draft.is_system)}
                        onChange={(e) =>
                          setDraft({ ...draft, is_public: e.target.checked })
                        }
                        className="size-4 accent-[#36E6A0] disabled:opacity-40"
                      />
                      Visível ao público
                    </label>
                    <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={draft.is_active ?? true}
                        disabled={Boolean(draft.is_system)}
                        onChange={(e) =>
                          setDraft({ ...draft, is_active: e.target.checked })
                        }
                        className="size-4 accent-[#36E6A0] disabled:opacity-40"
                      />
                      Ativa
                    </label>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {draft.id && !draft.is_system ? (
                    <button
                      type="button"
                      onClick={() => {
                        const p = catalog?.plans.find(
                          (item) => item.id === draft.id,
                        );
                        if (p) void archivePlan(p);
                      }}
                      disabled={saving}
                      className="mr-auto inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[#FDA4A4] hover:bg-[#202020]"
                    >
                      <Archive className="size-3.5" />
                      Deixar de vender
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void savePlan()}
                    disabled={
                      saving || !draft.name?.trim() || !draft.slug?.trim()
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] disabled:opacity-50"
                  >
                    <Save className="size-4" />
                    {saving ? 'A guardar…' : 'Guardar oferta'}
                  </button>
                </div>
              </section>
            ) : null}

            <section className={surface + ''}>
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Características comerciais da oferta
                  </h3>
                  <p className={muted + ' mt-1'}>
                    {selectedPlan
                      ? 'A editar “' + selectedPlan.name + '”.'
                      : 'Escolhe uma oferta para gerir as características.'}
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {characteristics.length}/40 características · podes
                    adicionar, editar e remover antes de guardar.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!selectedPlan || characteristics.length >= 40}
                  onClick={() =>
                    setCharacteristics((items) => [
                      ...items,
                      {
                        label: '',
                        description: '',
                        feature_key: null,
                        included: true,
                        display_order: items.length * 10,
                      },
                    ])
                  }
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-40"
                >
                  <Plus className="size-3.5" />
                  Adicionar característica
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {characteristics.map((item, index) => (
                  <div
                    key={index}
                    className="silentra-tile grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.85fr)_auto]"
                  >
                    <div className="space-y-2">
                      <input
                        className={field}
                        aria-label="Título da característica"
                        placeholder="Título da característica"
                        value={item.label}
                        onChange={(e) =>
                          setCharacteristics((items) =>
                            items.map((row, i) =>
                              i === index
                                ? { ...row, label: e.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      <input
                        className={field}
                        aria-label="Descrição da característica"
                        placeholder="Descrição opcional"
                        value={item.description}
                        onChange={(e) =>
                          setCharacteristics((items) =>
                            items.map((row, i) =>
                              i === index
                                ? { ...row, description: e.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <select
                        className={field}
                        aria-label="Capacidade técnica associada"
                        value={item.feature_key ?? ''}
                        onChange={(e) =>
                          setCharacteristics((items) =>
                            items.map((row, i) =>
                              i === index
                                ? {
                                    ...row,
                                    feature_key: e.target.value || null,
                                  }
                                : row,
                            ),
                          )
                        }
                      >
                        <option value="">
                          Sem capacidade técnica associada
                        </option>
                        {(catalog?.features ?? []).map((feature) => (
                          <option
                            key={feature.feature_key}
                            value={feature.feature_key}
                          >
                            {feature.label}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={(e) =>
                            setCharacteristics((items) =>
                              items.map((row, i) =>
                                i === index
                                  ? { ...row, included: e.target.checked }
                                  : row,
                              ),
                            )
                          }
                          className="size-4 accent-[#36E6A0]"
                        />
                        Incluída na oferta
                      </label>
                    </div>
                    <button
                      type="button"
                      aria-label="Remover característica"
                      onClick={() =>
                        setCharacteristics((items) =>
                          items.filter((_, i) => i !== index),
                        )
                      }
                      className="flex size-11 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[#FDA4A4]"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
                {!characteristics.length ? (
                  <p className={muted + 'silentra-tile text-center'}>
                    Ainda não há características nesta oferta.
                  </p>
                ) : null}
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className={muted}>
                  Estas características aparecem na apresentação comercial do
                  plano e podem ser removidas ou reordenadas. Não ativam
                  funcionalidades automaticamente: o acesso real continua a ser
                  determinado pela matriz técnica Free, Pro ou Enterprise e pelo
                  código da plataforma.
                </p>
                <button
                  type="button"
                  disabled={!selectedPlan || saving}
                  onClick={() => void saveCharacteristics()}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] disabled:opacity-50"
                >
                  <Save className="size-4" />
                  Guardar características
                </button>
              </div>
            </section>
          </div>
        </div>
      ) : (
        <section className={surface + ' overflow-hidden'}>
          <div className="border-b border-[var(--border-subtle)] p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Matriz de capacidades técnicas
            </h3>
            <p className={muted + ' mt-1'}>
              Estas definições afetam os acessos aplicados no servidor a todas
              as barbearias com o perfil correspondente.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {tiers.map((tier) => (
                <div key={tier} className="silentra-tile">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {tierLabel[tier]}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className={muted}>Profissionais</span>
                      <input
                        type="number"
                        min="0"
                        className={field}
                        placeholder="Ilimitado"
                        value={matrix[tier].limits.barbers ?? ''}
                        onChange={(e) =>
                          updateProfileLimit(tier, 'barbers', e.target.value)
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <span className={muted}>Localizações</span>
                      <input
                        type="number"
                        min="0"
                        className={field}
                        placeholder="Ilimitado"
                        value={matrix[tier].limits.locations ?? ''}
                        onChange={(e) =>
                          updateProfileLimit(tier, 'locations', e.target.value)
                        }
                      />
                    </label>
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    Campo vazio = ilimitado.
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {groupedFeatures.map(([category, items]) => (
              <div key={category}>
                <div className="bg-[#202020] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)]">
                  {category}
                </div>
                {items.map((feature) => (
                  <div
                    key={feature.feature_key}
                    className="grid grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)] items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_repeat(3,6rem)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {feature.label}
                      </p>
                      <p className="truncate text-sm text-[var(--text-secondary)]">
                        {feature.feature_key}
                      </p>
                    </div>
                    {tiers.map((tier) => (
                      <label
                        key={tier}
                        className="flex min-h-11 items-center justify-center gap-1.5 text-sm text-[var(--text-secondary)]"
                      >
                        <input
                          type="checkbox"
                          aria-label={feature.label + ' — ' + tierLabel[tier]}
                          checked={
                            matrix[tier].features[feature.feature_key] ?? false
                          }
                          onChange={(e) =>
                            updateProfileFeature(
                              tier,
                              feature.feature_key,
                              e.target.checked,
                            )
                          }
                          className="size-4 accent-[#36E6A0]"
                        />
                        <span className="hidden sm:inline">
                          {tierLabel[tier]}
                        </span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className={muted + ' max-w-2xl'}>
              Alterações no perfil afetam todos os clientes desse nível. Revê os
              acessos antes de guardar e testa as operações no preview.
            </p>
            <button
              type="button"
              onClick={() => void saveMatrix()}
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] disabled:opacity-50"
            >
              <Save className="size-4" />
              {saving ? 'A guardar…' : 'Guardar matriz'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
