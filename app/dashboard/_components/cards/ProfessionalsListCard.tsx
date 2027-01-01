'use client';

import Link from 'next/link';

import { type ProfessionalsListCardProps } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import {
  Briefcase,
  Plus,
  Pencil,
  Trash2,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { EmptyState } from '@/components/dashboard/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

type EquipaCardProps = ProfessionalsListCardProps & {
  isFreePlan: boolean;
  freeLimitReached: boolean;
  ownerUserId: string | null;
};

const iconButton =
  'size-11 rounded-lg text-zinc-400 hover:bg-[#292929] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60';

export function ProfessionalsListCard({
  professionalsCount,
  professionals,
  showAddProfessionalForm,
  setShowAddProfessionalForm,
  newProfessionalData,
  setNewProfessionalData,
  handleCreateProfessional,
  setEditingProfessional,
  handleDeleteProfessional,
  loading,
  isFreePlan,
  freeLimitReached,
  ownerUserId,
}: EquipaCardProps) {
  const { t } = useLanguage();
  const canAddProfessional = !freeLimitReached;
  // The owner leaves the barbers by changing function, never by deletion.
  const isOwnerProfile = (professional: { user_id?: string | null }) =>
    Boolean(ownerUserId) && professional.user_id === ownerUserId;
  return (
    <Card>
      <CardHeader className="border-b border-white/10 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="min-w-0">
              <CardTitle className="text-lg font-semibold text-zinc-50">
                {t('professionalsListCard.title')}
              </CardTitle>
              <p className="mt-1 text-sm text-zinc-400">
                {professionalsCount === 0
                  ? t('professionalsListCard.addFirstHint')
                  : `${professionalsCount} ${professionalsCount === 1 ? t('professionalsListCard.barberSingular') : t('professionalsListCard.barberPlural')} ${t('professionalsListCard.teamSuffix')}`}
              </p>
            </div>
          </div>
          <Button
            disabled={!canAddProfessional}
            onClick={() => setShowAddProfessionalForm(!showAddProfessionalForm)}
            className="w-full sm:w-auto"
          >
            {freeLimitReached ? (
              <Lock className="mr-2 size-4" />
            ) : (
              <Plus className="mr-2 size-4" />
            )}
            {freeLimitReached
              ? t('professionalsListCard.limitReached')
              : showAddProfessionalForm
                ? t('professionalsListCard.close')
                : t('professionalsListCard.addBarber')}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-5 sm:p-6">
        <Dialog
          open={showAddProfessionalForm && canAddProfessional}
          onOpenChange={setShowAddProfessionalForm}
        >
          <DialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-white/10 bg-[#101010] p-5 text-zinc-100 sm:p-6">
            <DialogHeader className="text-left">
              <DialogTitle className="text-lg font-semibold text-zinc-100">
                {t('professionalsListCard.formIntro')}
              </DialogTitle>
              <DialogDescription className="text-sm text-zinc-400">
                Define os dados do profissional e a comissão antes de o
                adicionares à equipa.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={handleCreateProfessional}
              className="grid gap-4 pt-2"
            >
              <p className="text-sm text-zinc-400">
                {t('professionalsListCard.freePlanHint')} 100%.
              </p>
              <div className="grid gap-4 md:grid-cols-[1fr_180px_auto] md:items-end">
                <div className="grid gap-1.5">
                  <label
                    htmlFor="new-professional-name"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {t('professionalsListCard.name')}
                  </label>
                  <input
                    id="new-professional-name"
                    required
                    autoFocus
                    placeholder={t('professionalsListCard.namePlaceholder')}
                    className="min-h-11 rounded-md border border-white/10 bg-[#202020] px-3 text-sm text-zinc-100 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
                    value={newProfessionalData.name}
                    onChange={(e) =>
                      setNewProfessionalData({
                        ...newProfessionalData,
                        name: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <label
                    htmlFor="new-professional-commission"
                    className="text-xs font-medium text-zinc-400"
                  >
                    {t('professionalsListCard.commission')}
                  </label>
                  {isFreePlan ? (
                    <div
                      id="new-professional-commission"
                      className="flex min-h-11 items-center rounded-md border border-white/10 bg-[#202020] px-3 text-sm font-semibold text-zinc-200"
                    >
                      100%{' '}
                      <span className="ml-2 text-xs font-normal text-zinc-400">
                        {t('professionalsListCard.fixed')}
                      </span>
                    </div>
                  ) : (
                    <input
                      id="new-professional-commission"
                      required
                      type="number"
                      min="0"
                      max="100"
                      placeholder="100"
                      className="min-h-11 rounded-md border border-white/10 bg-[#202020] px-3 text-sm text-zinc-100 outline-none focus:border-emerald-400"
                      value={newProfessionalData.commission_percentage}
                      onChange={(e) =>
                        setNewProfessionalData({
                          ...newProfessionalData,
                          commission_percentage: Number(e.target.value),
                        })
                      }
                    />
                  )}
                </div>
                <Button
                  aria-label={
                    loading ? 'A guardar profissional' : 'Guardar profissional'
                  }
                  type="submit"
                  disabled={loading}
                  className="min-h-11 bg-primary text-[#101010] hover:bg-primary/85"
                >
                  {loading ? (
                    <Spinner className="size-4" />
                  ) : (
                    <>
                      {t('professionalsListCard.add')}{' '}
                      <ArrowRight className="ml-2 size-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        {freeLimitReached && (
          <div className="mb-5 flex flex-col gap-3 rounded-md border border-amber-500/20 bg-amber-500/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-zinc-200">
                {t('professionalsListCard.freeBarberConfigured')}
              </p>
              <p className="mt-1 text-xs leading-5 text-zinc-400">
                {t('professionalsListCard.upgradeHint')}
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="shrink-0 border-white/10 rounded-lg"
            >
              <Link href="/plans">{t('professionalsListCard.viewPlans')}</Link>
            </Button>
          </div>
        )}
        {professionals.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            tone="violet"
            title={t('professionalsListCard.emptyTitle')}
            description={t('professionalsListCard.emptyDescription')}
            actionLabel={t('professionalsListCard.addFirst')}
            onAction={() => setShowAddProfessionalForm(true)}
          />
        ) : (
          <div className="divide-y divide-white/10 border-y border-white/10">
            {professionals.map((professional) => (
              <article
                key={professional.id}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#292929] text-base font-semibold text-zinc-100">
                    {professional.avatar_url ? (
                      <img
                        src={professional.avatar_url}
                        alt={`Fotografia de ${professional.name}`}
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover"
                      />
                    ) : (
                      professional.name.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-medium text-zinc-50">
                      {professional.name}
                    </h3>
                    {isOwnerProfile(professional) && (
                      <p className="text-sm text-zinc-400">
                        {t('professionalsListCard.owner')}
                      </p>
                    )}
                  </div>
                </div>
                <p className="col-start-1 row-start-2 flex items-baseline gap-2 pl-[3.625rem] text-sm text-zinc-400 sm:col-start-2 sm:row-start-1 sm:pl-0">
                  {t('professionalsListCard.commission')}
                  <span className="text-xl font-semibold tracking-[-0.03em] tabular-nums text-zinc-50">
                    {professional.commission_percentage ?? 100}%
                  </span>
                </p>
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingProfessional(professional)}
                    className={iconButton}
                    aria-label={t('professionalsListCard.edit', {
                      name: professional.name,
                    })}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  {!isOwnerProfile(professional) && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`${iconButton} text-zinc-400 hover:bg-red-500/10 hover:text-red-400`}
                          aria-label={t('professionalsListCard.delete', {
                            name: professional.name,
                          })}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-white/10 bg-zinc-950">
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            {t('professionalsListCard.deleteTitle')}
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            {t('professionalsListCard.deleteDescription')}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="border-white/10 bg-transparent text-white">
                            {t('professionalsListCard.keep')}
                          </AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-red-600 text-white"
                            onClick={() =>
                              handleDeleteProfessional(professional.id)
                            }
                          >
                            {t('professionalsListCard.deleteAction')}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
