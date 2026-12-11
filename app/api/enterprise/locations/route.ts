import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { isValidTimeZone } from '@/lib/bookings/time-zone';
import { assertWithinLimit } from '@/lib/billing/entitlements';

export const runtime = 'nodejs';

async function GET__unobserved() {
  try {
import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { isValidTimeZone } from '@/lib/bookings/time-zone';
import { assertWithinLimit } from '@/lib/billing/entitlements';

export const runtime = 'nodejs';

async function GET__unobserved() {
  try {

    const { data, error } = await admin
      .from('locations')
      .select('*')
      .eq('parent_barbershop_id', barbershopId)
      .order('name');
    if (error) throw error;
    return NextResponse.json({ locations: data ?? [] });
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
    const { admin, barbershopId } = await requireModuleContext(
      'multi_location',
      'team',
    );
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
    const { count: activeLocationCount, error: countError } = await admin
      .from('locations')
      .select('id', { count: 'exact', head: true })
      .eq('parent_barbershop_id', barbershopId)
      .eq('active', true);
    if (countError) throw countError;
    try {
      assertWithinLimit(plan, 'locations', activeLocationCount ?? 0);
    } catch {
      return NextResponse.json(
        { error: 'LOCATION_LIMIT_REACHED' },
        { status: 403 },
      );
    }
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const slug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const nullableStrings = [
      ['phone', 40],
      ['address', 500],
      ['mbway_phone', 40],
      ['closed_days', 120],
    ] as const;
    for (const [field, maxLength] of nullableStrings) {
      const value = body[field];
      if (
        value !== undefined &&
        value !== null &&
        (typeof value !== 'string' || value.length > maxLength)
      ) {
        return NextResponse.json(
          { error: `Invalid location field: ${field}` },
          { status: 400 },
        );
      }
    }

    const timeFields = [
      'opening_time',
      'closing_time',
      'lunch_start',
      'lunch_end',
    ] as const;
    for (const field of timeFields) {
      const value = body[field];
      if (
        value !== undefined &&
        value !== null &&
        (typeof value !== 'string' ||
          !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
      ) {
        return NextResponse.json(
          { error: `Invalid local time: ${field}` },
          { status: 400 },
        );
      }
    }

    const booleanFields = [
      'auto_confirm_bookings',
      'auto_confirm_manual_bookings',
      'mbway_enabled',
      'public_visibility',
      'booking_enabled',
      'is_default',
    ] as const;
    for (const field of booleanFields) {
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

    if (
      name.length < 1 ||
      name.length > 120 ||
      !/^[a-z0-9-]{1,120}$/.test(slug)
    ) {
      return NextResponse.json(
        { error: 'Invalid location' },
        { status: 400 },
      );
    }

    const payload: Record<string, unknown> = {
      name,
      slug,
      phone: body.phone ?? null,
      address: body.address ?? null,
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
    if (error?.code === '23505') {
      return NextResponse.json(
        { error: 'Location slug already exists' },
        { status: 409 },
      );
    }
    if (error?.code === '42501') {
      return NextResponse.json(
        { error: 'Enterprise plan is required to create locations' },
        { status: 403 },
      );
    }
    if (error?.code === '22023') {
      return NextResponse.json(
        { error: error.message || 'Invalid location data' },
        { status: 400 },
      );
    }
    if (error) throw error;
    if (!data) throw new Error('Location creation returned no row');

    return NextResponse.json({ location: data }, { status: 201 });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create location' },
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
