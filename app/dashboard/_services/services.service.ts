import { createClient } from '@/lib/supabase/client';
import { Service } from '@/types';

const supabase = createClient();

export interface CreateServicePayload {
  name: string;
  description?: string | null;
  category?: string | null;
  color?: string | null;
  price: number;
  duration: number;
  buffer_minutes: number;
  barbershop_id: string;
}

export interface UpdateServicePayload {
  name?: string;
  description?: string | null;
  category?: string | null;
  color?: string | null;
  price?: number;
  duration?: number;
  buffer_minutes?: number;
  is_active?: boolean;
  prepayment_enabled?: boolean;
  prepayment_scope?: 'all' | 'new_clients' | 'returning_clients';
  prepayment_amount_type?: 'full' | 'percentage' | 'fixed';
  prepayment_amount?: number;
}

export const servicesService = {
  async getAll(barbershopId: string) {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .order('name', { ascending: true });

    return { data: data as Service[], error };
  },

  async create(payload: CreateServicePayload) {
    const { data, error } = await supabase
      .from('services')
      .insert([payload])
      .select()
      .single();

    return { data: data as Service | null, error };
  },

  async update(id: string, updates: UpdateServicePayload) {
    const { data, error } = await supabase
      .from('services')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    return { data: data as Service | null, error };
  },

  async delete(id: string) {
    const { data: linkedAppointments, error: lookupError } = await supabase
      .from('appointments')
      .select('id')
      .eq('service_id', id)
      .limit(1);
    if (lookupError) return { error: lookupError };
    if (linkedAppointments?.length) {
      return {
        error: new Error('SERVICE_HAS_BOOKINGS'),
      };
    }
    const { error } = await supabase.from('services').delete().eq('id', id);
    return { error };
  },
} as const;
