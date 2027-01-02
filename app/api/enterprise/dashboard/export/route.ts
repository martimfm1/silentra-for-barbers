import { NextResponse } from 'next/server';
import { GET as getDashboard } from '@/app/api/enterprise/dashboard/route';
import { GET as getInventoryReports } from '@/app/api/enterprise/inventory/reports/route';
import { GET as getCommissions } from '@/app/api/enterprise/commissions/route';
import { withApiObservability } from '@/lib/observability/api';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Dashboard = {
  overview: Record<string, number | null>;
  previousOverview: Record<string, number | null>;
  locations: Array<Record<string, string | number | null>>;
  topServices: Array<Record<string, string | number | null>>;
  professionals: Array<Record<string, string | number | null>>;
  trend: Array<Record<string, string | number | null>>;
  monthlyTrend: Array<Record<string, string | number | null>>;
  annualTrend: Array<Record<string, string | number | null>>;
  occupancyTrend: Array<{
    date: string;
    capacityMinutes: number;
    bookedMinutes: number;
    occupancyRate: number | null;
  }>;
  hourlyDemand: Array<Record<string, string | number | null>>;
  filters: {
    from: string;
    to: string;
    locationIds: string[];
    professionalId: string | null;
    serviceId: string | null;
    previousFrom: string;
    previousTo: string;
  };
  productSales: {
    available: boolean;
    totals: Record<string, number> | null;
    products: Array<Record<string, string | number | null>>;
  };
};

type ReportRow = {
  section: string;
  label: string;
  value: string | number;
  unit?: string;
};
type SupplementaryReports = {
  inventory?: {
    summary?: Record<string, number>;
    bestSellers?: Array<{ name: string; quantitySold: number }>;
  };
  productSales?: {
    totals?: Record<string, number> | null;
    products?: Array<Record<string, string | number | null>>;
  };
  commissions?: {
    metrics?: {
      overview?: Record<string, number>;
      professionals?: Array<Record<string, string | number | null>>;
      locations?: Array<Record<string, string | number | null>>;
      monthly?: Array<Record<string, string | number | null>>;
    };
  };
  unavailable: string[];
};

const number = (value: unknown) =>
  Number.isFinite(Number(value)) ? Number(value) : 0;
const amount = (value: unknown) => Math.round(number(value) * 100) / 100;
const safeText = (value: unknown) =>
  String(value ?? '')
    .replace(/[\r\n\t]/g, ' ')
    .trim();

function csvCell(value: unknown) {
  let text = safeText(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function buildRows(
  data: Dashboard,
  supplementary: SupplementaryReports,
): ReportRow[] {
  const rows: ReportRow[] = [];
  const metrics: Array<[string, string, unknown, string]> = [
    ['Resumo', 'Receita', data.overview.revenue, 'EUR'],
    ['Resumo', 'Marcações', data.overview.appointments, 'count'],
    [
      'Resumo',
      'Marcações concluídas',
      data.overview.completedAppointments,
      'count',
    ],
    ['Resumo', 'Cancelamentos', data.overview.cancelledAppointments, 'count'],
    ['Resumo', 'Faltas', data.overview.noShows, 'count'],
    ['Resumo', 'Clientes', data.overview.clients, 'count'],
    ['Resumo', 'Clientes novos', data.overview.newClients, 'count'],
    ['Resumo', 'Clientes recorrentes', data.overview.returningClients, 'count'],
    ['Resumo', 'Ocupação', data.overview.occupancyRate, '%'],
    [
      'Resumo',
      'Capacidade (minutos)',
      data.overview.capacityMinutes,
      'minutes',
    ],
    [
      'Resumo',
      'Tempo reservado (minutos)',
      data.overview.bookedMinutes,
      'minutes',
    ],
    [
      'Comparação',
      'Receita período anterior',
      data.previousOverview.revenue,
      'EUR',
    ],
    [
      'Comparação',
      'Marcações período anterior',
      data.previousOverview.appointments,
      'count',
    ],
  ];
  for (const [section, label, value, unit] of metrics) {
    if (value !== null && value !== undefined)
      rows.push({
        section,
        label,
        value: unit === 'EUR' ? amount(value) : number(value),
        unit,
      });
  }
  for (const item of data.locations)
    rows.push({
      section: 'Localizações',
      label: safeText(item.name),
      value: amount(item.revenue),
      unit:
        'EUR; marcações=' +
        number(item.appointments) +
        '; ocupação=' +
        (item.occupancyRate ?? 'n/d') +
        '%',
    });
  for (const item of data.topServices)
    rows.push({
      section: 'Serviços',
      label: safeText(item.name),
      value: amount(item.revenue),
      unit: 'EUR; marcações=' + number(item.bookings),
    });
  for (const item of data.professionals)
    rows.push({
      section: 'Profissionais',
      label: safeText(item.name),
      value: amount(item.revenue),
      unit:
        'EUR; marcações=' +
        number(item.appointments) +
        '; ocupação=' +
        (item.occupancyRate ?? 'n/d') +
        '%',
    });
  for (const item of data.trend)
    rows.push({
      section: 'Evolução diária',
      label: safeText(item.date),
      value: amount(item.revenue),
      unit: 'EUR; marcações=' + number(item.appointments),
    });
  for (const item of data.monthlyTrend ?? [])
    rows.push({
      section: 'Evolução mensal',
      label: safeText(item.period),
      value: amount(item.revenue),
      unit: 'EUR; marcações=' + number(item.appointments),
    });
  for (const item of data.annualTrend ?? [])
    rows.push({
      section: 'Evolução anual',
      label: safeText(item.period),
      value: amount(item.revenue),
      unit: 'EUR; marcações=' + number(item.appointments),
    });
  for (const item of data.occupancyTrend ?? [])
    rows.push({
      section: 'Ocupação diária',
      label: safeText(item.date),
      value: item.occupancyRate === null ? 'n/d' : number(item.occupancyRate),
      unit:
        '%; reservado=' +
        number(item.bookedMinutes) +
        ' min; capacidade=' +
        number(item.capacityMinutes) +
        ' min',
    });
  for (const grouping of ['month', 'year'] as const) {
    const grouped = new Map<
      string,
      { capacityMinutes: number; bookedMinutes: number }
    >();
    for (const item of data.occupancyTrend ?? []) {
      const period =
        grouping === 'month' ? item.date.slice(0, 7) : item.date.slice(0, 4);
      const current = grouped.get(period) ?? {
        capacityMinutes: 0,
        bookedMinutes: 0,
      };
      current.capacityMinutes += number(item.capacityMinutes);
      current.bookedMinutes += number(item.bookedMinutes);
      grouped.set(period, current);
    }
    for (const [period, totals] of grouped)
      rows.push({
        section:
          grouping === 'month'
            ? 'Ocupação mensal ponderada'
            : 'Ocupação anual ponderada',
        label: period,
        value:
          totals.capacityMinutes > 0
            ? Math.min(
                100,
                Math.round(
                  (totals.bookedMinutes / totals.capacityMinutes) * 1000,
                ) / 10,
              )
            : 'n/d',
        unit:
          '%; reservado=' +
          totals.bookedMinutes +
          ' min; capacidade=' +
          totals.capacityMinutes +
          ' min',
      });
  }
  for (const item of data.hourlyDemand)
    rows.push({
      section: 'Procura por hora',
      label: String(item.hour).padStart(2, '0') + ':00',
      value: number(item.appointments),
      unit: 'marcações',
    });
  const inventory = supplementary.inventory;
  if (inventory?.summary) {
    for (const [label, key, unit] of [
      ['Valor de custo do stock atual', 'costValue', 'EUR'],
      ['Valor de venda do stock atual', 'retailValue', 'EUR'],
      ['Produtos com stock baixo', 'lowStockCount', 'produtos'],
      [
        'Unidades perdidas/danificadas nos últimos 30 dias',
        'lossQuantity',
        'unidades',
      ],
    ] as const) {
      rows.push({
        section: 'Inventário · fotografia atual',
        label,
        value:
          key === 'costValue' || key === 'retailValue'
            ? amount(inventory.summary[key])
            : number(inventory.summary[key]),
        unit,
      });
    }
  } else {
    rows.push({
      section: 'Inventário',
      label: 'Relatório não disponível',
      value: 'Não autorizado ou módulo indisponível',
    });
  }
  const productSales = supplementary.productSales;
  if (productSales?.totals) {
    const totals = productSales.totals;
    for (const [label, key, unit] of [
      ['Unidades vendidas', 'quantitySold', 'unidades'],
      ['Unidades devolvidas', 'quantityReturned', 'unidades'],
      ['Unidades líquidas vendidas', 'netQuantitySold', 'unidades'],
      ['Vendas brutas de produtos', 'grossRevenue', 'EUR'],
      ['Descontos atribuídos a produtos', 'discounts', 'EUR'],
      ['Devoluções de produtos', 'refunds', 'EUR'],
      ['Receita líquida de produtos', 'netRevenue', 'EUR'],
    ] as const) {
      rows.push({
        section: 'Vendas POS de produtos · período selecionado',
        label,
        value: ['grossRevenue', 'discounts', 'refunds', 'netRevenue'].includes(
          key,
        )
          ? amount(totals[key])
          : number(totals[key]),
        unit,
      });
    }
  } else {
    rows.push({
      section: 'Vendas de produtos',
      label: 'Relatório POS não disponível',
      value: 'Não foi possível calcular dados de vendas POS de produtos',
    });
  }
  for (const product of productSales?.products ?? []) {
    rows.push({
      section: 'Produto POS por localização · período selecionado',
      label: safeText(product.name) + ' · ' + safeText(product.locationName),
      value: amount(product.netRevenue),
      unit:
        'EUR líquidos; unidades=' +
        number(product.netQuantitySold) +
        '; bruto=' +
        amount(product.grossRevenue) +
        ' EUR; descontos=' +
        amount(product.discounts) +
        ' EUR; devoluções=' +
        amount(product.refunds) +
        ' EUR',
    });
  }
  for (const product of inventory?.bestSellers ?? []) {
    rows.push({
      section:
        'Produtos mais vendidos · movimentos de stock nos últimos 30 dias',
      label: safeText(product.name),
      value: number(product.quantitySold),
      unit: 'unidades vendidas registadas em stock',
    });
  }
  const commissionOverview = supplementary.commissions?.metrics?.overview;
  if (commissionOverview) {
    for (const [label, key, unit] of [
      ['Volume bruto comissionável', 'grossAmount', 'EUR'],
      ['Descontos', 'discountAmount', 'EUR'],
      ['Comissões calculadas', 'commissionAmount', 'EUR'],
      ['Comissões pendentes', 'pending', 'EUR'],
      ['Comissões aprovadas', 'approved', 'EUR'],
      ['Comissões pagas', 'paid', 'EUR'],
      ['Receita líquida após comissões', 'netRevenue', 'EUR'],
    ] as const) {
      rows.push({
        section: 'Comissões',
        label,
        value: amount(commissionOverview[key]),
        unit,
      });
    }
    for (const location of supplementary.commissions?.metrics?.locations ??
      []) {
      rows.push({
        section: 'Comissões por localização',
        label: safeText(location.name),
        value: amount(location.commissionAmount),
        unit: 'EUR; receita líquida=' + amount(location.netRevenue) + ' EUR',
      });
    }
    for (const professional of supplementary.commissions?.metrics
      ?.professionals ?? []) {
      rows.push({
        section: 'Comissões por profissional',
        label: safeText(professional.name),
        value: amount(professional.commissionAmount),
        unit:
          'EUR; receita líquida=' + amount(professional.netRevenue) + ' EUR',
      });
    }
    for (const month of supplementary.commissions?.metrics?.monthly ?? []) {
      rows.push({
        section: 'Evolução mensal de comissões',
        label: safeText(month.month),
        value: amount(month.commissionAmount),
        unit: 'EUR',
      });
    }
  } else {
    rows.push({
      section: 'Comissões',
      label: 'Relatório não disponível',
      value: 'Não autorizado ou módulo indisponível',
    });
  }
  for (const unavailable of supplementary.unavailable) {
    rows.push({
      section: 'Disponibilidade',
      label: unavailable,
      value: 'Não foi possível obter dados neste pedido',
    });
  }
  return rows;
}

function makeCsv(data: Dashboard, rows: ReportRow[]) {
  const lines = [
    ['Relatório Enterprise Silentra for Barbers'],
    ['Período', data.filters.from, data.filters.to],
    ['Comparação', data.filters.previousFrom, data.filters.previousTo],
    [
      'Nota',
      'Métricas observadas e calculadas a partir de dados registados; não inclui previsões.',
    ],
    [],
    ['Secção', 'Métrica', 'Valor', 'Unidade'],
    ...rows.map((row) => [row.section, row.label, row.value, row.unit ?? '']),
  ];
  return (
    '\uFEFF' + lines.map((line) => line.map(csvCell).join(';')).join('\r\n')
  );
}

function makeExcel(data: Dashboard, rows: ReportRow[]) {
  const cells = (values: unknown[]) =>
    '<Row>' +
    values
      .map(
        (value) =>
          '<Cell><Data ss:Type="' +
          (typeof value === 'number' ? 'Number' : 'String') +
          '">' +
          safeText(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;') +
          '</Data></Cell>',
      )
      .join('') +
    '</Row>';
  const content = [
    cells(['Relatório Enterprise Silentra for Barbers']),
    cells(['Período', data.filters.from, data.filters.to]),
    cells(['Comparação', data.filters.previousFrom, data.filters.previousTo]),
    cells(['Nota', 'Métricas observadas e calculadas; sem previsões.']),
    cells(['Secção', 'Métrica', 'Valor', 'Unidade']),
    ...rows.map((row) =>
      cells([row.section, row.label, row.value, row.unit ?? '']),
    ),
  ].join('');
  return (
    '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Relatório"><Table>' +
    content +
    '</Table></Worksheet></Workbook>'
  );
}

function pdfEscape(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/([\\()])/g, '\\$1');
}

function makePdf(data: Dashboard, rows: ReportRow[]) {
  const lines = [
    'SILENTRA FOR BARBERS - RELATORIO ENTERPRISE',
    'Periodo: ' + data.filters.from + ' a ' + data.filters.to,
    'Comparacao: ' +
      data.filters.previousFrom +
      ' a ' +
      data.filters.previousTo,
    'Metricas observadas e calculadas a partir de dados registados. Sem previsoes.',
    '',
    ...rows.map(
      (row) =>
        row.section +
        ' | ' +
        row.label +
        ' | ' +
        row.value +
        ' ' +
        (row.unit ?? ''),
    ),
  ];
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 44) pages.push(lines.slice(i, i + 44));
  const objects: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(
    '<< /Type /Pages /Kids [' +
      pages.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') +
      '] /Count ' +
      pages.length +
      ' >>',
  );
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((page, index) => {
    const pageId = 4 + index * 2;
    const streamId = pageId + 1;
    const commands = [
      'BT',
      '/F1 9 Tf',
      '42 800 Td',
      '12 TL',
      ...page.flatMap((line, lineIndex) => [
        (lineIndex === 0 ? '' : 'T* ') +
          '(' +
          pdfEscape(line.slice(0, 150)) +
          ') Tj',
      ]),
      'ET',
    ].join('\n');
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
        streamId +
        ' 0 R >>',
    );
    objects.push(
      '<< /Length ' +
        commands.length +
        ' >>\nstream\n' +
        commands +
        '\nendstream',
    );
  });
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += index + 1 + ' 0 obj\n' + object + '\nendobj\n';
  });
  const xref = pdf.length;
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (const offset of offsets.slice(1))
    pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  pdf +=
    'trailer\n<< /Size ' +
    (objects.length + 1) +
    ' /Root 1 0 R >>\nstartxref\n' +
    xref +
    '\n%%EOF';
  return pdf;
}

type InternalHandler = (request: Request) => Promise<Response | void>;

async function GET__unobserved(request: Request) {
  try {
    const context = await requireModuleContext(
      'enterprise_reports',
      'analytics',
      request,
    );
    const url = new URL(request.url);
    const format = (url.searchParams.get('format') ?? 'csv').toLowerCase();
    if (!['csv', 'xls', 'pdf'].includes(format)) {
      return NextResponse.json(
        { error: 'Formato de exportação inválido.' },
        { status: 400 },
      );
    }
    // Call sibling handlers in-process. A Worker cannot reach localhost, and
    // an HTTP round trip to its own domain would repeat edge and auth work.
    const internalOrigin = url.origin;
    const forwardedHeaders = new Headers();
    const cookie = request.headers.get('cookie');
    const authorization = request.headers.get('authorization');
    if (cookie) forwardedHeaders.set('cookie', cookie);
    if (authorization) forwardedHeaders.set('authorization', authorization);
    const runInternal = async (handler: InternalHandler, target: URL) =>
      (await handler(new Request(target, { headers: forwardedHeaders }))) ??
      new Response(null, { status: 500 });
    const dashboardUrl = new URL('/api/enterprise/dashboard', internalOrigin);
    for (const key of [
      'from',
      'to',
      'locationIds',
      'professionalId',
      'serviceId',
    ]) {
      const value = url.searchParams.get(key);
      if (value !== null) dashboardUrl.searchParams.set(key, value);
    }
    const dashboardResponse = await runInternal(getDashboard, dashboardUrl);
    const dashboardData = await dashboardResponse.json();
    if (!dashboardResponse.ok)
      return NextResponse.json(dashboardData, {
        status: dashboardResponse.status,
      });
    const data = dashboardData as Dashboard;

    const internalGet = async (
      handler: InternalHandler,
      path: string,
      query: URLSearchParams,
    ) => {
      const target = new URL(path, internalOrigin);
      target.search = query.toString();
      const response = await runInternal(handler, target);
      return {
        ok: response.ok,
        status: response.status,
        payload: await response.json().catch(() => null),
      };
    };
    const scopeQuery = new URLSearchParams({
      from: data.filters.from,
      to: data.filters.to,
    });
    if (data.filters.locationIds.length)
      scopeQuery.set('locationIds', data.filters.locationIds.join(','));
    if (data.filters.professionalId) {
      scopeQuery.set('professionalId', data.filters.professionalId);
    }
    const [inventoryResult, commissionResult] = await Promise.all([
      internalGet(
        getInventoryReports,
        '/api/enterprise/inventory/reports',
        new URLSearchParams(scopeQuery),
      ),
      internalGet(
        getCommissions,
        '/api/enterprise/commissions',
        new URLSearchParams(scopeQuery),
      ),
    ]);
    const supplementary: SupplementaryReports = {
      inventory: inventoryResult.ok ? inventoryResult.payload : undefined,
      productSales: data.productSales?.available
        ? data.productSales
        : undefined,
      commissions: commissionResult.ok ? commissionResult.payload : undefined,
      unavailable: [
        ...(!inventoryResult.ok
          ? ['Inventário atual (HTTP ' + inventoryResult.status + ')']
          : []),
        ...(!data.productSales?.available
          ? ['Vendas POS de produtos (agregação indisponível)']
          : []),
        ...(!commissionResult.ok
          ? ['Comissões (HTTP ' + commissionResult.status + ')']
          : []),
      ],
    };
    const rows = buildRows(data, supplementary);
    const filenameBase =
      'silentra-enterprise-' + data.filters.from + '-' + data.filters.to;
    let body: string;
    let contentType: string;
    let filename: string;
    let auditFormat: string;
    if (format === 'xls') {
      body = makeExcel(data, rows);
      contentType = 'application/vnd.ms-excel; charset=utf-8';
      filename = filenameBase + '.xls';
      auditFormat = 'xls';
    } else if (format === 'pdf') {
      body = makePdf(data, rows);
      contentType = 'application/pdf';
      filename = filenameBase + '.pdf';
      auditFormat = 'pdf';
    } else {
      body = makeCsv(data, rows);
      contentType = 'text/csv; charset=utf-8';
      filename = filenameBase + '.csv';
      auditFormat = 'csv';
    }
    const size = new TextEncoder().encode(body).byteLength;
    const { error: auditError } = await context.admin
      .from('barbershop_data_exports')
      .insert({
        barbershop_id: context.barbershopId,
        actor_user_id: context.userId,
        export_format: auditFormat,
        resource: 'enterprise_dashboard',
        record_count: rows.length,
        file_size_bytes: size,
        scope: {
          from: data.filters.from,
          to: data.filters.to,
          locationIds: data.filters.locationIds,
          professionalId: url.searchParams.get('professionalId'),
          serviceId: url.searchParams.get('serviceId'),
          includes: [
            'appointments',
            'occupancy',
            'inventory_snapshot',
            'pos_product_sales',
            'commissions',
          ],
        },
      });
    if (auditError) throw auditError;
    return new NextResponse(body, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': 'attachment; filename="' + filename + '"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    console.error('[ENTERPRISE_REPORT_EXPORT]', error);
    return NextResponse.json(
      { error: 'Não foi possível exportar o relatório Enterprise.' },
      { status: 500 },
    );
  }
}

export const GET = withApiObservability(
  '/api/enterprise/dashboard/export',
  GET__unobserved,
);
