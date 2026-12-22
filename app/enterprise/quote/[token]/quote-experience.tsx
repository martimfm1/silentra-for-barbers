'use client';

import { useEffect, useState } from 'react';

type Locale = 'pt' | 'en';
type QuoteLine = {
  name: string;
  category: string;
  interval: 'month' | 'year' | 'one_time';
  quantity: number;
  unitAmountCents: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};
type QuoteData = {
  id: string;
  quoteNumber: number;
  status: string;
  recipientName: string;
  validUntil: string;
  contractDurationMonths: number | null;
  terms: string;
  organizationName: string;
  version: {
    id: string;
    version_number: number;
    interval: 'month' | 'year';
    conditions: string;
    pricing_result: {
      lines: QuoteLine[];
      discounts: Array<{ name: string; amountCents: number }>;
      subtotalCents: number;
      discountCents: number;
      taxCents: number;
      totalCents: number;
      monthlyRecurringCents: number;
      annualRecurringCents: number;
      equivalentMonthlyCents: number;
      oneTimeCents: number;
      billedNowCents: number;
      currency: string;
    };
  };
};

export function EnterpriseQuoteExperience({
  token,
  locale,
}: {
  token: string;
  locale: Locale;
}) {
  const en = locale === 'en';
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/public/enterprise-quotes/' + encodeURIComponent(token), {
      cache: 'no-store',
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            data.error ||
              (en
                ? 'This proposal link is unavailable.'
                : 'Esta ligação já não está disponível.'),
          );
        return data.quote as QuoteData;
      })
      .then((data) => {
        if (active) {
          setQuote(data);
          setName(data.recipientName ?? '');
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : en
                ? 'Unable to load proposal.'
                : 'Não foi possível carregar a proposta.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, en]);

  const money = (cents: number) =>
    new Intl.NumberFormat(en ? 'en-IE' : 'pt-PT', {
      style: 'currency',
      currency: 'EUR',
    }).format(cents / 100);
  const date = (value: string) =>
    new Intl.DateTimeFormat(en ? 'en-IE' : 'pt-PT', {
      dateStyle: 'long',
    }).format(new Date(value));
  const pricing = quote?.version.pricing_result;
  const closed =
    quote &&
    ['accepted', 'rejected', 'expired', 'cancelled', 'converted'].includes(
      quote.status,
    );
  const categoryLabel = (category: string) => {
    const labels: Record<string, [string, string]> = {
      base: ['Plano base', 'Base plan'],
      locations: ['Localizações', 'Locations'],
      professionals: ['Profissionais', 'Professionals'],
      websites: ['Websites', 'Websites'],
      integrations: ['Integrações', 'Integrations'],
      support: ['Suporte', 'Support'],
      implementation: ['Implementação', 'Implementation'],
      customizations: ['Personalizações', 'Customizations'],
    };
    return labels[category]?.[en ? 1 : 0] ?? category;
  };
  const statusLabel = (status: string) => {
    const labels: Record<string, [string, string]> = {
      accepted: ['Aceite', 'Accepted'],
      rejected: ['Rejeitada', 'Rejected'],
      expired: ['Expirada', 'Expired'],
      cancelled: ['Cancelada', 'Cancelled'],
      converted: ['Convertida em contrato', 'Converted to contract'],
    };
    return labels[status]?.[en ? 1 : 0] ?? status;
  };

  async function submit(action: 'accept' | 'reject' | 'request_changes') {
    if (!quote) return;
    if (action === 'accept' && !consent) {
      setError(
        en
          ? 'Acceptance consent is required.'
          : 'Tens de confirmar a aceitação das condições.',
      );
      return;
    }
    if (action === 'request_changes' && message.trim().length < 5) {
      setError(
        en
          ? 'Please describe the changes (at least 5 characters).'
          : 'Descreve as alterações pretendidas (mínimo 5 caracteres).',
      );
      return;
    }
    if (!email.trim()) {
      setError(
        en
          ? 'Enter the email address this proposal was sent to.'
          : 'Indica o email para o qual a proposta foi enviada.',
      );
      return;
    }
    const confirmation =
      action === 'accept'
        ? en
          ? 'Do you accept this proposal and its terms?'
          : 'Confirmas que aceitas esta proposta e as condições apresentadas?'
        : action === 'reject'
          ? en
            ? 'Reject this proposal?'
            : 'Queres mesmo rejeitar esta proposta?'
          : en
            ? 'Send your change request?'
            : 'Enviar o pedido de alterações?';
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setError('');
    setResult('');
    try {
      const response = await fetch(
        '/api/public/enterprise-quotes/' + encodeURIComponent(token),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            name,
            email,
            message,
            consent,
            versionId: quote.version.id,
            locale,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error ||
            (en
              ? 'Unable to submit your response.'
              : 'Não foi possível enviar a resposta.'),
        );
      setResult(
        action === 'accept'
          ? en
            ? 'Proposal accepted. The Silentra team will follow up.'
            : 'Proposta aceite. A equipa Silentra irá dar seguimento aos próximos passos.'
          : action === 'reject'
            ? en
              ? 'Proposal rejected.'
              : 'Proposta rejeitada.'
            : en
              ? 'Change request sent to Silentra.'
              : 'Pedido de alterações enviado à Silentra.',
      );
      if (action !== 'request_changes')
        setQuote((current) =>
          current ? { ...current, status: data.status } : current,
        );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : en
            ? 'Unexpected error.'
            : 'Ocorreu um erro inesperado.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <main className="min-h-screen bg-zinc-950 p-6 text-zinc-300">
        <div className="mx-auto mt-24 max-w-3xl animate-pulse space-y-4">
          <div className="h-8 w-56 rounded bg-white/10" />
          <div className="h-64 rounded-3xl bg-white/5" />
        </div>
      </main>
    );
  if (error && !quote)
    return (
      <main className="grid min-h-screen place-items-center bg-zinc-950 p-6 text-center text-white">
        <div>
          <h1 className="text-xl font-semibold">
            {en ? 'Proposal unavailable' : 'Proposta indisponível'}
          </h1>
          <p role="alert" className="mt-2 text-sm text-zinc-400">
            {error}
          </p>
        </div>
      </main>
    );
  if (!quote || !pricing) return null;

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_45%),#090b0a] px-4 py-8 text-white sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <p className="font-semibold tracking-wide">SILENTRA</p>
            <p className="text-[10px] uppercase tracking-[.25em] text-zinc-500">
              for barbers
            </p>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-400">
            #{quote.quoteNumber}
          </span>
        </header>
        <section className="rounded-3xl border border-white/10 bg-zinc-950/75 p-5 shadow-2xl sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-emerald-300">
            {en
              ? 'Enterprise commercial proposal'
              : 'Proposta comercial Enterprise'}
          </p>
          <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">
            {quote.organizationName}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {en ? 'Prepared for' : 'Preparada para'} {quote.recipientName} ·{' '}
            {en ? 'Version' : 'Versão'} {quote.version.version_number}
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4">
              <p className="text-xs text-zinc-500">
                {en ? 'Valid until' : 'Válida até'}
              </p>
              <p className="mt-1 text-sm font-medium">
                {date(quote.validUntil)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4">
              <p className="text-xs text-zinc-500">
                {en ? 'Billing interval' : 'Periodicidade'}
              </p>
              <p className="mt-1 text-sm font-medium">
                {quote.version.interval === 'year'
                  ? en
                    ? 'Annual'
                    : 'Anual'
                  : en
                    ? 'Monthly'
                    : 'Mensal'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4">
              <p className="text-xs text-zinc-500">
                {en ? 'Contract duration' : 'Duração contratual'}
              </p>
              <p className="mt-1 text-sm font-medium">
                {quote.contractDurationMonths
                  ? String(quote.contractDurationMonths) +
                    (en ? ' months' : ' meses')
                  : en
                    ? 'No fixed term'
                    : 'Sem duração fixa'}
              </p>
            </div>
          </div>
          <h2 className="mt-8 text-lg font-semibold">
            {en ? 'Component comparison' : 'Comparação de componentes'}
          </h2>
          <div className="mt-3 divide-y divide-white/[.07] rounded-2xl border border-white/10">
            {pricing.lines.map((line, index) => (
              <div
                key={line.name + index}
                className="flex flex-wrap items-start justify-between gap-4 p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{line.name}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {line.quantity} × {money(line.unitAmountCents)} ·{' '}
                    {categoryLabel(line.category)} ·{' '}
                    {line.interval === 'one_time'
                      ? en
                        ? 'One-time'
                        : 'Pagamento único'
                      : quote.version.interval === 'year'
                        ? en
                          ? 'Annual'
                          : 'Anual'
                        : en
                          ? 'Monthly'
                          : 'Mensal'}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-medium tabular-nums">
                    {money(line.totalCents)}
                  </p>
                  {line.discountCents > 0 && (
                    <p className="text-xs text-emerald-300">
                      {en ? 'Discount' : 'Desconto'}: −
                      {money(line.discountCents)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-2 rounded-2xl bg-white/[.03] p-4 text-sm">
            <div className="flex justify-between text-zinc-400">
              <span>Subtotal</span>
              <span>{money(pricing.subtotalCents)}</span>
            </div>
            <div className="flex justify-between text-emerald-300">
              <span>{en ? 'Applied discounts' : 'Descontos aplicados'}</span>
              <span>−{money(pricing.discountCents)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>{en ? 'Taxes' : 'Impostos'}</span>
              <span>{money(pricing.taxCents)}</span>
            </div>
            <div className="my-2 border-t border-white/10" />
            <div className="flex justify-between text-base font-semibold">
              <span>{en ? 'Total due now' : 'Total a pagar agora'}</span>
              <span className="tabular-nums">
                {money(pricing.billedNowCents)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-zinc-500">
              <span>{en ? 'Monthly equivalent' : 'Equivalente mensal'}</span>
              <span>{money(pricing.equivalentMonthlyCents)}</span>
            </div>
            <div className="flex justify-between text-xs text-zinc-500">
              <span>
                {en ? 'Annual recurring value' : 'Valor anual recorrente'}
              </span>
              <span>{money(pricing.annualRecurringCents)}</span>
            </div>
            {pricing.oneTimeCents > 0 && (
              <div className="flex justify-between text-xs text-zinc-500">
                <span>{en ? 'One-time services' : 'Serviços pontuais'}</span>
                <span>{money(pricing.oneTimeCents)}</span>
              </div>
            )}
          </div>
          {(quote.terms || quote.version.conditions) && (
            <div className="mt-7 rounded-2xl border border-white/10 p-4">
              <h2 className="font-semibold">
                {en ? 'Commercial terms' : 'Condições comerciais'}
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                {quote.version.conditions || quote.terms}
              </p>
            </div>
          )}
          {closed ? (
            <div
              className="mt-7 rounded-2xl border border-white/10 bg-white/[.03] p-4 text-sm text-zinc-300"
              role="status"
            >
              {quote.status === 'accepted'
                ? en
                  ? 'This proposal has been accepted.'
                  : 'Esta proposta foi aceite.'
                : (en ? 'Proposal status' : 'Estado da proposta') +
                  ': ' +
                  statusLabel(quote.status) +
                  '.'}
            </div>
          ) : (
            <div className="mt-8 space-y-4">
              <h2 className="text-lg font-semibold">
                {en ? 'Your response' : 'A tua resposta'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-zinc-400">
                  {en ? 'Name' : 'Nome'}
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={160}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50"
                  />
                </label>
                <label className="text-xs text-zinc-400">
                  {en ? 'Proposal email' : 'Email associado à proposta'}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={254}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50"
                  />
                </label>
              </div>
              <label className="block text-xs text-zinc-400">
                {en
                  ? 'Message / requested changes'
                  : 'Mensagem / alterações pretendidas'}
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                  maxLength={3000}
                  className="mt-1 w-full resize-y rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-white outline-none focus:border-emerald-300/50"
                />
              </label>
              <label className="flex items-start gap-3 text-xs leading-5 text-zinc-400">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-1 accent-emerald-400"
                />
                {en
                  ? 'I have reviewed and accept the prices, components and terms in this proposal version.'
                  : 'Confirmo que revi e aceito os preços, componentes e condições apresentados nesta versão.'}
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <button
                  disabled={busy || !consent || !name.trim() || !email.trim()}
                  onClick={() => void submit('accept')}
                  className="rounded-xl bg-emerald-300 px-4 py-3 text-sm font-semibold text-zinc-950 disabled:opacity-40"
                >
                  {en ? 'Accept proposal' : 'Aceitar proposta'}
                </button>
                <button
                  disabled={
                    busy ||
                    !name.trim() ||
                    !email.trim() ||
                    message.trim().length < 5
                  }
                  onClick={() => void submit('request_changes')}
                  className="rounded-xl border border-white/10 px-4 py-3 text-sm text-zinc-200 disabled:opacity-40"
                >
                  {en ? 'Request changes' : 'Solicitar alterações'}
                </button>
                <button
                  disabled={busy || !name.trim() || !email.trim()}
                  onClick={() => void submit('reject')}
                  className="rounded-xl border border-rose-300/20 px-4 py-3 text-sm text-rose-200 disabled:opacity-40"
                >
                  {en ? 'Reject proposal' : 'Rejeitar proposta'}
                </button>
              </div>
            </div>
          )}
          {result && (
            <p
              role="status"
              aria-live="polite"
              className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/10 p-3 text-sm text-emerald-200"
            >
              {result}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/10 p-3 text-sm text-rose-200"
            >
              {error}
            </p>
          )}
        </section>
        <footer className="mt-6 text-center text-xs text-zinc-600">
          {en
            ? 'Confidential commercial proposal'
            : 'Proposta comercial confidencial'}{' '}
          · Silentra for Barbers
        </footer>
      </div>
    </main>
  );
}
