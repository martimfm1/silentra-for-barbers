'use client';

import { useState } from 'react';
import { publicLink, publicOutline } from '@/components/marketing/public-ui';

type Props = {
  title: string;
  text: string;
  url: string;
  isEnglish: boolean;
};

async function copyToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Continue with the selection-based fallback when clipboard permission is unavailable.
    }
  }

  const activeElement =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  field.style.pointerEvents = 'none';
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  activeElement?.focus({ preventScroll: true });

  if (!copied) throw new Error('CLIPBOARD_UNAVAILABLE');
}

export function ChangelogArticleShare({ title, text, url, isEnglish }: Props) {
  const [feedback, setFeedback] = useState<
    'idle' | 'copied' | 'shared' | 'error'
  >('idle');

  const copyLink = async () => {
    try {
      await copyToClipboard(url);
      setFeedback('copied');
    } catch {
      setFeedback('error');
    }
  };

  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        setFeedback('shared');
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }

    await copyLink();
  };

  const feedbackText = {
    idle: '',
    copied: isEnglish ? 'Link copied.' : 'Ligação copiada.',
    shared: isEnglish ? 'Ready to share.' : 'Partilha iniciada.',
    error: isEnglish
      ? 'Could not copy the link. Try selecting the page address.'
      : 'Não foi possível copiar. Experimenta copiar o endereço da página.',
  }[feedback];

  return (
    <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2">
      <button
        type="button"
        onClick={() => void share()}
        className={publicOutline}
      >
        {isEnglish ? 'Share update' : 'Partilhar atualização'}
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        className={`${publicLink} min-h-11`}
      >
        {feedback === 'copied'
          ? isEnglish
            ? 'Copied'
            : 'Copiado'
          : isEnglish
            ? 'Copy link'
            : 'Copiar ligação'}
      </button>
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="basis-full text-base text-[var(--text-secondary)]"
      >
        {feedbackText}
      </span>
    </div>
  );
}
