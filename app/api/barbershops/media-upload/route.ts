import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { withApiObservability } from '@/lib/observability/api';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

export const runtime = 'nodejs';
export const maxDuration = 15;

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_REQUEST_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 2_500_000;
const MAX_IMAGE_DIMENSION = 1600;
const ALLOWED_BUCKETS = new Set(['avatar', 'banner']);

async function POST__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, ['owner', 'admin']);
  if (!tenant.ok) {
    return NextResponse.json(
      {
        error:
          tenant.status === 401
            ? 'A sessão expirou. Inicia sessão novamente.'
            : 'Sem permissão para alterar as imagens da barbearia.',
      },
      { status: tenant.status },
    );
  }

  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'O pedido excede o limite permitido.' }, { status: 413 });
    }

    const allowed = await consumePublicRateLimit(
      request,
      'barbershop-media-upload',
      tenant.userId,
      8,
      15 * 60,
    );
    if (!allowed) {
      return NextResponse.json(
        { error: 'Atingiste o limite de carregamentos. Tenta novamente mais tarde.' },
        { status: 429 },
      );
    }

    const formData = await request.formData();
    const bucket = formData.get('bucket');
    const image = formData.get('image');

    if (typeof bucket !== 'string' || !ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ error: 'Destino de imagem inválido.' }, { status: 400 });
    }
    if (!(image instanceof File)) {
      return NextResponse.json({ error: 'Não foi enviada nenhuma imagem válida.' }, { status: 400 });
    }
    if (image.size <= 0 || image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'A imagem convertida não pode exceder 4 MB.' },
        { status: 413 },
      );
    }
    if (image.type !== 'image/webp') {
      return NextResponse.json({ error: 'A imagem tem de estar convertida para WebP.' }, { status: 415 });
    }

    const input = Buffer.from(await image.arrayBuffer());
    const metadata = await sharp(input, {
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).metadata();

    if (
      metadata.format !== 'webp' ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > MAX_IMAGE_DIMENSION ||
      metadata.height > MAX_IMAGE_DIMENSION ||
      metadata.width * metadata.height > MAX_IMAGE_PIXELS
    ) {
      return NextResponse.json(
        { error: 'O conteúdo enviado não é uma imagem WebP válida ou excede as dimensões permitidas.' },
        { status: 422 },
      );
    }

    const maxWidth = bucket === 'avatar' ? 400 : 1400;
    const webp = await sharp(input, {
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .rotate()
      .resize({
        width: maxWidth,
        height: maxWidth,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 85, effort: 4 })
      .toBuffer();

    if (!webp.length) {
      return NextResponse.json({ error: 'Não foi possível gerar a imagem WebP.' }, { status: 422 });
    }

    // The path is derived exclusively from the authenticated tenant. The
    // browser never receives storage write permissions or chooses another shop.
    const storagePath = `${tenant.barbershopId}/${bucket}.webp`;
    const { error: uploadError } = await tenant.admin.storage
      .from(bucket)
      .upload(storagePath, webp, {
        contentType: 'image/webp',
        cacheControl: bucket === 'banner' ? '60' : '31536000',
        upsert: true,
      });

    if (uploadError) {
      console.error('[BARBERSHOP_MEDIA_UPLOAD_FAILED]', {
        bucket,
        code: uploadError.name ?? 'UNKNOWN',
      });
      return NextResponse.json(
        { error: 'Não foi possível guardar a imagem.' },
        { status: 500 },
      );
    }

    const { data } = tenant.admin.storage.from(bucket).getPublicUrl(storagePath);
    if (!data.publicUrl) {
      return NextResponse.json({ error: 'Não foi possível obter o endereço da imagem.' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      path: storagePath,
      publicUrl: data.publicUrl,
    });
  } catch (error) {
    console.error('[BARBERSHOP_MEDIA_UPLOAD_FAILED]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível processar ou guardar a imagem.' },
      { status: 500 },
    );
  }
}

export const POST = withApiObservability(
  '/api/barbershops/media-upload',
  POST__unobserved,
);
