import { createClient } from '@/lib/supabase/client';
import {
  insertRecord,
  listRecords,
  updateRecord,
} from '@/lib/db';
import type { Appointment, Client } from '@/types';

const supabase = createClient();

type AppointmentCapacitySnapshot = {
  duration_minutes: number;
  buffer_minutes: number;
};

type LocationBookingPayload = {
  barbershop_id: string;
  date_hour: string;
  status: Appointment['status'];
  service_id: string;
  professional_id: string;
  location_id: string;
  local_date?: string;
  local_time?: string;
  time_zone?: string;
  manual_name: string | null;
  manual_phone: string | null;
  manual_email?: string | null;
  manual_birth_date: string | null;
  recurrence_series_id?: string | null;
};

async function createLocationBookings(payloads: LocationBookingPayload[]) {
  const first = payloads[0];
  if (!first) return { data: [] as Appointment[], error: null };
  const sameSeries = payloads.every((payload) =>
    payload.barbershop_id === first.barbershop_id &&
    payload.location_id === first.location_id &&
    payload.service_id === first.service_id &&
    payload.professional_id === first.professional_id &&
    payload.local_date !== undefined &&
    payload.local_time === first.local_time &&
    payload.time_zone === first.time_zone &&
    payload.manual_name === first.manual_name &&
    payload.manual_phone === first.manual_phone &&
    payload.manual_email === first.manual_email &&
    payload.manual_birth_date === first.manual_birth_date &&
    payload.recurrence_series_id === first.recurrence_series_id
  );
  if (!sameSeries || !first.local_date || !first.local_time || !first.time_zone) {
    return {
      data: null,
      error: new Error('Os dados da marcação por localização estão incompletos ou inconsistentes.'),
    };
  }
  try {
    const response = await fetch('/api/appointments', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        serviceId: first.service_id,
        date: first.local_date,
        date_hour: first.local_time,
        clientName: first.manual_name ?? 'Cliente',
        clientPhone: first.manual_phone ?? '',
        clientEmail: first.manual_email ?? '',
        professionalId: first.professional_id,
        locationId: first.location_id,
        date_hours: payloads.map((payload) => payload.date_hour),
        recurrenceSeriesId: first.recurrence_series_id ?? null,
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = Object.assign(
        new Error(typeof body?.error === 'string' ? body.error : 'Não foi possível criar a marcação nesta localização.'),
        { code: response.status === 409 ? '23P01' : 'HTTP_' + response.status },
      );
      return { data: null, error };
    }
    const appointments = Array.isArray(body?.appointments)
      ? body.appointments
      : body?.appointment
        ? [body.appointment]
        : [];
    if (appointments.length !== payloads.length) {
      return {
        data: null,
        error: new Error('A resposta do servidor não contém todas as marcações da série.'),
      };
    }
    return { data: appointments as Appointment[], error: null };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error : new Error('Não foi possível contactar o servidor de marcações.'),
    };
  }
}

type AppointmentCapacitySelection = {
  service_id: string;
  professional_id: string | null;
};

function getCapacitySelectionKey(serviceId: string, professionalId: string | null) {
  return `${serviceId}:${professionalId ?? ''}`;
}

/**
 * Manual dashboard bookings do not go through the public atomic-booking RPC.
 * Resolve service duration plus the selected professional's optional buffer
 * override before inserting. A NULL professional buffer inherits the service.
 */
async function getServiceCapacitySnapshots(
  barbershopId: string,
  selections: AppointmentCapacitySelection[],
) {
  const uniqueServiceIds = [...new Set(selections.map((selection) => selection.service_id))];
  const uniqueProfessionalIds = [
    ...new Set(
      selections
        .map((selection) => selection.professional_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [{ data: services, error: serviceError }, professionalResult] = await Promise.all([
    supabase
      .from('services')
      .select('id,duration,buffer_minutes')
      .eq('barbershop_id', barbershopId)
      .in('id', uniqueServiceIds),
    uniqueProfessionalIds.length > 0
      ? supabase
          .from('professionals')
          .select('id,buffer_minutes')
          .eq('barbershop_id', barbershopId)
          .in('id', uniqueProfessionalIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (serviceError) return { data: null, error: serviceError };
  if (professionalResult.error) return { data: null, error: professionalResult.error };

  const servicesById = new Map((services ?? []).map((service) => [service.id, service]));
  const professionalsById = new Map(
    (professionalResult.data ?? []).map((professional) => [professional.id, professional]),
  );

  const snapshots = new Map<string, AppointmentCapacitySnapshot>();
  for (const selection of selections) {
    const service = servicesById.get(selection.service_id);
    if (!service) {
      return {
        data: null,
        error: new Error('O serviço selecionado não pertence a esta barbearia.'),
      };
    }
    const professional = selection.professional_id
      ? professionalsById.get(selection.professional_id)
      : null;
    if (selection.professional_id && !professional) {
      return {
        data: null,
        error: new Error('O barbeiro selecionado não pertence a esta barbearia.'),
      };
    }

    const rawDuration = Number(service.duration ?? 30);
    const rawServiceBuffer = Number(service.buffer_minutes ?? 0);
    const rawBuffer =
      professional?.buffer_minutes == null
        ? rawServiceBuffer
        : Number(professional.buffer_minutes);
    snapshots.set(
      getCapacitySelectionKey(selection.service_id, selection.professional_id),
      {
        duration_minutes: Number.isFinite(rawDuration)
          ? Math.min(Math.max(Math.round(rawDuration), 1), 1440)
          : 30,
        buffer_minutes: Number.isFinite(rawBuffer)
          ? Math.min(Math.max(Math.round(rawBuffer), 0), 120)
          : 0,
      },
    );
  }

  return { data: snapshots, error: null };
}

export const appointmentService = {
  async getAll(barbershopId: string) {
    const { data, error } = await listRecords<Appointment>(
      supabase,
      'appointments',
      { barbershop_id: barbershopId },
      {
        select:
          '*, locations(id,name,address,timezone), users (name_complete, num_phone, email, birth_date, style_notes), services (name, price, duration, buffer_minutes), professionals (name)',
        orderBy: { column: 'date_hour', ascending: false },
      },
    );
    return { data: (data ?? []) as Appointment[], error };
  },

  async create(payload: {
    barbershop_id: string;
    date_hour: string;
    status: Appointment['status'];
    client_id: string | null;
    service_id: string;
    professional_id: string;
    location_id?: string | null;
    manual_name: string | null;
    manual_phone: string | null;
    manual_birth_date: string | null;
    manual_email?: string | null;
    recurrence_series_id?: string | null;
    local_date?: string;
    local_time?: string;
    time_zone?: string;
  }) {
    if (payload.location_id) {
      return createLocationBookings([payload as LocationBookingPayload]).then((result) => ({
        data: result.data?.[0] ?? null,
        error: result.error,
      }));
    }
    const capacityResult = await getServiceCapacitySnapshots(
      payload.barbershop_id,
      [{ service_id: payload.service_id, professional_id: payload.professional_id }],
    );
    if (capacityResult.error || !capacityResult.data) {
      return {
        data: null,
        error: capacityResult.error ?? new Error('Não foi possível validar a duração do serviço.'),
      };
    }
    const capacity = capacityResult.data.get(
      getCapacitySelectionKey(payload.service_id, payload.professional_id),
    );
    if (!capacity) {
      return {
        data: null,
        error: new Error('O serviço selecionado não pertence a esta barbearia.'),
      };
    }

    const clientEmail = payload.manual_email?.trim().toLowerCase() || null;

    let resolvedClientId = payload.client_id;
    if (!resolvedClientId && clientEmail && payload.manual_phone?.trim()) {
      const { data: possibleClients, error: lookupError } = await supabase
        .from('users')
        .select('id,num_phone')
        .eq('barbershop_id', payload.barbershop_id)
        .eq('role', 'client')
        .eq('email', clientEmail)
        .limit(20);
      if (lookupError) return { data: null, error: lookupError };
      const normalizePhone = (value: string) => {
        let digits = value.replace(/\D/g, '');
        if (digits.startsWith('00')) digits = digits.slice(2);
        if (digits.startsWith('351') && digits.length === 12)
          digits = digits.slice(3);
        return digits;
      };
      const normalizedPhone = normalizePhone(payload.manual_phone);
      resolvedClientId =
        (possibleClients ?? []).find(
          (client) =>
            normalizePhone(String(client.num_phone ?? '')) === normalizedPhone,
        )?.id ?? null;
    }

    const normalizedPayload = {
      ...payload,
      client_id: resolvedClientId,
      manual_email: clientEmail,
      duration_minutes: capacity.duration_minutes,
      buffer_minutes: capacity.buffer_minutes,
    };

    const variants = [
      normalizedPayload,
      {
        barbershop_id: payload.barbershop_id,
        date: payload.date_hour,
        status: payload.status,
        service_id: payload.service_id,
        barber_id: payload.professional_id,
        client_name: payload.manual_name ?? '',
        client_phone: payload.manual_phone ?? '',
        manual_email: clientEmail,
        manual_birth_date: payload.manual_birth_date,
        duration_minutes: capacity.duration_minutes,
      },
    ] as const;

    let lastError: Error | null = null;
    for (const [index, variant] of variants.entries()) {
      if (index > 0 && payload.location_id) break;
      const result = await insertRecord<Appointment>(
        supabase,
        'appointments',
        variant as Partial<Appointment>,
      );
      if (!result.error) return result;
      lastError = result.error;
    }
    return { data: null, error: lastError };
  },

  async createMany(
    payloads: Array<{
      barbershop_id: string;
      date_hour: string;
      status: Appointment['status'];
      client_id: string | null;
      service_id: string;
      professional_id: string;
      location_id?: string | null;
      manual_name: string | null;
      manual_phone: string | null;
      manual_birth_date: string | null;
      manual_email?: string | null;
      recurrence_series_id?: string | null;
      local_date?: string;
      local_time?: string;
      time_zone?: string;
    }>,
  ) {
    if (payloads.length === 0) {
      return { data: [] as Appointment[], error: null };
    }
    if (payloads.some((payload) => payload.location_id)) {
      if (payloads.some((payload) => !payload.location_id)) {
        return {
          data: null,
          error: new Error('Uma série recorrente não pode misturar marcações com e sem localização.'),
        };
      }
      return createLocationBookings(payloads as LocationBookingPayload[]);
    }

    const barbershopId = payloads[0].barbershop_id;
    if (payloads.some((payload) => payload.barbershop_id !== barbershopId)) {
      return {
        data: null,
        error: new Error('Uma série recorrente não pode misturar barbearias.'),
      };
    }
    const capacityResult = await getServiceCapacitySnapshots(
      barbershopId,
      payloads.map((payload) => ({
        service_id: payload.service_id,
        professional_id: payload.professional_id,
      })),
    );
    if (capacityResult.error || !capacityResult.data) {
      return {
        data: null,
        error: capacityResult.error ?? new Error('Não foi possível validar a duração do serviço.'),
      };
    }
    const capacityByService = capacityResult.data;

    // A single INSERT keeps the whole recurring series atomic: either every
    // occurrence is created or none is, including when a slot conflicts.
    const variants = [
      payloads.map((payload) => {
        const capacity = capacityByService.get(
          getCapacitySelectionKey(payload.service_id, payload.professional_id),
        )!;
        return {
          ...payload,
          duration_minutes: capacity.duration_minutes,
          buffer_minutes: capacity.buffer_minutes,
          client_id: payload.client_id || null,
          manual_email: payload.manual_email?.trim().toLowerCase() || null,
        };
      }),
      payloads.map((payload) => ({
        barbershop_id: payload.barbershop_id,
        date: payload.date_hour,
        status: payload.status,
        service_id: payload.service_id,
        barber_id: payload.professional_id,
        client_name: payload.manual_name ?? '',
        client_phone: payload.manual_phone ?? '',
        manual_email: payload.manual_email?.trim().toLowerCase() || null,
        manual_birth_date: payload.manual_birth_date,
        duration_minutes: capacityByService.get(payload.service_id)!.duration_minutes,
      })),
    ] as const;

    const [primaryVariant, legacyVariant] = variants;
    const primaryResult = await supabase
      .from('appointments')
      .insert(primaryVariant as never[])
      .select();

    if (!primaryResult.error) {
      return {
        data: (primaryResult.data ?? []) as Appointment[],
        error: null,
      };
    }

    const isSchemaCompatibilityError =
      primaryResult.error.code === '42703' ||
      primaryResult.error.code === 'PGRST204';

    const finalError = isSchemaCompatibilityError && !payloads.some((payload) => payload.location_id)
      ? await supabase
          .from('appointments')
          .insert(legacyVariant as never[])
          .select()
      : primaryResult;

    if (!finalError.error) {
      return { data: (finalError.data ?? []) as Appointment[], error: null };
    }

    const error = Object.assign(new Error(finalError.error.message), {
      code: finalError.error.code,
    });
    console.error('[Appointment Series Create Error]:', error.message);
    return { data: null, error };
  },

  async getClients(barbershopId: string) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    let query = supabase
      .from('users')
      .select(
        'id, name_complete, num_phone, email, birth_date, style_notes, created_at',
      )
      .eq('barbershop_id', barbershopId)
      .eq('role', 'client')
      .order('name_complete', { ascending: true });
    if (user?.id) query = query.neq('id', user.id);
    const { data, error } = await query;
    return { data: data as Client[], error };
  },

  async getClientHistory(barbershopId: string, clientId: string) {
    const { data, error } = await supabase
      .from('appointments')
      .select(
        'id, date_hour, status, payment_method, payment_status, services(name, price), professionals(name)',
      )
      .eq('barbershop_id', barbershopId)
      .eq('client_id', clientId)
      .order('date_hour', { ascending: false })
      .limit(100);

    return { data: data ?? [], error };
  },

  async createClient(payload: {
    barbershop_id: string;
    name_complete: string;
    num_phone: string;
    email?: string;
    birth_date?: string | null;
    style_notes?: string;
  }) {
    return insertRecord<Client>(supabase, 'users', {
      ...payload,
      role: 'client',
    });
  },

  async updateClient(id: string, updates: Partial<Client>) {
    return updateRecord<Client>(supabase, 'users', id, updates);
  },

  async addClientFromCompletedAppointment(
    barbershopId: string,
    appointmentId: string,
  ) {
    const { data, error } = await supabase.rpc(
      'add_client_from_completed_appointment',
      {
        p_barbershop_id: barbershopId,
        p_appointment_id: appointmentId,
      },
    );

    if (error) return { data: null, alreadyExists: false, error };

    const result = data as {
      already_exists?: boolean;
      client?: Client;
    } | null;

    return {
      data: result?.client ?? null,
      alreadyExists: result?.already_exists ?? false,
      error: null,
    };
  },
} as const;
