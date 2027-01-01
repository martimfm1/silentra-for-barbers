import { createAdminClient } from '@/lib/supabase/admin';
import { UUID_PATTERN } from '@/lib/validation';

/** Read-only queries behind the sitemap, robots directives and share images. */

export async function countActiveServices(
  barbershopId: string,
): Promise<number | null> {
  const { count, error } = await createAdminClient()
    .from('services')
    .select('id', { count: 'exact', head: true })
    .eq('barbershop_id', barbershopId)
    .eq('is_active', true);
  return error ? null : (count ?? 0);
}

/** The API caps each response, so read page by page until one comes short. */
async function readAll<Row>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Row[]> {
  const size = 1000;
  const rows: Row[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    // Callers log it and go without the section, never with half a list.
    if (error) throw new Error('SEO_PUBLIC_DATA_UNAVAILABLE');
    const batch = (data ?? []) as Row[];
    rows.push(...batch);
    if (batch.length < size) return rows;
  }
}

export type IndexableShop = {
  slug: string;
  name: string;
  city: string | null;
  updatedAt: string | null;
};

type ShopRow = {
  slug: string | null;
  city: string | null;
  barbershop_id: string | null;
  updated_at: string | null;
  public_profile_enabled: boolean | null;
  barbershops:
    | { name: string; is_public_in_directory: boolean | null }
    | { name: string; is_public_in_directory: boolean | null }[]
    | null;
};

/**
 * Public profiles worth a place in search results: published and with at
 * least one service to book. An empty profile is a dead end for the visitor.
 */
export async function getIndexableShops({
  directoryOnly = false,
} = {}): Promise<IndexableShop[]> {
  const database = createAdminClient();
  const shops = await readAll<ShopRow>((from, to) =>
    database
      .from('shops')
      .select(
        'slug,city,barbershop_id,updated_at,public_profile_enabled,barbershops!inner(name,is_public_in_directory)',
      )
      .eq('is_active', true)
      .order('id')
      .range(from, to),
  );

  const rows = shops.filter((row) => {
    const relation = Array.isArray(row.barbershops)
      ? row.barbershops[0]
      : row.barbershops;
    return (
      row.slug &&
      row.barbershop_id &&
      row.public_profile_enabled !== false &&
      (!directoryOnly || relation?.is_public_in_directory === true)
    );
  });
  if (!rows.length) return [];

  const withServices = new Set<string>();
  const ids = rows.map((row) => String(row.barbershop_id));
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const services = await readAll<{ barbershop_id: string }>((from, to) =>
      database
        .from('services')
        .select('barbershop_id')
        .in('barbershop_id', batch)
        .eq('is_active', true)
        .order('id')
        .range(from, to),
    );
    for (const service of services) {
      withServices.add(String(service.barbershop_id));
    }
  }

  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const slug = String(row.slug).trim();
    if (!withServices.has(String(row.barbershop_id)) || seen.has(slug)) {
      return [];
    }
    seen.add(slug);
    const relation = Array.isArray(row.barbershops)
      ? row.barbershops[0]
      : row.barbershops;
    return [
      {
        slug,
        name: relation?.name ?? slug,
        city: row.city,
        updatedAt: row.updated_at,
      },
    ];
  });
}

export type PublicProduct = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  imageUrl: string | null;
  price: number;
  inStock: boolean;
  updatedAt: string | null;
  shopName: string;
  shopSlug: string | null;
};

const PRODUCT_COLUMNS =
  'id,name,description,category,image_url,unit_price,stock_quantity,updated_at,barbershops!inner(name,slug,is_public_in_directory,marketplace_sales_mode)';

/** Same visibility rules as `/api/marketplace/products`. */
function visibleProducts() {
  return createAdminClient()
    .from('inventory_products')
    .select(PRODUCT_COLUMNS)
    .eq('active', true)
    .eq('marketplace_visible', true)
    .is('location_id', null)
    .eq('barbershops.is_public_in_directory', true)
    .eq('barbershops.marketplace_sales_mode', 'physical_and_online');
}

function toProduct(row: Record<string, unknown>): PublicProduct {
  const relation = (
    Array.isArray(row.barbershops) ? row.barbershops[0] : row.barbershops
  ) as { name?: string; slug?: string | null } | null;
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    category: (row.category as string | null) ?? null,
    imageUrl: (row.image_url as string | null) ?? null,
    price: Number(row.unit_price) || 0,
    inStock: Number(row.stock_quantity) > 0,
    updatedAt: (row.updated_at as string | null) ?? null,
    shopName: relation?.name ?? 'Silentra for Barbers',
    shopSlug: relation?.slug ?? null,
  };
}

export async function getPublicProduct(
  id: string,
): Promise<PublicProduct | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const { data, error } = await visibleProducts().eq('id', id).maybeSingle();
  if (error || !data) return null;
  return toProduct(data as unknown as Record<string, unknown>);
}

export async function getPublicProducts(): Promise<PublicProduct[]> {
  const { data, error } = await visibleProducts()
    .gt('stock_quantity', 0)
    .order('updated_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error('SEO_PUBLIC_DATA_UNAVAILABLE');
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(toProduct);
}
