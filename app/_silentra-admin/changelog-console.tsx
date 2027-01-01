'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CalendarClock,
  Check,
  ExternalLink,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react';

type Category = 'feature' | 'improvement' | 'fix' | 'security' | 'announcement';
type Status = 'draft' | 'scheduled' | 'published' | 'archived';
type Entry = {
  id: string;
  slug: string;
  title_pt: string;
  title_en: string | null;
  excerpt_pt: string;
  excerpt_en: string | null;
  content_pt: string;
  content_en: string | null;
  category: Category;
  status: Status;
  featured: boolean;
  scheduled_at: string | null;
  published_at: string | null;
  source_commit_sha: string | null;
  source_commit_url: string | null;
  source_commit_message: string | null;
  updated_at: string;
};
type Draft = Omit<Entry, 'id' | 'updated_at'>;
const emptyDraft: Draft = {
  slug: '',
  title_pt: '',
  title_en: '',
  excerpt_pt: '',
  excerpt_en: '',
  content_pt: '',
  content_en: '',
  category: 'feature',
  status: 'draft',
  featured: false,
  scheduled_at: null,
  published_at: null,
  source_commit_sha: null,
  source_commit_url: null,
  source_commit_message: null,
};
const categoryLabels: Record<Category, string> = {
  feature: 'Nova funcionalidade',
  improvement: 'Melhoria',
  fix: 'Correção',
  security: 'Segurança',
  announcement: 'Anúncio',
};
const statusLabels: Record<Status, string> = {
  draft: 'Rascunho',
  scheduled: 'Agendada',
  published: 'Publicada',
  archived: 'Arquivada',
};

export default function ChangelogConsole() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/changelog', {
        cache: 'no-store',
      });
      const payload = await response.json();
      if (!response.ok || !Array.isArray(payload.entries))
        throw new Error(
          payload.error || 'Não foi possível carregar o changelog.',
        );
      setEntries(payload.entries);
      setSelected((current) =>
        current
          ? (payload.entries.find((item: Entry) => item.id === current.id) ??
            null)
          : null,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar as publicações.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const edit = (entry: Entry) => {
    setSelected(entry);
    setDraft({
      slug: entry.slug,
      title_pt: entry.title_pt,
      title_en: entry.title_en ?? '',
      excerpt_pt: entry.excerpt_pt,
      excerpt_en: entry.excerpt_en ?? '',
      content_pt: entry.content_pt,
      content_en: entry.content_en ?? '',
      category: entry.category,
      status: entry.status,
      featured: entry.featured,
      scheduled_at: entry.scheduled_at,
      published_at: entry.published_at,
      source_commit_sha: entry.source_commit_sha,
      source_commit_url: entry.source_commit_url,
      source_commit_message: entry.source_commit_message,
    });
    setNotice(null);
    setError(null);
  };

  const newEntry = () => {
    setSelected(null);
    setDraft(emptyDraft);
    setNotice(null);
    setError(null);
  };

  const save = async (status: Status = draft.status) => {
    if (
      !draft.title_pt.trim() ||
      !draft.excerpt_pt.trim() ||
      !draft.content_pt.trim()
    ) {
      setError(
        'Preenche o título, resumo e descrição em português antes de guardar.',
      );
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = { ...draft, status };
      const response = await fetch(
        selected
          ? `/api/silentra-admin/changelog/${selected.id}`
          : '/api/silentra-admin/changelog',
        {
          method: selected ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.ok)
        throw new Error(
          result.error || 'Não foi possível guardar a atualização.',
        );
      setNotice(
        status === 'published'
          ? 'Atualização publicada.'
          : status === 'scheduled'
            ? 'Publicação agendada.'
            : 'Rascunho guardado.',
      );
      setSelected(result.entry);
      setDraft({
        slug: result.entry.slug,
        title_pt: result.entry.title_pt,
        title_en: result.entry.title_en ?? '',
        excerpt_pt: result.entry.excerpt_pt,
        excerpt_en: result.entry.excerpt_en ?? '',
        content_pt: result.entry.content_pt,
        content_en: result.entry.content_en ?? '',
        category: result.entry.category,
        status: result.entry.status,
        featured: result.entry.featured,
        scheduled_at: result.entry.scheduled_at,
        published_at: result.entry.published_at,
        source_commit_sha: result.entry.source_commit_sha,
        source_commit_url: result.entry.source_commit_url,
        source_commit_message: result.entry.source_commit_message,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar.');
    } finally {
      setSaving(false);
    }
  };

  const archive = async () => {
    if (
      !selected ||
      !window.confirm(
        'Arquivar esta atualização? Deixará de aparecer na página pública.',
      )
    )
      return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/silentra-admin/changelog/${selected.id}`,
        { method: 'DELETE' },
      );
      const payload = await response.json();
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível arquivar.');
      setNotice('Atualização arquivada.');
      newEntry();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao arquivar.');
    } finally {
      setSaving(false);
    }
  };

  const importGithub = async () => {
    setImporting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        '/api/silentra-admin/changelog/github-import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        },
      );
      const payload = await response.json();
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || 'Não foi possível importar os commits.',
        );
      setNotice(payload.message || 'Importação concluída.');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao importar do GitHub.',
      );
    } finally {
      setImporting(false);
    }
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <section className="space-y-5">
      <div className="silentra-panel">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Silentra Updates
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-5 text-[var(--text-secondary)]">
              Importa commits da main e cria rascunhos para revisão editorial.
              Completa sempre o impacto para os barbeiros antes de publicar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void importGithub()}
            disabled={importing}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-50"
          >
            <GitBranch className="size-4" />
            {importing ? 'A importar…' : 'Importar do GitHub'}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-sm text-[var(--text-secondary)]">
          <span className="">
            {entries.filter((item) => item.status === 'draft').length} rascunhos
          </span>
          <span className="">
            {entries.filter((item) => item.status === 'scheduled').length}{' '}
            agendadas
          </span>
          <span className="">
            {entries.filter((item) => item.status === 'published').length}{' '}
            publicadas
          </span>
          <a
            href="/changelog"
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-[var(--text-primary)] hover:text-[var(--text-primary)]"
          >
            Ver página pública <ExternalLink className="size-3" />
          </a>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className="silentra-tile text-sm text-[var(--text-primary)]"
        >
          {notice}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
          {error}
        </div>
      ) : null}

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(280px,.8fr)_minmax(0,1.4fr)]">
        <div className="silentra-panel min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Histórico e rascunhos
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Seleciona uma entrada para editar.
              </p>
            </div>
            <button
              type="button"
              onClick={newEntry}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--silentra-radius-control)] px-3 text-sm font-semibold bg-[#36E6A0] text-[#101010] hover:bg-[#9AF2C7]"
            >
              <Plus className="size-3.5" /> Nova
            </button>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw
              className={`size-3.5 ${loading ? 'animate-spin' : ''}`}
            />{' '}
            Atualizar lista
          </button>
          <div className="mt-3 max-h-[720px] space-y-2 overflow-y-auto pr-1">
            {entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => edit(entry)}
                aria-pressed={selected?.id === entry.id}
                className={`w-full rounded-xl border p-3 text-left transition ${selected?.id === entry.id ? 'border-[#F5F5F5] bg-[#202020]' : 'border-[var(--border-subtle)] bg-[#101010] hover:bg-[#202020]'}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm text-[var(--text-secondary)]">
                    {statusLabels[entry.status]}
                  </span>
                  <span className="text-sm text-[var(--text-secondary)]">
                    {categoryLabels[entry.category]}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold text-[var(--text-primary)]">
                  {entry.title_pt}
                </p>
                {entry.source_commit_sha ? (
                  <p className="mt-1 font-mono text-sm text-[var(--text-secondary)]">
                    GitHub · {entry.source_commit_sha.slice(0, 8)}
                  </p>
                ) : null}
              </button>
            ))}
            {!loading && entries.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                Ainda não existem entradas. Importa commits ou cria a primeira
                publicação.
              </p>
            ) : null}
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--text-secondary)]">
                <Loader2 className="size-4 animate-spin" /> A carregar…
              </div>
            ) : null}
          </div>
        </div>

        <div className="silentra-panel min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">
                {selected ? 'Editar atualização' : 'Nova atualização'}
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                O conteúdo em português é obrigatório. O inglês é opcional.
              </p>
            </div>
            {selected?.source_commit_url ? (
              <a
                href={selected.source_commit_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Commit de origem <ExternalLink className="size-3" />
              </a>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-sm text-[var(--text-secondary)]">
                Título (PT-PT)
              </span>
              <input
                value={draft.title_pt}
                onChange={(e) => set('title_pt', e.target.value)}
                maxLength={140}
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm text-[var(--text-secondary)]">
                Título (EN)
              </span>
              <input
                value={draft.title_en ?? ''}
                onChange={(e) => set('title_en', e.target.value)}
                maxLength={140}
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm text-[var(--text-secondary)]">
                Resumo (PT-PT)
              </span>
              <textarea
                value={draft.excerpt_pt}
                onChange={(e) => set('excerpt_pt', e.target.value)}
                maxLength={280}
                rows={2}
                className="w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm text-[var(--text-secondary)]">
                Resumo (EN)
              </span>
              <textarea
                value={draft.excerpt_en ?? ''}
                onChange={(e) => set('excerpt_en', e.target.value)}
                maxLength={280}
                rows={2}
                className="w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm text-[var(--text-secondary)]">
                Descrição completa (PT-PT)
              </span>
              <textarea
                value={draft.content_pt}
                onChange={(e) => set('content_pt', e.target.value)}
                maxLength={12000}
                rows={8}
                className="w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-3 text-sm leading-6 text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm text-[var(--text-secondary)]">
                Descrição completa (EN)
              </span>
              <textarea
                value={draft.content_en ?? ''}
                onChange={(e) => set('content_en', e.target.value)}
                maxLength={12000}
                rows={6}
                className="w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-3 text-sm leading-6 text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm text-[var(--text-secondary)]">
                Categoria
              </span>
              <select
                value={draft.category}
                onChange={(e) => set('category', e.target.value as Category)}
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#151519] px-3 text-sm text-[var(--text-primary)]"
              >
                {Object.entries(categoryLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-sm text-[var(--text-secondary)]">
                Slug público (opcional)
              </span>
              <input
                value={draft.slug}
                onChange={(e) => set('slug', e.target.value)}
                placeholder="gerado-a-partir-do-titulo"
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
            <p className="text-sm leading-5 text-[var(--text-secondary)] sm:col-span-2">
              No plano atual, as publicações agendadas são verificadas
              diariamente às 00:00 UTC e podem ficar visíveis até 24 horas
              depois da hora escolhida.
            </p>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm text-[var(--text-secondary)]">
                Data de publicação (para agendar)
              </span>
              <input
                type="datetime-local"
                value={
                  draft.scheduled_at
                    ? new Date(
                        new Date(draft.scheduled_at).getTime() -
                          new Date(draft.scheduled_at).getTimezoneOffset() *
                            60000,
                      )
                        .toISOString()
                        .slice(0, 16)
                    : ''
                }
                onChange={(e) =>
                  set(
                    'scheduled_at',
                    e.target.value
                      ? new Date(e.target.value).toISOString()
                      : null,
                  )
                }
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
              />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={draft.featured}
              onChange={(e) => set('featured', e.target.checked)}
              className="size-4 accent-[#36E6A0]"
            />{' '}
            Destacar no topo do histórico público
          </label>
          {draft.source_commit_message ? (
            <details className="silentra-tile">
              <summary className="cursor-pointer text-sm text-[var(--text-secondary)]">
                Ver mensagem original do commit (uso interno)
              </summary>
              <pre className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-[var(--text-secondary)]">
                {draft.source_commit_message}
              </pre>
            </details>
          ) : null}
          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save('draft')}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-4 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}{' '}
              Guardar rascunho
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save('scheduled')}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50"
            >
              <CalendarClock className="size-3.5" /> Agendar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save('published')}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] disabled:opacity-50"
            >
              <Send className="size-3.5" /> Publicar agora
            </button>
            {selected ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void archive()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-4 text-sm text-[#FDA4A4] disabled:opacity-50"
              >
                <Archive className="size-3.5" /> Arquivar
              </button>
            ) : null}
          </div>
          <p className="text-sm leading-5 text-[var(--text-secondary)]">
            <Check className="mr-1 inline size-3 text-[var(--text-primary)]" />{' '}
            Nenhum commit é publicado automaticamente. Revê sempre o texto, os
            benefícios e a informação sensível antes de publicar.
          </p>
        </div>
      </div>
    </section>
  );
}
