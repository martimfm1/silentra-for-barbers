'use client';

import Link from 'next/link';
import { useState } from 'react';
import { publicOutline } from '@/components/marketing/public-ui';
import {
  AccountNotice,
  AccountShell,
  accountSubmit,
} from '@/components/auth/account-shell';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLanguage } from '@/context/LanguageContext';

type Offer = {
  shopId: string;
  vacancyId: string;
  waitlistId: string;
  expires: string;
  signature: string;
};

export default function WaitlistDeclineClient({
  offer,
}: {
  offer: Offer | null;
}) {
  const { locale } = useLanguage();
  const en = locale === 'en';
  const [state, setState] = useState<
    'ready' | 'submitting' | 'success' | 'error'
  >(offer ? 'ready' : 'error');
  const [message, setMessage] = useState(
    offer
      ? ''
      : en
        ? 'This link is invalid or incomplete.'
        : 'Este link não é válido ou está incompleto.',
  );

  async function decline() {
    if (!offer || state !== 'ready') return;
    setState('submitting');
    setMessage('');
    try {
      const response = await fetch(
        `/api/shops/${offer.shopId}/waitlist/decline`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vacancyId: offer.vacancyId,
            waitlistId: offer.waitlistId,
            expires: offer.expires,
            signature: offer.signature,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        const messages: Record<string, string> = en
          ? {
              INVALID_LINK: 'This confirmation link is invalid.',
              SERVICE_UNAVAILABLE:
                'The service is temporarily unavailable. Please try again later.',
              OFFER_EXPIRED: 'This offer has expired.',
              OFFER_UNAVAILABLE: 'This offer is no longer available.',
              OFFER_ALREADY_UPDATED:
                'This offer has already been updated or used.',
              RATE_LIMITED: 'Too many attempts. Please try again later.',
            }
          : {
              INVALID_LINK: 'Este link de confirmação não é válido.',
              SERVICE_UNAVAILABLE:
                'O serviço está temporariamente indisponível. Tenta novamente mais tarde.',
              OFFER_EXPIRED: 'Esta proposta já expirou.',
              OFFER_UNAVAILABLE: 'Esta proposta já não está disponível.',
              OFFER_ALREADY_UPDATED:
                'Esta proposta já foi atualizada ou utilizada.',
              RATE_LIMITED:
                'Demasiadas tentativas. Tenta novamente mais tarde.',
            };
        throw new Error(
          messages[String(payload.code)] ||
            (en
              ? 'This offer could not be updated.'
              : 'Não foi possível atualizar esta proposta.'),
        );
      }
      setState('success');
    } catch (error) {
      setState('error');
      setMessage(
        error instanceof Error
          ? error.message
          : en
            ? 'This offer could not be updated.'
            : 'Não foi possível atualizar esta proposta.',
      );
    }
  }

  if (state === 'success') {
    return (
      <AccountShell
        navbar={false}
        title={en ? 'Offer declined' : 'Proposta recusada'}
        intro={
          <p role="status">
            {en
              ? 'You are no longer in this offer. The opening may now be offered to another customer.'
              : 'Já não fazes parte desta proposta. A vaga pode agora ser proposta a outro cliente.'}
          </p>
        }
      >
        {null}
      </AccountShell>
    );
  }

  return (
    <AccountShell
      navbar={false}
      title={
        offer
          ? en
            ? 'Decline this opening?'
            : 'Recusar esta vaga?'
          : en
            ? 'This link does not work'
            : 'Este link não funciona'
      }
      intro={
        !offer
          ? null
          : en
            ? 'We will remove you from this offer so the barbershop can offer the opening to the next customer.'
            : 'Vamos retirar-te desta proposta para que a barbearia possa oferecer a vaga ao próximo cliente.'
      }
    >
      <div className="grid gap-5 border-t border-[var(--border-subtle)] pt-8">
        {state === 'error' ? (
          <AccountNotice tone="error">{message}</AccountNotice>
        ) : null}
        {offer ? (
          <>
            <Button
              type="button"
              className={accountSubmit}
              disabled={state === 'submitting'}
              onClick={() => void decline()}
            >
              {state === 'submitting' ? (
                <Spinner className="size-4" aria-hidden="true" />
              ) : null}
              {state === 'submitting'
                ? en
                  ? 'Updating'
                  : 'A atualizar'
                : en
                  ? 'Yes, decline this offer'
                  : 'Sim, recusar esta vaga'}
            </Button>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {en
                ? 'The email link only takes effect after you confirm here.'
                : 'O link do email só tem efeito depois de confirmares aqui.'}
            </p>
          </>
        ) : (
          <>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              {en
                ? 'Open the link in the most recent email from the barbershop. If you already declined, there is nothing else to do.'
                : 'Abre o link do email mais recente da barbearia. Se já recusaste, não tens de fazer mais nada.'}
            </p>
            <Link href="/my-bookings" className={publicOutline}>
              {en ? 'See my bookings' : 'Ver as minhas marcações'}
            </Link>
          </>
        )}
      </div>
    </AccountShell>
  );
}
