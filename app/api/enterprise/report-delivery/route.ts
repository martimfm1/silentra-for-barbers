import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { UUID_PATTERN } from '@/lib/validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';
import { resolveLocationAccessScope } from '@/services/modules/location-authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: HEADERS });
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;

function canManage(role: string) {
  return ['owner', 'admin'].includes(role.toLowerCase());
}

function validTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

async function GET__unobserved(request: Request) {
  try {
    const context = await requireModuleContext(
      'enterprise_reports',
      'analytics',
      request,
    );
    if (!canManage(context.role)) return json({ canManage: false });
    const [scope, settingsResult] = await Promise.all([
      resolveLocationAccessScope(
        context.admin,
        context.barbershopId,
        context.userId,
        context.role,
      ),
      context.admin
        .from('enterprise_report_email_settings')
        .select(
          'enabled,frequency,recipient_emails,location_ids,timezone,updated_at',
        )
        .eq('barbershop_id', context.barbershopId)
        .maybeSingle(),
    ]);
    if (settingsResult.error) throw settingsResult.error;
    const locationsQuery = context.admin
      .from('locations')
      .select('id,name,timezone')
      .eq('parent_barbershop_id', context.barbershopId)
      .eq('active', true)
      .order('name')
      .limit(200);
    const locationsResult =
      context.role.toLowerCase() === 'owner'
        ? await locationsQuery
        : scope.locationIds.length
          ? await locationsQuery.in('id', scope.locationIds)
          : { data: [], error: null };
    if (locationsResult.error) throw locationsResult.error;
    const settings = settingsResult.data;
    const accessibleIds = (locationsResult.data ?? []).map(
      (location) => location.id,
    );
    return json({
      canManage: true,
      settings: {
        enabled: settings?.enabled ?? false,
        frequency: settings?.frequency ?? 'weekly',
        recipients: settings?.recipient_emails ?? [],
        locationIds: (settings?.location_ids ?? accessibleIds).filter(
          (id: string) => accessibleIds.includes(id),
        ),
        timezone: settings?.timezone ?? 'Europe/Lisbon',
        updatedAt: settings?.updated_at ?? null,
      },
      locations: locationsResult.data ?? [],
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[ENTERPRISE_REPORT_DELIVERY_SETTINGS]', error);
    return json(
      {
        error:
          'Não foi possível carregar as definições dos relatórios por email.',
      },
      500,
    );
  }
}

async function PUT__unobserved(request: Request) {
  try {
    const context = await requireModuleContext(
      'enterprise_reports',
      'analytics',
      request,
    );
    if (!canManage(context.role))
      return json(
        {
          error:
            'Apenas proprietários e administradores podem configurar os relatórios.',
        },
        403,
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 16 * 1024,
      allowedKeys: [
        'enabled',
        'frequency',
        'recipients',
        'locationIds',
        'timezone',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    if (typeof body.enabled !== 'boolean')
      return json({ error: 'Estado de envio inválido.' }, 400);
    if (
      typeof body.frequency !== 'string' ||
      !FREQUENCIES.includes(body.frequency as (typeof FREQUENCIES)[number])
    ) {
      return json({ error: 'Frequência inválida.' }, 400);
    }
    if (
      !Array.isArray(body.recipients) ||
      body.recipients.length > 10 ||
      body.recipients.some(
        (email) =>
          typeof email !== 'string' ||
          email.length > 254 ||
          !EMAIL_PATTERN.test(email.trim()),
      )
    ) {
      return json({ error: 'Indica até 10 endereços de email válidos.' }, 400);
    }
    if (
      typeof body.timezone !== 'string' ||
      body.timezone.length > 80 ||
      !validTimeZone(body.timezone)
    ) {
      return json({ error: 'Fuso horário inválido.' }, 400);
    }
    if (
      body.locationIds !== undefined &&
      (!Array.isArray(body.locationIds) ||
        body.locationIds.length > 200 ||
        body.locationIds.some(
          (id) => typeof id !== 'string' || !UUID_PATTERN.test(id),
        ) ||
        new Set(body.locationIds).size !== body.locationIds.length)
    )
      return json({ error: 'A seleção de localizações é inválida.' }, 400);

    const recipients = [
      ...new Set(
        (body.recipients as string[]).map((email) =>
          email.trim().toLowerCase(),
        ),
      ),
    ];
    if (body.enabled && recipients.length === 0)
      return json(
        {
          error:
            'Adiciona pelo menos um destinatário antes de ativar os envios.',
        },
        400,
      );

    const scope = await resolveLocationAccessScope(
      context.admin,
      context.barbershopId,
      context.userId,
      context.role,
    );
    const locationsQuery = context.admin
      .from('locations')
      .select('id')
      .eq('parent_barbershop_id', context.barbershopId)
      .eq('active', true)
      .limit(200);
    const locationsResult =
      context.role.toLowerCase() === 'owner'
        ? await locationsQuery
        : scope.locationIds.length
          ? await locationsQuery.in('id', scope.locationIds)
          : { data: [], error: null };
    if (locationsResult.error) throw locationsResult.error;
    const allowedIds = new Set(
      (locationsResult.data ?? []).map((location) => location.id),
    );
    const requestedIds =
      body.locationIds === undefined
        ? [...allowedIds]
        : (body.locationIds as string[]);
    if (requestedIds.some((id) => !allowedIds.has(id))) {
      return json(
        { error: 'Não tens permissões para incluir uma ou mais localizações.' },
        403,
      );
    }
    if (allowedIds.size > 0 && requestedIds.length === 0) {
      return json(
        { error: 'Seleciona pelo menos uma localização autorizada.' },
        400,
      );
    }

    const { data, error } = await context.admin
      .from('enterprise_report_email_settings')
      .upsert(
        {
          barbershop_id: context.barbershopId,
          enabled: body.enabled,
          frequency: body.frequency,
          recipient_emails: recipients,
          location_ids: requestedIds,
          timezone: body.timezone,
          updated_by: context.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'barbershop_id' },
      )
      .select(
        'enabled,frequency,recipient_emails,location_ids,timezone,updated_at',
      )
      .single();
    if (error) throw error;
    return json({
      success: true,
      settings: {
        enabled: data.enabled,
        frequency: data.frequency,
        recipients: data.recipient_emails,
        locationIds: data.location_ids,
        timezone: data.timezone,
        updatedAt: data.updated_at,
      },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[ENTERPRISE_REPORT_DELIVERY_SAVE]', error);
    return json(
      {
        error:
          'Não foi possível guardar as definições dos relatórios por email.',
      },
      500,
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/report-delivery',
  GET__unobserved,
);
export const PUT = withApiObservability(
  '/api/enterprise/report-delivery',
  PUT__unobserved,
);
