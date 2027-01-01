'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, Star } from 'lucide-react';
import {
  AccountNotice,
  AccountShell,
  accountSelect,
  accountSubmit,
} from '@/components/auth/account-shell';
import { publicOutline } from '@/components/marketing/public-ui';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';

type PublicReviewFormProps = {
  barbershopId: string;
  barbershopName: string;
  slug: string;
  hasReviewAccess: boolean;
  reviewStatus: 'already-used' | 'expired' | 'invalid' | 'unavailable' | null;
};

type ReviewResponse = {
  success?: boolean;
  accepted?: boolean;
  error?: string;
};

export function PublicReviewForm({
  barbershopId,
  barbershopName,
  slug,
  hasReviewAccess,
  reviewStatus,
}: PublicReviewFormProps) {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const copy = isEnglish
    ? {
        title: 'How was your visit?',
        description: `Share how your appointment at ${barbershopName} went. Your feedback helps this barbershop improve.`,
        rating: 'Your rating',
        chooseRating: 'Choose a rating from 1 to 5 stars',
        comment: 'Comment (optional)',
        commentHint: 'Tell us what went well or what could be better.',
        submit: 'Send review',
        sending: 'Sending review…',
        back: 'Back to barbershop',
        secure:
          'No account required. Each review link is unique, expires, and can only be used once.',
        thankYou: 'Thank you for your feedback.',
        thankYouDescription: 'Your review has been submitted successfully.',
        noAccessTitle: 'A personal review link is required',
        noAccessDescription:
          'To keep reviews genuine, you can only submit a review using the secure link sent by email after a completed appointment. You do not need an account.',
        stars: (value: number) => `${value} out of 5 stars`,
        usedTitle: 'This review has already been submitted',
        usedDescription:
          'This personal review link has already been used. Each appointment can only receive one review.',
        expiredTitle: 'This review link has expired',
        expiredDescription:
          'This personal review link is no longer valid. Please contact the barbershop if you need help.',
        invalidTitle: 'This review link is not valid',
        invalidDescription:
          'We could not validate this personal review link. Open the original email or contact the barbershop.',
        unavailableTitle: 'We could not verify this link',
        unavailableDescription:
          'The review service is temporarily unavailable. Please try again in a few minutes.',
      }
    : {
        title: 'Como correu a tua visita?',
        description: `Partilha como correu o teu atendimento na ${barbershopName}. A tua opinião ajuda esta barbearia a melhorar.`,
        rating: 'A tua classificação',
        chooseRating: 'Escolhe uma classificação de 1 a 5 estrelas',
        comment: 'Comentário (opcional)',
        commentHint: 'Conta-nos o que correu bem ou o que podia melhorar.',
        submit: 'Enviar avaliação',
        sending: 'A enviar avaliação…',
        back: 'Voltar à barbearia',
        secure:
          'Não precisas de criar conta. Cada ligação é única, expira e só pode ser utilizada uma vez.',
        thankYou: 'Obrigado pela tua opinião.',
        thankYouDescription: 'A tua avaliação foi enviada com sucesso.',
        noAccessTitle: 'É necessária uma ligação pessoal',
        noAccessDescription:
          'Para manter as avaliações genuínas, só podes enviar uma avaliação através da ligação segura recebida por email após um atendimento concluído. Não precisas de criar conta.',
        stars: (value: number) => `${value} de 5 estrelas`,
        usedTitle: 'Esta avaliação já foi enviada',
        usedDescription:
          'Esta ligação pessoal já foi utilizada. Cada atendimento só pode receber uma avaliação.',
        expiredTitle: 'Esta ligação de avaliação expirou',
        expiredDescription:
          'Esta ligação pessoal já não é válida. Contacta a barbearia se precisares de ajuda.',
        invalidTitle: 'Esta ligação de avaliação não é válida',
        invalidDescription:
          'Não foi possível validar esta ligação pessoal. Abre o email original ou contacta a barbearia.',
        unavailableTitle: 'Não foi possível verificar a ligação',
        unavailableDescription:
          'O serviço de avaliações está temporariamente indisponível. Tenta novamente dentro de alguns minutos.',
      };

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!hasReviewAccess) {
      setError(copy.noAccessDescription);
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setError(
        isEnglish
          ? 'Choose a rating between 1 and 5 stars.'
          : 'Escolhe uma classificação entre 1 e 5 estrelas.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/public/reviews', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          barbershopId,
          rating,
          comment: comment.trim(),
          website,
        }),
      });
      const payload = (await response
        .json()
        .catch(() => ({}))) as ReviewResponse;

      if (!response.ok || (!payload.success && !payload.accepted)) {
        throw new Error(
          payload.error ||
            (isEnglish
              ? 'We could not submit your review. Please try again.'
              : 'Não foi possível enviar a avaliação. Tenta novamente.'),
        );
      }

      setSubmitted(true);
      setRating(0);
      setComment('');
      setWebsite('');
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : isEnglish
            ? 'We could not submit your review. Please try again.'
            : 'Não foi possível enviar a avaliação. Tenta novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const backLink = (
    <Link
      href={`/barbershops/${encodeURIComponent(slug)}`}
      className={publicOutline}
    >
      {copy.back}
    </Link>
  );
  const [title, intro] = submitted
    ? [copy.thankYou, copy.thankYouDescription]
    : reviewStatus === 'already-used'
      ? [copy.usedTitle, copy.usedDescription]
      : reviewStatus === 'expired'
        ? [copy.expiredTitle, copy.expiredDescription]
        : reviewStatus === 'unavailable'
          ? [copy.unavailableTitle, copy.unavailableDescription]
          : reviewStatus
            ? [copy.invalidTitle, copy.invalidDescription]
            : !hasReviewAccess
              ? [copy.noAccessTitle, copy.noAccessDescription]
              : [copy.title, copy.description];
  const canReview = hasReviewAccess && !reviewStatus && !submitted;

  return (
    <AccountShell
      navbar={false}
      title={title}
      intro={
        canReview ? (
          <>
            <p>{intro}</p>
            <p className="mt-4 text-base">{copy.secure}</p>
          </>
        ) : (
          <p role="status" aria-live="polite">
            {intro}
          </p>
        )
      }
    >
      {canReview ? (
        <form onSubmit={submitReview} className="relative space-y-8">
          <fieldset>
            <legend className="text-base font-medium">{copy.rating}</legend>
            <div
              className="-ml-2 mt-3 flex flex-wrap gap-1"
              aria-label={copy.chooseRating}
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={copy.stars(value)}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  className="flex size-14 items-center justify-center rounded-[var(--silentra-radius-control)] outline-none transition-colors hover:bg-[#202020] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  <Star
                    className={`size-9 transition-colors ${value <= rating ? 'fill-[#F5F5F5] text-[#F5F5F5]' : 'text-[#6F6F6F]'}`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
            <p className="mt-2 text-base text-[var(--text-secondary)]">
              {rating > 0 ? copy.stars(rating) : copy.chooseRating}
            </p>
          </fieldset>

          <label className="block">
            <span className="text-base font-medium">{copy.comment}</span>
            <textarea
              value={comment}
              onChange={(event) =>
                setComment(event.target.value.slice(0, 1000))
              }
              maxLength={1000}
              rows={5}
              placeholder={copy.commentHint}
              className={`${accountSelect} mt-2 h-auto min-h-36 resize-y py-4 leading-relaxed`}
            />
            <span className="mt-1 block text-right text-sm tabular-nums text-[var(--text-secondary)]">
              {comment.length}/1000
            </span>
          </label>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden"
          >
            <label htmlFor="review-website">Website</label>
            <input
              id="review-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>

          {error ? <AccountNotice tone="error">{error}</AccountNotice> : null}

          <Button
            type="submit"
            disabled={submitting || rating < 1}
            className={accountSubmit}
          >
            {submitting ? (
              <>
                <Loader2
                  className="mr-2 size-4 animate-spin"
                  aria-hidden="true"
                />
                {copy.sending}
              </>
            ) : (
              copy.submit
            )}
          </Button>
        </form>
      ) : (
        <div className="border-t border-[var(--border-subtle)] pt-6">
          {backLink}
        </div>
      )}
    </AccountShell>
  );
}
