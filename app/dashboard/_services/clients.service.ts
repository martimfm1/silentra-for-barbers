import { createClient } from '@/lib/supabase/client';

function getBrowserBarbershopIdFromCookie() {
  if (typeof document === 'undefined') return null;

  const match = document.cookie.match(/(?:^|; )barbershop_id=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export interface CreateClientPayload {
  name_complete: string;
  num_phone: string;
  email?: string;
  birth_date?: string | null;
  barbershop_id: string | null;
  role: 'client';
}

export interface UpdateClientPayload {
  name_complete: string;
  num_phone: string;
  email?: string;
  birth_date?: string | null;
  style_notes?: string | null;
}

export const clientsService = {
  async createClient(clientData: CreateClientPayload) {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw new Error('Utilizador não autenticado.');

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('barbershop_id')
      .eq('id', user.id)
      .maybeSingle();

    const resolvedBarbershopId =
      clientData.barbershop_id ??
      profile?.barbershop_id ??
      getBrowserBarbershopIdFromCookie();
    if (profileError || !resolvedBarbershopId)
      throw new Error(
        'Não foi possível encontrar a barbearia do utilizador autenticado.',
      );

    const normalizedEmail = clientData.email?.trim().toLowerCase() || '';
    const normalizedPhone = clientData.num_phone.replace(/\D/g, '');
    if (normalizedEmail || normalizedPhone.length >= 7) {
      const { data: existingClients, error: lookupError } = await supabase
        .from('users')
        .select('id,name_complete,num_phone,email')
        .eq('barbershop_id', resolvedBarbershopId)
        .eq('role', 'client')
        .or(
          [
            normalizedEmail
              ? `email.eq.${normalizedEmail.replace(/[,.()]/g, '')}`
              : '',
            normalizedPhone.length >= 7
              ? `num_phone.ilike.%${normalizedPhone.slice(-7)}%`
              : '',
          ]
            .filter(Boolean)
            .join(','),
        )
        .limit(50);
      if (lookupError) throw lookupError;
      const sameClient = (existingClients ?? []).find((existing) => {
        const existingEmail = String(existing.email ?? '')
          .trim()
          .toLowerCase();
        const existingPhone = String(existing.num_phone ?? '').replace(
          /\D/g,
          '',
        );
        return (
          (normalizedEmail && existingEmail === normalizedEmail) ||
          (normalizedPhone.length >= 7 && existingPhone === normalizedPhone)
        );
      });
      if (sameClient) {
        throw new Error(
          'Já existe um cliente com este email ou telemóvel nesta barbearia.',
        );
      }
    }

    return await supabase
      .from('users')
      .insert([{ ...clientData, barbershop_id: resolvedBarbershopId }])
      .select();
  },

  async updateClient(id: string, clientData: UpdateClientPayload) {
    const response = await fetch(
      `/api/crm/clients/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(clientData),
      },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        data: null,
        error: new Error(
          typeof result?.error === 'string'
            ? result.error
            : 'Não foi possível guardar as alterações do cliente.',
        ),
      };
    }
    if (!result?.client?.id) {
      return {
        data: null,
        error: new Error('O servidor não confirmou a atualização do cliente.'),
      };
    }
    return { data: result.client, error: null };
  },

  async deleteClient(id: string) {
    const supabase = createClient();
    const [
      { data: linkedAppointments, error: appointmentsError },
      { data: linkedNotes, error: notesError },
    ] = await Promise.all([
      supabase.from('appointments').select('id').eq('client_id', id).limit(1),
      supabase.from('client_notes').select('id').eq('client_id', id).limit(1),
    ]);
    if (appointmentsError) return { error: appointmentsError };
    if (notesError) return { error: notesError };
    if (linkedAppointments?.length || linkedNotes?.length) {
      return {
        error: new Error(
          'Este cliente tem histórico ou notas internas. Não pode ser eliminado para preservar os registos.',
        ),
      };
    }
    const { data, error } = await supabase
      .from('users')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) return { data: null, error };
    if (!data) {
      return {
        data: null,
        error: new Error('Cliente não encontrado ou sem permissões para o remover.'),
      };
    }
    return { data, error: null };
  },

  async getClientNotes(barbershopId: string, clientId: string) {
    const supabase = createClient();
    return await supabase
      .from('client_notes')
      .select('id, content, author_id, created_at, updated_at')
      .eq('barbershop_id', barbershopId)
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(100);
  },

  async addClientNote(barbershopId: string, clientId: string, content: string) {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      throw authError ?? new Error('Utilizador não autenticado.');
    }

    return await supabase
      .from('client_notes')
      .insert({
        barbershop_id: barbershopId,
        client_id: clientId,
        author_id: user.id,
        content: content.trim(),
      })
      .select('id, content, author_id, created_at, updated_at')
      .single();
  },
} as const;
