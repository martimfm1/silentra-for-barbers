import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import sharp from 'sharp';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { UUID_PATTERN } from '@/lib/validation';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const BUCKET = 'crm-client-reference-photos';
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024;
const SIGNED_URL_SECONDS = 300;
const MAX_IMAGE_PIXELS = 2_500_000;
const MAX_IMAGE_DIMENSION = 1600;
const IMAGE_FORMATS = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

type Params = { params: Promise<{ clientId: string }> };

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    value !== null &&
    typeof value !== 'string' &&
    typeof value.arrayBuffer === 'function'
  );
}

function hasValidImageSignature(contentType: string, bytes: Buffer) {
  if (contentType === 'image/jpeg') {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (contentType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    );
  }
  if (contentType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

async function getClient(
  admin: Awaited<ReturnType<typeof requireModuleContext>>['admin'],
  clientId: string,
  barbershopId: string,
) {
  return admin
    .from('users')
    .select('id')
    .eq('id', clientId)
    .eq('barbershop_id', barbershopId)
    .eq('role', 'client')
    .maybeSingle();
}

async function GET__unobserved(req: Request, { params }: Params) {
  try {
    const tenant = await requireModuleContext('advanced_crm', 'clients', req);
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await getClient(
      tenant.admin,
      clientId,
      tenant.barbershopId,
    );
    if (clientError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CLIENT_LOOKUP_ERROR]',
        clientError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar o cliente.' },
        { status: 503 },
      );
    }
    if (!client)
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404 },
      );

    const { data: consent, error: consentError } = await tenant.admin
      .from('client_reference_photo_consents')
      .select('id, consent_method, granted_at')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId)
      .is('withdrawn_at', null)
      .maybeSingle();

    if (consentError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CONSENT_LOOKUP_ERROR]',
        consentError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível verificar o consentimento.' },
        { status: 503 },
      );
    }

    if (!consent) {
      const { count: pendingPhotoCount, error: pendingPhotosError } =
        await tenant.admin
          .from('client_reference_photos')
          .select('id', { count: 'exact', head: true })
          .eq('barbershop_id', tenant.barbershopId)
          .eq('client_id', clientId);

      if (pendingPhotosError) {
        console.error(
          '[CRM_REFERENCE_PHOTOS_PENDING_CLEANUP_LOOKUP_ERROR]',
          pendingPhotosError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { error: 'Não foi possível verificar a limpeza das fotografias.' },
          { status: 503 },
        );
      }

      return NextResponse.json(
        {
          consentGranted: false,
          consent: null,
          photos: [],
          cleanupPending: (pendingPhotoCount ?? 0) > 0,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { data: photos, error: photosError } = await tenant.admin
      .from('client_reference_photos')
      .select('id, storage_path, created_at')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId)
      .eq('consent_id', consent.id)
      .order('created_at', { ascending: false });

    if (photosError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_LIST_ERROR]',
        photosError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível carregar as fotografias.' },
        { status: 503 },
      );
    }

    const signedPhotos = await Promise.all(
      (photos ?? []).map(async (photo) => {
        const { data, error } = await tenant.admin.storage
          .from(BUCKET)
          .createSignedUrl(photo.storage_path, SIGNED_URL_SECONDS);
        if (error || !data?.signedUrl) {
          throw new Error('REFERENCE_PHOTO_SIGNING_FAILED');
        }
        return {
          id: photo.id,
          createdAt: photo.created_at,
          signedUrl: data.signedUrl,
        };
      }),
    );

    return NextResponse.json(
      {
        consentGranted: true,
        consent: {
          method: consent.consent_method,
          grantedAt: consent.granted_at,
        },
        photos: signedPhotos,
        cleanupPending: false,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_REFERENCE_PHOTOS_LOAD_ERROR]',
      error instanceof Error ? error.message : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível carregar as fotografias de referência.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function POST__unobserved(req: Request, { params }: Params) {
  try {
    const tenant = await requireModuleContext('advanced_crm', 'clients', req);
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await getClient(
      tenant.admin,
      clientId,
      tenant.barbershopId,
    );
    if (clientError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CLIENT_LOOKUP_ERROR]',
        clientError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar o cliente.' },
        { status: 503 },
      );
    }
    if (!client)
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404 },
      );

    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: 'A fotografia excede o limite de 2 MB.' },
        { status: 413 },
      );
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const consentConfirmed = formData.get('consentConfirmed') === 'true';
    const consentMethod = formData.get('consentMethod');

    if (
      !consentConfirmed ||
      (consentMethod !== 'verbal' && consentMethod !== 'written')
    ) {
      return NextResponse.json(
        {
          error:
            'É necessário confirmar o consentimento expresso do cliente e indicar como foi dado.',
        },
        { status: 400 },
      );
    }
    if (!isUploadedFile(file) || file.size < 1 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'Seleciona uma imagem até 2 MB.' },
        { status: 400 },
      );
    }
    const expectedFormat = IMAGE_FORMATS.get(file.type);
    if (!expectedFormat) {
      return NextResponse.json(
        { error: 'Formato não suportado. Usa JPEG, PNG ou WebP.' },
        { status: 415 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageSignature(file.type, bytes)) {
      return NextResponse.json(
        {
          error: 'O conteúdo do ficheiro não corresponde a uma imagem válida.',
        },
        { status: 415 },
      );
    }

    const metadata = await sharp(bytes, {
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .metadata()
      .catch((imageError: unknown) => {
        console.error(
          '[CRM_REFERENCE_PHOTOS_IMAGE_DECODE_ERROR]',
          imageError instanceof Error
            ? imageError.message.slice(0, 180)
            : 'UNKNOWN',
        );
        return null;
      });
    if (!metadata) {
      return NextResponse.json(
        { error: 'Não foi possível descodificar a imagem.' },
        { status: 415 },
      );
    }
    if (
      metadata.format !== expectedFormat ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > MAX_IMAGE_DIMENSION ||
      metadata.height > MAX_IMAGE_DIMENSION ||
      metadata.width * metadata.height > MAX_IMAGE_PIXELS ||
      (metadata.pages ?? 1) !== 1
    ) {
      return NextResponse.json(
        {
          error:
            'A imagem não é válida, é animada ou excede as dimensões permitidas.',
        },
        { status: 422 },
      );
    }

    // Re-encode on the server to strip EXIF/GPS and other source metadata.
    const normalizedImage = await sharp(bytes, {
      failOn: 'error',
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .rotate()
      .resize({
        width: 1400,
        height: 1400,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 85, effort: 4 })
      .toBuffer()
      .catch((imageError: unknown) => {
        console.error(
          '[CRM_REFERENCE_PHOTOS_IMAGE_NORMALIZE_ERROR]',
          imageError instanceof Error
            ? imageError.message.slice(0, 180)
            : 'UNKNOWN',
        );
        return null;
      });

    if (!normalizedImage) {
      return NextResponse.json(
        { error: 'Não foi possível otimizar a imagem.' },
        { status: 415 },
      );
    }
    if (
      normalizedImage.length === 0 ||
      normalizedImage.length > MAX_FILE_BYTES
    ) {
      return NextResponse.json(
        {
          error:
            'A imagem otimizada excede o limite permitido. Escolhe uma imagem mais pequena.',
        },
        { status: 413 },
      );
    }

    let { data: consent, error: consentError } = await tenant.admin
      .from('client_reference_photo_consents')
      .select('id')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId)
      .is('withdrawn_at', null)
      .maybeSingle();

    if (consentError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CONSENT_LOOKUP_ERROR]',
        consentError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível verificar o consentimento.' },
        { status: 503 },
      );
    }

    if (!consent) {
      const consentInsert = await tenant.admin
        .from('client_reference_photo_consents')
        .insert({
          barbershop_id: tenant.barbershopId,
          client_id: clientId,
          granted_by: tenant.userId,
          consent_method: consentMethod,
        })
        .select('id')
        .single();
      consent = consentInsert.data;
      consentError = consentInsert.error;
      if (consentError || !consent) {
        console.error(
          '[CRM_REFERENCE_PHOTOS_CONSENT_CREATE_ERROR]',
          consentError?.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { error: 'Não foi possível registar o consentimento.' },
          { status: 503 },
        );
      }
    }

    const storagePath = `${tenant.barbershopId}/${clientId}/${randomUUID()}.webp`;
    const { error: uploadError } = await tenant.admin.storage
      .from(BUCKET)
      .upload(storagePath, normalizedImage, {
        cacheControl: '0',
        contentType: 'image/webp',
        upsert: false,
      });

    if (uploadError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_UPLOAD_ERROR]',
        uploadError.name ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível guardar a fotografia.' },
        { status: 503 },
      );
    }

    const { data: photo, error: photoError } = await tenant.admin
      .from('client_reference_photos')
      .insert({
        barbershop_id: tenant.barbershopId,
        client_id: clientId,
        consent_id: consent.id,
        storage_path: storagePath,
        mime_type: 'image/webp',
        file_size_bytes: normalizedImage.byteLength,
        created_by: tenant.userId,
      })
      .select('id, created_at')
      .single();

    if (photoError || !photo) {
      await tenant.admin.storage.from(BUCKET).remove([storagePath]);
      if (photoError?.message?.includes('CRM_REFERENCE_PHOTO_LIMIT')) {
        return NextResponse.json(
          {
            error:
              'Foi atingido o limite de fotografias ou de armazenamento deste cliente/barbearia.',
          },
          { status: 409 },
        );
      }
      console.error(
        '[CRM_REFERENCE_PHOTOS_METADATA_CREATE_ERROR]',
        photoError?.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível registar a fotografia.' },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { photo: { id: photo.id, createdAt: photo.created_at } },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_REFERENCE_PHOTOS_UPLOAD_INTERNAL_ERROR]',
      error instanceof Error
        ? `${error.name}: ${error.message.slice(0, 180)}`
        : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível guardar a fotografia de referência.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

async function DELETE__unobserved(req: Request, { params }: Params) {
  try {
    const tenant = await requireModuleContext('advanced_crm', 'clients', req);
    const { clientId } = await params;
    if (!UUID_PATTERN.test(clientId)) {
      return NextResponse.json(
        { error: 'Identificador de cliente inválido.' },
        { status: 400 },
      );
    }

    const { data: client, error: clientError } = await getClient(
      tenant.admin,
      clientId,
      tenant.barbershopId,
    );
    if (clientError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CLIENT_LOOKUP_ERROR]',
        clientError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível validar o cliente.' },
        { status: 503 },
      );
    }
    if (!client)
      return NextResponse.json(
        { error: 'Cliente não encontrado.' },
        { status: 404 },
      );

    // Include withdrawn consent cycles too: if a previous Storage deletion
    // failed, a later request must be able to retry cleanup without restoring
    // access to those photos.
    const { data: consents, error: consentError } = await tenant.admin
      .from('client_reference_photo_consents')
      .select('id, withdrawn_at')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId);

    if (consentError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_CONSENT_LOOKUP_ERROR]',
        consentError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível verificar o consentimento.' },
        { status: 503 },
      );
    }

    const activeConsentIds = (consents ?? [])
      .filter((consent) => !consent.withdrawn_at)
      .map((consent) => consent.id);

    const { data: photos, error: photosError } = await tenant.admin
      .from('client_reference_photos')
      .select('id, storage_path')
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId);

    if (photosError) {
      console.error(
        '[CRM_REFERENCE_PHOTOS_WITHDRAW_LIST_ERROR]',
        photosError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível preparar a eliminação das fotografias.' },
        { status: 503 },
      );
    }

    if (activeConsentIds.length > 0) {
      const { error: withdrawalError } = await tenant.admin
        .from('client_reference_photo_consents')
        .update({
          withdrawn_at: new Date().toISOString(),
          withdrawn_by: tenant.userId,
        })
        .eq('barbershop_id', tenant.barbershopId)
        .eq('client_id', clientId)
        .in('id', activeConsentIds)
        .is('withdrawn_at', null);

      if (withdrawalError) {
        console.error(
          '[CRM_REFERENCE_PHOTOS_WITHDRAW_ERROR]',
          withdrawalError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          { error: 'Não foi possível registar a retirada do consentimento.' },
          { status: 503 },
        );
      }
    }

    const paths = (photos ?? []).map((photo) => photo.storage_path);
    if (paths.length > 0) {
      const { error: storageError } = await tenant.admin.storage
        .from(BUCKET)
        .remove(paths);
      if (storageError) {
        console.error(
          '[CRM_REFERENCE_PHOTOS_WITHDRAW_STORAGE_ERROR]',
          storageError.name ?? 'UNKNOWN',
        );
        return NextResponse.json(
          {
            error:
              'O consentimento foi retirado; a limpeza dos ficheiros precisa de ser repetida.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      const { error: deleteError } = await tenant.admin
        .from('client_reference_photos')
        .delete()
        .eq('barbershop_id', tenant.barbershopId)
        .eq('client_id', clientId);
      if (deleteError) {
        console.error(
          '[CRM_REFERENCE_PHOTOS_WITHDRAW_METADATA_ERROR]',
          deleteError.code ?? 'UNKNOWN',
        );
        return NextResponse.json(
          {
            error:
              'O consentimento foi retirado; a limpeza dos registos precisa de ser repetida.',
          },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        withdrawn: activeConsentIds.length > 0,
        deletedCount: paths.length,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_REFERENCE_PHOTOS_WITHDRAW_INTERNAL_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível retirar o consentimento.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const DELETE = withApiObservability(
  '/api/crm/clients/[clientId]/reference-photos',
  DELETE__unobserved,
);

export const GET = withApiObservability(
  '/api/crm/clients/[clientId]/reference-photos',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/crm/clients/[clientId]/reference-photos',
  POST__unobserved,
);
