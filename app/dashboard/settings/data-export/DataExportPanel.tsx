'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowDownToLine, FileJson, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const RESOURCES = [
  'business_profile',
  'public_profile',
  'clients',
  'team',
  'services',
  'professionals',
  'appointments',
  'client_notes',
  'inventory_products',
  'pos_transactions',
  'marketing_preferences',
  'marketing_campaigns',
  'waitlist',
  'reference_photo_consents',
  'reference_photos',
  'dashboard_customizations',
] as const;

type Resource = (typeof RESOURCES)[number];

const RESOURCE_LABELS: Record<Resource, { pt: string; en: string }> = {
  business_profile: { pt: 'Dados da barbearia', en: 'Barbershop profile' },
  public_profile: { pt: 'Perfil público', en: 'Public profile' },
  clients: { pt: 'Clientes', en: 'Clients' },
  team: { pt: 'Equipa e permissões de utilizador', en: 'Team and user profiles' },
  services: { pt: 'Serviços', en: 'Services' },
  professionals: { pt: 'Profissionais', en: 'Professionals' },
  appointments: { pt: 'Marcações', en: 'Appointments' },
  client_notes: { pt: 'Notas de clientes', en: 'Client notes' },
  inventory_products: { pt: 'Produtos e inventário', en: 'Products and inventory' },
  pos_transactions: { pt: 'Transações POS', en: 'POS transactions' },
  marketing_preferences: { pt: 'Preferências e consentimentos de marketing', en: 'Marketing preferences and consent' },
  marketing_campaigns: { pt: 'Campanhas de marketing', en: 'Marketing campaigns' },
  waitlist: { pt: 'Lista de espera', en: 'Waitlist' },
  reference_photo_consents: { pt: 'Consentimentos de fotografias', en: 'Reference photo consent records' },
  reference_photos: { pt: 'Metadados das fotografias de referência', en: 'Reference photo metadata' },
  dashboard_customizations: { pt: 'Personalizações do painel', en: 'Dashboard customizations' },
};

export function DataExportShortcut() {
  const { locale } = useLanguage();
  return (
    <Button asChild variant="outline" className="min-h-10">
      <Link href="/dashboard/settings/data-export">
        <ArrowDownToLine className="mr-2 h-4 w-4" aria-hidden="true" />
        {locale === 'en' ? 'Export data' : 'Exportar dados'}
      </Link>
    </Button>
  );
}

export function DataExportPanel() {
  const { locale } = useLanguage();
  const isEnglish = locale === 'en';
  const [resource, setResource] = useState<Resource>('clients');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  function download(format: 'json' | 'csv') {
    if (!confirmed) {
      setError(
        isEnglish
          ? 'Confirm that you are authorised to access and securely store this export.'
          : 'Confirma que tens autorização para aceder a estes dados e guardar o ficheiro em segurança.',
      );
      return;
    }

    setError('');
    const params = new URLSearchParams({ format });
    if (format === 'csv') params.set('resource', resource);
    window.location.assign(`/api/barbershops/data-export?${params.toString()}`);
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard/settings">
            {isEnglish ? 'Back to settings' : 'Voltar às definições'}
          </Link>
        </Button>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-primary">
          {isEnglish ? 'Privacy and portability' : 'Privacidade e portabilidade'}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {isEnglish ? 'Export barbershop data' : 'Exportar dados da barbearia'}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {isEnglish
            ? 'Download business records in JSON or export individual datasets as CSV. Only barbershop owners and administrators can create exports.'
            : 'Descarrega os registos da barbearia em JSON ou exporta conjuntos individuais em CSV. Apenas o proprietário e os administradores podem criar exportações.'}
        </p>
      </div>

      <Card className="border-white/10 bg-white/[0.03]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5 text-primary" aria-hidden="true" />
            {isEnglish ? 'Complete JSON export' : 'Exportação JSON completa'}
          </CardTitle>
          <CardDescription>
            {isEnglish
              ? 'One structured file with the barbershop profile, customers, team, appointments, services, POS, marketing preferences and other supported records.'
              : 'Um ficheiro estruturado com o perfil da barbearia, clientes, equipa, marcações, serviços, POS, preferências de marketing e outros registos suportados.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={() => download('json')}>
            <ArrowDownToLine className="mr-2 h-4 w-4" aria-hidden="true" />
            {isEnglish ? 'Download complete JSON' : 'Descarregar JSON completo'}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-white/[0.03]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" aria-hidden="true" />
            {isEnglish ? 'Export a CSV dataset' : 'Exportar um conjunto em CSV'}
          </CardTitle>
          <CardDescription>
            {isEnglish
              ? 'Choose one dataset to open in Excel, Numbers or another spreadsheet application.'
              : 'Escolhe um conjunto de dados para abrir no Excel, Numbers ou noutra aplicação de folhas de cálculo.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block space-y-2 text-sm font-medium">
            <span>{isEnglish ? 'Dataset' : 'Conjunto de dados'}</span>
            <select
              value={resource}
              onChange={(event) => setResource(event.currentTarget.value as Resource)}
              className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-foreground"
            >
              {RESOURCES.map((item) => (
                <option key={item} value={item}>
                  {RESOURCE_LABELS[item][isEnglish ? 'en' : 'pt']}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" variant="outline" onClick={() => download('csv')}>
            <ArrowDownToLine className="mr-2 h-4 w-4" aria-hidden="true" />
            {isEnglish ? 'Download selected CSV' : 'Descarregar CSV selecionado'}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-amber-400/20 bg-amber-400/[0.04]">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium">
                {isEnglish ? 'Personal data and secure storage' : 'Dados pessoais e armazenamento seguro'}
              </p>
              <p className="text-sm text-muted-foreground">
                {isEnglish
                  ? 'Exports can contain names, email addresses, phone numbers, appointment history, notes and consent records. Store the downloaded file securely and share it only with authorised people. Authentication secrets, private tokens, hashes and Storage paths are excluded. Reference-photo metadata is included, but image files remain in protected Storage.'
                  : 'As exportações podem conter nomes, emails, telefones, histórico de marcações, notas e registos de consentimento. Guarda o ficheiro em segurança e partilha-o apenas com pessoas autorizadas. Segredos de autenticação, tokens privados, hashes e caminhos do Storage são excluídos. Incluem-se os metadados das fotografias de referência, mas os ficheiros permanecem no Storage protegido.'}
              </p>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-black/10 p-3 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => {
                setConfirmed(event.currentTarget.checked);
                setError('');
              }}
              className="mt-1 size-4 shrink-0 accent-emerald-500"
            />
            <span>
              {isEnglish
                ? 'I am authorised to access these records and will store the export securely.'
                : 'Tenho autorização para aceder a estes registos e vou guardar a exportação em segurança.'}
            </span>
          </label>
          {error ? (
            <p role="alert" className="text-sm text-red-200">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
