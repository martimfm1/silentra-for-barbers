import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { assertSameOrigin } from '@/services/billing/http';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse(
      'Inicia sessão para consultares o teu espaço pessoal.',
      401,
    );

  const admin = createAdminClient();
  const verifiedEmails = session.emails.map((email) => email.toLowerCase());
  const [
    { data: emailClients, error: emailClientsError },
    { data: authClients, error: authClientsError },
    { data: profile, error: profileError },
  ] = await Promise.all([
    admin
      .from('users')
      .select('id')
      .eq('role', 'client')
      .in('email', verifiedEmails),
    admin
      .from('users')
      .select('id')
      .eq('role', 'client')
      .eq('auth_user_id', session.authUserId),
    admin
      .from('customer_portal_profiles')
      .select('favorite_barbershop_id,favorite_professional_id')
      .eq('auth_user_id', session.authUserId)
      .maybeSingle(),
  ]);

  if (emailClientsError || authClientsError || profileError) {
    return errorResponse(
      'Não foi possível carregar o teu espaço pessoal.',
      503,
    );
  }

  const clientIds = Array.from(
    new Set(
      [...(emailClients ?? []), ...(authClients ?? [])]
        .map((row) => row.id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const appointmentQuery = admin
    .from('appointments')
    .select(
      'id,barbershop_id,professional_id,service_id,date_hour,status,service_price,services(name),professionals(name),appointment_service_items(service_name,quantity,position)',
    )
    .order('date_hour', { ascending: false })
    .limit(500);

  const appointmentResults = await Promise.all([
    appointmentQuery.in('manual_email', verifiedEmails),
    ...(clientIds.length
      ? [
          admin
            .from('appointments')
            .select(
              'id,barbershop_id,professional_id,service_id,date_hour,status,service_price,services(name),professionals(name),appointment_service_items(service_name,quantity,position)',
            )
            .in('client_id', clientIds)
            .order('date_hour', { ascending: false })
            .limit(500),
        ]
      : []),
  ]);

  if (appointmentResults.some((result) => result.error)) {
    return errorResponse('Não foi possível calcular o teu histórico.', 503);
  }

  const byId = new Map<string, any>();
  for (const result of appointmentResults) {
    for (const appointment of result.data ?? [])
      byId.set(appointment.id, appointment);
  }
  const appointments = [...byId.values()];
  const appointmentIds = appointments.map((item) => item.id);
  const professionalIds = Array.from(
    new Set(
      appointments
        .map((item) => item.professional_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const barbershopIds = Array.from(
    new Set(
      appointments
        .map((item) => item.barbershop_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const [
    { data: professionals, error: professionalsError },
    { data: reviews, error: reviewsError },
    { data: waitlist, error: waitlistError },
  ] = await Promise.all([
    professionalIds.length
      ? admin
          .from('professionals')
          .select('id,name,barbershop_id,avatar_url,active,barbershops(name)')
          .in('id', professionalIds)
      : Promise.resolve({ data: [], error: null } as any),
    appointmentIds.length
      ? admin
          .from('reviews')
          .select(
            'id,appointment_id,professional_id,barbershop_id,rating,comment,created_at',
          )
          .in('appointment_id', appointmentIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null } as any),
    admin
      .from('booking_waitlist')
      .select(
        'id,barbershop_id,service_id,professional_id,preferred_date,preferred_time_start,preferred_time_end,offered_date,offered_time,status,created_at,services(name),professionals(name),barbershops(name)',
      )
      .in('customer_email', verifiedEmails)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (professionalsError || reviewsError || waitlistError) {
    return errorResponse(
      'Não foi possível carregar todas as áreas do teu espaço pessoal.',
      503,
    );
  }

  const completed = appointments.filter((item) => item.status === 'completed');
  const totalSpent = completed.reduce(
    (sum, item) => sum + Number(item.service_price ?? 0),
    0,
  );
  const serviceCounts = new Map<string, number>();
  for (const appointment of completed) {
    const serviceItems = (appointment.appointment_service_items ?? []).filter((item: any) => item.service_name);
    if (serviceItems.length) {
      for (const item of serviceItems) {
        const name = item.service_name as string;
        serviceCounts.set(name, (serviceCounts.get(name) ?? 0) + Math.max(1, Number(item.quantity ?? 1)));
      }
    } else if (appointment.services?.name) {
      const name = appointment.services.name;
      serviceCounts.set(name, (serviceCounts.get(name) ?? 0) + 1);
    }
  }
  const favoriteService =
    [...serviceCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const firstVisit = completed.reduce(
    (earliest: string | null, item: any) =>
      !earliest || item.date_hour < earliest ? item.date_hour : earliest,
    null,
  );
  const milestones = [
    {
      id: 'first-visit',
      title: 'Primeira visita',
      description: 'A tua primeira marcação concluída.',
      unlocked: completed.length >= 1,
    },
    {
      id: 'regular-5',
      title: 'Cliente habitual',
      description: 'Cinco visitas concluídas.',
      unlocked: completed.length >= 5,
    },
    {
      id: 'regular-10',
      title: 'Parte da casa',
      description: 'Dez visitas concluídas.',
      unlocked: completed.length >= 10,
    },
    {
      id: 'reviewer-1',
      title: 'A tua opinião conta',
      description: 'Deixaste a primeira avaliação.',
      unlocked: (reviews ?? []).length >= 1,
    },
    {
      id: 'reviewer-5',
      title: 'Voz da comunidade',
      description: 'Deixaste cinco avaliações.',
      unlocked: (reviews ?? []).length >= 5,
    },
  ];

  return NextResponse.json(
    {
      success: true,
      profile: profile ?? {
        favorite_barbershop_id: null,
        favorite_professional_id: null,
      },
      professionals: professionals ?? [],
      reviews: reviews ?? [],
      waitlist: waitlist ?? [],
      stats: {
        completedVisits: completed.length,
        totalAppointments: appointments.length,
        totalSpent: Math.round(totalSpent * 100) / 100,
        firstVisit,
        favoriteService,
        reviewCount: (reviews ?? []).length,
      },
      milestones,
      hasAppointmentHistory: appointments.length > 0,
      hasBarbershopHistory: barbershopIds.length > 0,
    },
    { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } },
  );
}

async function PUT__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return errorResponse('A origem do pedido não pôde ser validada.', 403);
  }
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse(
      'Inicia sessão para atualizares os teus favoritos.',
      401,
    );
  const bodyResult = await readJsonObject(request, {
    maxBytes: 2 * 1024,
    allowedKeys: ['favoriteProfessionalId'],
  });
  if (!bodyResult.ok) return bodyResult.response;
  const professionalId = bodyResult.value.favoriteProfessionalId;
  if (
    professionalId !== null &&
    (typeof professionalId !== 'string' || !UUID_PATTERN.test(professionalId))
  ) {
    return errorResponse('Seleciona um profissional válido.');
  }

  const admin = createAdminClient();
  const verifiedEmails = session.emails.map((email) => email.toLowerCase());
  let favoriteBarbershopId: string | null = null;
  if (typeof professionalId === 'string') {
    const [
      { data: emailClients, error: emailError },
      { data: authClients, error: authError },
    ] = await Promise.all([
      admin
        .from('users')
        .select('id')
        .eq('role', 'client')
        .in('email', verifiedEmails),
      admin
        .from('users')
        .select('id')
        .eq('role', 'client')
        .eq('auth_user_id', session.authUserId),
    ]);
    if (emailError || authError)
      return errorResponse('Não foi possível validar o profissional.', 503);
    const clientIds = Array.from(
      new Set(
        [...(emailClients ?? []), ...(authClients ?? [])]
          .map((row) => row.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const visitQueries = [
      admin
        .from('appointments')
        .select('barbershop_id')
        .eq('professional_id', professionalId)
        .in('manual_email', verifiedEmails)
        .limit(1),
      ...(clientIds.length
        ? [
            admin
              .from('appointments')
              .select('barbershop_id')
              .eq('professional_id', professionalId)
              .in('client_id', clientIds)
              .limit(1),
          ]
        : []),
    ];
    const visitResults = await Promise.all(visitQueries);
    if (visitResults.some((result) => result.error))
      return errorResponse('Não foi possível validar o teu histórico.', 503);
    favoriteBarbershopId =
      visitResults.flatMap((result) => result.data ?? [])[0]?.barbershop_id ??
      null;
    if (!favoriteBarbershopId)
      return errorResponse(
        'Só podes escolher um profissional de uma barbearia que já visitaste.',
        403,
      );
  }

  const { error } = await admin.from('customer_portal_profiles').upsert(
    {
      auth_user_id: session.authUserId,
      favorite_barbershop_id: favoriteBarbershopId,
      favorite_professional_id: professionalId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'auth_user_id' },
  );
  if (error) {
    return errorResponse(
      'Não foi possível guardar o teu barbeiro favorito.',
      503,
    );
  }
  return NextResponse.json(
    { success: true, favoriteProfessionalId: professionalId },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function DELETE__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return errorResponse('A origem do pedido não pôde ser validada.', 403);
  }
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse('Inicia sessão para gerir a lista de espera.', 401);
  const bodyResult = await readJsonObject(request, {
    maxBytes: 2 * 1024,
    allowedKeys: ['waitlistId'],
  });
  if (!bodyResult.ok) return bodyResult.response;
  const waitlistId = bodyResult.value.waitlistId;
  if (typeof waitlistId !== 'string' || !UUID_PATTERN.test(waitlistId))
    return errorResponse('Entrada da lista de espera inválida.');

  const admin = createAdminClient();
  const verifiedEmails = session.emails.map((email) => email.toLowerCase());
  const { data, error } = await admin
    .from('booking_waitlist')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', waitlistId)
    .in('customer_email', verifiedEmails)
    .in('status', ['waiting', 'offered'])
    .select('id')
    .maybeSingle();
  if (error) {
    return errorResponse(
      'Não foi possível cancelar a entrada na lista de espera.',
      503,
    );
  }
  if (!data)
    return errorResponse(
      'A entrada já não está ativa ou não pertence à tua conta.',
      404,
    );
  return NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/hub',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/customer-portal/hub',
  PUT__unobserved,
);
export const DELETE = withApiObservability(
  '/api/customer-portal/hub',
  DELETE__unobserved,
);
