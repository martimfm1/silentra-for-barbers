import { NextResponse } from 'next/server';
import {
  normalizePwaBrand,
  pwaBrandAssets,
  resolvePwaBrandAccess,
} from '@/lib/pwa/brand';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  let canChoose = false;
  try {
    const access = await resolvePwaBrandAccess(request);
    canChoose = access.canChoose;
  } catch {
    // The safe default is always the Barbers identity.
  }

  const cookieBrand = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('silentra-pwa-brand='))
    ?.slice('silentra-pwa-brand='.length);
  const requested = normalizePwaBrand(
    cookieBrand ? decodeURIComponent(cookieBrand) : 'barbers',
  );
  const brand = canChoose ? requested : 'barbers';
  const assets = pwaBrandAssets(brand);

  return NextResponse.json(
    {
      id: '/dashboard',
      name: assets.name,
      short_name: assets.shortName,
      description: assets.description,
      start_url: '/dashboard',
      scope: '/',
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui'],
      orientation: 'portrait',
      background_color: '#09090b',
      theme_color: '#09090b',
      icons: assets.icons,
    },
    {
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        Vary: 'Cookie',
      },
    },
  );
}
