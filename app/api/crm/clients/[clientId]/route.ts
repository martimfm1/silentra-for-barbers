import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ clientId: string }> };

async function GET__unobserved(req: Request, { params }: Params) {
  try {
    const t = await requireModuleContext('clients', 'clients', req);
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const requestedLocationId = new URL(req.url).searchParams.get('locationId');
    const locationFilter =
      requestedLocationId && t.locationIds.includes(requestedLocationId)
        ? requestedLocationId
        : null;
    const scopedLocationIds =
      t.scopeType === 'locations'
        ? locationFilter
          ? [locationFilter]
          : t.locationIds
        : locationFilter
          ? [locationFilter]
          : null;
    if (
      (requestedLocationId && !locationFilter) ||
      (t.scopeType === 'locations' && !scopedLocationIds?.length)
    ) {
      return NextResponse.json(
        { error: 'Localização não autorizada.' },
        { status: 403 },
      );
    }

    let appointmentsQuery = t.admin
      .from('appointments')
      .select(
        'id, date_hour, status, service_price, value_products, payment_method, service_id, professional_id, description_products, created_at, services(name,price), professionals(name)',
      )
      .eq('barbershop_id', t.barbershopId)
      .eq('client_id', clientId)
      .lte('date_hour', new Date().toISOString())
      .order('date_hour', { ascending: false })
      .limit(100);
    let upcomingAppointmentsQuery = t.admin
      .from('appointments')
      .select(
        'id, date_hour, status, service_price, value_products, payment_method, service_id, professional_id, description_products, created_at, services(name,price), professionals(name)',
      )
      .eq('barbershop_id', t.barbershopId)
      .eq('client_id', clientId)
      .in('status', ['pending', 'scheduled'])
      .gte('date_hour', new Date().toISOString())
      .order('date_hour', { ascending: true })
      .limit(20);

    if (scopedLocationIds) {
      appointmentsQuery = appointmentsQuery.in(
        'location_id',
        scopedLocationIds,
      );
      upcomingAppointmentsQuery = upcomingAppointmentsQuery.in(
        'location_id',
        scopedLocationIds,
      );
    }

    const totalSpentPromise = scopedLocationIds
      ? t.admin.rpc('get_client_completed_total_spent_scoped', {
          p_barbershop_id: t.barbershopId,
          p_client_id: clientId,
          p_location_ids: scopedLocationIds,
          p_actor_user_id: t.userId,
        })
      : t.admin.rpc('get_client_completed_total_spent', {
          p_barbershop_id: t.barbershopId,
          p_client_id: clientId,
        });
    const insightsPromise = scopedLocationIds
      ? Promise.resolve({ data: null, error: null })
      : t.admin.rpc('get_client_crm_insights', {
          p_barbershop_id: t.barbershopId,
          p_client_id: clientId,
        });

    const [
      { data: client, error: clientError },
      { data: appointments, error: appointmentError },
      { data: upcomingAppointments, error: upcomingAppointmentError },
      { data: tags },
      completedAppointmentsTotalResult,
      clientInsightsResult,
    ] = await Promise.all([
      t.admin
        .from('users')
        .select(
          'id, name_complete, name, email, num_phone, birth_date, style_notes, created_at',
        )
        .eq('id', clientId)
        .eq('barbershop_id', t.barbershopId)
        .eq('role', 'client')
        .maybeSingle(),
      appointmentsQuery,
      upcomingAppointmentsQuery,
      t.admin
        .from('customer_tag_assignments')
        .select('tag_id, customer_tags(id, name, color)')
        .eq('barbershop_id', t.barbershopId)
        .eq('client_id', clientId),
      totalSpentPromise,
      insightsPromise,
    ]);

    if (clientError)
      return NextResponse.json(
        { error: 'Failed to load client' },
        { status: 500 },
      );
    if (!client)
      return NextResponse.json({ error: 'Client not found' }, { status: 404 });
    if (appointmentError || upcomingAppointmentError)
      return NextResponse.json(
        { error: 'Failed to load client bookings' },
        { status: 500 },
      );
    if (completedAppointmentsTotalResult.error) {
      console.error(
        '[CRM_CLIENT_TOTAL_SPENT_ERROR]',
        completedAppointmentsTotalResult.error.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Failed to calculate client spending' },
        { status: 503 },
      );
    }

    const insightsAvailable =
      !clientInsightsResult.error && clientInsightsResult.data !== null;
    if (!insightsAvailable && !scopedLocationIds) {
      console.error(
        '[CRM_CLIENT_INSIGHTS_ERROR]',
        clientInsightsResult.error?.code ?? 'EMPTY_RESULT',
      );
    }
    const completedAppointmentsTotal = Number(
      completedAppointmentsTotalResult.data ?? 0,
    );
    if (!Number.isFinite(completedAppointmentsTotal))
      return NextResponse.json(
        { error: 'Failed to calculate client spending' },
        { status: 503 },
      );

    return NextResponse.json(
      {
        client,
        appointments: appointments ?? [],
        upcomingAppointments: upcomingAppointments ?? [],
        totalSpent: Math.round(completedAppointmentsTotal * 100) / 100,
        insights: clientInsightsResult.data ?? null,
        insightsAvailable,
        tags: (tags ?? [])
          .map((assignment) => assignment.customer_tags)
          .filter(Boolean),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_CLIENT_DETAIL_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível carregar os dados deste cliente.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/crm/clients/[clientId]',
  GET__unobserved,
);


async function PATCH__unobserved(req: Request, { params }: Params) {
  try {
    const t = await requireModuleContext('clients', 'clients.manage', req);
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const bodyResult = await readJsonObject(req, {
      maxBytes: 8 * 1024,
      allowedKeys: ['name_complete', 'num_phone', 'email', 'birth_date', 'style_notes'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;

    const name = typeof body.name_complete === 'string' ? body.name_complete.trim() : '';
    const phone = typeof body.num_phone === 'string' ? body.num_phone.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const birthDate = typeof body.birth_date === 'string' ? body.birth_date.trim() : '';
    const styleNotes = typeof body.style_notes === 'string' ? body.style_notes.trim() : '';

    if (!name || name.length > 120 || phone.replace(/\D/g, '').length < 7 || phone.length > 30) {
      return NextResponse.json(
        { error: 'Indica um nome e um número de telemóvel válidos.' },
        { status: 400 },
      );
    }
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return NextResponse.json({ error: 'O endereço de e-mail não é válido.' }, { status: 400 });
    }
    const parsedBirthDate = birthDate
      ? new Date(`${birthDate}T00:00:00.000Z`)
      : null;
    const validBirthDate =
      !birthDate ||
      (/^\d{4}-\d{2}-\d{2}$/.test(birthDate) &&
        parsedBirthDate !== null &&
        Number.isFinite(parsedBirthDate.getTime()) &&
        parsedBirthDate.toISOString().slice(0, 10) === birthDate);
    if (!validBirthDate) {
      return NextResponse.json({ error: 'A data de nascimento não é válida.' }, { status: 400 });
    }
    if (styleNotes.length > 2000) {
      return NextResponse.json({ error: 'As notas do cliente excedem o limite permitido.' }, { status: 400 });
    }

    const { data: updatedClient, error: updateError } = await t.admin
      .from('users')
      .update({
        name_complete: name,
        num_phone: phone,
        email: email || null,
        birth_date: birthDate || null,
        style_notes: styleNotes || null,
      })
      .eq('id', clientId)
      .eq('barbershop_id', t.barbershopId)
      .eq('role', 'client')
      .select('id,name_complete,num_phone,email,birth_date,style_notes')
      .maybeSingle();

    if (updateError) {
      console.error('[CRM_CLIENT_UPDATE_FAILED]', updateError.code ?? 'UNKNOWN');
      return NextResponse.json(
        { error: 'Não foi possível guardar as alterações do cliente.' },
        { status: 503 },
      );
    }
    if (!updatedClient) {
      return NextResponse.json({ error: 'Cliente não encontrado ou sem acesso.' }, { status: 404 });
    }

    return NextResponse.json(
      { client: updatedClient },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error('[CRM_CLIENT_UPDATE_ERROR]', error instanceof Error ? error.name : 'UNKNOWN');
    return NextResponse.json(
      { error: 'Não foi possível guardar os dados deste cliente.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const PATCH = withApiObservability(
  '/api/crm/clients/[clientId]',
  PATCH__unobserved,
);
