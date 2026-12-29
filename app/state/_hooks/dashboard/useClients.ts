import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  clientsService,
  CreateClientPayload,
} from '@/app/dashboard/_services/clients.service';
import { getErrorMessage } from '@/app/dashboard/_lib/error-utils';
import { Client } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import { captureProductEvent } from '@/lib/observability/posthog';
import { useHaptics } from '@/lib/haptics';

export function useClients(
  barbershopId: string | null,
  onRefreshData: () => Promise<void>,
) {
  const { locale } = useLanguage();
  const isPortuguese = locale === 'pt';
  const haptic = useHaptics();
  const [loadingClients, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [newClientData, setNewClientData] = useState({
    name_complete: '',
    num_phone: '',
    email: '',
  });

  const handleCreateClient = async (
    e?: React.SyntheticEvent,
  ): Promise<boolean> => {
    e?.preventDefault();
    const formattedPhone = newClientData.num_phone.trim();
    if (!newClientData.name_complete.trim() || !formattedPhone) {
      haptic('error');
      toast.error('Por favor, introduz um nome e um telemóvel.');
      return false;
    }
    setLoading(true);
    try {
      const payload: CreateClientPayload = {
        name_complete: newClientData.name_complete.trim(),
        num_phone: formattedPhone,
        email: newClientData.email.trim()
          ? newClientData.email.trim().toLowerCase()
          : undefined,
        barbershop_id: barbershopId,
        role: 'client',
      };
      const { data, error } = await clientsService.createClient(payload);
      if (error) throw error;
      if (!data?.length) {
        throw new Error('O servidor não confirmou a criação do cliente.');
      }
      captureProductEvent('client_created');
      haptic('success');
      toast.success('Cliente adicionado com sucesso!');
      setNewClientData({ name_complete: '', num_phone: '', email: '' });
      await onRefreshData();
      return true;
    } catch (error) {
      console.error('[Create Client Hook Error]:', error);
      haptic('error');
      toast.error(getErrorMessage(error));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateClient = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    if (!editingClient) return;
    setLoading(true);
    try {
      const { data, error } = await clientsService.updateClient(editingClient.id, {
        name_complete: editingClient.name_complete.trim(),
        num_phone: editingClient.num_phone.trim(),
        email: editingClient.email?.trim() || '',
        birth_date: editingClient.birth_date || null,
        style_notes: editingClient.style_notes?.trim() || '',
      });
      if (error) throw error;
      if (!data?.id) {
        throw new Error('O servidor não confirmou a atualização do cliente.');
      }
      haptic('success');
      toast.success('Cliente editado com sucesso!');
      setEditingClient(null);
      await onRefreshData();
    } catch (error) {
      console.error('[Update Client Hook Error]:', error);
      haptic('error');
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClient = async (id: string) => {
    setLoading(true);
    try {
      const { error } = await clientsService.deleteClient(id);
      if (error) throw error;
      haptic('success');
      toast.success(
        isPortuguese
          ? 'Cliente removido com sucesso.'
          : 'Customer deleted successfully.',
      );
      await onRefreshData();
    } catch (error) {
      console.error('[Delete Client Hook Error]:', error);
      haptic('error');
      toast.error(
        isPortuguese
          ? 'Não é possível eliminar um cliente com histórico ou outros registos associados.'
          : 'A customer with booking history or other linked records cannot be deleted.',
      );
    } finally {
      setLoading(false);
    }
  };

  const getFilteredClients = useCallback(
    (clients: Client[]) => {
      if (!searchQuery.trim()) return clients;
      const query = searchQuery.toLowerCase();
      return clients.filter(
        (c) =>
          c.name_complete.toLowerCase().includes(query) ||
          c.num_phone.includes(query) ||
          (c.email && c.email.toLowerCase().includes(query)),
      );
    },
    [searchQuery],
  );

  return {
    loadingClients,
    searchQuery,
    setSearchQuery,
    newClientData,
    setNewClientData,
    editingClient,
    setEditingClient,
    handleCreateClient,
    handleUpdateClient,
    handleDeleteClient,
    getFilteredClients,
  };
}
