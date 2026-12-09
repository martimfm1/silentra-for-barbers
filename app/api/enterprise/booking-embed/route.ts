import { withApiObservability } from '@/lib/observability/api';
import { NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';

type EmbedSettings = {
  enabled: boolean;
  allowed_origins: string[];
};

function normalizeAllowedOrigins(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const origins = new Set<string>();

  for (const item of value) {
    if (typeof item !== 'string' || item.length > 512) return null;
    let parsed: URL;
    try {
      parsed = new URL(item.trim());
    } catch {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash ||
      hostname === 'localhost' ||
      !hostname.includes('.') ||
      isIpv4
    ) {
      return null;
    }
    origins.add(parsed.origin);
  }

  return [...origins];
}

async function GET__unobserved() {
  try {
    const { admin, barbershopId } = await requireModuleContext('multi_location', 'team');
    const { data, error } = await (admin as any)
      .from('barbershop_booking_embed_settings')
      .select('enabled,allowed_origins,updated_at')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();

    if (error) throw error;
    return NextResponse.json({
      enabled: data?.enabled === true,
      allowedOrigins: Array.isArray(data?.allowed_origins) ? data.allowed_origins : [],
      updatedAt: data?.updated_at ?? null,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Não foi possível carregar a configuração do embed.' }, { status: 500 });
  }
}

async function PATCH__unobserved(request: Request) {
  try {
    const { admin, barbershopId } = await requireModuleContext('multi_location', 'team');
    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ['enabled', 'allowedOrigins'],
    });
    if (!parsed.ok) return parsed.response;

    const { data: current, error: currentError } = await (admin as any)
      .from('barbershop_booking_embed_settings')
      .select('enabled,allowed_origins')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (currentError) throw currentError;

    const body = parsed.value;
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'O estado do embed tem de ser booleano.' }, { status: 400 });
    }
    const enabled = body.enabled ?? current?.enabled ?? false;
    const allowedOrigins = body.allowedOrigins === undefined
      ? (Array.isArray(current?.allowed_origins) ? current.allowed_origins : [])
      : normalizeAllowedOrigins(body.allowedOrigins);

    if (allowedOrigins === null) {
      return NextResponse.json({
        error: 'Indica até 20 origens HTTPS válidas, sem caminhos, parâmetros ou wildcards.',
      }, { status: 400 });
    }
    if (enabled && allowedOrigins.length === 0) {
      return NextResponse.json({
        error: 'Adiciona pelo menos um domínio autorizado antes de ativares o embed.',
      }, { status: 400 });
    }

    const { data, error } = await (admin as any)
      .from('barbershop_booking_embed_settings')
      .upsert({
        barbershop_id: barbershopId,
        enabled,
        allowed_origins: allowedOrigins,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'barbershop_id' })
      .select('enabled,allowed_origins,updated_at')
      .single();

    if (error) throw error;
    return NextResponse.json({
      enabled: data.enabled === true,
      allowedOrigins: data.allowed_origins ?? [],
      updatedAt: data.updated_at,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json({ error: 'Não foi possível guardar a configuração do embed.' }, { status: 500 });
  }
}

export const GET = withApiObservability('/api/enterprise/booking-embed', GET__unobserved);
export const PATCH = withApiObservability('/api/enterprise/booking-embed', PATCH__unobserved);
