import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import {
  canAccessLocation,
  resolveLocationAccessScope,
} from '@/services/modules/location-authorization';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'pos',
      'pos',
      request,
    );
    const requestedLocationId = new URL(request.url).searchParams.get(
      'locationId',
    );
    if (
      requestedLocationId !== null &&
      requestedLocationId !== '' &&
      !UUID_PATTERN.test(requestedLocationId)
    ) {
      return NextResponse.json(
        { error: 'Location identifier is invalid' },
        { status: 400 },
      );
    }
    const scope = await resolveLocationAccessScope(
      admin,
      barbershopId,
      userId,
      role,
    );
    const locationId =
      requestedLocationId ||
      (scope.hasLocations ? (scope.locationIds[0] ?? null) : null);
    if (!canAccessLocation(scope, locationId)) {
      return NextResponse.json(
        { error: 'You do not have access to this location' },
        { status: 403 },
      );
    }
    const buildLocationsQuery = () => {
      let locationsQuery = admin
        .from('locations')
        .select('id,name,slug')
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true);
      if (!scope.isOwner) {
        locationsQuery = locationsQuery.in('id', scope.locationIds);
      }
      return locationsQuery.order('name').limit(100);
    };

    if (new URL(request.url).searchParams.get('locationsOnly') === 'true') {
      const { data: locations, error } = await buildLocationsQuery();
      if (error) throw error;
      return NextResponse.json(
        { locations: locations ?? [], selectedLocationId: locationId },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        },
      );
    }

    const [
      { data: products, error: productsError },
      { data: serviceAssignments, error: serviceAssignmentsError },
      { data: bookingSettings, error: bookingSettingsError },
      {
        data: bookingServiceAssignments,
        error: bookingServiceAssignmentsError,
      },
      { data: clients, error: clientsError },
      { data: locations, error: locationsError },
      { data: professionalAssignments, error: professionalAssignmentsError },
    ] = await Promise.all([
      (() => {
        let productsQuery = admin
          .from('inventory_products')
          .select(
            'id,name,sku,unit_price,stock_quantity,reserved_stock_quantity,low_stock_threshold,track_stock,parent_product_id,variant_label,barcode',
          )
          .eq('barbershop_id', barbershopId)
          .eq('active', true);
        productsQuery = locationId
          ? productsQuery.eq('location_id', locationId)
          : productsQuery.is('location_id', null);
        return productsQuery.order('name').limit(1_000);
      })(),
      locationId
        ? admin
            .from('location_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
            .eq('active', true)
            .limit(500)
        : Promise.resolve({
            data: [] as Array<{ service_id: string }>,
            error: null,
          }),
      locationId
        ? admin
            .from('location_booking_settings')
            .select('restrict_services')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
            .maybeSingle()
        : Promise.resolve({
            data: null as { restrict_services: boolean } | null,
            error: null,
          }),
      locationId
        ? admin
            .from('location_booking_services')
            .select('service_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
        : Promise.resolve({
            data: [] as Array<{ service_id: string }>,
            error: null,
          }),
      admin
        .from('users')
        .select('id,name_complete,num_phone')
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .order('name_complete')
        .limit(500),
      buildLocationsQuery(),
      locationId
        ? admin
            .from('professional_locations')
            .select('professional_id')
            .eq('barbershop_id', barbershopId)
            .eq('location_id', locationId)
            .eq('active', true)
            .limit(500)
        : Promise.resolve({
            data: [] as Array<{ professional_id: string }>,
            error: null,
          }),
    ]);

    if (
      productsError ||
      serviceAssignmentsError ||
      bookingSettingsError ||
      bookingServiceAssignmentsError ||
      clientsError ||
      locationsError ||
      professionalAssignmentsError
    ) {
      throw (
        productsError ??
        serviceAssignmentsError ??
        bookingSettingsError ??
        bookingServiceAssignmentsError ??
        clientsError ??
        locationsError ??
        professionalAssignmentsError
      );
    }
    let assignedServiceIds = [
      ...new Set((serviceAssignments ?? []).map((item) => item.service_id)),
    ];
    if (bookingSettings?.restrict_services) {
      const restrictedServiceIds = new Set(
        (bookingServiceAssignments ?? []).map((item) => item.service_id),
      );
      assignedServiceIds = assignedServiceIds.filter((id) =>
        restrictedServiceIds.has(id),
      );
    }
    const servicesQuery = admin
      .from('services')
      .select('id,name,price,duration')
      .eq('barbershop_id', barbershopId)
      .eq('is_active', true)
      .order('name')
      .limit(500);
    const { data: services, error: servicesError } =
      locationId && assignedServiceIds.length === 0
        ? {
            data: [] as Array<{
              id: string;
              name: string;
              price: number;
              duration: number;
            }>,
            error: null,
          }
        : await (locationId
            ? servicesQuery.in('id', assignedServiceIds)
            : servicesQuery);
    if (servicesError) throw servicesError;

    const assignedProfessionalIds = [
      ...new Set(
        (professionalAssignments ?? []).map((item) => item.professional_id),
      ),
    ];
    const professionalsQuery = admin
      .from('professionals')
      .select('id,name')
      .eq('barbershop_id', barbershopId)
      .eq('active', true)
      .order('name')
      .limit(500);
    const { data: professionals, error: professionalsError } =
      locationId && assignedProfessionalIds.length === 0
        ? { data: [] as Array<{ id: string; name: string }>, error: null }
        : await (locationId
            ? professionalsQuery.in('id', assignedProfessionalIds)
            : professionalsQuery);
    if (professionalsError) throw professionalsError;

    const productRows = (products ?? []) as Array<{
      id: string;
      name: string;
      stock_quantity: number;
      reserved_stock_quantity?: number;
      track_stock?: boolean;
      parent_product_id?: string | null;
      variant_label?: string | null;
    }>;
    const variantParentIds = new Set(
      productRows
        .map((product) => product.parent_product_id)
        .filter((id): id is string => Boolean(id)),
    );
    const sellableProducts = productRows
      .filter((product) => !variantParentIds.has(product.id))
      .map((product) => ({
        ...product,
        name: product.variant_label
          ? `${product.name} · ${product.variant_label}`
          : product.name,
        available_stock:
          product.track_stock === false
            ? null
            : Math.max(
                0,
                Number(product.stock_quantity) -
                  Number(product.reserved_stock_quantity ?? 0),
              ),
      }));

    return NextResponse.json(
      {
        products: sellableProducts,
        services: services ?? [],
        clients: clients ?? [],
        professionals: professionals ?? [],
        locations: locations ?? [],
        selectedLocationId: locationId,
        limits: {
          products: 1_000,
          services: 500,
          clients: 500,
          locations: 100,
        },
      },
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
      { error: 'Unable to load POS catalog' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/pos/catalog',
  GET__unobserved,
);
