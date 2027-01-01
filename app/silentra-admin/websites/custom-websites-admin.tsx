'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ExternalLink,
  Globe2,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

type WebsiteStatus =
  | 'requested'
  | 'contacted'
  | 'in_progress'
  | 'review'
  | 'published'
  | 'rejected';
type WebsiteRequest = {
  id: string;
  barbershop_id: string;
  owner_user_id: string;
  shop_name: string;
  booking_slug: string;
  contact_email: string;
  desired_slug: string;
  brief: string;
  status: WebsiteStatus;
  public_slug: string | null;
  site_title: string | null;
  site_description: string | null;
  hero_image_url: string | null;
  primary_cta_label: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};
type AccessGrant = {
  barbershop_id: string;
  plan_at_grant: 'free' | 'pro';
  setup_fee_eur: number;
  monthly_fee_eur: number;
  reason: string;
  active: boolean;
  created_at: string;
  shop: { id: string; name: string; slug: string | null } | null;
};
type EditableRequest = {
  status: WebsiteStatus;
  publicSlug: string;
  siteTitle: string;
  siteDescription: string;
  heroImageUrl: string;
  primaryCtaLabel: string;
  adminNotes: string;
};
const STATUSES: { value: WebsiteStatus; label: string }[] = [
  { value: 'requested', label: 'Pedido recebido' },
  { value: 'contacted', label: 'Contacto iniciado' },
  { value: 'in_progress', label: 'Em desenvolvimento' },
  { value: 'review', label: 'A aguardar revisão' },
  { value: 'published', label: 'Publicado' },
  { value: 'rejected', label: 'Encerrado' },
];
const inputClass =
  'min-h-11 w-full min-w-0 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]';

function toEditable(item: WebsiteRequest): EditableRequest {
  return {
    status: item.status,
    publicSlug: item.public_slug ?? item.desired_slug,
    siteTitle: item.site_title ?? item.shop_name,
    siteDescription: item.site_description ?? '',
    heroImageUrl: item.hero_image_url ?? '',
    primaryCtaLabel: item.primary_cta_label ?? 'Marcar horário',
    adminNotes: item.admin_notes ?? '',
  };
}

export default function CustomWebsitesAdmin() {
  const [items, setItems] = useState<WebsiteRequest[]>([]);
  const [edits, setEdits] = useState<Record<string, EditableRequest>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [grantShopId, setGrantShopId] = useState('');
  const [grantPlan, setGrantPlan] = useState<'free' | 'pro'>('pro');
  const [grantMonthlyFee, setGrantMonthlyFee] = useState('4.99');
  const [grantReason, setGrantReason] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/silentra-admin/custom-websites', {
        cache: 'no-store',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(body.error || 'Não foi possível carregar os pedidos.');
      const data = Array.isArray(body.data)
        ? (body.data as WebsiteRequest[])
        : [];
      setItems(data);
      setEdits(
        Object.fromEntries(data.map((item) => [item.id, toEditable(item)])),
      );
      const accessResponse = await fetch(
        '/api/silentra-admin/custom-websites/access',
        { cache: 'no-store' },
      );
      const accessBody = await accessResponse.json().catch(() => ({}));
      if (!accessResponse.ok)
        throw new Error(
          accessBody.error || 'Não foi possível carregar as permissões.',
        );
      setGrants(
        Array.isArray(accessBody.data)
          ? (accessBody.data as AccessGrant[])
          : [],
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao carregar pedidos.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function change<K extends keyof EditableRequest>(
    id: string,
    key: K,
    value: EditableRequest[K],
  ) {
    setEdits((current) => ({
      ...current,
      [id]: { ...current[id], [key]: value },
    }));
  }

  async function changeGrantPlan(nextPlan: 'free' | 'pro') {
    setGrantPlan(nextPlan);
    setGrantMonthlyFee(nextPlan === 'pro' ? '4.99' : '6.99');
  }

  async function saveGrant(enabled: boolean, grant?: AccessGrant) {
    const barbershopId = grant?.barbershop_id ?? grantShopId.trim();
    const plan = grant?.plan_at_grant ?? grantPlan;
    const monthlyFee = grant?.monthly_fee_eur ?? Number(grantMonthlyFee);
    const reason = grant?.reason ?? grantReason.trim();
    if (!barbershopId) {
      toast.error(
        'Indica o ID da barbearia (visível nos detalhes dos pedidos ou na área de Barbearias da administração).',
      );
      return;
    }
    if (enabled && reason.length < 3) {
      toast.error(
        'Indica o motivo da concessão, por exemplo: pagamento do site confirmado.',
      );
      return;
    }
    setGrantBusy(true);
    try {
      const response = await fetch(
        '/api/silentra-admin/custom-websites/access',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            barbershopId,
            enabled,
            plan,
            monthlyFee,
            reason,
          }),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          body.error || 'Não foi possível atualizar a permissão.',
        );
      toast.success(
        enabled
          ? 'Acesso ao site próprio autorizado.'
          : 'Acesso ao site próprio revogado.',
      );
      setGrantShopId('');
      setGrantReason('');
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Erro ao atualizar a permissão.',
      );
    } finally {
      setGrantBusy(false);
    }
  }

  async function save(item: WebsiteRequest) {
    const edit = edits[item.id];
    if (!edit || savingId) return;
    setSavingId(item.id);
    try {
      const response = await fetch(
        `/api/silentra-admin/custom-websites/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            status: edit.status,
            publicSlug: edit.publicSlug,
            siteTitle: edit.siteTitle,
            siteDescription: edit.siteDescription,
            heroImageUrl: edit.heroImageUrl,
            primaryCtaLabel: edit.primaryCtaLabel,
            adminNotes: edit.adminNotes,
          }),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(body.error || 'Não foi possível guardar o pedido.');
      toast.success('Pedido de site atualizado.');
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao guardar alterações.',
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#101010] px-4 py-8 text-[var(--text-primary)] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/silentra-admin"
              className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="size-4" />
              Administração
            </Link>
            <h1 className="silentra-page-title">
              <Globe2 className="size-7 text-[var(--text-primary)]" />
              Sites personalizados
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">
              Gere pedidos de sites personalizados, contacto com o cliente,
              estado do projeto e publicação no caminho público
              /nome-da-barbearia.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-medium hover:bg-[#202020] disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </header>

        <section className="silentra-panel space-y-4">
          <div>
            <h2 className="mt-2 text-xl font-semibold text-[var(--text-primary)]">
              Autorizar sites para Free e Pro
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">
              Depois de confirmares a aquisição, concede aqui o acesso para Free
              e Pro sem alterar a subscrição. Free: criação 150 € + 6,99 €/mês.
              Pro: criação 150 € + 4,99 €/mês. Enterprise: ativação única de 50
              €, sem mensalidade adicional e com domínio Silentra incluído.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.7fr)]">
            <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
              ID da barbearia
              <input
                value={grantShopId}
                onChange={(event) => setGrantShopId(event.target.value)}
                placeholder="UUID da barbearia"
                className={inputClass}
              />
            </label>
            <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
              Plano atual
              <select
                value={grantPlan}
                onChange={(event) =>
                  void changeGrantPlan(event.target.value as 'free' | 'pro')
                }
                className={inputClass}
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
              Mensalidade (€)
              <input
                type="number"
                min="0"
                max="99.99"
                step="0.01"
                value={grantMonthlyFee}
                onChange={(event) => setGrantMonthlyFee(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
            Motivo / confirmação da aquisição
            <textarea
              value={grantReason}
              onChange={(event) => setGrantReason(event.target.value)}
              minLength={3}
              maxLength={1000}
              rows={2}
              placeholder="Ex.: pagamento inicial de 150 € confirmado em 17/10/2026."
              className={inputClass}
            />
          </label>
          <button
            type="button"
            onClick={() => void saveGrant(true)}
            disabled={grantBusy || loading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] hover:bg-primary/85 disabled:opacity-50"
          >
            {grantBusy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            Conceder acesso
          </button>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Permissões registadas (
              {grants.filter((grant) => grant.active).length} ativas)
            </h3>
            {grants.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Ainda não existem permissões concedidas.
              </p>
            ) : (
              grants.map((grant) => (
                <div
                  key={grant.barbershop_id}
                  className="silentra-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--text-primary)]">
                      {grant.shop?.name ?? 'Barbearia sem nome'}{' '}
                      <span className="text-sm text-[var(--text-secondary)]">
                        · {grant.plan_at_grant.toUpperCase()}
                      </span>
                    </p>
                    <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                      {grant.barbershop_id}
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      Criação:{' '}
                      {grant.setup_fee_eur.toLocaleString('pt-PT', {
                        style: 'currency',
                        currency: 'EUR',
                      })}{' '}
                      · Mensalidade:{' '}
                      {grant.monthly_fee_eur.toLocaleString('pt-PT', {
                        style: 'currency',
                        currency: 'EUR',
                      })}{' '}
                      · {grant.active ? 'Ativa' : 'Revogada'}
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {grant.reason}
                    </p>
                  </div>
                  {grant.active && (
                    <button
                      type="button"
                      onClick={() => void saveGrant(false, grant)}
                      disabled={grantBusy}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm text-[#FDA4A4] hover:bg-[#202020] disabled:opacity-50"
                    >
                      Revogar acesso
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="silentra-panel">
            <p className="text-sm text-[var(--text-secondary)]">
              Total de pedidos
            </p>
            <p className="mt-2 text-2xl font-semibold">{items.length}</p>
          </div>
          <div className="silentra-panel">
            <p className="text-sm text-[var(--text-secondary)]">Em aberto</p>
            <p className="mt-2 text-2xl font-semibold">
              {
                items.filter((item) =>
                  ['requested', 'contacted', 'in_progress', 'review'].includes(
                    item.status,
                  ),
                ).length
              }
            </p>
          </div>
          <div className="silentra-panel">
            <p className="text-sm text-[var(--text-secondary)]">Publicados</p>
            <p className="mt-2 text-2xl font-semibold">
              {items.filter((item) => item.status === 'published').length}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-56 items-center justify-center text-sm text-[var(--text-secondary)]">
            <Loader2 className="mr-2 size-5 animate-spin" />A carregar pedidos…
          </div>
        ) : items.length === 0 ? (
          <div className="silentra-empty">
            <Globe2 className="mx-auto size-8 text-[var(--text-secondary)]" />
            <h2 className="mt-4 font-semibold">Ainda não existem pedidos</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Quando um cliente autorizado pedir um site, o projeto aparece
              aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {items.map((item) => {
              const edit = edits[item.id] ?? toEditable(item);
              return (
                <article
                  key={item.id}
                  className="silentra-panel silentra-panel-flush"
                >
                  <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                        {item.shop_name}
                      </h2>
                      <p className="mt-1 break-all text-sm text-[var(--text-secondary)]">
                        Pedido {item.id} ·{' '}
                        {new Date(item.created_at).toLocaleString('pt-PT')}
                      </p>
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        URL pretendido:{' '}
                        <span className="text-[var(--text-primary)]">
                          /site/{item.desired_slug}
                        </span>
                      </p>
                    </div>
                    <a
                      href={`mailto:${encodeURIComponent(item.contact_email)}?subject=${encodeURIComponent(`Site personalizado — ${item.shop_name}`)}`}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm hover:bg-[#202020]"
                    >
                      <Mail className="size-4" />
                      {item.contact_email}
                    </a>
                  </div>
                  <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <section className="min-w-0 space-y-4">
                      <h3 className="text-sm font-semibold text-[var(--text-secondary)]">
                        Brief do cliente
                      </h3>
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-primary)]">
                        {item.brief}
                      </p>
                      <div className="silentra-tile text-sm text-[var(--text-secondary)]">
                        Barbearia ID:{' '}
                        <span className="break-all text-[var(--text-secondary)]">
                          {item.barbershop_id}
                        </span>
                        <br />
                        Booking atual:{' '}
                        <span className="text-[var(--text-secondary)]">
                          /barbershops/{item.booking_slug}
                        </span>
                      </div>
                    </section>
                    <section className="min-w-0 space-y-4">
                      <h3 className="text-sm font-semibold text-[var(--text-secondary)]">
                        Estado e publicação
                      </h3>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Estado do projeto
                        <select
                          value={edit.status}
                          onChange={(event) =>
                            change(
                              item.id,
                              'status',
                              event.target.value as WebsiteStatus,
                            )
                          }
                          className={inputClass}
                        >
                          {STATUSES.map((status) => (
                            <option key={status.value} value={status.value}>
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Caminho público (sem /)
                        <input
                          value={edit.publicSlug}
                          onChange={(event) =>
                            change(item.id, 'publicSlug', event.target.value)
                          }
                          placeholder={item.desired_slug}
                          className={inputClass}
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Título do site
                        <input
                          value={edit.siteTitle}
                          onChange={(event) =>
                            change(item.id, 'siteTitle', event.target.value)
                          }
                          maxLength={120}
                          className={inputClass}
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Descrição / subtítulo
                        <textarea
                          value={edit.siteDescription}
                          onChange={(event) =>
                            change(
                              item.id,
                              'siteDescription',
                              event.target.value,
                            )
                          }
                          rows={3}
                          maxLength={500}
                          className={inputClass}
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Imagem principal (URL HTTPS)
                        <input
                          value={edit.heroImageUrl}
                          onChange={(event) =>
                            change(item.id, 'heroImageUrl', event.target.value)
                          }
                          placeholder="https://…"
                          className={inputClass}
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Texto do botão principal
                        <input
                          value={edit.primaryCtaLabel}
                          onChange={(event) =>
                            change(
                              item.id,
                              'primaryCtaLabel',
                              event.target.value,
                            )
                          }
                          maxLength={40}
                          className={inputClass}
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm text-[var(--text-secondary)]">
                        Notas internas
                        <textarea
                          value={edit.adminNotes}
                          onChange={(event) =>
                            change(item.id, 'adminNotes', event.target.value)
                          }
                          rows={2}
                          maxLength={2000}
                          className={inputClass}
                        />
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        {item.status === 'published' && item.public_slug ? (
                          <Link
                            href={`/site/${encodeURIComponent(item.public_slug)}`}
                            target="_blank"
                            className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-primary)] hover:text-[var(--text-primary)]"
                          >
                            Ver site <ExternalLink className="size-4" />
                          </Link>
                        ) : (
                          <span className="text-sm leading-5 text-[var(--text-secondary)]">
                            Para publicar, define o caminho, título e descrição.
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void save(item)}
                          disabled={savingId !== null}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] hover:bg-primary/85 disabled:opacity-50"
                        >
                          {savingId === item.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Save className="size-4" />
                          )}
                          Guardar alterações
                        </button>
                      </div>
                    </section>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
