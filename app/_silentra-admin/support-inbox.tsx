'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCheck,
  Clock3,
  Inbox,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';

type Plan = 'free' | 'pro' | 'team' | 'enterprise';
type Status =
  'pending' | 'open' | 'waiting_customer' | 'closed' | 'closed_unresolved';
type Message = {
  id: string;
  conversation_id: string;
  sender_type: 'customer' | 'admin';
  sender_user_id: string | null;
  body: string;
  created_at: string;
  read_at: string | null;
};
type Conversation = {
  id: string;
  barbershop_id: string;
  customer_user_id: string;
  subject: string;
  description: string;
  accepted_at: string | null;
  accepted_by?: string | null;
  status: Status;
  plan: Plan;
  priority: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  created_at: string;
  unreadCount: number;
  customer: { id: string; name: string; email: string | null };
  barbershop: { id: string; name: string; slug: string | null };
};
type Payload = {
  ok?: boolean;
  error?: string;
  conversations?: Conversation[];
  messages?: Message[];
  totalUnread?: number;
  message?: Message;
};

const planRank: Record<Plan, number> = {
  free: 1,
  pro: 2,
  team: 2,
  enterprise: 3,
};

const planNames: Record<Plan, string> = {
  free: 'Free · Standard',
  pro: 'Pro · Prioritário',
  team: 'Equipa · Prioritário',
  enterprise: 'Enterprise · Máximo',
};

const statusNames: Record<Status, string> = {
  pending: 'Pendente · aguarda aceitação',
  open: 'Chat ativo',
  waiting_customer: 'À espera do membro',
  closed: 'Resolvida',
  closed_unresolved: 'Fechado sem resolução',
};

function formatDate(value: string | null) {
  if (!value) return 'Sem mensagens';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function planTone(plan: Plan) {
  if (plan === 'enterprise')
    return 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]';
  if (plan === 'pro' || plan === 'team')
    return 'border-transparent bg-[#F5F5F5] text-[#101010]';
  return 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-secondary)]';
}

export default function SupportInbox() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | Status>(
    'all',
  );
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async (id = selectedId, quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const queryString = id
          ? `?conversationId=${encodeURIComponent(id)}`
          : '';
        const response = await fetch(
          `/api/silentra-admin/support${queryString}`,
          {
            cache: 'no-store',
          },
        );
        const payload = (await response.json()) as Payload;
        if (
          !response.ok ||
          !payload.ok ||
          !Array.isArray(payload.conversations)
        ) {
          throw new Error(payload.error || 'Não foi possível carregar o chat.');
        }
        setConversations(payload.conversations);
        if (id) setMessages(payload.messages ?? []);
        setError(null);

        if (!id && payload.conversations.length) {
          const first =
            payload.conversations.find((item) => item.unreadCount > 0) ??
            payload.conversations[0];
          setSelectedId((current) => current ?? first.id);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar o chat.',
        );
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [selectedId],
  );

  useEffect(() => {
    const requestedConversation = new URLSearchParams(
      window.location.search,
    ).get('conversationId');
    if (requestedConversation) setSelectedId(requestedConversation);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    // Avoid piling up inbox requests if Supabase/Auth has a slow response.
    const scheduleNextPoll = () => {
      timer = window.setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          await load(selectedId, true);
        }
        if (!cancelled) scheduleNextPoll();
      }, 30000);
    };

    void load(selectedId, false).finally(() => {
      if (!cancelled) scheduleNextPoll();
    });

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [load, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const markRead = async () => {
      try {
        await fetch('/api/silentra-admin/support', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'read', conversationId: selectedId }),
        });
        await load(selectedId, true);
      } catch {
        // The next refresh will reconcile unread counts.
      }
    };
    void markRead();
  }, [selectedId, load]);

  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  const visibleConversations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return conversations
      .filter((conversation) => {
        const matchesQuery =
          !normalizedQuery ||
          [
            conversation.customer.name,
            conversation.customer.email ?? '',
            conversation.barbershop.name,
            conversation.subject,
          ].some((value) => value.toLowerCase().includes(normalizedQuery));
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'unread'
            ? conversation.unreadCount > 0
            : conversation.status === statusFilter);
        return matchesQuery && matchesStatus;
      })
      .sort(
        (a, b) =>
          Number(b.status === 'pending') - Number(a.status === 'pending') ||
          planRank[b.plan] - planRank[a.plan] ||
          b.unreadCount - a.unreadCount ||
          Date.parse(b.last_message_at ?? b.created_at) -
            Date.parse(a.last_message_at ?? a.created_at),
      );
  }, [conversations, query, statusFilter]);

  const sendReply = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!selectedId || !message || sending) return;

    setSending(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: selectedId, message }),
      });
      const payload = (await response.json()) as Payload;
      if (!response.ok || !payload.ok || !payload.message) {
        throw new Error(payload.error || 'Não foi possível enviar a resposta.');
      }
      setMessages((current) => [...current, payload.message!]);
      setDraft('');
      setNotice(
        'Resposta enviada. O membro recebe um email quando tiver uma mensagem por ler.',
      );
      await load(selectedId, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar a resposta.',
      );
    } finally {
      setSending(false);
    }
  };

  const updateStatus = async (status: Status) => {
    if (!selectedId || updatingStatus || selected?.status === status) return;
    setUpdatingStatus(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'status',
          conversationId: selectedId,
          status,
        }),
      });
      const payload = (await response.json()) as Payload;
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || 'Não foi possível atualizar o estado.',
        );
      setNotice(`Estado alterado para “${statusNames[status]}”.`);
      await load(selectedId, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao atualizar o estado.',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const acceptTicket = async () => {
    if (!selectedId || updatingStatus || selected?.status !== 'pending') return;
    setUpdatingStatus(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch('/api/silentra-admin/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept', conversationId: selectedId }),
      });
      const payload = (await response.json()) as Payload;
      if (!response.ok || !payload.ok)
        throw new Error(payload.error || 'Não foi possível aceitar o ticket.');
      setNotice('Ticket aceite. O chat ficou ativo para o membro.');
      await load(selectedId, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível aceitar o ticket.',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <section className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <MessageCircle className="size-5" />
            <p className="text-sm font-semibold ">Tickets · Suporte</p>
          </div>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Tickets de suporte
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Revê cada pedido, aceita-o para ativar o chat e mantém assuntos
            diferentes em tickets separados.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm text-[var(--text-primary)] hover:bg-[#202020] disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />{' '}
          Atualizar
        </button>
      </header>

      {notice ? (
        <div className="rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 py-3 text-sm text-[var(--text-primary)]">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="flex items-start gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 py-3 text-sm text-[#FDA4A4]">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />{' '}
          <span>{error}</span>
        </div>
      ) : null}

      <div className="silentra-panel silentra-panel-flush grid min-h-[640px] lg:grid-cols-[350px_minmax(0,1fr)]">
        <aside className="flex min-h-[320px] flex-col border-b border-[var(--border-subtle)] lg:border-b-0 lg:border-r">
          <div className="border-b border-[var(--border-subtle)] p-3">
            <label className="flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-[var(--text-secondary)]">
              <Search className="size-4 shrink-0" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Procurar membro ou barbearia"
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar pesquisa"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </label>
            <div className="mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  ['all', 'Todas'],
                  ['unread', 'Por ler'],
                  ['pending', 'Pendentes'],
                  ['open', 'Chat ativo'],
                  ['waiting_customer', 'À espera'],
                  ['closed', 'Resolvidas'],
                  ['closed_unresolved', 'Fechadas sem resolução'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={`shrink-0 rounded-[var(--silentra-radius-control)] border px-2.5 py-1.5 text-sm font-medium transition ${statusFilter === value ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading && !conversations.length ? (
              <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
                A carregar conversas…
              </div>
            ) : visibleConversations.length ? (
              visibleConversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conversation.id);
                    setNotice(null);
                    setError(null);
                  }}
                  className={`block w-full border-b border-[var(--border-subtle)] p-4 text-left transition hover:bg-[#191919] ${selectedId === conversation.id ? 'bg-[#202020] ' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {conversation.customer.name}
                        </p>
                        {conversation.unreadCount > 0 ? (
                          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-sm font-semibold text-[#101010]">
                            {conversation.unreadCount}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">
                        {conversation.barbershop.name}
                      </p>
                      <p className="mt-2 line-clamp-2 break-words text-sm leading-5 text-[var(--text-secondary)]">
                        {conversation.last_message_preview ||
                          conversation.description ||
                          'Ticket sem descrição.'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-[var(--silentra-radius-control)] border px-1.5 py-1 text-sm font-semibold ${planTone(conversation.plan)}`}
                    >
                      {planNames[conversation.plan]}
                    </span>
                    <span className="text-sm text-[var(--text-secondary)]">
                      {statusNames[conversation.status]}
                    </span>
                    <span className="ml-auto text-sm text-[var(--text-secondary)]">
                      {formatDate(conversation.last_message_at)}
                    </span>
                  </div>
                </button>
              ))
            ) : (
              <div className="flex flex-col items-center px-5 py-12 text-center">
                <Inbox className="size-7 text-[var(--text-secondary)]" />
                <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                  Sem tickets a mostrar
                </p>
                <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                  Os novos tickets aparecem aqui para serem analisados e
                  aceites.
                </p>
              </div>
            )}
          </div>
          <div className="border-t border-[var(--border-subtle)] px-4 py-3 text-sm text-[var(--text-secondary)]">
            {conversations.length} ticket(s) ·{' '}
            {conversations.reduce((sum, item) => sum + item.unreadCount, 0)}{' '}
            mensagem(ns) por ler
          </div>
        </aside>

        <div className="flex min-h-[440px] min-w-0 flex-col">
          {selected ? (
            <>
              <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {selected.subject}
                    </h3>
                    <p className="mt-0.5 truncate text-sm text-[var(--text-primary)]">
                      {selected.customer.name} · {selected.barbershop.name}
                    </p>
                    <p className="truncate text-sm text-[var(--text-secondary)]">
                      {selected.customer.email || 'Sem email disponível'}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-[var(--silentra-radius-control)] border px-1.5 py-0.5 text-sm font-semibold ${planTone(selected.plan)}`}
                    >
                      {planNames[selected.plan]}
                    </span>
                  </div>
                </div>
                {selected.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => void acceptTicket()}
                    disabled={updatingStatus}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:opacity-50"
                  >
                    <CheckCheck className="size-4" />{' '}
                    {updatingStatus ? 'A aceitar…' : 'Aceitar ticket'}
                  </button>
                ) : (
                  <label className="flex items-center gap-2 whitespace-nowrap text-sm text-[var(--text-secondary)]">
                    Estado
                    <select
                      value={selected.status}
                      disabled={updatingStatus}
                      onChange={(event) =>
                        void updateStatus(event.target.value as Status)
                      }
                      className="min-h-11 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#121216] px-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-subtle)] disabled:opacity-50"
                    >
                      <option value="open">Chat ativo</option>
                      <option value="waiting_customer">
                        À espera do membro
                      </option>
                      <option value="closed">Resolvida</option>
                      <option value="closed_unresolved">
                        Fechado sem resolução
                      </option>
                    </select>
                  </label>
                )}
              </div>

              {selected.status === 'pending' ? (
                <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                  <div className="silentra-panel w-full max-w-xl text-left">
                    <p className="text-sm font-semibold text-[#FCD58A]">
                      Descrição do problema
                    </p>
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-primary)]">
                      {selected.description}
                    </p>
                  </div>
                  <p className="mt-4 text-sm text-[var(--text-secondary)]">
                    O chat só fica disponível para o membro depois de aceitares
                    este ticket.
                  </p>
                </div>
              ) : (
                <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
                  {messages.length ? (
                    messages.map((message) => {
                      const adminMessage = message.sender_type === 'admin';
                      return (
                        <div
                          key={message.id}
                          className={`flex ${adminMessage ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[94%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${adminMessage ? 'rounded-br-md bg-[#202020] text-[var(--text-primary)] ring-1 ring-[var(--color-primary)]' : 'rounded-bl-md bg-[#202020] text-[var(--text-primary)] ring-1 ring-[var(--color-primary)]'}`}
                          >
                            <p className="whitespace-pre-wrap break-words text-sm leading-6">
                              {message.body}
                            </p>
                            <div className="mt-2 flex items-center justify-end gap-1.5 text-sm text-[var(--text-secondary)]">
                              <span>
                                {adminMessage
                                  ? 'Silentra'
                                  : selected.customer.name}
                              </span>
                              <span>·</span>
                              <time dateTime={message.created_at}>
                                {formatDate(message.created_at)}
                              </time>
                              {adminMessage ? (
                                <CheckCheck className="size-3" />
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                      <MessageCircle className="size-8 text-[var(--text-secondary)]" />
                      <p className="mt-3 text-sm text-[var(--text-secondary)]">
                        Conversa sem mensagens
                      </p>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        A primeira mensagem aparecerá aqui.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selected.status !== 'pending' &&
              selected.status !== 'closed' &&
              selected.status !== 'closed_unresolved' ? (
                <form
                  onSubmit={sendReply}
                  className="border-t border-[var(--border-subtle)] bg-[#101010] p-3 sm:p-4"
                >
                  <label htmlFor="admin-support-reply" className="sr-only">
                    Resposta ao membro
                  </label>
                  <textarea
                    id="admin-support-reply"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Escreve uma resposta ao membro…"
                    maxLength={4000}
                    rows={3}
                    disabled={sending}
                    className="w-full resize-y rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)] focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-50"
                  />
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="inline-flex items-center gap-1.5 text-sm leading-5 text-[var(--text-secondary)]">
                      <ShieldCheck className="size-3.5 shrink-0" /> Mensagens
                      privadas · Email automático apenas quando há mensagens por
                      ler
                    </p>
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Send className="size-4" />{' '}
                      {sending ? 'A enviar…' : 'Enviar resposta'}
                    </button>
                  </div>
                </form>
              ) : selected.status === 'closed' ||
                selected.status === 'closed_unresolved' ? (
                <div className="border-t border-[var(--border-subtle)] bg-[#101010] p-4 text-sm text-[var(--text-secondary)]">
                  {selected.status === 'closed'
                    ? 'Este ticket foi resolvido.'
                    : 'Este ticket foi fechado sem resolução.'}{' '}
                  Se o membro tiver outro problema, deverá criar um novo ticket.
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
              <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                Escolhe uma conversa
              </h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[var(--text-secondary)]">
                Os membros de todos os planos contactam a equipa nesta caixa de
                entrada. A prioridade do plano é aplicada automaticamente.
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Clock3 className="size-3.5" /> Atualização automática a cada 30
                segundos
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
