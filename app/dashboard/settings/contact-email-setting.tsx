'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseContactEmail } from '@/lib/barbershops/contact-email';

const ENDPOINT = '/api/barbershops/contact-email';

/** Where customers' replies to booking emails go. Saved on its own. */
export function ContactEmailSetting({
  inputClassName,
}: {
  inputClassName: string;
}) {
  const { locale } = useLanguage();
  const t = (pt: string, en: string) => (locale === 'en' ? en : pt);
  const [saved, setSaved] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(ENDPOINT, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        // Members without permission do not see the field.
        if (!response.ok) return;
        const { contactEmail } = (await response.json()) as {
          contactEmail: string;
        };
        if (!active) return;
        setSaved(contactEmail);
        setValue(contactEmail);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (saved === null) return null;

  async function save() {
    const parsed = parseContactEmail(value);
    setInvalid(!parsed.ok);
    if (!parsed.ok) return;
    setSaving(true);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactEmail: parsed.email }),
      });
      if (!response.ok) throw new Error('CONTACT_EMAIL_SAVE_FAILED');
      const { contactEmail } = (await response.json()) as {
        contactEmail: string;
      };
      setSaved(contactEmail);
      setValue(contactEmail);
      toast.success(
        contactEmail
          ? t('Email de contacto guardado.', 'Contact email saved.')
          : t('Email de contacto removido.', 'Contact email removed.'),
      );
    } catch {
      toast.error(
        t(
          'Não foi possível guardar o email de contacto.',
          'Could not save the contact email.',
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-2 sm:col-span-2">
      <label htmlFor="settings-contact-email">
        {t('Email para os clientes', 'Email for customers')}
      </label>
      <p id="settings-contact-email-help" className="text-xs leading-5 text-zinc-400">
        {t(
          'Quando um cliente responde a um email de marcação, a resposta chega aqui. Os clientes veem este endereço. Se ficar vazio, as respostas vão para o suporte da Silentra.',
          'When a customer replies to a booking email, the reply arrives here. Customers can see this address. If it is empty, replies go to Silentra support.',
        )}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="settings-contact-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          aria-invalid={invalid}
          aria-describedby={
            invalid
              ? 'settings-contact-email-error'
              : 'settings-contact-email-help'
          }
          className={inputClassName}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0"
          disabled={saving || value.trim().toLowerCase() === saved}
          onClick={() => void save()}
        >
          {saving
            ? t('A guardar…', 'Saving…')
            : t('Guardar email', 'Save email')}
        </Button>
      </div>
      {invalid ? (
        <p
          id="settings-contact-email-error"
          role="alert"
          className="text-xs text-red-300"
        >
          {t(
            'Escreve um email válido, como ola@barbearia.pt.',
            'Enter a valid email, such as hello@barbershop.com.',
          )}
        </p>
      ) : null}
    </div>
  );
}
