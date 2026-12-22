import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { UUID_PATTERN } from '@/lib/validation';
import {
  requireModuleContext,
  moduleErrorResponse,
} from '@/services/modules/authorization';

export const dynamic = 'force-dynamic';

const BUCKET = 'crm-client-reference-photos';

type Params = { params: Promise<{ clientId: string; photoId: string }> };

async function DELETE__unobserved(req: Request, { params }: Params) {
  try {
    const tenant = await requireModuleContext('advanced_crm', 'clients', req);
    const { clientId, photoId } = await params;
    if (!UUID_PATTERN.test(clientId) || !UUID_PATTERN.test(photoId)) {
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400 },
      );
    }

    const { data: photo, error: lookupError } = await tenant.admin
      .from('client_reference_photos')
      .select('id, storage_path')
      .eq('id', photoId)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId)
      .maybeSingle();

    if (lookupError) {
      console.error(
        '[CRM_REFERENCE_PHOTO_DELETE_LOOKUP_ERROR]',
        lookupError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível localizar a fotografia.' },
        { status: 503 },
      );
    }
    if (!photo)
      return NextResponse.json(
        { error: 'Fotografia não encontrada.' },
        { status: 404 },
      );

    const { error: storageError } = await tenant.admin.storage
      .from(BUCKET)
      .remove([photo.storage_path]);
    if (storageError) {
      console.error(
        '[CRM_REFERENCE_PHOTO_STORAGE_DELETE_ERROR]',
        storageError.name ?? 'UNKNOWN',
      );
      return NextResponse.json(
        { error: 'Não foi possível eliminar o ficheiro.' },
        { status: 503 },
      );
    }

    const { error: deleteError } = await tenant.admin
      .from('client_reference_photos')
      .delete()
      .eq('id', photoId)
      .eq('barbershop_id', tenant.barbershopId)
      .eq('client_id', clientId);
    if (deleteError) {
      console.error(
        '[CRM_REFERENCE_PHOTO_METADATA_DELETE_ERROR]',
        deleteError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          error:
            'O ficheiro foi removido, mas não foi possível limpar o registo.',
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const authorization = moduleErrorResponse(error);
    if (authorization) return authorization;
    console.error(
      '[CRM_REFERENCE_PHOTO_DELETE_INTERNAL_ERROR]',
      error instanceof Error ? error.name : 'UNKNOWN',
    );
    return NextResponse.json(
      { error: 'Não foi possível eliminar a fotografia.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const DELETE = withApiObservability(
  '/api/crm/clients/[clientId]/reference-photos/[photoId]',
  DELETE__unobserved,
);
