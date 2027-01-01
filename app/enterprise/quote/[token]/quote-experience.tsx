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
      <main className="min-h-screen bg-[#101010] p-6 text-zinc-300">
        <div className="mx-auto mt-24 max-w-3xl animate-pulse space-y-4">
          <div className="h-8 w-56 rounded bg-white/10" />
          <div className="h-64 rounded-3xl bg-white/5" />
        </div>
      </main>
    );
  if (error && !quote)
    return (
      <main className="flex min-h-screen items-center bg-[#101010] p-6 text-[#F5F5F5]">
        <div className="mx-auto w-full max-w-7xl">
          <h1 className="text-4xl font-semibold tracking-[-0.05em] sm:text-6xl">
            {en ? 'Proposal unavailable' : 'Proposta indisponível'}
          </h1>
          <p role="alert" className="mt-4 text-lg text-[#A3A3A3]">
            {error}
          </p>
        </div>
      </main>
    );
  if (!quote || !pricing) return null;

  return (
    <main className="min-h-screen bg-[#101010] px-4 py-8 text-[#F5F5F5] sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <p className="font-semibold tracking-[-0.02em]">
              Silentra for Barbers
            </p>
          </div>
          <span className="text-sm text-zinc-400">#{quote.quoteNumber}</span>
        </header>
        <section>
          <h1 className="mt-12 text-balance text-4xl font-semibold tracking-[-0.05em] sm:text-6xl">
            {quote.organizationName}
          </h1>
          <p className="mt-4 text-lg text-[#A3A3A3]">
            {en ? 'Prepared for' : 'Preparada para'} {quote.recipientName} ·{' '}
            {en ? 'Version' : 'Versão'} {quote.version.version_number}
          </p>
          <div className="silentra-stats mt-10">
            <div className="silentra-stat">
              <p className="silentra-stat-label">
                {en ? 'Valid until' : 'Válida até'}
              </p>
              <p className="silentra-stat-value">{date(quote.validUntil)}</p>
            </div>
            <div className="silentra-stat">
              <p className="silentra-stat-label">
                {en ? 'Billing interval' : 'Periodicidade'}
              </p>
              <p className="silentra-stat-value">
                {quote.version.interval === 'year'
                  ? en
                    ? 'Annual'
                    : 'Anual'
                  : en
                    ? 'Monthly'
                    : 'Mensal'}
              </p>
            </div>
            <div className="silentra-stat">
              <p className="silentra-stat-label">
                {en ? 'Contract duration' : 'Duração contratual'}
              </p>
              <p className="silentra-stat-value">
                {quote.contractDurationMonths
                  ? String(quote.contractDurationMonths) +
                    (en ? ' months' : ' meses')
                  : en
                    ? 'No fixed term'
                    : 'Sem duração fixa'}
              </p>
            </div>
          </div>
          <h2 className="mt-14 text-2xl font-semibold tracking-[-0.035em]">
            {en ? 'Component comparison' : 'Comparação de componentes'}
          </h2>
          <div className="mt-3 divide-y divide-white/[.08] border-y border-white/10">
            {pricing.lines.map((line, index) => (
              <div
                key={line.name + index}
                className="flex flex-wrap items-start justify-between gap-4 py-4"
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
          <div className="mt-10 space-y-3 rounded-3xl bg-[#F5F5F5] p-6 text-base text-[#101010] sm:p-8">
            <div className="flex justify-between text-[#5C5C5C]">
              <span>Subtotal</span>
              <span>{money(pricing.subtotalCents)}</span>
            </div>
            <div className="flex justify-between text-[#101010]">
              <span>{en ? 'Applied discounts' : 'Descontos aplicados'}</span>
              <span>−{money(pricing.discountCents)}</span>
            </div>
            <div className="flex justify-between text-[#5C5C5C]">
              <span>{en ? 'Taxes' : 'Impostos'}</span>
              <span>{money(pricing.taxCents)}</span>
            </div>
            <div className="my-2 border-t border-[#D4D4D4]" />
            <div className="flex justify-between items-baseline text-2xl font-semibold tracking-[-0.035em]">
              <span>{en ? 'Total due now' : 'Total a pagar agora'}</span>
              <span className="tabular-nums">
                {money(pricing.billedNowCents)}
              </span>
            </div>
            <div className="flex justify-between text-sm text-[#5C5C5C]">
              <span>{en ? 'Monthly equivalent' : 'Equivalente mensal'}</span>
              <span>{money(pricing.equivalentMonthlyCents)}</span>
            </div>
            <div className="flex justify-between text-sm text-[#5C5C5C]">
              <span>
                {en ? 'Annual recurring value' : 'Valor anual recorrente'}
              </span>
              <span>{money(pricing.annualRecurringCents)}</span>
            </div>
            {pricing.oneTimeCents > 0 && (
              <div className="flex justify-between text-sm text-[#5C5C5C]">
                <span>{en ? 'One-time services' : 'Serviços pontuais'}</span>
                <span>{money(pricing.oneTimeCents)}</span>
              </div>
            )}
          </div>
          {(quote.terms || quote.version.conditions) && (
            <div className="mt-10 border-t border-white/10 pt-6">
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
              className="silentra-panel mt-7 text-sm text-zinc-300"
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
                <label className="text-sm text-zinc-400">
                  {en ? 'Name' : 'Nome'}
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={160}
                    className="mt-2 min-h-12 w-full rounded-md border border-white/20 bg-[#191919] px-4 py-3 text-base text-white outline-none focus:border-primary"
                  />
                </label>
                <label className="text-sm text-zinc-400">
                  {en ? 'Proposal email' : 'Email associado à proposta'}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={254}
                    className="mt-2 min-h-12 w-full rounded-md border border-white/20 bg-[#191919] px-4 py-3 text-base text-white outline-none focus:border-primary"
                  />
                </label>
              </div>
              <label className="block text-sm text-zinc-400">
                {en
                  ? 'Message / requested changes'
                  : 'Mensagem / alterações pretendidas'}
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                  maxLength={3000}
                  className="mt-2 w-full resize-y rounded-md border border-white/20 bg-[#191919] px-4 py-3 text-base text-white outline-none focus:border-primary"
                />
              </label>
              <label className="flex items-start gap-3 text-sm leading-6 text-zinc-300">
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
                  className="rounded-md bg-primary px-4 py-3 text-sm font-semibold text-[#101010] disabled:opacity-40"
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
                  className="rounded-md border border-white/10 px-4 py-3 text-sm text-zinc-200 disabled:opacity-40"
                >
                  {en ? 'Request changes' : 'Solicitar alterações'}
                </button>
                <button
                  disabled={busy || !name.trim() || !email.trim()}
                  onClick={() => void submit('reject')}
                  className="rounded-md border border-rose-300/20 px-4 py-3 text-sm text-rose-200 disabled:opacity-40"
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
              className="mt-6 border-l-2 border-primary pl-4 text-base"
            >
              {result}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-6 text-base text-rose-300">
              {error}
            </p>
          )}
        </section>
        <footer className="mt-16 border-t border-white/10 pt-5 text-sm text-[#A3A3A3]">
          {en
            ? 'Confidential commercial proposal'
            : 'Proposta comercial confidencial'}{' '}
          · Silentra for Barbers
        </footer>
      </div>
    </main>
  );
}
