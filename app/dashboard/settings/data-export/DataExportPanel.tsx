'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  SettingsPageHeader,
  SettingsSection,
} from '@/app/dashboard/settings/_components/settings-primitives';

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
  'client_plans',
  'client_plan_payments',
  'customer_tags',
  'customer_tag_assignments',
  'loyalty_members',
  'loyalty_member_transactions',
  'loyalty_accounts',
  'loyalty_transactions',
  'loyalty_rewards',
  'loyalty_redemptions',
  'reviews',
  'dashboard_customizations',
] as const;

type Resource = (typeof RESOURCES)[number];

const RESOURCE_LABELS: Record<Resource, { pt: string; en: string }> = {
  business_profile: { pt: 'Dados da barbearia', en: 'Barbershop profile' },
  public_profile: { pt: 'Perfil público', en: 'Public profile' },
  clients: { pt: 'Clientes', en: 'Clients' },
  team: {
    pt: 'Equipa e permissões de utilizador',
    en: 'Team and user profiles',
  },
  services: { pt: 'Serviços', en: 'Services' },
  professionals: { pt: 'Profissionais', en: 'Professionals' },
  appointments: { pt: 'Marcações', en: 'Appointments' },
  client_notes: { pt: 'Notas de clientes', en: 'Client notes' },
  inventory_products: {
    pt: 'Produtos e inventário',
    en: 'Products and inventory',
  },
  pos_transactions: { pt: 'Transações POS', en: 'POS transactions' },
  marketing_preferences: {
    pt: 'Preferências e consentimentos de marketing',
    en: 'Marketing preferences and consent',
  },
  marketing_campaigns: {
    pt: 'Campanhas de marketing',
    en: 'Marketing campaigns',
  },
  waitlist: { pt: 'Lista de espera', en: 'Waitlist' },
  reference_photo_consents: {
    pt: 'Consentimentos de fotografias',
    en: 'Reference photo consent records',
  },
  reference_photos: {
    pt: 'Metadados das fotografias de referência',
    en: 'Reference photo metadata',
  },
  client_plans: { pt: 'Planos de clientes', en: 'Client plans' },
  client_plan_payments: {
    pt: 'Pagamentos de planos de clientes',
    en: 'Client plan payments',
  },
  customer_tags: { pt: 'Etiquetas de clientes', en: 'Client tags' },
  customer_tag_assignments: {
    pt: 'Etiquetas atribuídas a clientes',
    en: 'Tags assigned to clients',
  },
  loyalty_members: {
    pt: 'Membros do programa de fidelização',
    en: 'Loyalty members',
  },
  loyalty_member_transactions: {
    pt: 'Movimentos de pontos dos membros',
    en: 'Loyalty member point history',
  },
  loyalty_accounts: {
    pt: 'Saldos de pontos de clientes',
    en: 'Client point balances',
  },
  loyalty_transactions: {
    pt: 'Movimentos de pontos de clientes',
    en: 'Client point history',
  },
  loyalty_rewards: { pt: 'Recompensas', en: 'Rewards' },
  loyalty_redemptions: { pt: 'Recompensas trocadas', en: 'Redeemed rewards' },
  reviews: { pt: 'Avaliações', en: 'Reviews' },
  dashboard_customizations: {
    pt: 'Personalizações do painel',
    en: 'Dashboard customizations',
  },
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
    const downloadLink = document.createElement('a');
    downloadLink.href = `/api/barbershops/data-export?${params.toString()}`;
    downloadLink.download = '';
    downloadLink.hidden = true;
    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
  }

  return (
    <div className="w-full max-w-4xl space-y-6">
      <SettingsPageHeader
        title={
          isEnglish ? 'Export barbershop data' : 'Exportar dados da barbearia'
        }
        description={
          isEnglish
            ? 'Download business records in JSON or export individual datasets as CSV. Only barbershop owners and administrators can create exports.'
            : 'Descarrega os registos da barbearia em JSON ou exporta conjuntos individuais em CSV. Apenas o proprietário e os administradores podem criar exportações.'
        }
        backLabel={isEnglish ? 'Back to settings' : 'Voltar às definições'}
      />

      <SettingsSection
        title={isEnglish ? 'Complete JSON export' : 'Exportação JSON completa'}
        description={
          isEnglish
            ? 'One structured file with the barbershop profile, customers, team, appointments, services, POS, marketing preferences and other supported records.'
            : 'Um ficheiro estruturado com o perfil da barbearia, clientes, equipa, marcações, serviços, POS, preferências de marketing e outros registos suportados.'
        }
        contentClassName="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-center gap-3">
          <p className="text-xs leading-5 text-zinc-400">
            {isEnglish
              ? 'Includes all supported datasets in a single structured file.'
              : 'Inclui todos os conjuntos de dados suportados num único ficheiro estruturado.'}
          </p>
        </div>
        <Button
          type="button"
          onClick={() => download('json')}
          className="min-h-11 w-full rounded-md sm:w-auto"
        >
          <ArrowDownToLine className="mr-2 h-4 w-4" aria-hidden="true" />
          {isEnglish ? 'Download complete JSON' : 'Descarregar JSON completo'}
        </Button>
      </SettingsSection>

      <SettingsSection
        title={
          isEnglish ? 'Export a CSV dataset' : 'Exportar um conjunto em CSV'
        }
        description={
          isEnglish
            ? 'Choose one dataset to open in Excel, Numbers or another spreadsheet application.'
            : 'Escolhe um conjunto de dados para abrir no Excel, Numbers ou noutra aplicação de folhas de cálculo.'
        }
        contentClassName="space-y-4"
      >
        <label className="block space-y-2 text-sm font-medium">
          <span>{isEnglish ? 'Dataset' : 'Conjunto de dados'}</span>
          <select
            value={resource}
            onChange={(event) =>
              setResource(event.currentTarget.value as Resource)
            }
            className="min-h-11 w-full rounded-md border border-white/10 bg-black/20 px-3 text-foreground"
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
      </SettingsSection>

      <Card className="border-amber-400/20 bg-amber-400/[0.04]">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-200"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium">
                {isEnglish
                  ? 'Personal data and secure storage'
                  : 'Dados pessoais e armazenamento seguro'}
              </p>
              <p className="text-sm text-muted-foreground">
                {isEnglish
                  ? 'Exports can contain names, email addresses, phone numbers, appointment history, notes and consent records. Store the downloaded file securely and share it only with authorised people. Authentication secrets, private tokens, hashes and Storage paths are excluded. Reference-photo metadata is included, but image files remain in protected Storage.'
                  : 'As exportações podem conter nomes, emails, telefones, histórico de marcações, notas e registos de consentimento. Guarda o ficheiro em segurança e partilha-o apenas com pessoas autorizadas. Segredos de autenticação, tokens privados, hashes e caminhos do Storage são excluídos. Incluem-se os metadados das fotografias de referência, mas os ficheiros permanecem no Storage protegido.'}
              </p>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-white/10 bg-black/10 p-3 text-sm">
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
