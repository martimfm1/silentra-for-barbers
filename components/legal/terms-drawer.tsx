'use client';

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { useLanguage } from '@/context/LanguageContext';
import { currentTerms } from '@/lib/legal/current-terms';

type TermsDrawerProps = {
  trigger: React.ReactNode;
};

export function TermsDrawer({ trigger }: TermsDrawerProps) {
  const { locale, t } = useLanguage();
  const updatedTerms = currentTerms[locale];

  return (
    <Drawer>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="mx-auto h-[min(90dvh,48rem)] max-h-[90dvh] w-full max-w-2xl rounded-t-3xl border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] sm:h-[85vh]">
        <DrawerHeader className="shrink-0 px-5 pb-3 pt-5 text-left sm:px-6">
          <DrawerTitle className="text-2xl font-semibold tracking-[-0.04em]">
            {t('legal.termsTitle', { defaultValue: 'Terms & Conditions' })}
          </DrawerTitle>
          <DrawerDescription className="text-base text-[var(--text-secondary)]">
            {t('legal.termsLastUpdated', {
              defaultValue: 'Last updated: {date}',
              date: updatedTerms.lastUpdated,
            })}
          </DrawerDescription>
        </DrawerHeader>

        <div
          data-terms-scroll-area
          tabIndex={0}
          aria-label={t('legal.termsTitle', {
            defaultValue: 'Terms & Conditions',
          })}
          data-vaul-no-drag="true"
          className="scrollbar-thin min-h-0 flex-1 touch-pan-y overscroll-y-contain overflow-y-scroll [-webkit-overflow-scrolling:touch] px-5 pb-8 text-base leading-relaxed text-[#C9C9C9] sm:px-6"
        >
          <div className="space-y-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p>{updatedTerms.intro}</p>

            {updatedTerms.sections.map((section) => (
              <section key={section.title} className="space-y-2">
                <h3 className="text-lg font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  {section.title}
                </h3>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
