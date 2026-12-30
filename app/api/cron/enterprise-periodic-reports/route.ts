import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { withSentryCronMonitor } from '@/lib/observability/sentry-cron';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';
import { resolveLocationAccessScope } from '@/services/modules/location-authorization';
import {
  getEnterpriseReportWindow,
  type EnterpriseReportFrequency,
  type EnterpriseReportWindow,
} from '@/lib/analytics/enterprise-report-window';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BATCH_SIZE = 100;
const MAX_FAILED_RETRIES = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Settings = {
  barbershop_id: string;
  enabled: boolean;
  frequency: EnterpriseReportFrequency;
  recipient_emails: string[];
  location_ids: string[];
  timezone: string;
  updated_by: string | null;
};

function authorized(request: Request) {
  const secret = (
    process.env.ENTERPRISE_REPORTS_CRON_SECRET ?? process.env.CRON_SECRET
  )?.trim();
  if (!secret) return false;
  const authorization = request.headers.get('authorization') ?? '';
  const bearerToken = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  const supplied = request.headers.get('x-cron-secret') ?? '';
  const expected = Buffer.from(secret);
  const matches = (value: string) => {
    const candidate = Buffer.from(value);
    return (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    );
  };
  const bearerMatches = matches(bearerToken);
  const headerMatches = matches(supplied);
  return bearerMatches || headerMatches;
}

function safeHtml(value: unknown) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char] ?? char,
  );
}

function addDays(value: string, days: number) {
  const date = new Date(value + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function currentDateInZone(timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date())
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );
  return (
    String(values.year) + '-' + String(values.month) + '-' + String(values.day)
  );
}

function formatMoney(value: unknown, language: string) {
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'pt-PT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
}

function idempotencyKey(deliveryId: string, recipient: string) {
  const hash = createHash('sha256')
    .update(deliveryId + ':' + recipient.toLowerCase())
    .digest('hex');
  return (
    hash.slice(0, 8) +
    '-' +
    hash.slice(8, 12) +
    '-5' +
    hash.slice(13, 16) +
    '-a' +
    hash.slice(17, 20) +
    '-' +
    hash.slice(20, 32)
  );
}

function failedWindows(
  rows: Array<{ period_start: string; period_end: string }>,
  frequency: EnterpriseReportFrequency,
): EnterpriseReportWindow[] {
  return rows.map((row) => {
    const days =
      Math.floor(
        (Date.parse(row.period_end + 'T00:00:00Z') -
          Date.parse(row.period_start + 'T00:00:00Z')) /
          86_400_000,
      ) + 1;
    return {
      frequency,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      previousStart: addDays(row.period_start, -days),
      previousEnd: addDays(row.period_start, -1),
    };
  });
}

function buildEmail(input: {
  shopName: string;
  language: string;
  window: EnterpriseReportWindow;
  aggregate: Record<string, any>;
  breakdowns: Record<string, any>;
  commissionOverview?: Record<string, unknown>;
  commissionLocations?: Array<Record<string, any>>;
  commissionProfessionals?: Array<Record<string, any>>;
  productSales?: Record<string, any>;
  unavailableSections?: Array<'product_sales' | 'commissions'>;
  dashboardUrl: string;
}) {
  const english = input.language === 'en';
  const t = (pt: string, en: string) => (english ? en : pt);
  const overview = input.aggregate.overview ?? {};
  const previousOverview = input.aggregate.previousOverview ?? {};
  const previousRevenue = Number(previousOverview.revenue ?? 0);
  const revenueChange =
    Number.isFinite(previousRevenue) && previousRevenue !== 0
      ? ((Number(overview.revenue ?? 0) - previousRevenue) / previousRevenue) *
        100
      : null;
  const labels: Array<[string, unknown, string]> = [
    [t('Receita registada', 'Recorded revenue'), overview.revenue, 'money'],
    [
      t(
        'Receita do período comparável anterior',
        'Previous comparable-period revenue',
      ),
      previousOverview.revenue,
      'money',
    ],
    [
      t(
        'Variação da receita vs período anterior',
        'Revenue change vs previous period',
      ),
      revenueChange,
      'percentSigned',
    ],
    [t('Marcações', 'Appointments'), overview.appointments, 'count'],
    [t('Concluídas', 'Completed'), overview.completedAppointments, 'count'],
    [
      t('Cancelamentos', 'Cancellations'),
      overview.cancelledAppointments,
      'count',
    ],
    [t('Faltas', 'No-shows'), overview.noShows, 'count'],
    [t('Clientes novos', 'New clients'), overview.newClients, 'count'],
    [
      t('Clientes recorrentes', 'Returning clients'),
      overview.returningClients,
      'count',
    ],
    [
      t('Ocupação observada', 'Observed occupancy'),
      overview.occupancyRate,
      'percent',
    ],
  ];
  const stats = labels
    .map(([label, value, kind]) => {
      const formatted =
        value === null || value === undefined
          ? '—'
          : kind === 'money'
            ? formatMoney(value, input.language)
            : kind === 'percent'
              ? Number(value).toFixed(1) + '%'
              : kind === 'percentSigned'
                ? (Number(value) > 0 ? '+' : '') +
                  Number(value).toFixed(1) +
                  '%'
                : String(value);
      return (
        '<tr><td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;color:#52525b">' +
        safeHtml(label) +
        '</td><td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;text-align:right;font-weight:700;color:#18181b">' +
        safeHtml(formatted) +
        '</td></tr>'
      );
    })
    .join('');
  const locations = (input.aggregate.locations ?? [])
    .slice(0, 12)
    .map(
      (location: Record<string, any>) =>
        '<tr><td style="padding:8px 10px;border-bottom:1px solid #e4e4e7">' +
        safeHtml(location.name) +
        '</td><td style="padding:8px 10px;text-align:right">' +
        safeHtml(formatMoney(location.revenue, input.language)) +
        '</td><td style="padding:8px 10px;text-align:right">' +
        safeHtml(location.appointments ?? 0) +
        '</td><td style="padding:8px 10px;text-align:right">' +
        safeHtml(
          location.occupancyRate == null
            ? '—'
            : Number(location.occupancyRate).toFixed(1) + '%',
        ) +
        '</td></tr>',
    )
    .join('');
  const occupancyDays = (input.aggregate.occupancyTrend ?? [])
    .slice(-31)
    .map(
      (day: Record<string, any>) =>
        '<tr><td style="padding:7px 10px;border-bottom:1px solid #e4e4e7">' +
        safeHtml(day.date) +
        '</td><td style="padding:7px 10px;text-align:right">' +
        safeHtml(
          day.occupancyRate == null
            ? '—'
            : Number(day.occupancyRate).toFixed(1) + '%',
        ) +
        '</td><td style="padding:7px 10px;text-align:right">' +
        safeHtml(day.bookedMinutes ?? 0) +
        ' / ' +
        safeHtml(day.capacityMinutes ?? 0) +
        ' min</td></tr>',
    )
    .join('');
  const occupancySection = occupancyDays
    ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
      safeHtml(t('Evolução diária da ocupação', 'Daily occupancy trend')) +
      '</h2><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:7px 10px">' +
      safeHtml(t('Dia', 'Day')) +
      '</th><th style="text-align:right;padding:7px 10px">' +
      safeHtml(t('Ocupação observada', 'Observed occupancy')) +
      '</th><th style="text-align:right;padding:7px 10px">' +
      safeHtml(t('Reservado / capacidade', 'Booked / capacity')) +
      '</th></tr></thead><tbody>' +
      occupancyDays +
      '</tbody></table>'
    : '';
  const services = (input.breakdowns.services ?? [])
    .slice(0, 5)
    .map(
      (service: Record<string, any>) =>
        '<li style="margin:5px 0">' +
        safeHtml(service.name) +
        ' — ' +
        safeHtml(service.bookings ?? 0) +
        ' ' +
        safeHtml(t('marcações', 'bookings')) +
        ' · ' +
        safeHtml(formatMoney(service.revenue, input.language)) +
        '</li>',
    )
    .join('');
  const productTotals = input.productSales?.totals ?? {};
  const productRows = (input.productSales?.products ?? [])
    .slice(0, 5)
    .map(
      (product: Record<string, any>) =>
        '<tr><td style="padding:8px 10px;border-bottom:1px solid #e4e4e7">' +
        safeHtml(product.name) +
        '<br><span style="font-size:11px;color:#71717a">' +
        safeHtml(product.locationName) +
        '</span></td>' +
        '<td style="padding:8px 10px;text-align:right">' +
        safeHtml(product.netQuantitySold ?? 0) +
        '</td>' +
        '<td style="padding:8px 10px;text-align:right">' +
        safeHtml(formatMoney(product.netRevenue, input.language)) +
        '</td></tr>',
    )
    .join('');
  const productSection = input.productSales
    ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
      safeHtml(t('Vendas POS de produtos', 'POS product sales')) +
      '</h2>' +
      '<p style="margin:0 0 10px;color:#52525b">' +
      safeHtml(
        t(
          'Receita líquida POS após descontos e devoluções:',
          'Net POS sales after discounts and refunds:',
        ),
      ) +
      ' <strong>' +
      safeHtml(formatMoney(productTotals.netRevenue, input.language)) +
      '</strong> · ' +
      safeHtml(t('Descontos:', 'Discounts:')) +
      ' ' +
      safeHtml(formatMoney(productTotals.discounts, input.language)) +
      ' · ' +
      safeHtml(t('Devoluções:', 'Returns:')) +
      ' ' +
      safeHtml(formatMoney(productTotals.refunds, input.language)) +
      '</p>' +
      (productRows
        ? '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:8px 10px">' +
          safeHtml(t('Produto / localização', 'Product / location')) +
          '</th><th style="text-align:right;padding:8px 10px">' +
          safeHtml(t('Unidades líquidas', 'Net units')) +
          '</th><th style="text-align:right;padding:8px 10px">' +
          safeHtml(t('Receita líquida', 'Net revenue')) +
          '</th></tr></thead><tbody>' +
          productRows +
          '</tbody></table>'
        : '')
    : '';
  const commissionLocationRows = (input.commissionLocations ?? [])
    .slice(0, 8)
    .map(
      (location: Record<string, any>) =>
        '<tr><td style="padding:7px 10px;border-bottom:1px solid #e4e4e7">' +
        safeHtml(location.name) +
        '</td><td style="padding:7px 10px;text-align:right">' +
        safeHtml(formatMoney(location.commissionAmount, input.language)) +
        '</td></tr>',
    )
    .join('');
  const commissionProfessionalRows = (input.commissionProfessionals ?? [])
    .slice(0, 5)
    .map(
      (professional: Record<string, any>) =>
        '<li style="margin:4px 0">' +
        safeHtml(professional.name) +
        ' — ' +
        safeHtml(formatMoney(professional.commissionAmount, input.language)) +
        '</li>',
    )
    .join('');
  const commission = input.commissionOverview
    ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
      safeHtml(t('Comissões', 'Commissions')) +
      '</h2><p style="margin:0;color:#52525b">' +
      safeHtml(t('Comissões calculadas:', 'Calculated commissions:')) +
      ' <strong>' +
      safeHtml(
        formatMoney(input.commissionOverview.commissionAmount, input.language),
      ) +
      '</strong> · ' +
      safeHtml(t('Pendentes:', 'Pending:')) +
      ' ' +
      safeHtml(formatMoney(input.commissionOverview.pending, input.language)) +
      ' · ' +
      safeHtml(t('Pagas:', 'Paid:')) +
      ' ' +
      safeHtml(formatMoney(input.commissionOverview.paid, input.language)) +
      '</p>' +
      (commissionLocationRows
        ? '<h3 style="margin:16px 0 6px;font-size:13px">' +
          safeHtml(t('Comissões por localização', 'Commissions by location')) +
          '</h3><table style="width:100%;border-collapse:collapse;font-size:13px">' +
          commissionLocationRows +
          '</table>'
        : '') +
      (commissionProfessionalRows
        ? '<h3 style="margin:16px 0 6px;font-size:13px">' +
          safeHtml(
            t('Comissões por profissional', 'Commissions by professional'),
          ) +
          '</h3><ul style="padding-left:20px;color:#52525b">' +
          commissionProfessionalRows +
          '</ul>'
        : '')
    : '';
  const unavailable = (input.unavailableSections ?? [])
    .map(
      (section) =>
        '<li style="margin:4px 0">' +
        safeHtml(
          section === 'product_sales'
            ? t(
                'Vendas POS de produtos não disponíveis',
                'POS product sales data unavailable',
              )
            : t(
                'Dados de comissões não disponíveis',
                'Commission data unavailable',
              ),
        ) +
        '</li>',
    )
    .join('');
  const unavailableSection = unavailable
    ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
      safeHtml(
        t(
          'Dados não disponíveis nesta execução',
          'Data unavailable in this run',
        ),
      ) +
      '</h2><ul style="padding-left:20px;color:#71717a">' +
      unavailable +
      '</ul>'
    : '';
  const periodLabel =
    input.window.periodStart === input.window.periodEnd
      ? input.window.periodStart
      : input.window.periodStart + ' — ' + input.window.periodEnd;
  const title = t('Relatório de desempenho', 'Performance report');
  return {
    templateVariables: {
      BARBERSHOP_NAME: input.shopName,
      REPORT_FREQUENCY: input.window.frequency,
      PERIOD_LABEL: periodLabel,
      OVERVIEW_ROWS_HTML: stats,
      REPORT_SECTIONS_HTML: [locations, occupancySection, services, productSection, commission, unavailableSection].filter(Boolean).join(''),
      DASHBOARD_URL: input.dashboardUrl,
      REPORT_NOTE: t('Métricas observadas ou calculadas a partir de dados registados. Não inclui previsões.', 'Observed or calculated metrics based on recorded data. No forecasts included.'),
    },
    subject: t(
      'Relatório ' + input.window.frequency + ' · ' + input.shopName,
      input.window.frequency[0].toUpperCase() +
        input.window.frequency.slice(1) +
        ' report · ' +
        input.shopName,
    ),
    html:
      '<!doctype html><html lang="' +
      (english ? 'en' : 'pt-PT') +
      '"><body style="margin:0;background:#f4f4f5;padding:28px 12px;font-family:Arial,sans-serif;color:#18181b"><main style="max-width:680px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:26px"><p style="margin:0 0 8px;color:#059669;font-size:11px;font-weight:700;letter-spacing:2px">SILENTRA FOR BARBERS · ENTERPRISE</p><h1 style="margin:0;font-size:24px">' +
      safeHtml(title) +
      '</h1><p style="color:#71717a;margin:8px 0 20px">' +
      safeHtml(input.shopName) +
      ' · ' +
      safeHtml(periodLabel) +
      '</p><table style="width:100%;border-collapse:collapse">' +
      stats +
      '</table>' +
      (locations
        ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
          safeHtml(t('Desempenho por localização', 'Location performance')) +
          '</h2><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left;padding:8px 10px">' +
          safeHtml(t('Localização', 'Location')) +
          '</th><th style="text-align:right;padding:8px 10px">' +
          safeHtml(t('Receita', 'Revenue')) +
          '</th><th style="text-align:right;padding:8px 10px">' +
          safeHtml(t('Marcações', 'Bookings')) +
          '</th><th style="text-align:right;padding:8px 10px">' +
          safeHtml(t('Ocupação', 'Occupancy')) +
          '</th></tr></thead><tbody>' +
          locations +
          '</tbody></table>'
        : '') +
      occupancySection +
      (services
        ? '<h2 style="margin:24px 0 8px;font-size:16px">' +
          safeHtml(t('Serviços mais procurados', 'Most requested services')) +
          '</h2><ul style="padding-left:20px;color:#52525b">' +
          services +
          '</ul>'
        : '') +
      productSection +
      commission +
      unavailableSection +
      '<p style="margin:24px 0 0;color:#71717a;font-size:12px;line-height:1.6">' +
      safeHtml(
        t(
          'Métricas observadas ou calculadas a partir de dados registados. Não inclui previsões.',
          'Observed or calculated metrics based on recorded data. No forecasts included.',
        ),
      ) +
      '</p><p style="margin:18px 0 0"><a href="' +
      safeHtml(input.dashboardUrl) +
      '" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;padding:11px 16px;border-radius:9px;font-weight:700">' +
      safeHtml(t('Abrir dashboard Enterprise', 'Open Enterprise dashboard')) +
      '</a></p></main></body></html>',
    text:
      title +
      ' - ' +
      input.shopName +
      ' - ' +
      periodLabel +
      '\n' +
      labels.map(([label, value]) => label + ': ' + (value ?? '—')).join('\n') +
      '\n' +
      input.dashboardUrl,
  };
}

async function processSetting(
  admin: ReturnType<typeof createAdminClient>,
  setting: Settings,
) {
  if (
    !setting.updated_by ||
    !Array.isArray(setting.recipient_emails) ||
    !setting.recipient_emails.length ||
    setting.recipient_emails.length > 10 ||
    setting.recipient_emails.some((email) => !EMAIL_PATTERN.test(String(email)))
  ) {
    return { status: 'invalid_settings', barbershopId: setting.barbershop_id };
  }

  const [actorAccessResult, planResult, shopResult] = await Promise.all([
    admin.rpc('get_module_access_context', {
      p_user_id: setting.updated_by,
      p_permission_keys: ['analytics'],
    }),
    admin.rpc('get_effective_billing_plan_for_barbershop', {
      p_barbershop_id: setting.barbershop_id,
    }),
    admin
      .from('barbershops')
      .select('id,name,default_language')
      .eq('id', setting.barbershop_id)
      .maybeSingle(),
  ]);
  if (actorAccessResult.error || planResult.error || shopResult.error) {
    throw actorAccessResult.error ?? planResult.error ?? shopResult.error;
  }
  const actorAccess = Array.isArray(actorAccessResult.data)
    ? actorAccessResult.data[0]
    : actorAccessResult.data;
  const shop = shopResult.data;
  if (
    !actorAccess ||
    actorAccess.barbershop_id !== setting.barbershop_id ||
    actorAccess.permission_granted !== true ||
    !['owner', 'admin'].includes(String(actorAccess.role ?? '').toLowerCase())
  ) {
    return {
      status: 'configuration_owner_no_longer_authorized',
      barbershopId: setting.barbershop_id,
    };
  }
  if (String(planResult.data ?? '').toLowerCase() !== 'enterprise') {
    return {
      status: 'enterprise_plan_required',
      barbershopId: setting.barbershop_id,
    };
  }
  if (!shop)
    return {
      status: 'barbershop_not_found',
      barbershopId: setting.barbershop_id,
    };

  const scope = await resolveLocationAccessScope(
    admin,
    setting.barbershop_id,
    setting.updated_by,
    String(actorAccess.role),
  );
  const activeLocationsResult = await admin
    .from('locations')
    .select('id')
    .eq('parent_barbershop_id', setting.barbershop_id)
    .eq('active', true)
    .limit(200);
  if (activeLocationsResult.error) throw activeLocationsResult.error;
  const activeIds = new Set(
    (activeLocationsResult.data ?? []).map((location) => location.id),
  );
  const selectedIds = (setting.location_ids ?? []).filter(
    (id) =>
      activeIds.has(id) &&
      (!scope.hasLocations || scope.locationIds.includes(id)),
  );
  if (scope.hasLocations && selectedIds.length === 0) {
    return {
      status: 'no_current_location_access',
      barbershopId: setting.barbershop_id,
    };
  }
  if (activeIds.size > 0 && selectedIds.length === 0) {
    return {
      status: 'no_locations_selected',
      barbershopId: setting.barbershop_id,
    };
  }

  const window = getEnterpriseReportWindow(
    new Date(),
    setting.frequency,
    setting.timezone,
  );
  const timezone = setting.timezone;
  const today = currentDateInZone(timezone);
  const failedResult = await admin
    .from('enterprise_report_email_deliveries')
    .select('period_start,period_end')
    .eq('barbershop_id', setting.barbershop_id)
    .eq('frequency', setting.frequency)
    .eq('status', 'failed')
    .gte('period_start', addDays(today, -30))
    .order('period_start', { ascending: false })
    .limit(MAX_FAILED_RETRIES);
  if (failedResult.error) throw failedResult.error;
  const candidates = [
    ...(window ? [window] : []),
    ...failedWindows(failedResult.data ?? [], setting.frequency),
  ];
  const seen = new Set<string>();
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const candidate of candidates) {
    const key = candidate.frequency + ':' + candidate.periodStart;
    if (seen.has(key)) continue;
    seen.add(key);
    const claim = await admin.rpc('claim_enterprise_report_email_delivery', {
      p_barbershop_id: setting.barbershop_id,
      p_frequency: candidate.frequency,
      p_period_start: candidate.periodStart,
      p_period_end: candidate.periodEnd,
    });
    if (claim.error) throw claim.error;
    const deliveryId = typeof claim.data === 'string' ? claim.data : null;
    if (!deliveryId) {
      skipped += 1;
      continue;
    }

    try {
      const currentDays = Math.floor(
        (Date.parse(candidate.periodEnd + 'T00:00:00Z') -
          Date.parse(candidate.periodStart + 'T00:00:00Z')) /
          86_400_000,
      );
      const previousDays = Math.floor(
        (Date.parse(candidate.previousEnd + 'T00:00:00Z') -
          Date.parse(candidate.previousStart + 'T00:00:00Z')) /
          86_400_000,
      );
      if (currentDays !== previousDays)
        throw new Error('REPORT_COMPARISON_WINDOW_MISMATCH');

      const metricArgs = {
        p_barbershop_id: setting.barbershop_id,
        p_location_ids: selectedIds,
        p_from: candidate.periodStart,
        p_to: candidate.periodEnd,
        p_previous_from: candidate.previousStart,
        p_previous_to: candidate.previousEnd,
        p_professional_id: null,
        p_service_id: null,
      };
      const [
        aggregateResult,
        breakdownResult,
        commissionResult,
        productSalesResult,
      ] = await Promise.all([
        admin.rpc('get_enterprise_dashboard_aggregates', metricArgs),
        admin.rpc('get_enterprise_dashboard_location_breakdowns', {
          p_barbershop_id: setting.barbershop_id,
          p_location_ids: selectedIds,
          p_from: candidate.periodStart,
          p_to: candidate.periodEnd,
          p_professional_id: null,
          p_service_id: null,
        }),
        admin.rpc('get_commission_dashboard_metrics', {
          p_barbershop_id: setting.barbershop_id,
          p_from: candidate.periodStart,
          p_to: candidate.periodEnd,
          p_location_ids: selectedIds.length ? selectedIds : null,
          p_professional_id: null,
        }),
        admin.rpc('get_enterprise_product_sales_metrics', {
          p_barbershop_id: setting.barbershop_id,
          p_location_ids: selectedIds,
          p_from: candidate.periodStart,
          p_to: candidate.periodEnd,
        }),
      ]);
      if (aggregateResult.error || breakdownResult.error)
        throw aggregateResult.error ?? breakdownResult.error;
      const aggregate = (aggregateResult.data ?? {}) as Record<string, any>;
      const breakdowns = (breakdownResult.data ?? {}) as Record<string, any>;
      const commissionData = commissionResult.error
        ? undefined
        : (commissionResult.data as Record<string, any> | null);
      const commissionOverview = commissionData?.overview as
        Record<string, unknown> | undefined;
      const productSales = productSalesResult.error
        ? undefined
        : (productSalesResult.data as Record<string, any> | undefined);
      const dashboardUrl = new URL(
        '/dashboard/enterprise',
        process.env.NEXT_PUBLIC_APP_URL ?? 'https://barbers.silentra.me',
      );
      dashboardUrl.searchParams.set('from', candidate.periodStart);
      dashboardUrl.searchParams.set('to', candidate.periodEnd);
      if (selectedIds.length)
        dashboardUrl.searchParams.set('locationIds', selectedIds.join(','));
      const email = buildEmail({
        shopName: shop.name?.trim() || 'Silentra for Barbers',
        language: shop.default_language === 'en' ? 'en' : 'pt',
        window: candidate,
        aggregate,
        breakdowns,
        commissionOverview,
        commissionLocations: commissionData?.locations ?? [],
        commissionProfessionals: commissionData?.professionals ?? [],
        productSales,
        unavailableSections: [
          ...(productSalesResult.error ? ['product_sales' as const] : []),
          ...(commissionResult.error ? ['commissions' as const] : []),
        ],
        dashboardUrl: dashboardUrl.toString(),
      });

      const recipients = [
        ...new Set(
          setting.recipient_emails.map((email) => email.trim().toLowerCase()),
        ),
      ];
      const recipientHashes = recipients.map((recipient) =>
        createHash('sha256').update(recipient).digest('hex'),
      );
      let recipientFailures = 0;
      for (let index = 0; index < recipients.length; index += 1) {
        const recipient = recipients[index];
        const recipientHash = recipientHashes[index];
        const recipientClaim = await admin.rpc(
          'claim_enterprise_report_email_recipient',
          {
            p_delivery_id: deliveryId,
            p_recipient_hash: recipientHash,
          },
        );
        if (recipientClaim.error) throw recipientClaim.error;
        const recipientDeliveryId =
          typeof recipientClaim.data === 'string' ? recipientClaim.data : null;
        if (!recipientDeliveryId) continue;

        const result = await sendEmail({
          to: recipient,
          subject: email.subject,
          htmlContent: email.html,
          textContent: email.text,
          senderName: shop.name?.trim() || 'Silentra for Barbers',
          ...(shop.default_language === 'en' ? {} : {
            templateId: 'enterprise-periodic-report',
            templateVariables: email.templateVariables,
          }),
          idempotencyKey: idempotencyKey(recipientDeliveryId, recipient),
        });
        const recipientUpdate = await admin
          .from('enterprise_report_email_recipient_deliveries')
          .update({
            status: result.success ? 'sent' : 'failed',
            sent_at: result.success ? new Date().toISOString() : null,
            last_error: result.success
              ? null
              : (result.errorCode ?? 'email_delivery_failed'),
            updated_at: new Date().toISOString(),
          })
          .eq('id', recipientDeliveryId)
          .eq('status', 'processing');
        if (recipientUpdate.error) throw recipientUpdate.error;
        if (!result.success) recipientFailures += 1;
      }

      const recipientStatusResult = await admin
        .from('enterprise_report_email_recipient_deliveries')
        .select('recipient_hash,status')
        .eq('delivery_id', deliveryId)
        .in('recipient_hash', recipientHashes);
      if (recipientStatusResult.error) throw recipientStatusResult.error;
      const recipientStatuses = new Map(
        (recipientStatusResult.data ?? []).map((row) => [
          row.recipient_hash,
          row.status,
        ]),
      );
      const allRecipientsSent = recipientHashes.every(
        (hash) => recipientStatuses.get(hash) === 'sent',
      );
      if (recipientFailures || !allRecipientsSent) {
        failed += 1;
        const deliveryUpdate = await admin
          .from('enterprise_report_email_deliveries')
          .update({
            status: 'failed',
            recipient_count: setting.recipient_emails.length,
            last_error: 'one_or_more_email_deliveries_failed',
            updated_at: new Date().toISOString(),
          })
          .eq('id', deliveryId)
          .eq('status', 'processing');
        if (deliveryUpdate.error) throw deliveryUpdate.error;
      } else {
        sent += 1;
        const deliveryUpdate = await admin
          .from('enterprise_report_email_deliveries')
          .update({
            status: 'sent',
            recipient_count: setting.recipient_emails.length,
            sent_at: new Date().toISOString(),
            last_error: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', deliveryId)
          .eq('status', 'processing');
        if (deliveryUpdate.error) throw deliveryUpdate.error;
      }
    } catch (error) {
      failed += 1;
      const deliveryUpdate = await admin
        .from('enterprise_report_email_deliveries')
        .update({
          status: 'failed',
          last_error:
            error instanceof Error && /^[A-Z0-9_]{1,80}$/.test(error.message)
              ? error.message
              : 'report_generation_or_delivery_failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', deliveryId)
        .eq('status', 'processing');
      if (deliveryUpdate.error) throw deliveryUpdate.error;
    }
  }

  return {
    status: failed ? 'partial_failure' : 'processed',
    barbershopId: setting.barbershop_id,
    sent,
    skipped,
    failed,
  };
}

async function GET__unobserved(request: Request) {
  if (!authorized(request))
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 },
    );
  const admin = createAdminClient();
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();
  try {
    const settings: Settings[] = [];
    for (let page = 0; page < 100; page += 1) {
      const start = page * BATCH_SIZE;
      const { data, error } = await admin
        .from('enterprise_report_email_settings')
        .select(
          'barbershop_id,enabled,frequency,recipient_emails,location_ids,timezone,updated_by',
        )
        .eq('enabled', true)
        .order('updated_at', { ascending: true })
        .order('barbershop_id', { ascending: true })
        .range(start, start + BATCH_SIZE - 1);
      if (error) throw error;
      const batch = (data ?? []) as Settings[];
      settings.push(...batch);
      if (batch.length < BATCH_SIZE) break;
    }
    const results: Array<Record<string, unknown>> = [];
    for (let offset = 0; offset < settings.length; offset += 5) {
      const batch = await Promise.all(
        settings.slice(offset, offset + 5).map(async (setting) => {
          try {
            return await processSetting(admin, setting);
          } catch (error) {
            console.error('[ENTERPRISE_REPORT_EMAIL_FAILED]', {
              requestId,
              reason: error instanceof Error ? error.name : 'UNKNOWN',
            });
            return { status: 'failed', barbershopId: setting.barbershop_id };
          }
        }),
      );
      results.push(...batch);
    }
    const summary = {
      ok: results.every(
        (result) =>
          !['failed', 'partial_failure'].includes(String(result.status)),
      ),
      requestId,
      configured: settings.length,
      sent: results.filter((result) => result.status === 'processed').length,
      skipped: results.filter((result) => result.status !== 'processed').length,
      durationMs: Date.now() - startedAt,
    };
    console.info('[ENTERPRISE_REPORT_EMAIL_CRON]', summary);
    return NextResponse.json(
      { ...summary, results },
      {
        status: summary.ok ? 200 : 207,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    console.error('[ENTERPRISE_REPORT_EMAIL_CRON_FAILED]', {
      requestId,
      reason: error instanceof Error ? error.name : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, requestId, error: 'Enterprise report email worker failed' },
      {
        status: 500,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}

async function GET__monitored(request: Request) {
  if (!authorized(request)) return GET__unobserved(request);

  return withSentryCronMonitor(
    'silentra-for-barbers-enterprise-periodic-reports',
    '15 8 * * *',
    () => GET__unobserved(request),
    {
      // The route intentionally returns HTTP 207 for a partial delivery
      // failure; report that run as failed to Sentry without changing its API.
      isSuccessful: (response) => response.status === 200,
    },
  );
}

export const GET = withApiObservability(
  '/api/cron/enterprise-periodic-reports',
  GET__monitored,
);
export const POST = withApiObservability(
  '/api/cron/enterprise-periodic-reports',
  GET__monitored,
);
