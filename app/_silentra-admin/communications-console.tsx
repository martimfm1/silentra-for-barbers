'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  CheckCheck,
  Loader2,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';

type Shop = { id: string; name: string; slug: string | null };
type EmailTemplate = { id: string; category: string; label: string };
type Target = 'all' | 'selected';

export default function CommunicationsConsole() {
  const [mode, setMode] = useState<'announcements' | 'emails'>('announcements');
  const [shops, setShops] = useState<Shop[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [shopSearch, setShopSearch] = useState('');
  const [target, setTarget] = useState<Target>('all');
  const [selectedShopIds, setSelectedShopIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [href, setHref] = useState('/dashboard');
  const [recipient, setRecipient] = useState('');
  const [templateId, setTemplateId] = useState('billing.payment_link');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [shopsResponse, templatesResponse] = await Promise.all([
        fetch('/api/silentra-admin/communications', { cache: 'no-store' }),
        fetch('/api/silentra-admin/email-tests', { cache: 'no-store' }),
      ]);
      const [shopsPayload, templatesPayload] = await Promise.all([
        shopsResponse.json(),
        templatesResponse.json(),
      ]);
      if (!shopsResponse.ok || !Array.isArray(shopsPayload.shops)) {
        throw new Error(
          shopsPayload.error || 'Não foi possível carregar as barbearias.',
        );
      }
      if (!templatesResponse.ok || !Array.isArray(templatesPayload.templates)) {
        throw new Error(
          templatesPayload.error ||
            'Não foi possível carregar os modelos de email.',
        );
      }
      setShops(shopsPayload.shops);
      setTemplates(templatesPayload.templates);
      if (templatesPayload.templates.length) {
        setTemplateId((current) =>
          templatesPayload.templates.some(
            (item: EmailTemplate) => item.id === current,
          )
            ? current
            : templatesPayload.templates[0].id,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar as comunicações.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredShops = useMemo(() => {
    const query = shopSearch.trim().toLowerCase();
    return query
      ? shops.filter(
          (shop) =>
            shop.name.toLowerCase().includes(query) ||
            (shop.slug ?? '').toLowerCase().includes(query),
        )
      : shops;
  }, [shops, shopSearch]);

  const toggleShop = (id: string) => {
    if (selectedShopIds.includes(id)) {
      setSelectedShopIds(selectedShopIds.filter((value) => value !== id));
      return;
    }
    if (selectedShopIds.length >= 200) {
      setError('Podes selecionar no máximo 200 barbearias por comunicado.');
      return;
    }
    setError(null);
    setSelectedShopIds([...selectedShopIds, id]);
  };

  const sendAnnouncement = async () => {
    if (!title.trim() || !message.trim()) {
      setError('Preenche o título e a mensagem do comunicado.');
      return;
    }
    if (target === 'selected' && !selectedShopIds.length) {
      setError('Seleciona pelo menos uma barbearia.');
      return;
    }
    const audience =
      target === 'all'
        ? 'todas as ' + shops.length + ' barbearias'
        : selectedShopIds.length + ' barbearias selecionadas';
    if (
      !window.confirm(
        'Enviar este comunicado a ' +
          audience +
          '? A notificação ficará visível na dashboard de todos os utilizadores não-clientes dessas barbearias.',
      )
    )
      return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/silentra-admin/communications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target,
          shopIds: selectedShopIds,
          title: title.trim(),
          message: message.trim(),
          href: href.trim() || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || 'Não foi possível enviar o comunicado.',
        );
      setNotice(
        payload.message ||
          'Comunicado enviado a ' + payload.sent + ' utilizadores.',
      );
      setTitle('');
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao enviar o comunicado.',
      );
    } finally {
      setSending(false);
    }
  };

  const sendTestEmail = async () => {
    if (!recipient.trim()) {
      setError('Indica o email que vai receber o teste.');
      return;
    }
    const selectedTemplate = templates.find((item) => item.id === templateId);
    if (
      !window.confirm(
        'Enviar o email de teste "' +
          (selectedTemplate?.label ?? templateId) +
          '" para ' +
          recipient.trim() +
          '? Só será enviado para este endereço.',
      )
    )
      return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/silentra-admin/email-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId,
          recipient: recipient.trim(),
          confirmation: 'SEND_TEST_EMAIL',
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok)
        throw new Error(
          payload.error || 'Não foi possível enviar o email de teste.',
        );
      setNotice('Email de teste enviado para ' + payload.recipient + '.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Falha ao enviar o email de teste.',
      );
    } finally {
      setSending(false);
    }
  };

  const groupedTemplates = useMemo(() => {
    const groups = new Map<string, EmailTemplate[]>();
    for (const template of templates) {
      const group = groups.get(template.category) ?? [];
      group.push(template);
      groups.set(template.category, group);
    }
    return [...groups.entries()];
  }, [templates]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-zinc-400">
        <Loader2 className="size-4 animate-spin" /> A carregar ferramentas de
        comunicação…
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-sky-400/[0.08] via-white/[0.025] to-transparent p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-sky-400/20 bg-sky-400/[0.08] text-sky-300">
            <Megaphone className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white">
              Comunicações da plataforma
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-400">
              Envia comunicados para as dashboards das barbearias e testa os
              modelos de email da Silentra sem alterar dados reais.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="ml-auto inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
            aria-label="Atualizar"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      <div className="inline-flex max-w-full rounded-xl border border-white/10 bg-white/[0.025] p-1">
        <button
          type="button"
          onClick={() => {
            setMode('announcements');
            setError(null);
            setNotice(null);
          }}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${mode === 'announcements' ? 'bg-white/[0.09] text-white' : 'text-zinc-500 hover:text-zinc-200'}`}
        >
          <BellRing className="size-4" /> Comunicados
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('emails');
            setError(null);
            setNotice(null);
          }}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${mode === 'emails' ? 'bg-white/[0.09] text-white' : 'text-zinc-500 hover:text-zinc-200'}`}
        >
          <Mail className="size-4" /> Testar emails
        </button>
      </div>

      {notice ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-sm text-emerald-200"
        >
          <Check className="mt-0.5 size-4 shrink-0" />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/[0.06] p-3 text-sm text-red-200"
        >
          {error}
        </div>
      ) : null}

      {mode === 'announcements' ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <div>
              <h3 className="font-semibold text-white">Novo comunicado</h3>
              <p className="mt-1 text-xs text-zinc-500">
                A notificação aparece no centro de notificações da dashboard.
                Não envia emails.
              </p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Título</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
                placeholder="Ex.: Novidades na Silentra"
                className="h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-sky-400/40"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">
                Mensagem
              </span>
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={1200}
                rows={5}
                placeholder="Escreve a mensagem que as barbearias vão receber…"
                className="w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm leading-6 text-white outline-none placeholder:text-zinc-600 focus:border-sky-400/40"
              />
              <span className="block text-right text-[10px] text-zinc-600">
                {message.length}/1200
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">
                Link de ação (opcional)
              </span>
              <input
                value={href}
                onChange={(event) => setHref(event.target.value)}
                placeholder="/dashboard"
                className="h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-sky-400/40"
              />
              <span className="block text-[10px] text-zinc-600">
                Só são aceites links internos da dashboard, por exemplo
                /dashboard/billing.
              </span>
            </label>
            <button
              type="button"
              onClick={() => void sendAnnouncement()}
              disabled={
                sending ||
                !title.trim() ||
                !message.trim() ||
                (target === 'selected' && !selectedShopIds.length)
              }
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-300 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" />
              {sending ? 'A enviar…' : 'Enviar comunicado'}
            </button>
          </div>

          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <div>
              <h3 className="font-semibold text-white">Destinatários</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Seleciona todas as barbearias ou escolhe manualmente.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTarget('all')}
                aria-pressed={target === 'all'}
                className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${target === 'all' ? 'border-sky-400/30 bg-sky-400/10 text-sky-200' : 'border-white/10 text-zinc-400'}`}
              >
                Todas ({shops.length})
              </button>
              <button
                type="button"
                onClick={() => setTarget('selected')}
                aria-pressed={target === 'selected'}
                className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${target === 'selected' ? 'border-sky-400/30 bg-sky-400/10 text-sky-200' : 'border-white/10 text-zinc-400'}`}
              >
                Escolher
              </button>
            </div>
            {target === 'selected' ? (
              <>
                <input
                  value={shopSearch}
                  onChange={(event) => setShopSearch(event.target.value)}
                  placeholder="Pesquisar barbearias…"
                  className="h-10 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-xs text-white outline-none placeholder:text-zinc-600"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{selectedShopIds.length}/200 selecionadas</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedShopIds(
                        filteredShops.slice(0, 200).map((shop) => shop.id),
                      )
                    }
                    className="text-sky-300 hover:text-sky-200"
                  >
                    Selecionar visíveis
                  </button>
                </div>
                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {filteredShops.map((shop) => (
                    <label
                      key={shop.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.06] px-3 py-2.5 hover:bg-white/[0.035]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedShopIds.includes(shop.id)}
                        onChange={() => toggleShop(shop.id)}
                        className="size-4 accent-sky-400"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-zinc-200">
                          {shop.name}
                        </span>
                        <span className="block truncate text-[10px] text-zinc-600">
                          {shop.slug || shop.id}
                        </span>
                      </span>
                    </label>
                  ))}
                  {!filteredShops.length ? (
                    <p className="py-8 text-center text-xs text-zinc-600">
                      Nenhuma barbearia encontrada.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShopIds([])}
                  className="text-xs text-zinc-500 hover:text-white"
                >
                  Limpar seleção
                </button>
              </>
            ) : (
              <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] p-4 text-xs leading-5 text-sky-100/80">
                <Building2 className="mb-2 size-5 text-sky-300" />O comunicado
                será enviado a todos os utilizadores com acesso à dashboard de
                cada barbearia, excluindo contas de clientes.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <div>
              <h3 className="font-semibold text-white">Catálogo de emails</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Escolhe um modelo e envia uma cópia de teste para um endereço à
                tua escolha.
              </p>
            </div>
            <div className="space-y-4">
              {groupedTemplates.map(([group, items]) => (
                <div key={group}>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                    {group}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTemplateId(item.id)}
                        aria-pressed={templateId === item.id}
                        className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs transition ${templateId === item.id ? 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-100' : 'border-white/[0.07] bg-black/10 text-zinc-400 hover:bg-white/[0.04]'}`}
                      >
                        <span>{item.label}</span>
                        {templateId === item.id ? (
                          <CheckCheck className="size-4 shrink-0" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="h-fit space-y-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-emerald-300" />
              <h3 className="font-semibold text-white">Enviar teste</h3>
            </div>
            <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-3 text-xs leading-5 text-amber-100/80">
              Só é enviado para o endereço indicado. São usados dados fictícios
              e nenhum pagamento, marcação, código de segurança ou campanha real
              é executado.
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">
                Email de destino
              </span>
              <input
                type="email"
                autoComplete="email"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="teu@email.com"
                className="h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-emerald-400/40"
              />
            </label>
            <div className="rounded-xl border border-white/[0.07] bg-black/15 p-3">
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                Modelo selecionado
              </p>
              <p className="mt-1 text-sm font-medium text-zinc-200">
                {templates.find((item) => item.id === templateId)?.label || '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void sendTestEmail()}
              disabled={sending || !recipient.trim() || !templateId}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" />
              {sending ? 'A enviar…' : 'Enviar email de teste'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
