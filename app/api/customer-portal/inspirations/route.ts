import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { getPortalSession } from '@/lib/customer-booking-portal';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertSameOrigin } from '@/services/billing/http';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'customer-reference-photos';
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const CACHE_CONTROL = 'private, no-store';

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: { 'Cache-Control': CACHE_CONTROL, Pragma: 'no-cache' } },
  );
}

function isAllowedImage(bytes: Uint8Array, mimeType: string) {
  if (mimeType === 'image/jpeg')
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  if (mimeType === 'image/png')
    return (
      bytes.length >= 8 &&
      bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10'
    );
  if (mimeType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
    );
  }
  return false;
}

async function GET__unobserved(request: Request) {
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse(
      'Inicia sessão para consultares as tuas inspirações.',
      401,
    );

  const admin = createAdminClient();
  const { data: photos, error } = await admin
    .from('customer_reference_photos')
    .select('id,display_name,content_type,file_size,created_at,object_path')
    .eq('auth_user_id', session.authUserId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    console.error(
      '[CUSTOMER_PORTAL_INSPIRATIONS_LIST_ERROR]',
      error.code ?? 'UNKNOWN',
    );
    return errorResponse('Não foi possível carregar as tuas inspirações.', 503);
  }

  const signed = await Promise.all(
    (photos ?? []).map(async (photo) => {
      const { data, error: signedError } = await admin.storage
        .from(BUCKET)
        .createSignedUrl(photo.object_path, 300);
      if (signedError || !data?.signedUrl) {
        console.error(
          '[CUSTOMER_PORTAL_INSPIRATIONS_SIGN_ERROR]',
          signedError?.name ?? 'UNKNOWN',
        );
        return null;
      }
      return {
        id: photo.id,
        displayName: photo.display_name,
        contentType: photo.content_type,
        fileSize: photo.file_size,
        createdAt: photo.created_at,
        imageUrl: data.signedUrl,
      };
    }),
  );

  return NextResponse.json(
    { success: true, photos: signed.filter(Boolean) },
    { headers: { 'Cache-Control': CACHE_CONTROL, Pragma: 'no-cache' } },
  );
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return errorResponse('A origem do pedido não pôde ser validada.', 403);
  }
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse('Inicia sessão para guardares uma inspiração.', 401);

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_FILE_SIZE + 32 * 1024)
    return errorResponse('A imagem não pode ultrapassar 5 MB.', 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse('Não foi possível ler o ficheiro enviado.');
  }
  const file = form.get('image');
  if (!(file instanceof File))
    return errorResponse('Seleciona uma imagem para guardar.');
  if (file.size < 1 || file.size > MAX_FILE_SIZE)
    return errorResponse('A imagem deve ter até 5 MB.', 413);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return errorResponse('Formato não suportado. Usa JPG, PNG ou WebP.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isAllowedImage(bytes, file.type))
    return errorResponse('O ficheiro não corresponde a uma imagem válida.');
  const extension =
    file.type === 'image/jpeg'
      ? 'jpg'
      : file.type === 'image/png'
        ? 'png'
        : 'webp';
  const displayName = String(form.get('displayName') ?? '')
    .trim()
    .replace(/[\u0000-\u001f]/g, '')
    .slice(0, 80);
  const objectPath = session.authUserId + '/' + randomUUID() + '.' + extension;
  const admin = createAdminClient();
  const { count, error: countError } = await admin
    .from('customer_reference_photos')
    .select('id', { count: 'exact', head: true })
    .eq('auth_user_id', session.authUserId);
  if (countError)
    return errorResponse(
      'Não foi possível validar o limite de fotografias.',
      503,
    );
  if ((count ?? 0) >= 30)
    return errorResponse(
      'O teu quadro já tem 30 fotografias. Remove uma antes de adicionar outra.',
      409,
    );

  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(objectPath, bytes, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });
  if (uploadError) {
    console.error(
      '[CUSTOMER_PORTAL_INSPIRATIONS_UPLOAD_ERROR]',
      uploadError.name ?? 'UNKNOWN',
    );
    return errorResponse('Não foi possível guardar a imagem.', 503);
  }

  const { data: photo, error: insertError } = await admin
    .from('customer_reference_photos')
    .insert({
      auth_user_id: session.authUserId,
      object_path: objectPath,
      display_name: displayName,
      content_type: file.type,
      file_size: file.size,
    })
    .select('id')
    .single();

  if (insertError || !photo) {
    await admin.storage.from(BUCKET).remove([objectPath]);
    console.error(
      '[CUSTOMER_PORTAL_INSPIRATIONS_METADATA_ERROR]',
      insertError?.code ?? 'UNKNOWN',
    );
    return errorResponse('Não foi possível guardar a referência.', 503);
  }

  return NextResponse.json(
    { success: true, id: photo.id },
    { status: 201, headers: { 'Cache-Control': CACHE_CONTROL } },
  );
}

async function DELETE__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return errorResponse('A origem do pedido não pôde ser validada.', 403);
  }
  const session = await getPortalSession(request);
  if (!session)
    return errorResponse('Inicia sessão para removeres uma inspiração.', 401);
  const bodyResult = await readJsonObject(request, {
    maxBytes: 2 * 1024,
    allowedKeys: ['photoId'],
  });
  if (!bodyResult.ok) return bodyResult.response;
  const photoId = bodyResult.value.photoId;
  if (typeof photoId !== 'string' || !UUID_PATTERN.test(photoId))
    return errorResponse('Referência inválida.');

  const admin = createAdminClient();
  const { data: photo, error: lookupError } = await admin
    .from('customer_reference_photos')
    .select('id,object_path')
    .eq('id', photoId)
    .eq('auth_user_id', session.authUserId)
    .maybeSingle();
  if (lookupError)
    return errorResponse('Não foi possível validar a referência.', 503);
  if (!photo)
    return errorResponse('Esta referência não pertence à tua conta.', 404);

  const { error: storageError } = await admin.storage
    .from(BUCKET)
    .remove([photo.object_path]);
  if (storageError) {
    console.error(
      '[CUSTOMER_PORTAL_INSPIRATIONS_DELETE_STORAGE_ERROR]',
      storageError.name ?? 'UNKNOWN',
    );
    return errorResponse('Não foi possível remover a imagem.', 503);
  }
  const { error: deleteError } = await admin
    .from('customer_reference_photos')
    .delete()
    .eq('id', photoId)
    .eq('auth_user_id', session.authUserId);
  if (deleteError) {
    console.error(
      '[CUSTOMER_PORTAL_INSPIRATIONS_DELETE_METADATA_ERROR]',
      deleteError.code ?? 'UNKNOWN',
    );
    return errorResponse(
      'A imagem foi removida, mas não foi possível atualizar a lista.',
      503,
    );
  }

  return NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': CACHE_CONTROL } },
  );
}

export const GET = withApiObservability(
  '/api/customer-portal/inspirations',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/customer-portal/inspirations',
  POST__unobserved,
);
export const DELETE = withApiObservability(
  '/api/customer-portal/inspirations',
  DELETE__unobserved,
);
