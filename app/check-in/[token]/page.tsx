'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import {
  AccountFacts,
  AccountNotice,
  AccountShell,
  accountSelect,
  accountSubmit,
} from '@/components/auth/account-shell';
import { AuthField } from '@/components/auth/auth-field';
import { LightPanel, publicOutline } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';

type CheckInData = {
  barbershopName: string;
  services: { id: string; name: string; duration: number | null }[];
  professionals: { id: string; name: string }[];
};

type CheckInResult = {
  reference: string;
  position: number;
  estimatedWaitMinutes: number | null;
};

function localizeError(message: string, isEnglish: boolean) {
  if (!isEnglish) return message;
  const translations: Record<string, string> = {
    'Este check-in não está disponível.': 'This check-in is unavailable.',
    'Não foi possível carregar o check-in.': 'Could not load check-in.',
    'Não foi possível carregar os dados do check-in.':
      'Could not load check-in details.',
    'Confirma o serviço e preenche o nome e o telefone corretamente.':
      'Choose a service and enter a valid name and phone number.',
    'Demasiados pedidos. Tenta novamente mais tarde.':
      'Too many attempts. Please try again later.',
    'O serviço selecionado já não está disponível.':
      'The selected service is no longer available.',
    'O profissional selecionado já não está disponível.':
      'The selected barber is no longer available.',
    'Não foi possível validar o check-in.': 'Could not validate this check-in.',
    'Já existe um check-in ativo com este número de telefone.':
      'An active check-in already exists for this phone number.',
    'Não foi possível concluir o check-in. Tenta novamente.':
      'Could not complete check-in. Please try again.',
  };
  return translations[message] ?? message;
}

export default function WalkInCheckInPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [data, setData] = useState<CheckInData | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckInResult | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/check-in/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload) {
          throw new Error(
            localizeError(
              payload?.error || 'Este check-in não está disponível.',
              isEnglish,
            ),
          );
        }
        if (active) {
          setData(payload as CheckInData);
          setServiceId(payload.services?.[0]?.id ?? '');
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : isEnglish
                ? 'Could not load check-in.'
                : 'Não foi possível carregar o check-in.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, isEnglish]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(
        `/api/check-in/${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId,
            professionalId: professionalId || null,
            customerName,
            customerPhone,
            customerEmail: customerEmail || null,
          }),
        },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(
          localizeError(
            payload?.error ||
              'Não foi possível concluir o check-in. Tenta novamente.',
            isEnglish,
          ),
        );
      }
      setResult({
        reference: payload.reference,
        position: payload.position,
        estimatedWaitMinutes:
          typeof payload.estimatedWaitMinutes === 'number'
            ? payload.estimatedWaitMinutes
            : null,
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : isEnglish
            ? 'Could not complete check-in.'
            : 'Não foi possível concluir o check-in.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const shopName =
    data?.barbershopName || (isEnglish ? 'Barbershop' : 'Barbearia');

  if (result) {
    return (
      <AccountShell
        navbar={false}
        title={isEnglish ? 'You are in the queue' : 'Já estás na fila'}
        intro={
          <p>
            {isEnglish
              ? 'The team will call you when it is your turn. No account is needed.'
              : 'A equipa chama-te quando chegar a tua vez. Não precisas de criar conta.'}
          </p>
        }
      >
        <LightPanel>
          <p className="text-base text-[#5C5C5C]">
            {isEnglish ? 'Current position' : 'Posição atual'}
          </p>
          <p className="mt-2 text-[6rem] font-semibold leading-[0.85] tracking-[-0.07em] sm:text-[8rem]">
            {result.position}
          </p>
          <div className="mt-8 border-t border-[#D4D4D4] pt-4">
            <AccountFacts
              items={[
                [isEnglish ? 'Barbershop' : 'Barbearia', shopName],
                [
                  isEnglish ? 'Your reference' : 'A tua referência',
                  result.reference,
                ],
                ...(result.estimatedWaitMinutes !== null
                  ? [
                      [
                        isEnglish ? 'Estimated wait' : 'Espera estimada',
                        `${result.estimatedWaitMinutes} min`,
                      ] as const,
                    ]
                  : []),
              ]}
            />
          </div>
        </LightPanel>
      </AccountShell>
    );
  }

  if (!loading && !data) {
    return (
      <AccountShell
        navbar={false}
        title={isEnglish ? 'Check-in is unavailable' : 'Check-in indisponível'}
        intro={
          <p role="alert">
            {error}{' '}
            {isEnglish
              ? 'Scan the code on the counter again or talk to the team.'
              : 'Volta a ler o código do balcão ou fala com a equipa.'}
          </p>
        }
      >
        <Link
          href="/barbershops"
          className={'w-full sm:w-fit ' + publicOutline}
        >
          {isEnglish ? 'Find a barbershop' : 'Procurar uma barbearia'}
        </Link>
      </AccountShell>
    );
  }

  return (
    <AccountShell
      navbar={false}
      title={
        loading
          ? isEnglish
            ? 'Preparing check-in'
            : 'A preparar o check-in'
          : isEnglish
            ? 'Join the queue'
            : 'Entra na fila'
      }
      intro={
        loading ? null : (
          <p>
            {isEnglish
              ? `At ${shopName}, without creating an account.`
              : `${shopName}, sem criar conta.`}
          </p>
        )
      }
    >
      {loading ? null : data?.services.length === 0 ? (
        <p className="border-t border-[var(--border-subtle)] pt-8 text-lg leading-relaxed text-[var(--text-secondary)]">
          {isEnglish
            ? 'There are no services available for check-in right now.'
            : 'Não existem serviços disponíveis para check-in neste momento.'}
        </p>
      ) : (
        <form className="grid gap-4" onSubmit={submit}>
          <div>
            <label
              htmlFor="check-in-service"
              className="flex min-h-11 items-center text-base font-medium"
            >
              {isEnglish ? 'Service' : 'Serviço'}
            </label>
            <select
              id="check-in-service"
              required
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              className={accountSelect}
            >
              {data?.services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                  {service.duration ? ` (${service.duration} min)` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="check-in-professional"
              className="flex min-h-11 items-center text-base font-medium"
            >
              {isEnglish ? 'Barber (optional)' : 'Profissional (opcional)'}
            </label>
            <select
              id="check-in-professional"
              value={professionalId}
              onChange={(event) => setProfessionalId(event.target.value)}
              className={accountSelect}
            >
              <option value="">
                {isEnglish ? 'Any barber' : 'Qualquer profissional'}
              </option>
              {data?.professionals.map((professional) => (
                <option key={professional.id} value={professional.id}>
                  {professional.name}
                </option>
              ))}
            </select>
          </div>
          <AuthField
            id="check-in-name"
            label={isEnglish ? 'Name' : 'Nome'}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
          <AuthField
            id="check-in-phone"
            label={isEnglish ? 'Phone number' : 'Telemóvel'}
            required
            type="tel"
            inputMode="tel"
            minLength={7}
            maxLength={30}
            autoComplete="tel"
            value={customerPhone}
            onChange={(event) => setCustomerPhone(event.target.value)}
          />
          <AuthField
            id="check-in-email"
            label={isEnglish ? 'Email (optional)' : 'Email (opcional)'}
            type="email"
            maxLength={254}
            autoComplete="email"
            value={customerEmail}
            onChange={(event) => setCustomerEmail(event.target.value)}
          />

          {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}

          <Button
            type="submit"
            disabled={submitting || !serviceId}
            className={'mt-2 ' + accountSubmit}
          >
            {submitting
              ? isEnglish
                ? 'Confirming'
                : 'A confirmar'
              : isEnglish
                ? 'Join the queue'
                : 'Entrar na fila'}
          </Button>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {isEnglish
              ? 'Your details are only used to manage this walk-in visit.'
              : 'Os teus dados são usados apenas para gerir este atendimento presencial.'}
          </p>
        </form>
      )}
    </AccountShell>
  );
}
