'use client';

import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';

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
    <div className="mt-8 flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-300 px-4 text-sm font-semibold text-[#07120d] transition-colors duration-100 hover:bg-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
      >
        <Share2 aria-hidden="true" size={15} />
        {isEnglish ? 'Share update' : 'Partilhar atualização'}
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-4 text-sm font-semibold text-zinc-300 transition-colors duration-100 hover:border-white/20 hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
      >
        {feedback === 'copied' ? (
          <Check aria-hidden="true" size={15} className="text-emerald-300" />
        ) : (
          <Copy aria-hidden="true" size={15} />
        )}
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
        className="basis-full text-xs text-zinc-400"
      >
        {feedbackText}
      </span>
    </div>
  );
}
