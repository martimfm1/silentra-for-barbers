import { publicLink } from '@/components/marketing/public-ui';

/** Enterprise only: the one-time custom website, sold outside the checkout. */
export function CustomWebsiteNote({ english }: { english: boolean }) {
  return (
    <section className="mt-16 grid gap-4 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
      <h2 className="text-2xl font-semibold tracking-[-0.04em]">
        {english
          ? 'Would you also like a custom website?'
          : 'Queres também um site próprio?'}
      </h2>
      <div>
        <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          {english
            ? 'Your Enterprise plan includes a landing page and an address on the Silentra domain. A custom website can be activated for a one-time €50 fee, with no extra monthly charge.'
            : 'O plano Enterprise inclui uma landing page e um endereço no domínio Silentra. O site próprio pode ser ativado por 50 € (pagamento único), sem mensalidade adicional.'}
        </p>
        <a
          href={`mailto:support@silentra.me?subject=${encodeURIComponent(english ? 'Custom website Enterprise' : 'Site próprio Enterprise')}`}
          className={'mt-3 inline-flex min-h-11 items-center ' + publicLink}
        >
          {english ? 'Contact Silentra' : 'Contactar a Silentra'}
        </a>
      </div>
    </section>
  );
}
