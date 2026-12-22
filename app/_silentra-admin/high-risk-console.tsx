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
    <main className="min-h-screen bg-[#080c0a] text-zinc-100">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 size-[520px] rounded-full bg-rose-500/[0.055] blur-[120px]" />
        <div className="absolute right-0 top-[30%] size-[420px] rounded-full bg-emerald-500/[0.025] blur-[120px]" />
      </div>
      <div className="relative mx-auto max-w-[1480px] px-3 py-4 sm:px-6 sm:py-7 lg:px-8">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/silentra-admin"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.07]"
          >
            <ArrowLeft className="size-3.5" />
            Voltar ao centro de controlo
          </Link>
          <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/20 bg-rose-400/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-rose-200">
            <LockKeyhole className="size-3.5" />
            Acesso administrativo restrito
          </span>
        </header>

        <section className="overflow-hidden rounded-[28px] border border-rose-400/20 bg-[linear-gradient(120deg,rgba(74,19,29,0.42),rgba(17,21,20,0.96)_55%,rgba(17,21,20,0.9))] p-5 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-300/20 bg-black/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-100/80">
                <AlertOctagon className="size-3.5" />
                Zona de alto risco
              </div>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Operações irreversíveis
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
                Elimina organizações e identidades de clientes quando
                necessário. Cada operação exige alvo explícito, confirmação
                escrita e motivo auditável.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-rose-300/15 bg-black/20 p-3 text-[11px] leading-5 text-rose-100/70">
              <ShieldAlert className="size-4 shrink-0 text-rose-200" />
              <span>
                Não existe botão de anular. Confirma sempre o registo antes de
                continuar.
              </span>
            </div>
          </div>
        </section>

        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(440px,1.1fr)]">
          <section className="rounded-[24px] border border-white/[0.075] bg-[#111715]/90 p-4 sm:p-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
                1 · Seleção do alvo
              </p>
              <h2 className="mt-1 text-base font-semibold text-white">
                O que pretendes eliminar?
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => chooseType('barbershop')}
                aria-pressed={recordType === 'barbershop'}
                className={
                  'flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ' +
                  (recordType === 'barbershop'
                    ? 'border-rose-300/25 bg-rose-300/[0.08] text-rose-100'
                    : 'border-white/[0.07] bg-black/15 text-zinc-500 hover:bg-white/[0.04]')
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
                  'flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ' +
                  (recordType === 'account'
                    ? 'border-rose-300/25 bg-rose-300/[0.08] text-rose-100'
                    : 'border-white/[0.07] bg-black/15 text-zinc-500 hover:bg-white/[0.04]')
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
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    recordType === 'barbershop'
                      ? 'Nome, slug ou ID da barbearia'
                      : 'Nome, email ou ID da conta'
                  }
                  className="h-11 w-full rounded-xl border border-white/10 bg-black/25 pl-10 pr-3 text-xs text-zinc-200 outline-none transition focus:border-rose-300/30"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.1] disabled:opacity-40"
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
              <p className="text-[10px] text-zinc-600">
                {records.length} registos encontrados
              </p>
              <p className="text-[10px] text-zinc-700">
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
                        ? 'border-rose-300/25 bg-rose-300/[0.07]'
                        : 'border-white/[0.06] bg-black/15 hover:border-white/10 hover:bg-white/[0.035]')
                    }
                  >
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-400">
                      {record.type === 'barbershop' ? (
                        <Building2 className="size-4" />
                      ) : (
                        <CircleUserRound className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-zinc-200">
                        {record.name}
                      </span>
                      <span className="mt-1 block truncate text-[10px] text-zinc-600">
                        {record.type === 'barbershop'
                          ? record.slug
                            ? '/' + record.slug
                            : record.id
                          : (record.email ?? record.id)}
                      </span>
                      <span className="mt-1 block text-[9px] text-zinc-700">
                        Criado em {date(record.createdAt)}
                        {record.profileCount
                          ? ' · ' + record.profileCount + ' perfis CRM'
                          : ''}
                      </span>
                      {!record.eligible ? (
                        <span className="mt-2 block text-[10px] text-amber-300/80">
                          {record.blockReason ??
                            'Não elegível para eliminação.'}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 shrink-0">
                      {active ? (
                        <CheckCircle2 className="size-4 text-rose-200" />
                      ) : (
                        <ChevronRight className="size-4 text-zinc-700" />
                      )}
                    </span>
                  </button>
                );
              })}
              {!loading && records.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center">
                  <Search className="mx-auto size-5 text-zinc-700" />
                  <p className="mt-3 text-xs text-zinc-500">
                    Não foram encontrados registos.
                  </p>
                </div>
              ) : null}
            </div>
          </section>

          <section className="rounded-[24px] border border-rose-400/15 bg-[#111715]/95 p-4 sm:p-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-200/65">
                2 · Confirmação destrutiva
              </p>
              <h2 className="mt-1 text-base font-semibold text-white">
                Rever antes de apagar
              </h2>
              <p className="mt-1 text-xs leading-5 text-zinc-600">
                Seleciona primeiro o alvo. A operação só fica ativa depois de
                preencheres todas as confirmações.
              </p>
            </div>

            {!selected ? (
              <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 text-center">
                <KeyRound className="size-6 text-zinc-700" />
                <p className="mt-3 text-sm font-medium text-zinc-400">
                  Nenhum registo selecionado
                </p>
                <p className="mt-1 max-w-xs text-[11px] leading-5 text-zinc-600">
                  Escolhe uma barbearia ou conta na lista para rever as
                  consequências.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-rose-300/15 bg-rose-300/[0.045] p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-300/10 text-rose-200">
                      {selected.type === 'barbershop' ? (
                        <Building2 className="size-4" />
                      ) : (
                        <CircleUserRound className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-rose-200/60">
                        {selected.type === 'barbershop'
                          ? 'Barbearia selecionada'
                          : 'Identidade selecionada'}
                      </p>
                      <p className="mt-1 break-words text-sm font-semibold text-white">
                        {selected.name}
                      </p>
                      <p className="mt-1 break-all font-mono text-[10px] text-zinc-600">
                        {selected.type === 'barbershop'
                          ? selected.id
                          : (selected.email ?? selected.id)}
                      </p>
                    </div>
                  </div>
                </div>

                {selected.type === 'barbershop' ? (
                  <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-black/15 p-4">
                    <p className="text-xs font-semibold text-zinc-200">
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
                        className="flex gap-2 text-[10px] leading-5 text-zinc-500"
                      >
                        <span className="mt-1 size-1 shrink-0 rounded-full bg-rose-300/70" />
                        {item}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-black/15 p-4">
                    <p className="text-xs font-semibold text-zinc-200">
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
                        className="flex gap-2 text-[10px] leading-5 text-zinc-500"
                      >
                        <span className="mt-1 size-1 shrink-0 rounded-full bg-rose-300/70" />
                        {item}
                      </p>
                    ))}
                  </div>
                )}

                {!selected.eligible ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-xs leading-5 text-amber-100/80"
                  >
                    <XCircle className="mr-2 inline size-4" />
                    {selected.blockReason ??
                      'Este registo não pode ser eliminado através desta consola.'}
                  </div>
                ) : null}

                <div className="space-y-3">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-zinc-400">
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
                      className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-black/25 px-3 text-xs text-white outline-none focus:border-rose-300/30"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-zinc-400">
                      Escreve exatamente:{' '}
                      <span className="font-mono text-rose-200">
                        {DELETION_PHRASE}
                      </span>
                    </span>
                    <input
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={DELETION_PHRASE}
                      className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-black/25 px-3 font-mono text-xs text-white outline-none focus:border-rose-300/30"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-zinc-400">
                      Motivo obrigatório para auditoria
                    </span>
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={3}
                      maxLength={1000}
                      placeholder="Descreve por que motivo esta eliminação é necessária…"
                      className="mt-1.5 w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs text-white outline-none focus:border-rose-300/30"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => void removeRecord()}
                  disabled={!canDelete}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-300/20 bg-rose-400/[0.12] px-4 text-xs font-bold text-rose-100 transition-colors hover:border-rose-300/30 hover:bg-rose-400/[0.18] disabled:cursor-not-allowed disabled:opacity-30"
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
                <p className="text-center text-[9px] leading-5 text-zinc-700">
                  A operação é validada novamente no servidor. As permissões e
                  dependências do alvo não são confiadas ao browser.
                </p>
              </div>
            )}

            {error ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-xs text-rose-200"
              >
                {error}
              </div>
            ) : null}
            {success ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-xs leading-5 text-emerald-100"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                {success}
              </div>
            ) : null}
          </section>
        </div>

        <footer className="mt-6 flex items-start gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[10px] leading-5 text-zinc-600">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-200/60" />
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
