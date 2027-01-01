'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleUserRound,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';

type RecordType = 'barbershop' | 'account';
type HighRiskRecord = {
  id: string;
  type: RecordType;
  name: string;
  email: string | null;
  slug: string | null;
  createdAt: string | null;
  profileCount?: number;
  roles?: string[];
  eligible: boolean;
  blockReason: string | null;
};

const DELETION_PHRASE = 'APAGAR PERMANENTEMENTE';

function date(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? '—'
    : new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium' }).format(parsed);
}

export default function HighRiskConsole() {
  const [recordType, setRecordType] = useState<RecordType>('barbershop');
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<HighRiskRecord[]>([]);
  const [selected, setSelected] = useState<HighRiskRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const search = useCallback(async (type: RecordType, value: string) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const params = new URLSearchParams({ type, q: value.trim() });
      const response = await fetch(
        '/api/silentra-admin/high-risk?' + params.toString(),
        { cache: 'no-store' },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        results?: HighRiskRecord[];
        error?: string;
      };
      if (!response.ok || !payload.ok || !Array.isArray(payload.results)) {
        throw new Error(
          payload.error || 'Não foi possível pesquisar os registos.',
        );
      }
      setRecords(payload.results);
      setSelected((current) =>
        current
          ? (payload.results?.find((record) => record.id === current.id) ??
            null)
          : null,
      );
      return payload.results;
    } catch (searchError) {
      setError(
        searchError instanceof Error
          ? searchError.message
          : 'Erro inesperado na pesquisa.',
      );
      setRecords([]);
      setSelected(null);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedType =
      params.get('type') === 'account' ? 'account' : 'barbershop';
    const requestedId = params.get('id')?.trim() ?? '';
    setRecordType(requestedType);
    setQuery(requestedId);
    void search(requestedType, requestedId);
  }, [search]);

  const chooseType = (type: RecordType) => {
    setRecordType(type);
    setQuery('');
    setSelected(null);
    setConfirmName('');
    setConfirmation('');
    setReason('');
    setError(null);
    setSuccess(null);
    setRecords([]);
    void search(type, '');
  };

  const selectRecord = (record: HighRiskRecord) => {
    setSelected(record);
    setConfirmName('');
    setConfirmation('');
    setReason('');
    setError(null);
    setSuccess(null);
  };

  const canDelete = useMemo(
    () =>
      Boolean(
        selected?.eligible &&
        confirmName.trim().toLowerCase() ===
          (selected.type === 'barbershop'
            ? selected.name.trim().toLowerCase()
            : (selected.email ?? '').trim().toLowerCase()) &&
        confirmation === DELETION_PHRASE &&
        reason.trim().length >= 10 &&
        !deleting,
      ),
    [confirmation, confirmName, deleting, reason, selected],
  );

  const removeRecord = async () => {
    if (!selected || !canDelete) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch('/api/silentra-admin/high-risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action:
            selected.type === 'barbershop'
              ? 'delete_barbershop'
              : 'delete_customer_account',
          targetId: selected.id,
          confirmName: confirmName.trim(),
          confirmation,
          reason: reason.trim(),
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        anonymized?: boolean;
        preservedHistoricalProfiles?: number;
      };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'A operação de eliminação falhou.');
      }
      setSelected(null);
      setConfirmName('');
      setConfirmation('');
      setReason('');
      const details =
        selected.type === 'account'
          ? 'A identidade foi removida. ' +
            (payload.anonymized
              ? 'Os dados pessoais dos perfis CRM e snapshots de contacto das marcações foram anonimizados.'
              : 'A anonimização dos perfis históricos requer revisão.')
          : 'A barbearia e os respetivos dados operacionais foram removidos.';
      await search(recordType, query);
      setSuccess(details);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Não foi possível concluir a operação.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const expectedValue =
    selected?.type === 'barbershop' ? selected.name : (selected?.email ?? '');

  return (
    <main className="min-h-screen bg-[#101010] text-[var(--text-primary)]">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"></div>
      <div className="relative mx-auto max-w-[1480px] px-3 py-4 sm:px-6 sm:py-7 lg:px-8">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/silentra-admin"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#202020]"
          >
            <ArrowLeft className="size-3.5" />
            Voltar ao centro de controlo
          </Link>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#FDA4A4]">
            <LockKeyhole className="size-3.5" />
            Acesso administrativo restrito
          </span>
        </header>

        <section className="silentra-panel overflow-hidden">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[#101010] px-3 py-1.5 text-sm font-semibold text-[#FDA4A4]">
                <AlertOctagon className="size-3.5" />
                Zona de alto risco
              </div>
              <h1 className="silentra-page-title">Operações irreversíveis</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
                Elimina organizações e identidades de clientes quando
                necessário. Cada operação exige alvo explícito, confirmação
                escrita e motivo auditável.
              </p>
            </div>
            <div className="silentra-panel flex items-center gap-2 text-sm leading-5 text-[#FDA4A4]">
              <ShieldAlert className="size-4 shrink-0 text-[#FDA4A4]" />
              <span>
                Não existe botão de anular. Confirma sempre o registo antes de
                continuar.
              </span>
            </div>
          </div>
        </section>

        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(440px,1.1fr)]">
          <section className="silentra-panel">
            <div>
              <h2 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                O que pretendes eliminar?
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => chooseType('barbershop')}
                aria-pressed={recordType === 'barbershop'}
                className={
                  'flex min-h-12 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border px-3 text-sm font-semibold transition-colors ' +
                  (recordType === 'barbershop'
                    ? 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]'
                    : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)] hover:bg-[#202020]')
                }
              >
                <Building2 className="size-4" />
                Barbearias
              </button>
              <button
                type="button"
                onClick={() => chooseType('account')}
                aria-pressed={recordType === 'account'}
                className={
                  'flex min-h-12 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border px-3 text-sm font-semibold transition-colors ' +
                  (recordType === 'account'
                    ? 'border-[var(--border-subtle)] bg-[#202020] text-[#FDA4A4]'
                    : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)] hover:bg-[#202020]')
                }
              >
                <CircleUserRound className="size-4" />
                Contas e identidades
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void search(recordType, query);
              }}
              className="mt-4 flex gap-2"
            >
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    recordType === 'barbershop'
                      ? 'Nome, slug ou ID da barbearia'
                      : 'Nome, email ou ID da conta'
                  }
                  className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] pl-10 pr-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--border-subtle)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#202020] disabled:opacity-40"
              >
                {loading ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Search className="size-3.5" />
                )}
                Pesquisar
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm text-[var(--text-secondary)]">
                {records.length} registos encontrados
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                Pesquisa limitada aos registos necessários
              </p>
            </div>
            <div className="mt-3 max-h-[600px] space-y-2 overflow-y-auto pr-1">
              {records.map((record) => {
                const active = selected?.id === record.id;
                return (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => selectRecord(record)}
                    className={
                      'flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors ' +
                      (active
                        ? 'border-[#F5F5F5] bg-[#202020]'
                        : 'border-[var(--border-subtle)] bg-[#101010] hover:border-[var(--border-subtle)] hover:bg-[#191919]')
                    }
                  >
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#202020] text-[var(--text-secondary)]">
                      {record.type === 'barbershop' ? (
                        <Building2 className="size-4" />
                      ) : (
                        <CircleUserRound className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
                        {record.name}
                      </span>
                      <span className="mt-1 block truncate text-sm text-[var(--text-secondary)]">
                        {record.type === 'barbershop'
                          ? record.slug
                            ? '/' + record.slug
                            : record.id
                          : (record.email ?? record.id)}
                      </span>
                      <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                        Criado em {date(record.createdAt)}
                        {record.profileCount
                          ? ' · ' + record.profileCount + ' perfis CRM'
                          : ''}
                      </span>
                      {!record.eligible ? (
                        <span className="mt-2 block text-sm text-[#FCD58A]">
                          {record.blockReason ??
                            'Não elegível para eliminação.'}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 shrink-0">
                      {active ? (
                        <CheckCircle2 className="size-4 text-[#FDA4A4]" />
                      ) : (
                        <ChevronRight className="size-4 text-[var(--text-secondary)]" />
                      )}
                    </span>
                  </button>
                );
              })}
              {!loading && records.length === 0 ? (
                <div className="silentra-empty">
                  <Search className="mx-auto size-5 text-[var(--text-secondary)]" />
                  <p className="mt-3 text-sm text-[var(--text-secondary)]">
                    Não foram encontrados registos.
                  </p>
                </div>
              ) : null}
            </div>
          </section>

          <section className="silentra-panel">
            <div>
              <p className="text-sm font-semibold text-[#FDA4A4]">
                2 · Confirmação destrutiva
              </p>
              <h2 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                Rever antes de apagar
              </h2>
              <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                Seleciona primeiro o alvo. A operação só fica ativa depois de
                preencheres todas as confirmações.
              </p>
            </div>

            {!selected ? (
              <div className="silentra-empty mt-5">
                <KeyRound className="size-6 text-[var(--text-secondary)]" />
                <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                  Nenhum registo selecionado
                </p>
                <p className="mt-1 max-w-xs text-sm leading-5 text-[var(--text-secondary)]">
                  Escolhe uma barbearia ou conta na lista para rever as
                  consequências.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="silentra-panel">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] bg-[#202020] text-[#FDA4A4]">
                      {selected.type === 'barbershop' ? (
                        <Building2 className="size-4" />
                      ) : (
                        <CircleUserRound className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#FDA4A4]">
                        {selected.type === 'barbershop'
                          ? 'Barbearia selecionada'
                          : 'Identidade selecionada'}
                      </p>
                      <p className="mt-1 break-words text-sm font-semibold text-[var(--text-primary)]">
                        {selected.name}
                      </p>
                      <p className="mt-1 break-all font-mono text-sm text-[var(--text-secondary)]">
                        {selected.type === 'barbershop'
                          ? selected.id
                          : (selected.email ?? selected.id)}
                      </p>
                    </div>
                  </div>
                </div>

                {selected.type === 'barbershop' ? (
                  <div className="silentra-panel space-y-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Consequências da eliminação
                    </p>
                    {[
                      'Remove a barbearia e os respetivos dados operacionais e comerciais.',
                      'Tenta cancelar primeiro a subscrição Stripe associada.',
                      'Remove documentos de faturação e notificações associados ao tenant.',
                      'Desassocia os perfis de utilizador, preservando as identidades Silentra.',
                      'Remove os ficheiros de avatar e banner da barbearia.',
                    ].map((item) => (
                      <p
                        key={item}
                        className="flex gap-2 text-sm leading-5 text-[var(--text-secondary)]"
                      >
                        <span className="mt-1 size-1 shrink-0 rounded-full bg-[#202020]" />
                        {item}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div className="silentra-panel space-y-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Consequências da eliminação
                    </p>
                    {[
                      'Apaga a identidade de autenticação e as sessões associadas.',
                      'Anonimiza os campos pessoais dos perfis CRM ligados a esta identidade.',
                      'Bloqueia a operação se ainda existirem marcações futuras pendentes; revoga tokens de gestão e preserva o histórico fechado.',
                      'A operação é bloqueada se a identidade também pertencer a um proprietário ou membro da equipa.',
                    ].map((item) => (
                      <p
                        key={item}
                        className="flex gap-2 text-sm leading-5 text-[var(--text-secondary)]"
                      >
                        <span className="mt-1 size-1 shrink-0 rounded-full bg-[#202020]" />
                        {item}
                      </p>
                    ))}
                  </div>
                )}

                {!selected.eligible ? (
                  <div
                    role="alert"
                    className="silentra-tile text-sm leading-5 text-[#FCD58A]"
                  >
                    <XCircle className="mr-2 inline size-4" />
                    {selected.blockReason ??
                      'Este registo não pode ser eliminado através desta consola.'}
                  </div>
                ) : null}

                <div className="space-y-3">
                  <label className="block">
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                      Confirma o{' '}
                      {selected.type === 'barbershop'
                        ? 'nome da barbearia'
                        : 'email da conta'}
                    </span>
                    <input
                      value={confirmName}
                      onChange={(event) => setConfirmName(event.target.value)}
                      autoComplete="off"
                      placeholder={expectedValue}
                      className="mt-1.5 h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                      Escreve exatamente:{' '}
                      <span className="font-mono text-[#FDA4A4]">
                        {DELETION_PHRASE}
                      </span>
                    </span>
                    <input
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={DELETION_PHRASE}
                      className="mt-1.5 h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                      Motivo obrigatório para auditoria
                    </span>
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={3}
                      maxLength={1000}
                      placeholder="Descreve por que motivo esta eliminação é necessária…"
                      className="mt-1.5 w-full resize-y rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)]"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => void removeRecord()}
                  disabled={!canDelete}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[#FDA4A4] transition-colors hover:border-[var(--border-subtle)] hover:bg-[#202020] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  {deleting ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                  {deleting
                    ? 'A executar operação…'
                    : 'Eliminar permanentemente'}
                </button>
                <p className="text-center text-sm leading-5 text-[var(--text-secondary)]">
                  A operação é validada novamente no servidor. As permissões e
                  dependências do alvo não são confiadas ao browser.
                </p>
              </div>
            )}

            {error ? (
              <div
                role="alert"
                className="silentra-tile mt-4 text-sm text-[#FDA4A4]"
              >
                {error}
              </div>
            ) : null}
            {success ? (
              <div
                role="status"
                className="silentra-tile mt-4 flex items-start gap-2 text-sm leading-5 text-[var(--text-primary)]"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                {success}
              </div>
            ) : null}
          </section>
        </div>

        <footer className="silentra-panel mt-6 flex items-start gap-2 text-sm leading-5 text-[var(--text-secondary)]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-[#FDA4A4]" />
          <span>
            As operações são limitadas por utilizador administrativo e
            registadas sempre que a operação de base de dados o permite. A
            eliminação de uma conta de cliente preserva o histórico operacional
            com dados pessoais anonimizados; contas de equipa e proprietários
            não são elegíveis aqui.
          </span>
        </footer>
      </div>
    </main>
  );
}
