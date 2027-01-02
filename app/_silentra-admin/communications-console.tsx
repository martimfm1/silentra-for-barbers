'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  CheckCheck,
  Loader2,
  Mail,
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
  const [publishing, setPublishing] = useState<string | null>(null);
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

  const publishTemplates = async () => {
    if (
      !window.confirm(
        'Publicar no Resend a versão atual de todos os modelos de email? A partir daí, os emails enviados aos clientes e às barbearias usam estes modelos.',
      )
    )
      return;
    setSending(true);
    setError(null);
    setNotice(null);
    setPublishing('A preparar os modelos…');
    try {
      const list = await fetch('/api/silentra-admin/email-templates', {
        cache: 'no-store',
      });
      const listPayload = await list.json();
      if (!list.ok || !Array.isArray(listPayload.templates))
        throw new Error(
          listPayload.error || 'Não foi possível carregar os modelos.',
        );
      const aliases = listPayload.templates as string[];
      for (const [index, alias] of aliases.entries()) {
        setPublishing(`A publicar ${index + 1} de ${aliases.length}…`);
        const response = await fetch('/api/silentra-admin/email-templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            alias,
            confirmation: 'PUBLISH_EMAIL_TEMPLATE',
          }),
        });
        const payload = await response.json();
        if (!response.ok || !payload.ok)
          throw new Error(
            `${index} de ${aliases.length} modelos publicados. Parou em "${alias}": ${payload.error || 'erro desconhecido'}`,
          );
      }
      setNotice(`${aliases.length} modelos publicados no Resend.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao publicar os modelos.',
      );
    } finally {
      setPublishing(null);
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
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
        <Loader2 className="size-4 animate-spin" /> A carregar ferramentas de
        comunicação…
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="silentra-panel">
        <div className="flex items-start gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Comunicações da plataforma
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-5 text-[var(--text-secondary)]">
              Envia comunicados para as dashboards das barbearias e testa os
              modelos de email da Silentra sem alterar dados reais.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)] hover:bg-[#202020]"
            aria-label="Atualizar"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      <div className="inline-flex max-w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] p-1">
        <button
          type="button"
          onClick={() => {
            setMode('announcements');
            setError(null);
            setNotice(null);
          }}
          className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] px-3 text-sm font-semibold transition ${mode === 'announcements' ? 'bg-[#202020] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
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
          className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] px-3 text-sm font-semibold transition ${mode === 'emails' ? 'bg-[#202020] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
        >
          <Mail className="size-4" /> Testar emails
        </button>
      </div>

      {notice ? (
        <div
          role="status"
          className="silentra-tile flex items-start gap-2 text-sm text-[var(--text-primary)]"
        >
          <Check className="mt-0.5 size-4 shrink-0" />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="silentra-tile text-sm text-[#FDA4A4]">
          {error}
        </div>
      ) : null}

      {mode === 'announcements' ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="silentra-panel space-y-4">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Novo comunicado
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                A notificação aparece no centro de notificações da dashboard.
                Não envia emails.
              </p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Título
              </span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
                placeholder="Ex.: Novidades na Silentra"
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Mensagem
              </span>
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={1200}
                rows={5}
                placeholder="Escreve a mensagem que as barbearias vão receber…"
                className="w-full resize-y rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 py-3 text-sm leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)]"
              />
              <span className="block text-right text-sm text-[var(--text-secondary)]">
                {message.length}/1200
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Link de ação (opcional)
              </span>
              <input
                value={href}
                onChange={(event) => setHref(event.target.value)}
                placeholder="/dashboard"
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)]"
              />
              <span className="block text-sm text-[var(--text-secondary)]">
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
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-[#36E6A0] px-4 text-sm font-semibold text-[#101010] transition hover:bg-[#9AF2C7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" />
              {sending ? 'A enviar…' : 'Enviar comunicado'}
            </button>
          </div>

          <div className="silentra-panel space-y-4">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Destinatários
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Seleciona todas as barbearias ou escolhe manualmente.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTarget('all')}
                aria-pressed={target === 'all'}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${target === 'all' ? 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}
              >
                Todas ({shops.length})
              </button>
              <button
                type="button"
                onClick={() => setTarget('selected')}
                aria-pressed={target === 'selected'}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${target === 'selected' ? 'border-[var(--border-subtle)] bg-[#202020] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}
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
                  className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
                />
                <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
                  <span>{selectedShopIds.length}/200 selecionadas</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedShopIds(
                        filteredShops.slice(0, 200).map((shop) => shop.id),
                      )
                    }
                    className="text-[var(--text-primary)] hover:text-[var(--text-primary)]"
                  >
                    Selecionar visíveis
                  </button>
                </div>
                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {filteredShops.map((shop) => (
                    <label
                      key={shop.id}
                      className="flex cursor-pointer items-center gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 py-2.5 hover:bg-[#191919]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedShopIds.includes(shop.id)}
                        onChange={() => toggleShop(shop.id)}
                        className="size-4 accent-[#36E6A0]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                          {shop.name}
                        </span>
                        <span className="block truncate text-sm text-[var(--text-secondary)]">
                          {shop.slug || shop.id}
                        </span>
                      </span>
                    </label>
                  ))}
                  {!filteredShops.length ? (
                    <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                      Nenhuma barbearia encontrada.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShopIds([])}
                  className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Limpar seleção
                </button>
              </>
            ) : (
              <div className="silentra-tile text-sm leading-5 text-[var(--text-primary)]">
                <Building2 className="mb-2 size-5 text-[var(--text-primary)]" />
                O comunicado será enviado a todos os utilizadores com acesso à
                dashboard de cada barbearia, excluindo contas de clientes.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="silentra-panel space-y-4">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">
                Catálogo de emails
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Escolhe um modelo e envia uma cópia de teste para um endereço à
                tua escolha.
              </p>
            </div>
            <div className="space-y-4">
              {groupedTemplates.map(([group, items]) => (
                <div key={group}>
                  <p className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">
                    {group}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTemplateId(item.id)}
                        aria-pressed={templateId === item.id}
                        className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition ${templateId === item.id ? 'border-transparent bg-[#F5F5F5] text-[#101010]' : 'border-[var(--border-subtle)] bg-[#101010] text-[var(--text-secondary)] hover:bg-[#202020]'}`}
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
          <div className="silentra-panel h-fit space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-[var(--text-primary)]" />
              <h3 className="font-semibold text-[var(--text-primary)]">
                Enviar teste
              </h3>
            </div>
            <div className="silentra-tile text-sm leading-5 text-[#FCD58A]">
              Só é enviado para o endereço indicado. São usados dados fictícios
              e nenhum pagamento, marcação, código de segurança ou campanha real
              é executado.
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Email de destino
              </span>
              <input
                type="email"
                autoComplete="email"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="teu@email.com"
                className="h-11 w-full rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#101010] px-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] focus:border-[var(--border-subtle)]"
              />
            </label>
            <div className="silentra-tile">
              <p className="text-sm text-[var(--text-secondary)]">
                Modelo selecionado
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                {templates.find((item) => item.id === templateId)?.label || '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void sendTestEmail()}
              disabled={sending || !recipient.trim() || !templateId}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] bg-primary px-4 text-sm font-semibold text-[#101010] transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="size-4" />
              {sending && !publishing ? 'A enviar…' : 'Enviar email de teste'}
            </button>
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h3 className="font-semibold text-[var(--text-primary)]">
                Modelos no Resend
              </h3>
              <p className="text-sm leading-5 text-[var(--text-secondary)]">
                Substitui os modelos guardados no Resend pelos desta versão do
                site e publica-os. Usa depois de publicares uma versão do site
                que altere emails.
              </p>
              <button
                type="button"
                onClick={() => void publishTemplates()}
                disabled={sending}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#202020] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {publishing ? <Loader2 className="size-4 animate-spin" /> : null}
                {publishing ?? 'Publicar modelos no Resend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
