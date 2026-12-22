import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { assertWithinLimit } from '@/lib/billing/entitlements';
import { isValidTimeZone } from '@/lib/bookings/time-zone';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    let query = admin
      .from('locations')
      .select('*')
      .eq('parent_barbershop_id', barbershopId);
    if (role !== 'owner') {
      if (scope.historicalLocationIds.length === 0) {
        return NextResponse.json(
          { locations: [] },
          {
            headers: {
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          },
        );
      }
      query = query.in('id', scope.historicalLocationIds);
    }
    const { data, error } = await query.order('name');
    if (error) throw error;
    const visibleLocations = data ?? [];
    const locationIds = visibleLocations.map((location) => location.id);
    if (locationIds.length === 0) {
      return NextResponse.json(
        { locations: [] },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        },
      );
    }
    const [professionalAssignments, serviceAssignments] = await Promise.all([
      admin
        .from('professional_locations')
        .select('location_id,professional_id')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .in('location_id', locationIds),
      admin
        .from('location_services')
        .select('location_id,service_id')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .in('location_id', locationIds),
    ]);
    if (professionalAssignments.error || serviceAssignments.error) {
      throw professionalAssignments.error ?? serviceAssignments.error;
    }
    const professionalsByLocation = new Map<string, string[]>();
    const servicesByLocation = new Map<string, string[]>();
    for (const assignment of professionalAssignments.data ?? []) {
      const current = professionalsByLocation.get(assignment.location_id) ?? [];
      current.push(assignment.professional_id);
      professionalsByLocation.set(assignment.location_id, current);
    }
    for (const assignment of serviceAssignments.data ?? []) {
      const current = servicesByLocation.get(assignment.location_id) ?? [];
      current.push(assignment.service_id);
      servicesByLocation.set(assignment.location_id, current);
    }
    const locations = visibleLocations.map((location) => ({
      ...location,
      professional_ids: professionalsByLocation.get(location.id) ?? [],
      service_ids: servicesByLocation.get(location.id) ?? [],
    }));
    return NextResponse.json(
      { locations },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load locations' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, plan, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner') {
      return NextResponse.json(
        { error: 'Only the organization owner can create locations' },
        { status: 403 },
      );
    }
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'name',
        'slug',
        'phone',
        'address',
        'timezone',
        'weekly_schedule',
        'opening_time',
        'closing_time',
        'lunch_start',
        'lunch_end',
        'closed_days',
        'minimum_booking_notice_minutes',
        'auto_confirm_bookings',
        'auto_confirm_manual_bookings',
        'mbway_enabled',
        'mbway_phone',
        'public_visibility',
        'booking_enabled',
        'is_default',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    if (
      (body.phone !== undefined &&
        body.phone !== null &&
        (typeof body.phone !== 'string' || body.phone.length > 40)) ||
      (body.address !== undefined &&
        body.address !== null &&
        (typeof body.address !== 'string' || body.address.length > 500))
    )
      return NextResponse.json(
        { error: 'Invalid location fields' },
        { status: 400 },
      );
    const timezone =
      typeof body.timezone === 'string' && body.timezone.trim()
        ? body.timezone.trim()
        : 'Europe/Lisbon';
    if (!isValidTimeZone(timezone)) {
      return NextResponse.json(
        { error: 'Invalid IANA timezone' },
        { status: 400 },
      );
    }
    const weeklySchedule = body.weekly_schedule;
    if (
      weeklySchedule !== undefined &&
      weeklySchedule !== null &&
      (typeof weeklySchedule !== 'object' || Array.isArray(weeklySchedule))
    ) {
      return NextResponse.json(
        { error: 'Weekly schedule must be an object' },
        { status: 400 },
      );
    }
    for (const field of [
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
    ] as const) {
      const value = body[field];
      if (
        value !== undefined &&
        value !== null &&
        (typeof value !== 'string' ||
          !/^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(value))
      ) {
        return NextResponse.json(
          { error: `Invalid local time: ${field}` },
          { status: 400 },
        );
      }
    }
    for (const field of [
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'mbway_enabled',
      'public_visibility',
      'booking_enabled',
      'is_default',
    ] as const) {
      if (body[field] !== undefined && typeof body[field] !== 'boolean') {
        return NextResponse.json(
          { error: `Invalid location field: ${field}` },
          { status: 400 },
        );
      }
    }
    const minimumNotice = body.minimum_booking_notice_minutes ?? 0;
    if (
      typeof minimumNotice !== 'number' ||
      !Number.isInteger(minimumNotice) ||
      minimumNotice < 0 ||
      minimumNotice > 43200
    ) {
      return NextResponse.json(
        { error: 'Invalid minimum booking notice' },
        { status: 400 },
      );
    }
    if (name.length < 1 || name.length > 120 || !/^[a-z0-9-]+$/.test(slug))
      return NextResponse.json({ error: 'Invalid location' }, { status: 400 });
    const { count, error: countError } = await admin
      .from('locations')
      .select('id', { count: 'exact', head: true })
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true);
    if (countError) throw countError;
    try {
      assertWithinLimit(plan, 'locations', count ?? 0);
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : 'Location limit reached',
          code: 'LIMIT_REACHED',
        },
        { status: 403 },
      );
    }
    const payload: Record<string, unknown> = {
      name,
      slug,
      phone:
        typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : null,
      address:
        typeof body.address === 'string'
          ? body.address.trim().slice(0, 500)
          : null,
      timezone,
      opening_time: body.opening_time ?? null,
      closing_time: body.closing_time ?? null,
      lunch_start: body.lunch_start ?? null,
      lunch_end: body.lunch_end ?? null,
      closed_days: body.closed_days ?? null,
      minimum_booking_notice_minutes: minimumNotice,
      auto_confirm_bookings: body.auto_confirm_bookings ?? false,
      auto_confirm_manual_bookings: body.auto_confirm_manual_bookings ?? true,
      mbway_enabled: body.mbway_enabled ?? false,
      mbway_phone: body.mbway_phone ?? null,
      public_visibility: body.public_visibility ?? true,
      booking_enabled: body.booking_enabled ?? true,
      is_default: body.is_default ?? false,
    };
    if (weeklySchedule && typeof weeklySchedule === 'object') {
      payload.weekly_schedule = weeklySchedule;
    }
    const { data, error } = await (admin as any).rpc('create_location_atomic', {
      p_parent_barbershop_id: barbershopId,
      p_payload: payload,
    });
    if (error?.code === '23505')
      return NextResponse.json(
        { error: 'Location slug already exists' },
        { status: 409 },
      );
    if (error?.code === '42501')
      return NextResponse.json(
        { error: 'Enterprise plan is required to create locations' },
        { status: 403 },
      );
    if (error?.code === '22023')
      return NextResponse.json(
        { error: error.message || 'Invalid location data' },
        { status: 400 },
      );
    if (error) throw error;
    if (!data) throw new Error('Location creation returned no row');
    return NextResponse.json(
      { location: data },
      {
        status: 201,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create location' },
      { status: 500 },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'locationId',
        'name',
        'slug',
        'phone',
        'address',
        'active',
        'timezone',
        'weekly_schedule',
        'opening_time',
        'closing_time',
        'lunch_start',
        'lunch_end',
        'closed_days',
        'minimum_booking_notice_minutes',
        'auto_confirm_bookings',
        'auto_confirm_manual_bookings',
        'mbway_enabled',
        'mbway_phone',
        'public_visibility',
        'booking_enabled',
        'is_default',
      ],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const locationId =
      typeof body.locationId === 'string' ? body.locationId : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        locationId,
      )
    ) {
      return NextResponse.json(
        { error: 'Invalid location identifier' },
        { status: 400 },
      );
    }
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    if (role !== 'owner' && !canAccessLocation(scope, locationId)) {
      return NextResponse.json(
        { error: 'Location access denied' },
        { status: 403 },
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) {
      if (
        typeof body.name !== 'string' ||
        body.name.trim().length < 1 ||
        body.name.trim().length > 120
      ) {
        return NextResponse.json(
          { error: 'Invalid location name' },
          { status: 400 },
        );
      }
      updates.name = body.name.trim();
    }
    if (body.slug !== undefined) {
      if (
        typeof body.slug !== 'string' ||
        !/^[a-z0-9-]{1,120}$/.test(body.slug.trim().toLowerCase())
      ) {
        return NextResponse.json(
          { error: 'Invalid location slug' },
          { status: 400 },
        );
      }
      updates.slug = body.slug.trim().toLowerCase();
    }
    if (body.phone !== undefined) {
      if (
        body.phone !== null &&
        (typeof body.phone !== 'string' || body.phone.length > 40)
      ) {
        return NextResponse.json(
          { error: 'Invalid location phone' },
          { status: 400 },
        );
      }
      updates.phone =
        typeof body.phone === 'string' ? body.phone.trim() || null : null;
    }
    if (body.address !== undefined) {
      if (
        body.address !== null &&
        (typeof body.address !== 'string' || body.address.length > 500)
      ) {
        return NextResponse.json(
          { error: 'Invalid location address' },
          { status: 400 },
        );
      }
      updates.address =
        typeof body.address === 'string' ? body.address.trim() || null : null;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') {
        return NextResponse.json(
          { error: 'Invalid location status' },
          { status: 400 },
        );
      }
      updates.active = body.active;
    }
    if (body.timezone !== undefined) {
      if (
        typeof body.timezone !== 'string' ||
        !isValidTimeZone(body.timezone.trim())
      ) {
        return NextResponse.json(
          { error: 'Invalid IANA timezone' },
          { status: 400 },
        );
      }
      updates.timezone = body.timezone.trim();
    }
    if (body.weekly_schedule !== undefined) {
      if (
        body.weekly_schedule !== null &&
        (typeof body.weekly_schedule !== 'object' ||
          Array.isArray(body.weekly_schedule))
      ) {
        return NextResponse.json(
          { error: 'Weekly schedule must be an object' },
          { status: 400 },
        );
      }
      updates.weekly_schedule = body.weekly_schedule;
    }
    for (const field of [
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
    ] as const) {
      const value = body[field];
      if (
        value !== undefined &&
        value !== null &&
        (typeof value !== 'string' ||
          !/^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(value))
      ) {
        return NextResponse.json(
          { error: `Invalid local time: ${field}` },
          { status: 400 },
        );
      }
      if (value !== undefined) updates[field] = value;
    }
    for (const field of [
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'mbway_enabled',
      'public_visibility',
      'booking_enabled',
      'is_default',
    ] as const) {
      if (body[field] !== undefined && typeof body[field] !== 'boolean') {
        return NextResponse.json(
          { error: `Invalid location field: ${field}` },
          { status: 400 },
        );
      }
      if (body[field] !== undefined) updates[field] = body[field];
    }
    if (body.closed_days !== undefined) {
      if (
        body.closed_days !== null &&
        (typeof body.closed_days !== 'string' || body.closed_days.length > 120)
      ) {
        return NextResponse.json(
          { error: 'Invalid closed days' },
          { status: 400 },
        );
      }
      updates.closed_days = body.closed_days;
    }
    if (body.mbway_phone !== undefined) {
      if (
        body.mbway_phone !== null &&
        (typeof body.mbway_phone !== 'string' || body.mbway_phone.length > 40)
      ) {
        return NextResponse.json(
          { error: 'Invalid MB WAY phone' },
          { status: 400 },
        );
      }
      updates.mbway_phone = body.mbway_phone;
    }
    if (body.minimum_booking_notice_minutes !== undefined) {
      if (
        typeof body.minimum_booking_notice_minutes !== 'number' ||
        !Number.isInteger(body.minimum_booking_notice_minutes) ||
        body.minimum_booking_notice_minutes < 0 ||
        body.minimum_booking_notice_minutes > 43200
      ) {
        return NextResponse.json(
          { error: 'Invalid minimum booking notice' },
          { status: 400 },
        );
      }
      updates.minimum_booking_notice_minutes =
        body.minimum_booking_notice_minutes;
    }
    if (role !== 'owner' && ('active' in updates || 'is_default' in updates)) {
      return NextResponse.json(
        {
          error:
            'Only the organization owner can archive locations or change the default location',
        },
        { status: 403 },
      );
    }
    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No location changes provided' },
        { status: 400 },
      );
    }

    const { data, error } = await (admin as any).rpc('update_location_atomic', {
      p_parent_barbershop_id: barbershopId,
      p_location_id: locationId,
      p_payload: updates,
    });
    if (error?.code === '23505') {
      return NextResponse.json(
        { error: 'Location slug already exists' },
        { status: 409 },
      );
    }
    if (
      error?.code === 'P0001' ||
      /open pos cash session/i.test(error?.message ?? '')
    ) {
      return NextResponse.json(
        {
          error:
            'Close the open cash register before deactivating this location',
          code: 'LOCATION_HAS_OPEN_CASH_SESSION',
        },
        { status: 409 },
      );
    }
    if (error?.code === 'P0002' || error?.message === 'LOCATION_NOT_FOUND')
      return NextResponse.json(
        { error: 'Location not found' },
        { status: 404 },
      );
    if (error?.code === '22023')
      return NextResponse.json(
        { error: error.message || 'Invalid location data' },
        { status: 400 },
      );
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: 'Location not found' },
        { status: 404 },
      );
    return NextResponse.json(
      { location: data },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update location' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/locations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/locations',
  POST__unobserved,
);

export const PATCH = withApiObservability(
  '/api/enterprise/locations',
  PATCH__unobserved,
);
