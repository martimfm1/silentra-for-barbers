import { createClient } from '@/lib/supabase/client';
import type { WeeklySchedule } from '@/lib/scheduling/weekly-schedule';

export interface BarbershopConfigPayload {
  name: string;
  phone?: string;
  address?: string;
  opening_time?: string;
  closing_time?: string;
  closed_days?: string;
  weekly_schedule?: WeeklySchedule | null;
  allow_online_bookings?: boolean;
  allow_special_hour_requests?: boolean;
  auto_reminders?: boolean;
  auto_reminders_two_hours?: boolean;
  customer_reschedule_limit?: number;
  auto_confirm_bookings?: boolean;
  auto_confirm_manual_bookings?: boolean;
  auto_complete_bookings?: boolean;
  popular_service_id?: string | null;
  lunch_start?: string;
  lunch_end?: string;
  is_public_in_directory?: boolean;
  time_limit_cancellation_hours?: number;
  minimum_booking_notice_minutes?: number;
  require_birth_date?: boolean;
  default_language: 'pt' | 'en';
  mbway_enabled?: boolean;
  mbway_phone?: string;
  periodic_reports_daily_enabled?: boolean;
  periodic_reports_weekly_enabled?: boolean;
  periodic_reports_monthly_enabled?: boolean;
}

export type ServiceResponse<T> = { data: T | null; error: Error | null };

export async function getBarbershopConfig(
  barbershopId: string,
): Promise<ServiceResponse<BarbershopConfigPayload>> {
  const supabase = createClient();
  try {
    const { data: barberData, error: barberError } = await supabase
      .from('barbershop_dashboard_settings' as any)
      .select(
        'name, phone, address, opening_time, closing_time, lunch_start, lunch_end, closed_days, weekly_schedule, allow_online_bookings, allow_special_hour_requests, auto_reminders, auto_reminders_two_hours, customer_reschedule_limit, auto_confirm_bookings, auto_confirm_manual_bookings, auto_complete_bookings, is_public_in_directory, time_limit_cancellation_hours, minimum_booking_notice_minutes, require_birth_date, default_language, mbway_enabled, periodic_reports_daily_enabled, periodic_reports_weekly_enabled, periodic_reports_monthly_enabled',
      )
      .eq('id', barbershopId)
      .single();

    if (barberError || !barberData) {
      throw new Error(barberError?.message || 'Configurações não encontradas.');
    }

    const { data: shopData, error: shopError } = await supabase
      .from('shops')
      .select('popular_service_id')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();

    if (shopError) throw shopError;

    // MB WAY destination details are private account configuration. Fetch them
    // only through the owner/admin endpoint instead of the broad staff SELECT.
    let mbwayPhone = '';
    const mbwayResponse = await fetch('/api/barbershops/mbway-settings', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (mbwayResponse.ok) {
      const mbwayPayload = (await mbwayResponse.json().catch(() => null)) as {
        data?: { mbway_phone?: unknown };
      } | null;
      if (typeof mbwayPayload?.data?.mbway_phone === 'string') {
        mbwayPhone = mbwayPayload.data.mbway_phone;
      }
    } else if (mbwayResponse.status !== 403) {
      console.warn(
        '[BARBERSHOP_MBWAY_SETTINGS_UNAVAILABLE]',
        mbwayResponse.status,
      );
    }

    return {
      data: {
        ...barberData,
        phone: barberData.phone ?? undefined,
        mbway_enabled: barberData.mbway_enabled === true,
        mbway_phone: mbwayPhone,
        address: barberData.address ?? undefined,
        opening_time: barberData.opening_time ?? undefined,
        closing_time: barberData.closing_time ?? undefined,
        lunch_start: barberData.lunch_start ?? undefined,
        lunch_end: barberData.lunch_end ?? undefined,
        closed_days: barberData.closed_days ?? undefined,
        allow_online_bookings: barberData.allow_online_bookings ?? undefined,
        allow_special_hour_requests: barberData.allow_special_hour_requests === true,
        auto_reminders: barberData.auto_reminders ?? undefined,
        auto_reminders_two_hours: barberData.auto_reminders_two_hours === true,
        customer_reschedule_limit: Math.max(
          0,
          Math.min(10, Number(barberData.customer_reschedule_limit ?? 0)),
        ),
        auto_confirm_bookings: barberData.auto_confirm_bookings ?? undefined,
        auto_confirm_manual_bookings:
          barberData.auto_confirm_manual_bookings !== false,
        auto_complete_bookings: barberData.auto_complete_bookings ?? undefined,
        is_public_in_directory: barberData.is_public_in_directory ?? undefined,
        default_language: barberData.default_language === 'en' ? 'en' : 'pt',
        time_limit_cancellation_hours: Math.max(
          0,
          Math.min(720, Number(barberData.time_limit_cancellation_hours ?? 24)),
        ),
        minimum_booking_notice_minutes: Math.max(
          0,
          Math.min(
            43200,
            Number(barberData.minimum_booking_notice_minutes ?? 0),
          ),
        ),
        require_birth_date: barberData.require_birth_date !== false,
        periodic_reports_daily_enabled:
          barberData.periodic_reports_daily_enabled !== false,
        periodic_reports_weekly_enabled:
          barberData.periodic_reports_weekly_enabled !== false,
        periodic_reports_monthly_enabled:
          barberData.periodic_reports_monthly_enabled !== false,
        popular_service_id: shopData?.popular_service_id ?? null,
      },
      error: null,
    };
  } catch (error: unknown) {
    console.error('[Service Exception - getBarbershopConfig]:', error);
    return {
      data: null,
      error:
        error instanceof Error
          ? error
          : new Error('Erro desconhecido ao carregar as definições.'),
    };
  }
}

export async function updateBarbershopConfig(
  barbershopId: string,
  payload: Partial<BarbershopConfigPayload>,
): Promise<ServiceResponse<BarbershopConfigPayload>> {
  const supabase = createClient();

  try {
    if (!barbershopId) throw new Error('Barbearia inválida.');
    if (Object.keys(payload).length === 0) {
      throw new Error('Nenhuma alteração para guardar.');
    }

    if (payload.time_limit_cancellation_hours !== undefined) {
      const hours = Number(payload.time_limit_cancellation_hours);
      if (!Number.isInteger(hours) || hours < 0 || hours > 720) {
        throw new Error(
          'O prazo de cancelamento tem de estar entre 0 e 720 horas.',
        );
      }
    }

    if (payload.minimum_booking_notice_minutes !== undefined) {
      const minutes = Number(payload.minimum_booking_notice_minutes);
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 43200)
        throw new Error(
          'A antecedência mínima tem de estar entre 0 minutos e 30 dias.',
        );
    }

    if (payload.customer_reschedule_limit !== undefined) {
      const limit = Number(payload.customer_reschedule_limit);
      if (!Number.isInteger(limit) || limit < 0 || limit > 10)
        throw new Error(
          'O limite de reagendamentos tem de estar entre 0 e 10.',
        );
    }

    if (
      payload.auto_reminders_two_hours === true &&
      payload.auto_reminders === false
    ) {
      throw new Error('Ativa primeiro os lembretes automáticos de 24 horas.');
    }

    const weeklySchedule = payload.weekly_schedule;
    const directoryVisibility = payload.is_public_in_directory;
    const manualAutoConfirm = payload.auto_confirm_manual_bookings;
    const specialHourRequestsEnabled = payload.allow_special_hour_requests;
    const mbwayEnabled = payload.mbway_enabled;
    const mbwayPhone = payload.mbway_phone?.trim() ?? payload.mbway_phone;
    const popularServiceId = payload.popular_service_id;
    const expectedCancellationHours =
      payload.time_limit_cancellation_hours !== undefined
        ? Number(payload.time_limit_cancellation_hours)
        : undefined;
    const expectedNoticeMinutes =
      payload.minimum_booking_notice_minutes !== undefined
        ? Number(payload.minimum_booking_notice_minutes)
        : undefined;
    const expectedRequireBirthDate = payload.require_birth_date;
    const expectedTwoHourReminders = payload.auto_reminders_two_hours;
    const expectedCustomerRescheduleLimit = payload.customer_reschedule_limit;

    const barbershopPayload: Record<string, unknown> = { ...payload };
    delete barbershopPayload.popular_service_id;
    delete barbershopPayload.weekly_schedule;
    delete barbershopPayload.is_public_in_directory;
    delete barbershopPayload.auto_confirm_manual_bookings;
    delete barbershopPayload.mbway_enabled;
    delete barbershopPayload.mbway_phone;
    delete barbershopPayload.allow_special_hour_requests;

    if (weeklySchedule !== undefined) {
      const { error } = await supabase.rpc('set_barbershop_weekly_schedule', {
        p_barbershop_id: barbershopId,
        p_weekly_schedule: weeklySchedule,
      });
      if (error) throw error;
    }

    if (specialHourRequestsEnabled !== undefined) {
      const { error } = await supabase.rpc('set_special_hour_requests_enabled', {
        p_barbershop_id: barbershopId,
        p_enabled: specialHourRequestsEnabled,
      });
      if (error) throw error;
    }

    if (manualAutoConfirm !== undefined) {
      const { error } = await supabase.rpc(
        'set_manual_booking_auto_confirmation',
        {
          p_barbershop_id: barbershopId,
          p_enabled: manualAutoConfirm,
        },
      );
      if (error) throw error;
    }

    if (directoryVisibility !== undefined) {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error('Sessão inválida. Inicia sessão novamente.');
      }

      const { error } = await supabase.rpc(
        'set_barbershop_directory_visibility',
        {
          p_actor_user_id: user.id,
          p_barbershop_id: barbershopId,
          p_visible: directoryVisibility,
        },
      );

      if (error) {
        if (error.message.includes('DIRECTORY_VISIBILITY_PRO_REQUIRED')) {
          throw new Error(
            'Para ocultar a barbearia do diretório precisas do plano Pro.',
          );
        }
        throw error;
      }
    }

    if (Object.keys(barbershopPayload).length > 0) {
      const { error } = await supabase.rpc('update_barbershop_config', {
        p_barbershop_id: barbershopId,
        p_config: barbershopPayload,
      });

      if (error) {
        console.error('[Barbershop Config RPC Error]', {
          message: error.message,
          code: error.code,
        });
        throw new Error(
          error.message === 'barbershop update not permitted'
            ? 'Não tens permissão para alterar as definições desta barbearia.'
            : error.message === 'AUTOMATIC_BOOKING_SETTINGS_PRO_REQUIRED'
              ? 'A confirmação e conclusão automáticas estão disponíveis apenas nos planos Pro e Enterprise.'
              : error.message === 'AUTOMATED_REMINDERS_PRO_REQUIRED'
                ? 'Os lembretes automáticos estão disponíveis apenas nos planos Pro e Enterprise.'
                : error.message,
        );
      }
    }

    if (mbwayEnabled !== undefined || mbwayPhone !== undefined) {
      const { error } = await supabase.rpc('update_barbershop_mbway_settings', {
        p_barbershop_id: barbershopId,
        p_enabled: mbwayEnabled ?? null,
        p_phone: mbwayPhone ?? null,
      });
      if (error) {
        const message = error.message || '';
        throw new Error(
          message.includes('MBWAY_PREPAYMENT_PRO_REQUIRED')
            ? 'O pré-pagamento MB WAY está disponível apenas nos planos Pro e Enterprise.'
            : message.includes('MBWAY_WHATSAPP_PHONE_REQUIRED')
              ? 'Define primeiro o telefone/WhatsApp da barbearia.'
              : message.includes('MBWAY_PHONE_INVALID')
                ? 'Introduz um número MB WAY válido.'
                : message,
        );
      }
    }
    if (popularServiceId !== undefined) {
      const { error } = await supabase
        .from('shops')
        .update({ popular_service_id: popularServiceId })
        .eq('barbershop_id', barbershopId);
      if (error) throw error;
    }

    const result = await getBarbershopConfig(barbershopId);

    if (
      expectedCancellationHours !== undefined &&
      result.data &&
      result.data.time_limit_cancellation_hours !== expectedCancellationHours
    ) {
      console.error('[Barbershop Config Persistence Mismatch]', {
        field: 'time_limit_cancellation_hours',
        expected: expectedCancellationHours,
        actual: result.data.time_limit_cancellation_hours,
      });
      throw new Error(
        'A regra de cancelamento não foi persistida. Atualiza as migrations da base de dados e tenta novamente.',
      );
    }

    if (
      specialHourRequestsEnabled !== undefined &&
      result.data &&
      result.data.allow_special_hour_requests !== specialHourRequestsEnabled
    ) {
      throw new Error(
        'A opção de horários especiais não foi guardada. Atualiza as migrations e tenta novamente.',
      );
    }
    if (
      expectedTwoHourReminders !== undefined &&
      result.data &&
      result.data.auto_reminders_two_hours !== expectedTwoHourReminders
    ) {
      throw new Error(
        'A opção de lembrete de 2 horas não foi guardada. Atualiza as migrations e tenta novamente.',
      );
    }
    if (
      expectedCustomerRescheduleLimit !== undefined &&
      result.data &&
      result.data.customer_reschedule_limit !== expectedCustomerRescheduleLimit
    ) {
      throw new Error(
        'O limite de reagendamentos não foi guardado. Atualiza as migrations e tenta novamente.',
      );
    }

    if (
      mbwayEnabled !== undefined &&
      result.data &&
      result.data.mbway_enabled !== mbwayEnabled
    ) {
      throw new Error(
        'A configuração MB WAY não foi guardada. Atualiza as migrations e tenta novamente.',
      );
    }
    if (
      mbwayPhone !== undefined &&
      result.data &&
      (result.data.mbway_phone ?? '') !== (mbwayPhone ?? '')
    ) {
      throw new Error(
        'O número MB WAY não foi guardado. Atualiza as migrations e tenta novamente.',
      );
    }
    if (
      directoryVisibility !== undefined &&
      result.data?.is_public_in_directory !== directoryVisibility
    ) {
      console.error('[Barbershop Config Persistence Mismatch]', {
        field: 'is_public_in_directory',
        expected: directoryVisibility,
        actual: result.data?.is_public_in_directory ?? null,
      });
      throw new Error(
        'A visibilidade no diretório não foi guardada. Atualiza as migrations da base de dados e tenta novamente.',
      );
    }

    if (
      expectedRequireBirthDate !== undefined &&
      result.data &&
      result.data.require_birth_date !== expectedRequireBirthDate
    ) {
      throw new Error(
        'A preferência da data de nascimento não foi guardada. Atualiza as migrations e tenta novamente.',
      );
    }
    if (
      expectedNoticeMinutes !== undefined &&
      result.data &&
      result.data.minimum_booking_notice_minutes !== expectedNoticeMinutes
    ) {
      console.error('[Barbershop Config Persistence Mismatch]', {
        field: 'minimum_booking_notice_minutes',
        expected: expectedNoticeMinutes,
        actual: result.data.minimum_booking_notice_minutes,
      });
      throw new Error(
        'A antecedência mínima não foi guardada. Atualiza as migrations da base de dados e tenta novamente.',
      );
    }
    return result;
  } catch (error: unknown) {
    console.error('[Service Exception - updateBarbershopConfig]:', error);
    return {
      data: null,
      error:
        error instanceof Error
          ? error
          : new Error('Erro ao guardar as definições.'),
    };
  }
}

export const barbershopService = {
  getConfig: getBarbershopConfig,
  updateConfig: updateBarbershopConfig,
} as const;
