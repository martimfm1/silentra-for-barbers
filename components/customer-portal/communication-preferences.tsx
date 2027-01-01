'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Mail,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

type EmailPreference = {
  email: string;
  enabled: boolean;
};

type ShopPreference = {
  barbershopId: string;
  barbershopName: string;
  emails: EmailPreference[];
  smsEnabled: boolean;
  smsPhoneAvailable: boolean;
  smsPhoneChanged: boolean;
};

type PreferencesResponse = {
  success?: boolean;
  error?: string;
  smsAvailable?: boolean;
  shops?: ShopPreference[];
};

export function CustomerCommunicationPreferences() {
  const [shops, setShops] = useState<ShopPreference[]>([]);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch('/api/customer-portal/communications', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const body = (await response.json()) as PreferencesResponse;
      if (!response.ok)
        throw new Error(
          body.error || 'Não foi possível carregar as preferências.',
        );
      setShops(Array.isArray(body.shops) ? body.shops : []);
      setSmsAvailable(body.smsAvailable === true);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as preferências.';
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updatePreference = async (input: {
    barbershopId: string;
    channel: 'email' | 'sms';
    enabled: boolean;
    email?: string;
  }) => {
    const key =
      input.channel === 'email'
        ? input.barbershopId + ':' + input.email
        : input.barbershopId + ':sms';
    setBusy(key);
    try {
      const response = await fetch('/api/customer-portal/communications', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(input),
      });
      const body = (await response.json()) as {
        success?: boolean;
        error?: string;
      };
      if (!response.ok)
        throw new Error(
          body.error || 'Não foi possível guardar a preferência.',
        );
      toast.success(
        input.enabled ? 'Autorização ativada.' : 'Autorização revogada.',
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar a preferência.',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-4" aria-label="Preferências de comunicação">
      <div className="silentra-panel flex items-start gap-3">
        <ShieldCheck
          className="mt-0.5 size-5 shrink-0 text-[var(--text-primary)]"
          aria-hidden="true"
        />
        <p className="text-sm leading-6 text-[var(--text-primary)]">
          Estas opções controlam apenas campanhas e mensagens promocionais.
          Confirmações, alterações, cancelamentos e lembretes das tuas marcações
          continuam a seguir as respetivas definições.
        </p>
      </div>

      {loading ? (
        <div className="silentra-panel text-sm text-[var(--text-secondary)]">
          A carregar preferências…
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#202020] p-4">
          <p className="text-sm text-[var(--text-primary)]">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] hover:bg-[#202020]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      ) : shops.length === 0 ? (
        <div className="silentra-panel text-sm leading-6 text-[var(--text-secondary)]">
          Ainda não existem preferências de comunicação associadas às tuas
          barbearias.
        </div>
      ) : (
        <div className="space-y-3">
          {shops.map((shop) => (
            <article
              key={shop.barbershopId}
              className="silentra-panel space-y-4"
            >
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                {shop.barbershopName}
              </h4>

              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <Mail
                    className="mt-1 size-4 shrink-0 text-[var(--text-primary)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Campanhas por email
                    </p>
                    {shop.emails.length === 0 ? (
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Não existe um email confirmado associado a esta
                        barbearia.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {shop.emails.map((preference) => {
                          const key =
                            shop.barbershopId + ':' + preference.email;
                          return (
                            <div
                              key={preference.email}
                              className="flex items-center justify-between gap-3 rounded-[var(--silentra-radius-control)] border border-[var(--border-subtle)] bg-[#191919] px-3 py-2"
                            >
                              <span className="min-w-0 break-all text-sm text-[var(--text-secondary)]">
                                {preference.email}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={preference.enabled}
                                aria-label={
                                  'Campanhas por email para ' + preference.email
                                }
                                disabled={busy !== null}
                                onClick={() =>
                                  void updatePreference({
                                    barbershopId: shop.barbershopId,
                                    channel: 'email',
                                    email: preference.email,
                                    enabled: !preference.enabled,
                                  })
                                }
                                className={
                                  'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-50 ' +
                                  (preference.enabled
                                    ? 'border-[var(--border-subtle)] bg-[#202020]'
                                    : 'border-[var(--border-subtle)] bg-[#202020]')
                                }
                              >
                                <span
                                  className={
                                    'size-5 rounded-full bg-white transition-transform ' +
                                    (preference.enabled
                                      ? 'translate-x-6'
                                      : 'translate-x-1')
                                  }
                                />
                                <span className="sr-only">
                                  {preference.enabled
                                    ? 'Ativado'
                                    : 'Desativado'}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <MessageSquareText
                    className="mt-1 size-4 shrink-0 text-[var(--text-primary)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Campanhas por SMS
                    </p>
                    <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
                      {!smsAvailable
                        ? 'O envio de SMS promocional não está configurado.'
                        : shop.smsPhoneChanged
                          ? 'O número autorizado é diferente do número atual do perfil. Revoga ou autoriza novamente para atualizar.'
                          : !shop.smsPhoneAvailable
                            ? 'Adiciona um número de telemóvel ao teu perfil para gerir esta opção.'
                            : 'Número associado ao teu perfil de cliente.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shop.smsEnabled}
                    aria-label={'Campanhas por SMS para ' + shop.barbershopName}
                    disabled={
                      busy !== null ||
                      ((!smsAvailable || !shop.smsPhoneAvailable) &&
                        !shop.smsEnabled)
                    }
                    onClick={() =>
                      void updatePreference({
                        barbershopId: shop.barbershopId,
                        channel: 'sms',
                        enabled: !shop.smsEnabled,
                      })
                    }
                    className={
                      'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-35 ' +
                      (shop.smsEnabled
                        ? 'border-[var(--border-subtle)] bg-[#202020]'
                        : 'border-[var(--border-subtle)] bg-[#202020]')
                    }
                  >
                    <span
                      className={
                        'size-5 rounded-full bg-white transition-transform ' +
                        (shop.smsEnabled ? 'translate-x-6' : 'translate-x-1')
                      }
                    />
                    <span className="sr-only">
                      {shop.smsEnabled ? 'Ativado' : 'Desativado'}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="silentra-panel flex items-start gap-3">
        <BellRing
          className="mt-0.5 size-4 shrink-0 text-[var(--text-secondary)]"
          aria-hidden="true"
        />
        <p className="text-sm leading-5 text-[var(--text-secondary)]">
          As notificações push de marcações são geridas em “Lembretes e
          calendário”. O WhatsApp ainda não dispõe de um canal de envio ativo.
        </p>
      </div>
    </section>
  );
}
