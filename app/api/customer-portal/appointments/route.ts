import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfileById } from '@/lib/barbershops/public-profile';

const AGENDA_DO_VICTOR_BARBERSHOP_ID = 'f9cf1bca-22ec-4782-87ca-c338d51fc30d';

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session) {
    return NextResponse.json(
      {
        success: false,
        error: 'Sessão expirada. Confirma novamente o teu email.',
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const admin = createAdminClient();
  const [manualEmailResult, clientEmailResult, clientAuthResult] =
    await Promise.all([
      admin
        .from('appointments')
        .select(
          `
        id,
        date_hour,
        duration_minutes,
        service_price,
        buffer_minutes,
        customer_reschedule_count,
        status,
        payment_method,
        payment_status,
        payment_amount,
        payment_expires_at,
        payment_reported_at,
        manual_email,
        cancellation_reason,
        cancelled_at,
        service_id,
        professional_id,
        barbershop_id,
        client_id,
        services ( name, duration, price ),
        professionals ( name ),
        appointment_service_items ( service_id, service_name, service_price, quantity, duration_minutes, position ),
        barbershops ( name, address, time_limit_cancellation_hours, customer_reschedule_limit )
      `,
        )
        .in('manual_email', session.emails)
        .order('date_hour', { ascending: true }),
      admin
        .from('users')
        .select('id')
        .eq('role', 'client')
        .in('email', session.emails),
      admin
        .from('users')
        .select('id')
        .eq('role', 'client')
        .eq('auth_user_id', session.authUserId),
    ]);

  if (manualEmailResult.error) {
    console.error(
      '[CUSTOMER_PORTAL_APPOINTMENTS_MANUAL_EMAIL_ERROR]',
      manualEmailResult.error,
    );
    return NextResponse.json(
      { success: false, error: 'Não foi possível carregar as marcações.' },
      { status: 503 },
    );
  }
  if (clientEmailResult.error || clientAuthResult.error) {
    console.error(
      '[CUSTOMER_PORTAL_APPOINTMENTS_CLIENT_LOOKUP_ERROR]',
      clientEmailResult.error ?? clientAuthResult.error,
    );
    return NextResponse.json(
      {
        success: false,
        error: 'Não foi possível validar o histórico de marcações.',
      },
      { status: 503 },
    );
  }

  const clientIds = Array.from(
    new Set(
      [...(clientEmailResult.data ?? []), ...(clientAuthResult.data ?? [])]
        .map((row) => row.id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  let clientAppointments: any[] = [];

  if (clientIds.length > 0) {
    const result = await admin
      .from('appointments')
      .select(
        `
        id,
        date_hour,
        duration_minutes,
        service_price,
        buffer_minutes,
        customer_reschedule_count,
        status,
        payment_method,
        payment_status,
        payment_amount,
        payment_expires_at,
        payment_reported_at,
        manual_email,
        cancellation_reason,
        cancelled_at,
        service_id,
        professional_id,
        barbershop_id,
        client_id,
        services ( name, duration, price ),
        professionals ( name ),
        appointment_service_items ( service_id, service_name, service_price, quantity, duration_minutes, position ),
        barbershops ( name, address, time_limit_cancellation_hours, customer_reschedule_limit )
      `,
      )
      .in('client_id', clientIds)
      .order('date_hour', { ascending: true });

    if (result.error) {
      console.error(
        '[CUSTOMER_PORTAL_APPOINTMENTS_CLIENT_ERROR]',
        result.error,
      );
      return NextResponse.json(
        {
          success: false,
          error:
            'Não foi possível carregar as marcações associadas ao cliente.',
        },
        { status: 503 },
      );
    }
    clientAppointments = result.data ?? [];
  }

  const byId = new Map<string, any>();
  for (const appointment of [
    ...(manualEmailResult.data ?? []),
    ...clientAppointments,
  ]) {
    if (appointment?.id) byId.set(appointment.id, appointment);
  }

  const now = Date.now();
  const appointments = [...byId.values()]
    .sort(
      (a, b) =>
        new Date(a.date_hour).getTime() - new Date(b.date_hour).getTime(),
    )
    .map((appointment) => ({
      id: appointment.id,
      dateHour: appointment.date_hour,
      durationMinutes:
        appointment.duration_minutes ?? appointment.services?.duration ?? 30,
      bufferMinutes: Number(appointment.buffer_minutes ?? 0),
      status: appointment.status,
      paymentMethod: appointment.payment_method ?? null,
      paymentStatus: appointment.payment_status ?? null,
      paymentAmount: appointment.payment_amount == null ? null : Number(appointment.payment_amount),
      paymentExpiresAt: appointment.payment_expires_at ?? null,
      paymentReportedAt: appointment.payment_reported_at ?? null,
      serviceId: appointment.service_id ?? null,
      serviceIds: (appointment.appointment_service_items ?? [])
        .sort((a: any, b: any) => a.position - b.position)
        .map((item: any) => item.service_id),
      serviceNames: (appointment.appointment_service_items ?? [])
        .sort((a: any, b: any) => a.position - b.position)
        .map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`),
      serviceName:
        (appointment.appointment_service_items ?? [])
          .sort((a: any, b: any) => a.position - b.position)
           .map((item: any) => `${item.service_name}${Number(item.quantity ?? 1) > 1 ? ` × ${item.quantity}` : ''}`)
          .join(' + ') ||
        appointment.services?.name ||
        'Serviço',
      servicePrice: Number(
        appointment.service_price ?? appointment.services?.price ?? 0,
      ),
      professionalName: appointment.professionals?.name ?? null,
      professionalId: appointment.professional_id,
      barbershopId: appointment.barbershop_id,
      barbershopName: appointment.barbershops?.name ?? 'Barbearia',
      barbershopAddress: appointment.barbershops?.address ?? null,
      cancellationHours: Math.max(
        0,
        Number(appointment.barbershops?.time_limit_cancellation_hours ?? 24),
      ),
      customerReschedulesRemaining: (() => {
        const limit = Math.max(
          0,
          Number(appointment.barbershops?.customer_reschedule_limit ?? 0),
        );
        const count = Math.max(
          0,
          Number(appointment.customer_reschedule_count ?? 0),
        );
        return limit > 0 ? Math.max(0, limit - count) : null;
      })(),
      cancellationReason: appointment.cancellation_reason ?? null,
      cancelledAt: appointment.cancelled_at ?? null,
    }));

  const upcoming = appointments.filter(
    (item) =>
      new Date(item.dateHour).getTime() >= now &&
      ['pending', 'scheduled'].includes(item.status),
  );
  const past = appointments.filter(
    (item) => !upcoming.some((upcomingItem) => upcomingItem.id === item.id),
  );

  const barbershopIds = Array.from(
    new Set(
      appointments.map((item) => String(item.barbershopId)).filter(Boolean),
    ),
  );
  const publicProfiles = new Map<
    string,
    Awaited<ReturnType<typeof getPublicProfileById>>
  >();
  await Promise.all(
    barbershopIds.map(async (barbershopId) => {
      publicProfiles.set(
        barbershopId,
        await getPublicProfileById(barbershopId),
      );
    }),
  );
  const withRebookingLinks = (items: typeof appointments) =>
    items.map((item) => {
      const profile = publicProfiles.get(String(item.barbershopId));
      if (!profile || !item.serviceId) return { ...item, bookingUrl: null };
      const query = new URLSearchParams({
        booking: '1',
        rebook: '1',
        service: item.serviceId,
      });
      if (item.serviceIds?.length > 1)
        query.set('services', item.serviceIds.join(','));
      if (item.professionalId) query.set('professional', item.professionalId);
      const bookingPath =
        profile.barbershop_id === AGENDA_DO_VICTOR_BARBERSHOP_ID &&
        (profile.plan === 'pro' || profile.plan === 'team')
          ? '/agendadovictor'
          : `/barbershops/${encodeURIComponent(profile.slug)}`;
      return {
        ...item,
        bookingUrl: `${bookingPath}?${query.toString()}`,
      };
    });

  return NextResponse.json(
    {
      success: true,
      email: session.email,
      upcoming: withRebookingLinks(upcoming),
      past: withRebookingLinks(past),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/appointments',
  GET__unobserved,
);
