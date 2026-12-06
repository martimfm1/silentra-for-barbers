import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved() {
  try {
    const { admin, barbershopId } = await requireModuleContext('pos', 'pos');
    const [
      { data: products, error: productsError },
      { data: services, error: servicesError },
      { data: clients, error: clientsError },
      { data: locations, error: locationsError },
    ] = await Promise.all([
      admin
        .from('inventory_products')
        .select('id,name,sku,unit_price,stock_quantity')
        .eq('barbershop_id', barbershopId)
        .eq('active', true)
        .order('name')
        .limit(1_000),
      admin
        .from('services')
        .select('id,name,price,duration')
        .eq('barbershop_id', barbershopId)
        .eq('is_active', true)
        .order('name')
        .limit(500),
      admin
        .from('users')
        .select('id,name_complete,num_phone')
        .eq('barbershop_id', barbershopId)
        .eq('role', 'client')
        .order('name_complete')
        .limit(500),
      admin
        .from('locations')
        .select('id,name,slug')
        .eq('parent_barbershop_id', barbershopId)
        .eq('active', true)
        .order('name')
        .limit(100),
    ]);

    if (productsError || servicesError || clientsError || locationsError) {
      throw productsError ?? servicesError ?? clientsError ?? locationsError;
    }

    return NextResponse.json(
      {
        products: products ?? [],
        services: services ?? [],
        clients: clients ?? [],
        locations: locations ?? [],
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
