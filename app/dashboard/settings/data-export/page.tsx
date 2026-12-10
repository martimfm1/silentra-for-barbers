'use client';

import { useLanguage } from '@/context/LanguageContext';
import { DataExportPanel } from './DataExportPanel';

export default function DataExportPage() {
  const { locale } = useLanguage();

  return (
    <main
      lang={locale === 'en' ? 'en' : 'pt-PT'}
      className="min-h-screen bg-background px-4 py-20 text-foreground sm:px-8"
    >
      <DataExportPanel />
    </main>
  );
}
