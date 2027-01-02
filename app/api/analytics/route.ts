import { planIncludes } from '@/lib/billing/plan-tiers';
import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { PLANS } from '@/lib/stripe/constants';

export const runtime = 'nodejs';
const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

type AppointmentRow = {
  id: string;
  date_hour: string;
  status: string;
  value_products: number | string | null;
  service_price: number | string | null;
  payment_method: string | null;
  service: { name: string; price: number | string } | null;
  professional: { name: string } | null;
  client_id: string | null;
  manual_birth_date: string | null;
  user: { birth_date: string | null } | null;
};
type PosRow = {
  id: string;
  created_at: string;
  total: number | string;
  status: string;
  location_id: string | null;
};
type AgeGroup = { label: string; count: number };

function parseDate(value: string | null, fallback: Date) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date;
}
function startOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}
function endOfDay(date: Date) {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}
function money(value: number) {
  return Math.round(value * 100) / 100;
}
function calculateAge(birthDate: string, referenceDate: Date) {
  const birth = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || birth > referenceDate) return null;
  let age = referenceDate.getFullYear() - birth.getFullYear();
  const month = referenceDate.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && referenceDate.getDate() < birth.getDate()))
    age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}
function ageGroup(age: number) {
  if (age < 18) return 'Menos de 18';
  if (age <= 24) return '18–24';
  if (age <= 34) return '25–34';
  if (age <= 44) return '35–44';
  if (age <= 54) return '45–54';
  if (age <= 64) return '55–64';
  return '65+';
}

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan, locationIds } =
      await requireModuleContext('advanced_analytics', undefined, request);
    const url = new URL(request.url);
    const locationId = url.searchParams.get('locationId');
    if (locationId && !locationIds.includes(locationId))
      return NextResponse.json(
        { error: 'Localização não autorizada.' },
        { status: 403 },
      );
    const now = new Date();
    const from = startOfDay(
      parseDate(
        url.searchParams.get('from'),
        new Date(now.getTime() - 29 * DAY_MS),
      ),
    );
    const to = endOfDay(parseDate(url.searchParams.get('to'), now));
    if (to < from)
      return NextResponse.json(
        { error: 'Invalid date range' },
        { status: 400 },
      );
    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS)
      return NextResponse.json(
        { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days` },
        { status: 400 },
      );

    const previousTo = new Date(from.getTime() - 1);
    const previousFrom = new Date(
      previousTo.getTime() - (to.getTime() - from.getTime()),
    );

    let appointmentsQuery = admin
      .from('appointments')
      .select(
        'id,date_hour,status,value_products,service_price,payment_method,client_id,manual_birth_date,service:services(name,price),professional:professionals(name),user:users!fk_appointments_user(birth_date)',
      )
      .eq('barbershop_id', barbershopId)
      .gte('date_hour', from.toISOString())
      .lte('date_hour', to.toISOString());
    let previousAppointmentsQuery = admin
      .from('appointments')
      .select('status,value_products,service_price,service:services(price)')
      .eq('barbershop_id', barbershopId)
      .gte('date_hour', previousFrom.toISOString())
      .lte('date_hour', previousTo.toISOString());
    if (locationId) {
      appointmentsQuery = appointmentsQuery.eq('location_id', locationId);
      previousAppointmentsQuery = previousAppointmentsQuery.eq(
        'location_id',
        locationId,
      );
    }

    // These reads are independent: issue them together to avoid serial
    // PostgREST round-trips on the analytics dashboard hot path.
    const [
      { data: appointments, error: appointmentsError },
      { count: newClients, error: clientsError },
      { count: totalClients, error: totalClientsError },
      { data: previousAppointments, error: previousError },
    ] = await Promise.all([
      appointmentsQuery,
      admin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString()),
      admin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client'),
      previousAppointmentsQuery,
    ]);

    if (appointmentsError) throw appointmentsError;
    if (clientsError) throw clientsError;
    if (totalClientsError) throw totalClientsError;
    if (previousError) throw previousError;
    const rows = (appointments ?? []) as unknown as AppointmentRow[];
    const completed = rows.filter((row) => row.status === 'completed');
    const scheduled = rows.filter((row) => row.status === 'scheduled');
    const cancelled = rows.filter((row) => row.status === 'cancelled');
    const revenueByDay = new Map<string, number>();
    const serviceStats = new Map<
      string,
      { bookings: number; revenue: number }
    >();
    const professionalStats = new Map<
      string,
      { bookings: number; revenue: number }
    >();
    const paymentStats = new Map<
      string,
      { transactions: number; revenue: number }
    >();
    const clientIds = new Set<string>();
    let serviceRevenue = 0;
    let productRevenue = 0;
    const clientAgeGroups = new Map<string, Set<string>>();

    for (const row of completed) {
      const rawServiceRevenue = Number(
        row.service_price ?? row.service?.price ?? 0,
      );
      const rawProductRevenue = Number(row.value_products ?? 0);
      const safeServiceRevenue = Number.isFinite(rawServiceRevenue)
        ? rawServiceRevenue
        : 0;
      const safeProductRevenue = Number.isFinite(rawProductRevenue)
        ? rawProductRevenue
        : 0;
      const safeRevenue = safeServiceRevenue + safeProductRevenue;
      serviceRevenue += safeServiceRevenue;
      productRevenue += safeProductRevenue;
      const day = row.date_hour.slice(0, 10);
      revenueByDay.set(day, money((revenueByDay.get(day) ?? 0) + safeRevenue));
      if (row.service?.name) {
        const current = serviceStats.get(row.service.name) ?? {
          bookings: 0,
          revenue: 0,
        };
        current.bookings += 1;
        current.revenue = money(current.revenue + safeServiceRevenue);
        serviceStats.set(row.service.name, current);
      }
      if (row.professional?.name) {
        const current = professionalStats.get(row.professional.name) ?? {
          bookings: 0,
          revenue: 0,
        };
        current.bookings += 1;
        current.revenue = money(current.revenue + safeRevenue);
        professionalStats.set(row.professional.name, current);
      }
      const paymentMethod = row.payment_method?.trim() || 'unspecified';
      const payment = paymentStats.get(paymentMethod) ?? {
        transactions: 0,
        revenue: 0,
      };
      payment.transactions += 1;
      payment.revenue = money(payment.revenue + safeRevenue);
      paymentStats.set(paymentMethod, payment);

      if (row.client_id) {
        clientIds.add(row.client_id);
        const birthDate = row.user?.birth_date ?? row.manual_birth_date;
        if (birthDate) {
          const age = calculateAge(birthDate, new Date(row.date_hour));
          if (age !== null) {
            const group = ageGroup(age);
            const set = clientAgeGroups.get(group) ?? new Set<string>();
            set.add(row.client_id);
            clientAgeGroups.set(group, set);
          }
        }
      }
    }

    let rebookedClients = 0;
    if (clientIds.size > 0) {
      let futureQuery = admin
        .from('appointments')
        .select('client_id')
        .eq('barbershop_id', barbershopId)
        .in('client_id', Array.from(clientIds))
        .gt('date_hour', to.toISOString())
        .in('status', ['pending', 'scheduled']);
      if (locationId) futureQuery = futureQuery.eq('location_id', locationId);
      const { data: futureAppointments, error: futureAppointmentsError } =
        await futureQuery.limit(10000);
      if (futureAppointmentsError) throw futureAppointmentsError;

      const futureClientIds = new Set(
        (futureAppointments ?? [])
          .map((row) => row.client_id)
          .filter((id): id is string => typeof id === 'string'),
      );
      rebookedClients = Array.from(clientIds).filter((id) =>
        futureClientIds.has(id),
      ).length;
    }

    const orderedAgeLabels = [
      'Menos de 18',
      '18–24',
      '25–34',
      '35–44',
      '45–54',
      '55–64',
      '65+',
    ];
    const ageInsights: AgeGroup[] = orderedAgeLabels
      .map((label) => ({ label, count: clientAgeGroups.get(label)?.size ?? 0 }))
      .filter((item) => item.count > 0);
    const revenue = money(
      completed.reduce(
        (sum, row) =>
          sum +
          Number(row.service_price ?? row.service?.price ?? 0) +
          Number(row.value_products ?? 0),
        0,
      ),
    );
    const previousRevenue = money(
      (
        (previousAppointments ?? []) as unknown as Array<{
          status: string;
          value_products: number | string | null;
          service_price: number | string | null;
          service: { price: number | string } | null;
        }>
      )
        .filter((row) => row.status === 'completed')
        .reduce(
          (sum, row) =>
            sum +
            Number(row.service_price ?? row.service?.price ?? 0) +
            Number(row.value_products ?? 0),
          0,
        ),
    );

    const { data: reviewShops, error: reviewShopsError } = await admin
      .from('shops')
      .select('id')
      .eq('barbershop_id', barbershopId);
    if (reviewShopsError) throw reviewShopsError;
    const reviewShopIds = (reviewShops ?? []).map((shop) => shop.id);
    let periodReviewRatings: number[] = [];
    if (reviewShopIds.length > 0) {
      const { data: periodReviews, error: periodReviewsError } = await admin
        .from('reviews')
        .select('rating')
        .in('barbershop_id', reviewShopIds)
        .eq('moderation_status', 'published')
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString());
      if (periodReviewsError) throw periodReviewsError;
      periodReviewRatings = (periodReviews ?? []).map((review) =>
        Number(review.rating),
      );
    }
    const reviewAverage = periodReviewRatings.length
      ? Number(
          (
            periodReviewRatings.reduce((sum, value) => sum + value, 0) /
            periodReviewRatings.length
          ).toFixed(1),
        )
      : 0;

    const response: Record<string, unknown> = {
      plan,
      reviewStats: {
        average: reviewAverage,
        total: periodReviewRatings.length,
      },
      period: {
        from: from.toISOString(),
        to: to.toISOString(),
        previousFrom: previousFrom.toISOString(),
        previousTo: previousTo.toISOString(),
      },
      overview: {
        revenue,
        previousRevenue,
        revenueChangePercent:
          previousRevenue === 0
            ? null
            : money(((revenue - previousRevenue) / previousRevenue) * 100),
        appointments: rows.length,
        completedAppointments: completed.length,
        scheduledAppointments: scheduled.length,
        cancelledAppointments: cancelled.length,
        cancellationRate:
          rows.length === 0 ? 0 : money((cancelled.length / rows.length) * 100),
        newClients: newClients ?? 0,
        totalClients: totalClients ?? 0,
        activeClientsInPeriod: clientIds.size,
        serviceRevenue: money(serviceRevenue),
        productRevenue: money(productRevenue),
        rebookedClients,
        rebookingRate:
          clientIds.size === 0
            ? null
            : money((rebookedClients / clientIds.size) * 100),
      },
      paymentMethods: Array.from(paymentStats.entries())
        .map(([name, stats]) => ({
          name,
          transactions: stats.transactions,
          revenue: stats.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue),
      revenueByDay: Array.from(revenueByDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => ({ date, value })),
      topServices: Array.from(serviceStats.entries())
        .map(([name, stats]) => ({
          name,
          count: stats.bookings,
          revenue: stats.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10),
      professionals: Array.from(professionalStats.entries())
        .map(([name, stats]) => ({
          name,
          appointments: stats.bookings,
          revenue: stats.revenue,
        }))
        .sort((a, b) => b.revenue - a.revenue),
      clientAgeGroups: ageInsights,
    };

    if (planIncludes(plan, 'team')) {
      let posQuery = admin
        .from('pos_transactions')
        .select('id,created_at,total,status,location_id')
        .eq('barbershop_id', barbershopId)
        .gte('created_at', from.toISOString())
        .lte('created_at', to.toISOString());
      if (locationId) posQuery = posQuery.eq('location_id', locationId);
      const { data: posTransactions, error: posError } =
        await posQuery.limit(5000);
      if (posError) throw posError;
      const posRows = (posTransactions ?? []) as PosRow[];
      const completedPos = posRows.filter((row) => row.status === 'completed');
      const posRevenue = money(
        completedPos.reduce((sum, row) => sum + Number(row.total), 0),
      );
      const locationStats = new Map<
        string,
        { transactions: number; revenue: number }
      >();
      for (const row of completedPos) {
        const key = row.location_id ?? 'main';
        const current = locationStats.get(key) ?? {
          transactions: 0,
          revenue: 0,
        };
        current.transactions += 1;
        current.revenue = money(current.revenue + Number(row.total));
        locationStats.set(key, current);
      }
      response.enterprise = {
        posRevenue,
        posTransactions: completedPos.length,
        combinedRevenue: money(revenue + posRevenue),
        locations: Array.from(locationStats.entries())
          .map(([locationId, stats]) => ({ locationId, ...stats }))
          .sort((a, b) => b.revenue - a.revenue),
      };
    }
    return NextResponse.json(response, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('Analytics API error', error);
    return NextResponse.json(
      { error: 'Unable to load analytics' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability('/api/analytics', GET__unobserved);
