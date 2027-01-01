import { createAdminClient } from '@/lib/supabase/admin';
import {
  getPublicProfileBySlug,
  isValidPublicProfileSlug,
} from '@/lib/barbershops/public-profile';
import { getPublicProduct } from '@/lib/seo/public-data';
import { SILENTRA_DEMO_PUBLIC_SLUG } from '@/lib/demo/public-slug';
import type { OgCard } from './card';

const euros = (value: number) =>
  `${value.toFixed(2).replace(/\.00$/, '').replace('.', ',')} €`;

const CATEGORY_LABELS: Record<string, string> = {
  feature: 'Nova funcionalidade',
  improvement: 'Melhoria',
  fix: 'Correção',
  security: 'Segurança',
  announcement: 'Anúncio',
};

async function barbershopCard(slug: string): Promise<OgCard | null> {
  if (!isValidPublicProfileSlug(slug)) return null;
  const profile = await getPublicProfileBySlug(slug);
  if (!profile || profile.public_profile_enabled === false) return null;
  const { data: services } = await createAdminClient()
    .from('services')
    .select('name,price,popular')
    .eq('barbershop_id', profile.barbershop_id ?? profile.id)
    .eq('is_active', true)
    .order('popular', { ascending: false })
    .order('name', { ascending: true })
    .limit(4);
  const rows = (services ?? []).map((service) => ({
    label: String(service.name),
    value: Number(service.price) > 0 ? euros(Number(service.price)) : undefined,
  }));
  return {
    headline: profile.name,
    signature: profile.city || 'Marcações online',
    panelTitle: rows.length ? 'Marca online' : undefined,
    rows: rows.length ? rows : [{ label: 'Marca online', marked: true }],
  };
}

async function changelogCard(slug: string): Promise<OgCard | null> {
  if (!/^[a-z0-9-]{1,200}$/i.test(slug)) return null;
  const { data } = await createAdminClient()
    .from('platform_changelog_entries')
    .select('title_pt,category,published_at')
    .eq('slug', slug)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .maybeSingle();
  if (!data) return null;
  const date = new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(String(data.published_at)));
  return {
    headline: String(data.title_pt),
    rows: [
      {
        label: CATEGORY_LABELS[String(data.category)] ?? 'Novidade',
        marked: true,
      },
      { label: date },
    ],
  };
}

async function productCard(id: string): Promise<OgCard | null> {
  const product = await getPublicProduct(id);
  if (!product) return null;
  return {
    headline: product.name,
    signature: product.shopName,
    rows: [
      { label: 'Preço', value: euros(product.price) },
      {
        label: product.inStock ? 'Disponível' : 'Esgotado',
        marked: product.inStock,
      },
      ...(product.category ? [{ label: product.category }] : []),
    ],
  };
}

const marketplaceCard: OgCard = {
  headline: 'Produtos escolhidos por barbeiros.',
  rows: [
    { label: 'Vendidos pelas barbearias' },
    { label: 'Vê preço e stock' },
    { label: 'Encomenda online' },
  ],
};

const demoCard: OgCard = {
  headline: 'A tua barbearia podia estar assim.',
  panelTitle: 'Página de demonstração',
  rows: [
    { label: 'Serviços e preços' },
    { label: 'Equipa' },
    { label: 'Galeria' },
    { label: 'Marcação online', marked: true },
  ],
};

/** Cards for pages whose content lives in the database. */
export async function entityCard(path: string): Promise<OgCard | null> {
  const [section, id, ...rest] = path.split('/').filter(Boolean);
  if (section === 'marketplace' && !id) return marketplaceCard;
  if (!id || rest.length) return null;
  if (section === 'site' && id === SILENTRA_DEMO_PUBLIC_SLUG) return demoCard;
  if (section === 'barbershops' || section === 'site') {
    return barbershopCard(id);
  }
  if (section === 'changelog') return changelogCard(id);
  if (section === 'marketplace') return productCard(id);
  return null;
}
