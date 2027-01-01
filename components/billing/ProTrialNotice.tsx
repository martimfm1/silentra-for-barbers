'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function ProTrialNotice() {
  const [eligible, setEligible] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/stripe/trial-eligibility', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return { eligible: false };
        return response.json() as Promise<{ eligible?: boolean }>;
      })
      .then((data) => {
        if (active) setEligible(data.eligible === true);
      })
      .catch(() => {
        if (active) setEligible(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading || !eligible) return null;

  return (
    <section
      className="silentra-panel"
      aria-label="Oferta de 14 dias do plano Pro"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="min-w-0">
            <h2 className="mt-1 text-base font-semibold text-zinc-50 sm:text-lg">
              14 dias de Barbers Pro grátis com o código TRIALPRO.
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">
              O código é aplicado automaticamente no checkout para novos membros
              elegíveis. Depois dos primeiros 14 dias, aplica-se o preço normal
              do plano.
            </p>
          </div>
        </div>
        <Link
          href="/plans"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-[#101010] transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          Ver Pro
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
