'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { publicLink } from '@/components/marketing/public-ui';

type Props = { slug: string };

export default function LoyaltyMembershipActions({ slug }: Props) {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      const response = await fetch(
        `/api/loyalty/me?slug=${encodeURIComponent(slug)}`,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => ({}));
      setAuthenticated(response.ok && data.authenticated === true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [slug]);

  function enter() {
    const emailInput = document.querySelector<HTMLInputElement>(
      'input[type="email"]',
    );
    emailInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    emailInput?.focus({ preventScroll: true });
  }

  async function leave() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/loyalty/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || 'Não foi possível sair da fidelização.');
      toast.success(
        'Saíste da fidelização. Os teus pontos ficam guardados para uma futura reentrada nesta barbearia.',
      );
      window.location.reload();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível sair da fidelização.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) return null;

  return (
    <button
      type="button"
      onClick={authenticated ? () => void leave() : enter}
      disabled={busy}
      className={`${publicLink} inline-flex min-h-11 items-center bg-[var(--bg-canvas)] disabled:opacity-60`}
    >
      {authenticated
        ? busy
          ? 'A sair…'
          : 'Sair da fidelização'
        : 'Entrar na fidelização'}
    </button>
  );
}
