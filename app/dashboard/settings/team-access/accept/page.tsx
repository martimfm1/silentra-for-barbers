'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ShieldCheck } from 'lucide-react';

export default function AcceptEnterpriseInvitePage() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const router = useRouter();
  const [status, setStatus] = useState(
    isEnglish ? 'Validating invitation…' : 'A validar convite…',
  );
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  async function accept() {
    setBusy(true);
    try {
      const response = await fetch('/api/enterprise/team/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? 'Não foi possível aceitar o convite.');
      setStatus('Convite aceite. A tua equipa está pronta.');
      setTimeout(() => router.replace('/dashboard'), 1200);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : 'Erro ao aceitar convite.',
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const raw = window.location.hash.slice(1);
    setToken(raw);
    if (!/^[a-f0-9]{64}$/i.test(raw))
      setStatus(
        isEnglish
          ? 'This invitation link is invalid.'
          : 'O link de convite não é válido.',
      );
  }, []);
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-lg items-center px-4 py-10">
      <Card className="w-full border-white/10 bg-zinc-950/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-white">
            <ShieldCheck className="size-5 text-emerald-300" />
            {isEnglish ? 'Team invitation' : 'Convite de equipa'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-zinc-400">{status}</p>
          {/^[a-f0-9]{64}$/i.test(token) && (
            <Button
              onClick={() => void accept()}
              disabled={busy}
              className="w-full"
            >
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {isEnglish ? 'Accept invitation' : 'Aceitar convite'}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
