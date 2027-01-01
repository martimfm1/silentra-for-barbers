import { Buffer } from 'node:buffer';
import { gzipSync } from 'node:zlib';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { requireTenantAuthorization } from '@/services/modules/tenant-authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const PAGE_SIZE = 500;
const MAX_ROWS_PER_TABLE = 5_000;
const MAX_CSV_BYTES = 4 * 1024 * 1024;
const MAX_JSON_BYTES = 4 * 1024 * 1024;
const MAX_COMPRESSED_JSON_BYTES = 4 * 1024 * 1024;

type ExportRow = Record<string, unknown>;
type ExportQueryResult = {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
};
type ExportQueryBuilder = {
  eq(column: string, value: string): ExportQueryBuilder;
  range(from: number, to: number): Promise<ExportQueryResult>;
};
type ExportTableClient = {
  from(table: string): {
    select(columns?: string): ExportQueryBuilder;
  };
};

type TenantFilterColumn = 'id' | 'barbershop_id' | 'shops.barbershop_id';

type DatasetDefinition = {
  key: string;
  table: string;
  filterColumn: TenantFilterColumn;
  /** Needed when the tenant is only reachable through a joined table. */
  select?: string;
};

const DATASETS: DatasetDefinition[] = [
  { key: 'business_profile', table: 'barbershops', filterColumn: 'id' },
  { key: 'public_profile', table: 'shops', filterColumn: 'barbershop_id' },
  { key: 'users', table: 'users', filterColumn: 'barbershop_id' },
  { key: 'services', table: 'services', filterColumn: 'barbershop_id' },
  {
    key: 'professionals',
    table: 'professionals',
    filterColumn: 'barbershop_id',
  },
  { key: 'appointments', table: 'appointments', filterColumn: 'barbershop_id' },
  { key: 'client_notes', table: 'client_notes', filterColumn: 'barbershop_id' },
  {
    key: 'inventory_products',
    table: 'inventory_products',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'pos_transactions',
    table: 'pos_transactions',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'marketing_preferences',
    table: 'marketing_contact_preferences',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'marketing_campaigns',
    table: 'marketing_campaigns',
    filterColumn: 'barbershop_id',
  },
  { key: 'waitlist', table: 'booking_waitlist', filterColumn: 'barbershop_id' },
  {
    key: 'reference_photo_consents',
    table: 'client_reference_photo_consents',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'reference_photos',
    table: 'client_reference_photos',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'client_plans',
    table: 'client_plans',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'client_plan_payments',
    table: 'client_plan_payments',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'customer_tags',
    table: 'customer_tags',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'customer_tag_assignments',
    table: 'customer_tag_assignments',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_members',
    table: 'loyalty_members',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_member_transactions',
    table: 'loyalty_member_transactions',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_accounts',
    table: 'loyalty_accounts',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_transactions',
    table: 'loyalty_transactions',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_rewards',
    table: 'loyalty_rewards',
    filterColumn: 'barbershop_id',
  },
  {
    key: 'loyalty_redemptions',
    table: 'loyalty_redemptions',
    filterColumn: 'barbershop_id',
  },
  {
    // reviews.barbershop_id points to the public profile, not to the tenant.
    key: 'reviews',
    table: 'reviews',
    filterColumn: 'shops.barbershop_id',
    select: '*, shops!inner(barbershop_id)',
  },
  {
    key: 'dashboard_customizations',
    table: 'barbershop_dashboard_customizations',
    filterColumn: 'barbershop_id',
  },
];

const CSV_RESOURCES: Record<string, string> = {
  business_profile: 'business_profile',
  public_profile: 'public_profile',
  clients: 'clients',
  team: 'team',
  services: 'services',
  professionals: 'professionals',
  appointments: 'appointments',
  client_notes: 'client_notes',
  inventory_products: 'inventory_products',
  pos_transactions: 'pos_transactions',
  marketing_preferences: 'marketing_preferences',
  marketing_campaigns: 'marketing_campaigns',
  waitlist: 'waitlist',
  reference_photo_consents: 'reference_photo_consents',
  reference_photos: 'reference_photos',
  client_plans: 'client_plans',
  client_plan_payments: 'client_plan_payments',
  customer_tags: 'customer_tags',
  customer_tag_assignments: 'customer_tag_assignments',
  loyalty_members: 'loyalty_members',
  loyalty_member_transactions: 'loyalty_member_transactions',
  loyalty_accounts: 'loyalty_accounts',
  loyalty_transactions: 'loyalty_transactions',
  loyalty_rewards: 'loyalty_rewards',
  loyalty_redemptions: 'loyalty_redemptions',
  reviews: 'reviews',
  dashboard_customizations: 'dashboard_customizations',
};

const PRIVATE_FIELD_PATTERN =
  /(^|_)(password|secret|token|access_token|refresh_token|management_token|calendar_feed_token|token_hash|code_hash|token_encrypted|code_encrypted|auth_user_id|private_key|webhook_secret)(_|$)/i;
const PRIVATE_PREFIX_PATTERN = /^(stripe_|supabase_|service_role_)/i;

class ExportRequestError extends Error {
  constructor(
    readonly status: number,
    readonly publicMessage: string,
    readonly code: string,
  ) {
    super(code);
    this.name = 'ExportRequestError';
  }
}

function sanitizeExportValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeExportValue);
  }

  if (!value || typeof value !== 'object') return value;

  const result: ExportRow = {};
  for (const [key, nestedValue] of Object.entries(value as ExportRow)) {
    if (
      PRIVATE_FIELD_PATTERN.test(key) ||
      PRIVATE_PREFIX_PATTERN.test(key) ||
      key.toLowerCase().replace(/[_-]/g, '') === 'storagepath' ||
      key.toLowerCase().replace(/[_-]/g, '') === 'signedurl'
    ) {
      continue;
    }
    result[key] = sanitizeExportValue(nestedValue);
  }
  return result;
}

async function fetchTenantRows(
  admin: ExportTableClient,
  table: string,
  filterColumn: TenantFilterColumn,
  barbershopId: string,
  select = '*',
): Promise<ExportRow[]> {
  const rows: ExportRow[] = [];

  for (let offset = 0; offset <= MAX_ROWS_PER_TABLE; offset += PAGE_SIZE) {
    const { data, error } = await admin
      .from(table)
      .select(select)
      .eq(filterColumn, barbershopId)
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error('[BARBERSHOP_DATA_EXPORT_QUERY_FAILED]', {
        table,
        code: error.code ?? 'UNKNOWN',
      });
      throw new ExportRequestError(
        503,
        'Não foi possível preparar a exportação. Tenta novamente mais tarde.',
        'EXPORT_QUERY_FAILED',
      );
    }

    const page = (data ?? []).map((row) => {
      const record = sanitizeExportValue(row) as ExportRow;
      // The joined profile only scopes the query to this tenant.
      if (filterColumn === 'shops.barbershop_id') delete record.shops;
      return record;
    });
    rows.push(...page);

    if (page.length < PAGE_SIZE) return rows;

    if (rows.length >= MAX_ROWS_PER_TABLE) {
      const probe = await admin
        .from(table)
        .select(select === '*' ? 'id' : select)
        .eq(filterColumn, barbershopId)
        .range(MAX_ROWS_PER_TABLE, MAX_ROWS_PER_TABLE);

      if (probe.error) {
        console.error('[BARBERSHOP_DATA_EXPORT_LIMIT_CHECK_FAILED]', {
          table,
          code: probe.error.code ?? 'UNKNOWN',
        });
        throw new ExportRequestError(
          503,
          'Não foi possível verificar o tamanho da exportação.',
          'EXPORT_LIMIT_CHECK_FAILED',
        );
      }

      if ((probe.data ?? []).length > 0) {
        throw new ExportRequestError(
          413,
          'Este conjunto excede o limite de exportação de 5 000 registos. Exporta-o em CSV por conjunto ou contacta o suporte.',
          'EXPORT_DATASET_LIMIT_EXCEEDED',
        );
      }

      return rows;
    }
  }

  return rows;
}

function safeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';

  let textValue =
    typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);

  // Neutralises spreadsheet formula injection, including HYPERLINK-style CSV payloads.
  if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(textValue)) {
    textValue = "'" + textValue;
  }

  return '"' + textValue.replace(/"/g, '""') + '"';
}

function toCsv(rows: ExportRow[]): string {
  const headers =
    rows.length > 0
      ? Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
      : ['id'];

  const body = rows.map((row) =>
    headers.map((header) => safeCsvCell(row[header])).join(','),
  );
  return (
    '\uFEFF' +
    [headers.map(safeCsvCell).join(','), ...body].join('\r\n') +
    '\r\n'
  );
}

function downloadHeaders(filename: string, contentType: string): HeadersInit {
  return {
    'Content-Type': contentType,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-store, max-age=0',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };
}

function getFileDate() {
  return new Date().toISOString().slice(0, 10);
}

async function buildAllDatasets(
  admin: ExportTableClient,
  barbershopId: string,
): Promise<Record<string, ExportRow[]>> {
  const result: Record<string, ExportRow[]> = {};

  // Small batches protect the current Supabase plan from connection bursts.
  for (let index = 0; index < DATASETS.length; index += 4) {
    const batch = DATASETS.slice(index, index + 4);
    const rows = await Promise.all(
      batch.map((dataset) =>
        fetchTenantRows(
          admin,
          dataset.table,
          dataset.filterColumn,
          barbershopId,
          dataset.select,
        ),
      ),
    );
    batch.forEach((dataset, batchIndex) => {
      result[dataset.key] = rows[batchIndex];
    });
  }

  const users = result.users ?? [];
  result.clients = users.filter((user) => user.role === 'client');
  result.team = users.filter((user) => user.role !== 'client');
  delete result.users;

  return result;
}

function totalRecordCount(data: Record<string, ExportRow[]>) {
  return Object.values(data).reduce((total, rows) => total + rows.length, 0);
}

async function GET__unobserved(request: Request) {
  const tenant = await requireTenantAuthorization(request, ['owner', 'admin']);
  if (!tenant.ok) {
    return NextResponse.json(
      {
        error:
          tenant.status === 401
            ? 'A sessão expirou. Inicia sessão novamente.'
            : 'Apenas o proprietário ou um administrador podem exportar os dados da barbearia.',
      },
      { status: tenant.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const allowed = await consumePublicRateLimit(
      request,
      'barbershop-data-export',
      tenant.userId,
      8,
      60 * 60,
    );
    if (!allowed) {
      return NextResponse.json(
        {
          error:
            'Atingiste o limite de exportações. Tenta novamente mais tarde.',
        },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(60 * 60),
          },
        },
      );
    }

    const url = new URL(request.url);
    const format = url.searchParams.get('format') ?? 'json';
    if (format !== 'json' && format !== 'csv') {
      return NextResponse.json(
        { error: 'Formato inválido. Escolhe JSON ou CSV.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const date = getFileDate();
    const admin = tenant.admin as unknown as ExportTableClient;
    let resource = 'all';
    let rows: ExportRow[] = [];
    let body: Buffer;
    let filename: string;
    let contentType: string;

    if (format === 'csv') {
      const requestedResource = url.searchParams.get('resource') ?? '';
      if (!Object.hasOwn(CSV_RESOURCES, requestedResource)) {
        return NextResponse.json(
          {
            error: 'Conjunto de dados inválido.',
            resources: Object.keys(CSV_RESOURCES),
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      resource = requestedResource;
      const datasetKey = CSV_RESOURCES[requestedResource];
      if (datasetKey === 'clients' || datasetKey === 'team') {
        // Clients and team members are role-based views over the tenant's users table.
        const allUsers = await fetchTenantRows(
          admin,
          'users',
          'barbershop_id',
          tenant.barbershopId,
        );
        rows = allUsers.filter((user) =>
          datasetKey === 'clients'
            ? user.role === 'client'
            : user.role !== 'client',
        );
      } else {
        const datasetDefinition = DATASETS.find(
          (item) => item.key === datasetKey,
        );
        if (!datasetDefinition) {
          throw new ExportRequestError(
            500,
            'Conjunto de dados indisponível.',
            'EXPORT_RESOURCE_MISSING',
          );
        }
        rows = await fetchTenantRows(
          admin,
          datasetDefinition.table,
          datasetDefinition.filterColumn,
          tenant.barbershopId,
          datasetDefinition.select,
        );
      }

      const csv = toCsv(rows);
      body = Buffer.from(csv, 'utf8');
      if (body.byteLength > MAX_CSV_BYTES) {
        throw new ExportRequestError(
          413,
          'Este CSV excede 4 MB. Exporta um conjunto mais pequeno.',
          'EXPORT_FILE_TOO_LARGE',
        );
      }
      filename = `silentra-${tenant.barbershopId.slice(0, 8)}-${requestedResource}-${date}.csv`;
      contentType = 'text/csv; charset=utf-8';
    } else {
      const data = await buildAllDatasets(admin, tenant.barbershopId);
      const bundle = {
        exportVersion: 1,
        exportedAt: new Date().toISOString(),
        barbershopId: tenant.barbershopId,
        scope: 'barbershop',
        data,
        privacy: {
          sensitiveFieldsRemoved: [
            'passwords and authentication hashes',
            'access, refresh, management and calendar tokens',
            'API keys, private keys and provider credentials',
            'encrypted redemption codes and token hashes',
            'private Storage paths and signed URLs',
            'billing provider identifiers',
          ],
          referencePhotoFiles:
            'The export includes consent and photo metadata only. Private image files remain in protected Storage and are not exposed as public URLs.',
        },
      };
      const json = Buffer.from(JSON.stringify(bundle, null, 2), 'utf8');
      if (json.byteLength <= MAX_JSON_BYTES) {
        body = json;
        filename = `silentra-${tenant.barbershopId.slice(0, 8)}-${date}.json`;
        contentType = 'application/json; charset=utf-8';
      } else {
        const compressed = gzipSync(json, { level: 6 });
        if (compressed.byteLength > MAX_COMPRESSED_JSON_BYTES) {
          throw new ExportRequestError(
            413,
            'A exportação JSON excede o limite seguro de 4 MB, mesmo comprimida. Exporta conjuntos individuais em CSV.',
            'EXPORT_FILE_TOO_LARGE',
          );
        }
        body = compressed;
        filename = `silentra-${tenant.barbershopId.slice(0, 8)}-${date}.json.gz`;
        contentType = 'application/gzip';
      }
      rows = Object.values(data).flat();
    }

    const { error: auditError } = await tenant.admin
      .from('barbershop_data_exports')
      .insert({
        barbershop_id: tenant.barbershopId,
        actor_user_id: tenant.userId,
        export_format: format,
        resource,
        record_count: rows.length,
        file_size_bytes: body.byteLength,
      });

    if (auditError) {
      console.error(
        '[BARBERSHOP_DATA_EXPORT_AUDIT_FAILED]',
        auditError.code ?? 'UNKNOWN',
      );
      return NextResponse.json(
        {
          error:
            'Não foi possível registar a exportação. Tenta novamente mais tarde.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Avoid logging tenant or user identifiers; the audit table retains the
    // actor and tenant relationship for authorised operational review.
    console.info('[BARBERSHOP_DATA_EXPORT_COMPLETED]', {
      format,
      resource,
      recordCount: rows.length,
      fileSizeBytes: body.byteLength,
    });

    return new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: downloadHeaders(filename, contentType),
    });
  } catch (error) {
    if (error instanceof ExportRequestError) {
      return NextResponse.json(
        { error: error.publicMessage },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    console.error('[BARBERSHOP_DATA_EXPORT_FAILED]', {
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { error: 'Não foi possível exportar os dados da barbearia.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export const GET = withApiObservability(
  '/api/barbershops/data-export',
  GET__unobserved,
);
