'use client';

import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Users,
  ChevronRight,
  Lock,
  Plus,
  Tag,
  UserPlus,
  Sparkles,
  ArrowRight,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

type ClientRow = {
  id: string;
  name_complete: string;
  email?: string | null;
  num_phone?: string | null;
};
type TagRow = { id: string; name: string; color?: string | null };

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token)
    throw new Error('Your session expired. Please sign in again.');
  return { Authorization: `Bearer ${session.access_token}` };
}

export default function CRMPage() {
  const { t, locale } = useLanguage();
  const confirm = useDashboardConfirm();
  const { hasFeature, loading: billingLoading } = useFeatureAccess();
  const allowed = hasFeature('advanced_crm');
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [selectedTagId, setSelectedTagId] = useState('');
  const [loading, setLoading] = useState(true);
  const [newTag, setNewTag] = useState('');
  const [newTagColor, setNewTagColor] = useState('#10b981');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState('');
  const [editingTagColor, setEditingTagColor] = useState('#10b981');
  const [creatingTag, setCreatingTag] = useState(false);

  useEffect(() => {
    if (billingLoading || !allowed) return;
    let cancelled = false;
    const load = async () => {
      try {
        const headers = await authHeaders();
        const [clientsRes, tagsRes, tagAssignmentsRes] = await Promise.all([
          fetch(
            `/api/crm/clients?limit=100&search=${encodeURIComponent(search)}`,
            { headers, cache: 'no-store' },
          ),
          fetch('/api/crm/tags', { headers, cache: 'no-store' }),
          selectedTagId
            ? fetch(
                `/api/crm/tags?tagId=${encodeURIComponent(selectedTagId)}`,
                {
                  headers,
                  cache: 'no-store',
                },
              )
            : Promise.resolve(null),
        ]);
        if (
          !clientsRes.ok ||
          !tagsRes.ok ||
          (tagAssignmentsRes && !tagAssignmentsRes.ok)
        ) {
          throw new Error(t('crm.loadFailed'));
        }
        const clientsJson = await clientsRes.json();
        const tagsJson = await tagsRes.json();
        const tagAssignments = tagAssignmentsRes
          ? await tagAssignmentsRes.json()
          : null;
        if (!cancelled) {
          const assignedClientIds = new Set<string>(
            tagAssignments?.clientIds ?? [],
          );
          setClients(
            selectedTagId
              ? (clientsJson.clients ?? []).filter((client: ClientRow) =>
                  assignedClientIds.has(client.id),
                )
              : (clientsJson.clients ?? []),
          );
          setTags(tagsJson.tags ?? []);
        }
      } catch (error) {
        if (!cancelled)
          toast.error(
            error instanceof Error ? error.message : t('crm.loadClientsFailed'),
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allowed, billingLoading, search, selectedTagId, t]);

  async function handleCreateTag(event: React.FormEvent) {
    event.preventDefault();
    if (!newTag.trim()) return;
    setCreatingTag(true);
    try {
      const headers = {
        ...(await authHeaders()),
        'Content-Type': 'application/json',
      };
      const response = await fetch('/api/crm/tags', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: newTag.trim(), color: newTagColor }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? t('crm.tagCreateFailed'));
      setTags((current) =>
        [...current, json.tag].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewTag('');
      setNewTagColor('#10b981');
      toast.success(t('crm.tagCreated'));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('crm.tagCreateFailed'),
      );
    } finally {
      setCreatingTag(false);
    }
  }

  async function handleUpdateTag(event: React.FormEvent) {
    event.preventDefault();
    if (!editingTagId || !editingTagName.trim()) return;
    try {
      const headers = {
        ...(await authHeaders()),
        'Content-Type': 'application/json',
      };
      const response = await fetch('/api/crm/tags', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          id: editingTagId,
          name: editingTagName.trim(),
          color: editingTagColor,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? t('crm.tagCreateFailed'));
      setTags((current) =>
        current
          .map((tag) => (tag.id === editingTagId ? json.tag : tag))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingTagId(null);
      toast.success(locale === 'pt' ? 'Etiqueta atualizada.' : 'Tag updated.');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('crm.tagCreateFailed'),
      );
    }
  }

  async function handleDeleteTag(tag: TagRow) {
    const confirmed = await confirm({
      title: locale === 'pt' ? 'Eliminar etiqueta?' : 'Delete tag?',
      description:
        locale === 'pt'
          ? `Eliminar “${tag.name}” também remove esta etiqueta dos clientes associados.`
          : `Deleting “${tag.name}” also removes it from assigned customers.`,
      confirmLabel: locale === 'pt' ? 'Eliminar' : 'Delete',
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      const headers = await authHeaders();
      const response = await fetch(
        `/api/crm/tags?tagId=${encodeURIComponent(tag.id)}`,
        { method: 'DELETE', headers },
      );
      const json = await response.json();
      if (!response.ok) throw new Error(json.error ?? t('crm.tagCreateFailed'));
      setTags((current) => current.filter((item) => item.id !== tag.id));
      if (selectedTagId === tag.id) setSelectedTagId('');
      toast.success(locale === 'pt' ? 'Etiqueta eliminada.' : 'Tag deleted.');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('crm.tagCreateFailed'),
      );
    }
  }

  const hasSearch = search.trim().length > 0;
  const hasTagFilter = selectedTagId.length > 0;
  const emptyTitle =
    hasSearch || hasTagFilter
      ? t('crm.noCustomerFound')
      : t('crm.baseStartsHere');
  const emptyDescription =
    hasSearch || hasTagFilter ? t('crm.trySearch') : t('crm.autoPopulate');
  const clientCountLabel = useMemo(
    () =>
      `${clients.length} ${t(clients.length === 1 ? 'crm.customerSingular' : 'crm.customerPlural')}`,
    [clients.length],
  );

  if (billingLoading) return <div className="min-h-screen bg-background" />;
  if (!allowed)
    return (
      <div className="min-h-screen bg-background px-4 py-24 text-foreground">
        <div className="mx-auto max-w-2xl">
          <Card className="border-white/10 bg-white/[0.03]">
            <CardContent className="flex flex-col items-center gap-5 py-16 text-center">
              <div className="rounded-2xl bg-primary/10 p-4 text-primary">
                <Lock className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold">{t('crm.title')}</h1>
                <FeaturePlanBadge feature="advanced_crm" />
                <p className="mt-2 text-muted-foreground">
                  {t('crm.lockedDescription')}
                </p>
              </div>
              <Button asChild>
                <Link href="/plans">{t('crm.comparePlans')}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );

  return (
    <div className="min-h-screen bg-background px-4 py-20 text-foreground sm:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              {t('crm.relationship')}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              {t('crm.customers')}
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              {t('crm.subtitle')}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/dashboard">{t('crm.backDashboard')}</Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/agenda">
                <UserPlus className="mr-2 h-4 w-4" />
                {t('crm.newAppointment')}
              </Link>
            </Button>
          </div>
        </header>

        {!loading && clients.length === 0 && !hasSearch && (
          <section className="overflow-hidden rounded-3xl border border-primary/20 bg-primary/[0.05] p-5 sm:p-7">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                    {t('crm.noExtraWork')}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold">
                    {t('crm.noManualImport')}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                    {t('crm.autoCreateDescription')}
                  </p>
                </div>
              </div>
              <Button asChild className="shrink-0">
                <Link href="/dashboard/agenda">
                  {t('crm.firstAppointment')}{' '}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <Card className="border-white/10 bg-white/[0.03]">
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  {t('crm.customerBase')}{' '}
                  <span className="text-sm font-normal text-muted-foreground">
                    {clientCountLabel}
                  </span>
                </CardTitle>
              </div>
              <div className="mt-3">
                <label htmlFor="crm-tag-filter" className="sr-only">
                  {locale === 'pt'
                    ? 'Filtrar clientes por etiqueta'
                    : 'Filter customers by tag'}
                </label>
                <select
                  id="crm-tag-filter"
                  value={selectedTagId}
                  onChange={(event) => setSelectedTagId(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-zinc-200"
                >
                  <option value="">
                    {locale === 'pt' ? 'Todas as etiquetas' : 'All tags'}
                  </option>
                  {tags.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative mt-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('crm.searchPlaceholder')}
                  aria-label={t('crm.searchCustomers')}
                  className="min-h-[44px] pl-9 pr-9"
                />
                {hasSearch && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={t('crm.clearSearch')}
                    className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/10 hover:text-foreground"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3 py-6">
                  <div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                  <div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                  <div className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                </div>
              ) : clients.length === 0 ? (
                <div className="py-12 text-center">
                  <Users className="mx-auto h-7 w-7 text-muted-foreground/50" />
                  <p className="mt-3 font-medium">{emptyTitle}</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                    {emptyDescription}
                  </p>
                  {hasSearch && (
                    <Button
                      variant="outline"
                      onClick={() => setSearch('')}
                      className="mt-4"
                    >
                      {t('crm.clearSearch')}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-white/10">
                  {clients.map((client) => (
                    <Link
                      key={client.id}
                      href={`/dashboard/crm/${client.id}`}
                      className="group flex min-h-[72px] items-center justify-between gap-4 py-4 transition hover:bg-white/[0.03] md:px-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                          {client.name_complete.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {client.name_complete}
                          </p>
                          <p className="truncate text-sm text-muted-foreground">
                            {client.email ||
                              client.num_phone ||
                              t('crm.noContact')}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="h-fit border-white/10 bg-white/[0.03]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tag className="h-5 w-5" />
                {t('crm.tags')}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {t('crm.tagsDescription')}
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateTag} className="flex flex-col gap-2">
                <div className="flex min-w-0 gap-2">
                  <Input
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    maxLength={80}
                    placeholder={t('crm.tagPlaceholder')}
                    aria-label={t('crm.newTagName')}
                    className="min-h-[44px] min-w-0 flex-1"
                  />
                  <input
                    type="color"
                    value={newTagColor}
                    onChange={(event) => setNewTagColor(event.target.value)}
                    aria-label={
                      locale === 'pt' ? 'Cor da nova etiqueta' : 'New tag color'
                    }
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-zinc-950 p-1"
                  />
                  <Button
                    type="submit"
                    disabled={creatingTag || !newTag.trim()}
                    className="min-h-[44px] shrink-0"
                  >
                    {creatingTag ? t('crm.creating') : t('crm.add')}
                  </Button>
                </div>
              </form>
              <div className="mt-4 space-y-2">
                {tags.length ? (
                  tags.map((tag) => (
                    <div
                      key={tag.id}
                      className="flex min-w-0 items-center gap-2"
                    >
                      {editingTagId === tag.id ? (
                        <form
                          onSubmit={handleUpdateTag}
                          className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                        >
                          <Input
                            value={editingTagName}
                            onChange={(event) =>
                              setEditingTagName(event.target.value)
                            }
                            maxLength={80}
                            aria-label={
                              locale === 'pt' ? 'Nome da etiqueta' : 'Tag name'
                            }
                            className="min-h-10 min-w-0 flex-1"
                          />
                          <input
                            type="color"
                            value={editingTagColor}
                            onChange={(event) =>
                              setEditingTagColor(event.target.value)
                            }
                            aria-label={
                              locale === 'pt' ? 'Cor da etiqueta' : 'Tag color'
                            }
                            className="h-10 w-10 cursor-pointer rounded-lg border border-white/10 bg-zinc-950 p-1"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={!editingTagName.trim()}
                          >
                            {t('common.save')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingTagId(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                        </form>
                      ) : (
                        <>
                          <span
                            className="min-w-0 flex-1 truncate rounded-full border px-3 py-2 text-xs"
                            style={{
                              color: tag.color || undefined,
                              borderColor:
                                tag.color || 'rgba(255,255,255,0.12)',
                              backgroundColor: tag.color
                                ? `${tag.color}18`
                                : 'rgba(255,255,255,0.04)',
                            }}
                          >
                            {tag.name}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-10 shrink-0"
                            aria-label={
                              locale === 'pt'
                                ? `Editar etiqueta ${tag.name}`
                                : `Edit tag ${tag.name}`
                            }
                            onClick={() => {
                              setEditingTagId(tag.id);
                              setEditingTagName(tag.name);
                              setEditingTagColor(tag.color || '#10b981');
                            }}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-10 shrink-0 text-red-300 hover:text-red-200"
                            aria-label={
                              locale === 'pt'
                                ? `Eliminar etiqueta ${tag.name}`
                                : `Delete tag ${tag.name}`
                            }
                            onClick={() => void handleDeleteTag(tag)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs leading-5 text-muted-foreground">
                    {t('crm.noTags')}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
