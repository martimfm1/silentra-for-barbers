import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataExportPanel } from './DataExportPanel';

export default function DataExportPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-20 text-foreground sm:px-8">
      <div className="mx-auto mb-6 max-w-4xl">
        <Button asChild variant="ghost">
          <Link href="/dashboard/settings">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Voltar às definições
          </Link>
        </Button>
      </div>
      <DataExportPanel />
    </main>
  );
}
