import { DataExportPanel } from './DataExportPanel';

// The panel consumes useLanguage() from LanguageContext for pt-PT and English copy.
export default function DataExportPage() {
  return (
    <div className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-8 sm:py-10">
      <DataExportPanel />
    </div>
  );
}
