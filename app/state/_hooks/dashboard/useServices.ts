import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { servicesService } from '@/app/dashboard/_services/services.service';
import { getErrorMessage } from '@/app/dashboard/_lib/error-utils';
import { Service } from '@/types';
import { useLanguage } from '@/context/LanguageContext';

export function useServices(
  barbershopId: string | null,
  onRefreshData: () => Promise<void>,
  onOptimisticServiceUpdate?: (
    serviceId: string,
    patch: Partial<Service>,
  ) => void,
) {
  const { locale } = useLanguage();
  const isPortuguese = locale === 'pt';
  const [loadingService, setLoading] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [newServiceData, setNewServiceData] = useState<{
    name: string;
    description: string;
    category: string;
    color: string;
    price: string | number;
    duration: string | number;
    bufferMinutes: string | number;
  }>({
    name: '',
    description: '',
    category: '',
    color: '#10b981',
    price: '',
    duration: '30',
    bufferMinutes: 0,
  });

  const handleCreateService = useCallback(
    async (e: React.FormEvent): Promise<boolean> => {
      e.preventDefault();
      if (!barbershopId) return false;

      const price = Number(newServiceData.price);
      const duration = Number(newServiceData.duration);
      const bufferMinutes = Number(newServiceData.bufferMinutes);
      if (
        !newServiceData.name.trim() ||
        newServiceData.price === '' ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 1440 ||
        !Number.isInteger(bufferMinutes) ||
        bufferMinutes < 0 ||
        bufferMinutes > 120
      ) {
        toast.error(
          isPortuguese
            ? 'Indica um nome, um preço igual ou superior a 0 € e uma duração entre 1 e 1440 minutos.'
            : 'Enter a name, a non-negative price and a duration between 1 and 1440 minutes.',
        );
        return false;
      }

      setLoading(true);
      try {
        const { error } = await servicesService.create({
          name: newServiceData.name.trim(),
          description: newServiceData.description.trim() || null,
          category: newServiceData.category.trim() || null,
          color: /^#[0-9A-Fa-f]{6}$/.test(newServiceData.color)
            ? newServiceData.color
            : '#10b981',
          price,
          duration,
          buffer_minutes: bufferMinutes,
          barbershop_id: barbershopId,
        });

        if (error) throw error;

        toast.success(
          isPortuguese
            ? 'Serviço criado com sucesso!'
            : 'Service created successfully.',
        );
        setNewServiceData({
          name: '',
          description: '',
          category: '',
          color: '#10b981',
          price: '',
          duration: '30',
          bufferMinutes: 0,
        });
        await onRefreshData();
        return true;
      } catch (error) {
        console.error('❌ [Create Service Hook Error]:', error);
        toast.error(getErrorMessage(error));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [barbershopId, isPortuguese, newServiceData, onRefreshData],
  );

  const handleUpdateService = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingService) return;
      const price = Number(editingService.price);
      const duration = Number(
        editingService.duration ?? editingService.min_duration,
      );
      const bufferMinutes = Number(editingService.buffer_minutes ?? 0);
      const prepaymentEnabled = editingService.prepayment_enabled === true;
      const prepaymentType = editingService.prepayment_amount_type ?? 'full';
      const prepaymentAmount = Number(editingService.prepayment_amount ?? 0);
      const validPrepaymentAmount =
        !prepaymentEnabled ||
        (prepaymentType === 'full' && prepaymentAmount === 0) ||
        (prepaymentType === 'percentage' &&
          prepaymentAmount > 0 &&
          prepaymentAmount <= 100) ||
        (prepaymentType === 'fixed' &&
          prepaymentAmount > 0 &&
          prepaymentAmount <= price);
      if (
        !editingService.name.trim() ||
        editingService.price === '' ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 1440 ||
        !Number.isInteger(bufferMinutes) ||
        bufferMinutes < 0 ||
        bufferMinutes > 120 ||
        !validPrepaymentAmount
      ) {
        toast.error(
          isPortuguese
            ? 'Verifica os dados do serviço e o valor do pré-pagamento.'
            : 'Check the service details and prepayment amount.',
        );
        return;
      }

      setLoading(true);
      try {
        const { error } = await servicesService.update(editingService.id, {
          name: editingService.name.trim(),
          description: editingService.description?.trim() || null,
          category: editingService.category?.trim() || null,
          color: /^#[0-9A-Fa-f]{6}$/.test(editingService.color ?? '')
            ? editingService.color!
            : '#10b981',
          price,
          duration,
          buffer_minutes: bufferMinutes,
          prepayment_enabled: prepaymentEnabled,
          prepayment_scope: editingService.prepayment_scope ?? 'all',
          prepayment_amount_type: prepaymentType,
          prepayment_amount: prepaymentType === 'full' ? 0 : prepaymentAmount,
        });

        if (error) throw error;

        toast.success(
          isPortuguese
            ? 'Serviço atualizado com sucesso!'
            : 'Service updated successfully.',
        );
        setEditingService(null);
        await onRefreshData();
      } catch (error) {
        console.error('❌ [Update Service Hook Error]:', error);
        toast.error(getErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [editingService, isPortuguese, onRefreshData],
  );

  const handleToggleServiceActive = useCallback(
    async (service: Service) => {
      const nextIsActive = service.is_active === false;
      setLoading(true);
      onOptimisticServiceUpdate?.(service.id, { is_active: nextIsActive });
      try {
        const { error } = await servicesService.update(service.id, {
          is_active: nextIsActive,
        });
        if (error) throw error;
        toast.success(
          service.is_active === false
            ? isPortuguese
              ? 'Serviço ativado com sucesso.'
              : 'Service activated successfully.'
            : isPortuguese
              ? 'Serviço desativado. Continua disponível no histórico.'
              : 'Service deactivated. It remains available in booking history.',
        );
        await onRefreshData();
      } catch (error) {
        onOptimisticServiceUpdate?.(service.id, {
          is_active: service.is_active,
        });
        console.error('[Toggle Service Status Error]:', error);
        toast.error(getErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [isPortuguese, onOptimisticServiceUpdate, onRefreshData],
  );

  const handleDeleteService = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const { error } = await servicesService.delete(id);
        if (error) throw error;
        toast.success(isPortuguese ? 'Serviço removido.' : 'Service removed.');
        await onRefreshData();
      } catch (error) {
        console.error('❌ [Delete Service Hook Error]:', error);
        const errorCode =
          typeof error === 'object' && error !== null && 'code' in error
            ? String(error.code)
            : '';
        const hasLinkedHistory =
          errorCode === '23503' ||
          (error instanceof Error && error.message === 'SERVICE_HAS_BOOKINGS');
        const message = hasLinkedHistory
          ? isPortuguese
            ? 'Não é possível remover um serviço com histórico associado. Desativa-o para o retirar do catálogo.'
            : 'A service with linked history cannot be deleted. Deactivate it to remove it from the catalogue.'
          : getErrorMessage(error);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    },
    [isPortuguese, onRefreshData],
  );

  return {
    loadingService,
    editingService,
    setEditingService,
    newServiceData,
    setNewServiceData,
    handleCreateService,
    handleUpdateService,
    handleDeleteService,
    handleToggleServiceActive,
  };
}
