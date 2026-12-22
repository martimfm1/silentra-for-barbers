import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { UUID_PATTERN } from '@/lib/validation';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'advanced_crm',
      'clients',
      request,
    );
    const tagId = new URL(request.url).searchParams.get('tagId');
    if (tagId) {
      if (!UUID_PATTERN.test(tagId)) {
        return NextResponse.json(
          { error: 'Invalid tag identifier' },
          { status: 400 },
        );
      }
      const { data: tag, error: tagError } = await admin
        .from('customer_tags')
        .select('id')
        .eq('id', tagId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (tagError) throw tagError;
      if (!tag)
        return NextResponse.json({ error: 'Tag not found' }, { status: 404 });
      const { data: assignments, error } = await admin
        .from('customer_tag_assignments')
        .select('client_id')
        .eq('barbershop_id', barbershopId)
        .eq('tag_id', tagId);
      if (error) throw error;
      return NextResponse.json({
        clientIds: (assignments ?? []).map(
          (assignment) => assignment.client_id,
        ),
      });
    }
    const { data, error } = await admin
      .from('customer_tags')
      .select('id,name,color,created_at')
      .eq('barbershop_id', barbershopId)
      .order('name');
    if (error) throw error;
    return NextResponse.json({ tags: data ?? [] });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load CRM tags' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'advanced_crm',
      'clients',
      request,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['name', 'color'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const color = typeof body.color === 'string' ? body.color : null;
    if (name.length < 1 || name.length > 80) {
      return NextResponse.json({ error: 'Invalid tag name' }, { status: 400 });
    }
    if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) {
      return NextResponse.json({ error: 'Invalid tag color' }, { status: 400 });
    }
    const { data, error } = await admin
      .from('customer_tags')
      .insert({
        barbershop_id: barbershopId,
        name,
        color,
      })
      .select('id,name,color,created_at')
      .single();
    if (error?.code === '23505')
      return NextResponse.json(
        { error: 'Tag already exists' },
        { status: 409 },
      );
    if (error)
      return NextResponse.json(
        { error: 'Unable to create tag' },
        { status: 500 },
      );
    return NextResponse.json({ tag: data }, { status: 201 });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to create CRM tag' },
      { status: 500 },
    );
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'advanced_crm',
      'clients',
      request,
    );
    const bodyResult = await readJsonObject(request, {
      maxBytes: 4 * 1024,
      allowedKeys: ['id', 'name', 'color'],
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.value;
    const id = typeof body.id === 'string' ? body.id : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const color = typeof body.color === 'string' ? body.color : null;
    if (!UUID_PATTERN.test(id) || name.length < 1 || name.length > 80) {
      return NextResponse.json(
        { error: 'Invalid tag details' },
        { status: 400 },
      );
    }
    if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) {
      return NextResponse.json({ error: 'Invalid tag color' }, { status: 400 });
    }
    const { data, error } = await admin
      .from('customer_tags')
      .update({ name, color })
      .eq('id', id)
      .eq('barbershop_id', barbershopId)
      .select('id,name,color,created_at')
      .maybeSingle();
    if (error?.code === '23505') {
      return NextResponse.json(
        { error: 'Tag already exists' },
        { status: 409 },
      );
    }
    if (error) throw error;
    if (!data)
      return NextResponse.json({ error: 'Tag not found' }, { status: 404 });
    return NextResponse.json({ tag: data });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update CRM tag' },
      { status: 500 },
    );
  }
}

async function DELETE__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext(
      'advanced_crm',
      'clients',
      request,
    );
    const tagId = new URL(request.url).searchParams.get('tagId') ?? '';
    if (!UUID_PATTERN.test(tagId)) {
      return NextResponse.json(
        { error: 'Invalid tag identifier' },
        { status: 400 },
      );
    }
    const { data, error } = await admin
      .from('customer_tags')
      .delete()
      .eq('id', tagId)
      .eq('barbershop_id', barbershopId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json({ error: 'Tag not found' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to delete CRM tag' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability('/api/crm/tags', GET__unobserved);
export const POST = withApiObservability('/api/crm/tags', POST__unobserved);
export const PATCH = withApiObservability('/api/crm/tags', PATCH__unobserved);
export const DELETE = withApiObservability('/api/crm/tags', DELETE__unobserved);
