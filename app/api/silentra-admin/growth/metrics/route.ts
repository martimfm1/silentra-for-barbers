import { withApiObservability } from '@/lib/observability/api';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Touch = { source?: unknown; campaign?: unknown; medium?: unknown };

function fail(message: string, status = 400) {
  return NextResponse.json(
    { ok: false, error: message },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function channelFrom(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return 'direct';
  const touch = value as Touch;
  const source =
    typeof touch.source === 'string' ? touch.source.trim().toLowerCase() : '';
  const medium =
    typeof touch.medium === 'string' ? touch.medium.trim().toLowerCase() : '';
  return (source || medium || 'direct').slice(0, 60);
}

function campaignFrom(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const campaign = (value as Touch).campaign;
  return typeof campaign === 'string' && campaign.trim()
    ? campaign.trim().slice(0, 120)
    : null;
}

async function GET__unobserved(request: Request) {
  try {
    const { admin } = await requirePlatformAdmin();
    const url = new URL(request.url);
    const to =
      url.searchParams.get('to') ?? new Date().toISOString().slice(0, 10);
    const defaultFrom = new Date(Date.now() - 89 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const from = url.searchParams.get('from') ?? defaultFrom;
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const fromDate = new Date(from + 'T00:00:00.000Z');
    const toDate = new Date(to + 'T00:00:00.000Z');
    const dayCount =
      Math.floor((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
    if (
      !datePattern.test(from) ||
      !datePattern.test(to) ||
      Number.isNaN(fromDate.getTime()) ||
      Number.isNaN(toDate.getTime()) ||
      fromDate.toISOString().slice(0, 10) !== from ||
      toDate.toISOString().slice(0, 10) !== to ||
      from > to ||
      dayCount > 366
    ) {
      return fail(
        'Intervalo inválido. Seleciona datas reais num máximo de 366 dias.',
      );
    }

    const start = fromDate.toISOString();
    const end = new Date(toDate.getTime() + 86400000).toISOString();
    const [
      { data: events, error: eventsError },
      { data: attributions, error: attributionError },
      { data: costs, error: costsError },
      { data: leads, error: leadsError },
    ] = await Promise.all([
      admin
        .from('growth_events')
        .select(
          'event_key,event_type,user_id,barbershop_id,occurred_at,payload',
        )
        .gte('occurred_at', start)
        .lt('occurred_at', end)
        .order('occurred_at', { ascending: false })
        .limit(5000),
      admin
        .from('growth_attributions')
        .select('barbershop_id,first_touch,last_touch,converted_at')
        .not('barbershop_id', 'is', null)
        .limit(5000),
      admin
        .from('growth_marketing_costs')
        .select(
          'channel,campaign,amount_minor,currency,occurred_on,allocation_method',
        )
        .gte('occurred_on', from)
        .lte('occurred_on', to)
        .limit(5000),
      admin
        .from('growth_leads')
        .select('id,channel,campaign,stage,created_at,converted_barbershop_id')
        .gte('created_at', start)
        .lt('created_at', end)
        .limit(5000),
    ]);
    if (eventsError) throw eventsError;
    if (attributionError) throw attributionError;
    if (costsError) throw costsError;
    if (leadsError) throw leadsError;

    const attributionByShop = new Map<
      string,
      { channel: string; campaign: string | null }
    >();
    for (const row of attributions ?? []) {
      if (!row.barbershop_id) continue;
      const touch =
        row.first_touch && Object.keys(row.first_touch).length
          ? row.first_touch
          : row.last_touch;
      attributionByShop.set(row.barbershop_id, {
        channel: channelFrom(touch),
        campaign: campaignFrom(touch),
      });
    }

    const spend = new Map<string, { amountMinor: number; entries: number }>();
    for (const row of costs ?? []) {
      const currency = row.currency.trim().toUpperCase();
      const current = spend.get(currency) ?? { amountMinor: 0, entries: 0 };
      current.amountMinor += Number(row.amount_minor);
      current.entries += 1;
      spend.set(currency, current);
    }

    const revenue = new Map<
      string,
      { amountMinor: number; payments: number }
    >();
    const acquiredByChannel = new Map<string, Set<string>>();
    const revenueByChannel = new Map<
      string,
      Map<string, { amountMinor: number; payments: number }>
    >();
    for (const event of events ?? []) {
      const payload =
        event.payload && typeof event.payload === 'object'
          ? (event.payload as Record<string, unknown>)
          : {};
      if (event.event_type === 'subscription_started' && event.barbershop_id) {
        const attribution = attributionByShop.get(event.barbershop_id);
        if (attribution) {
          const set =
            acquiredByChannel.get(attribution.channel) ?? new Set<string>();
          set.add(event.barbershop_id);
          acquiredByChannel.set(attribution.channel, set);
        }
      }
      if (event.event_type !== 'payment_succeeded') continue;
      const amountMinor = Number(payload.amount_minor);
      const currency =
        typeof payload.currency === 'string'
          ? payload.currency.toUpperCase()
          : '';
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        !/^[A-Z]{3}$/.test(currency)
      )
        continue;
      const total = revenue.get(currency) ?? { amountMinor: 0, payments: 0 };
      total.amountMinor += amountMinor;
      total.payments += 1;
      revenue.set(currency, total);
      const attribution = event.barbershop_id
        ? attributionByShop.get(event.barbershop_id)
        : null;
      if (attribution) {
        const currencies =
          revenueByChannel.get(attribution.channel) ??
          new Map<string, { amountMinor: number; payments: number }>();
        const row = currencies.get(currency) ?? { amountMinor: 0, payments: 0 };
        row.amountMinor += amountMinor;
        row.payments += 1;
        currencies.set(currency, row);
        revenueByChannel.set(attribution.channel, currencies);
      }
    }

    const costByChannel = new Map<string, Map<string, number>>();
    for (const row of costs ?? []) {
      const channel = row.channel.toLowerCase();
      const currency = row.currency.trim().toUpperCase();
      const currencies =
        costByChannel.get(channel) ?? new Map<string, number>();
      currencies.set(
        currency,
        (currencies.get(currency) ?? 0) + Number(row.amount_minor),
      );
      costByChannel.set(channel, currencies);
    }

    const campaignKey = (channel: string, campaign: string | null) =>
      `${channel.toLowerCase()}::${(campaign ?? '').trim().toLowerCase() || '(sem campanha)'}`;
    const campaignRows = new Map<
      string,
      {
        channel: string;
        campaign: string | null;
        acquired: Set<string>;
        revenue: Map<string, { amountMinor: number; payments: number }>;
        spend: Map<string, number>;
      }
    >();
    const getCampaignRow = (channel: string, campaign: string | null) => {
      const key = campaignKey(channel, campaign);
      let row = campaignRows.get(key);
      if (!row) {
        row = {
          channel,
          campaign,
          acquired: new Set<string>(),
          revenue: new Map(),
          spend: new Map(),
        };
        campaignRows.set(key, row);
      }
      return row;
    };
    for (const event of events ?? []) {
      if (!event.barbershop_id) continue;
      const attribution = attributionByShop.get(event.barbershop_id);
      if (!attribution) continue;
      const row = getCampaignRow(attribution.channel, attribution.campaign);
      if (event.event_type === 'subscription_started')
        row.acquired.add(event.barbershop_id);
      if (event.event_type !== 'payment_succeeded') continue;
      const payload =
        event.payload && typeof event.payload === 'object'
          ? (event.payload as Record<string, unknown>)
          : {};
      const amountMinor = Number(payload.amount_minor);
      const currency =
        typeof payload.currency === 'string'
          ? payload.currency.toUpperCase()
          : '';
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        !/^[A-Z]{3}$/.test(currency)
      )
        continue;
      const total = row.revenue.get(currency) ?? {
        amountMinor: 0,
        payments: 0,
      };
      total.amountMinor += amountMinor;
      total.payments += 1;
      row.revenue.set(currency, total);
    }
    for (const cost of costs ?? []) {
      const row = getCampaignRow(
        cost.channel.toLowerCase(),
        cost.campaign?.trim() || null,
      );
      const currency = cost.currency.trim().toUpperCase();
      row.spend.set(
        currency,
        (row.spend.get(currency) ?? 0) + Number(cost.amount_minor),
      );
    }
    const campaignMetrics = [...campaignRows.values()]
      .sort(
        (a, b) =>
          a.channel.localeCompare(b.channel) ||
          (a.campaign ?? '').localeCompare(b.campaign ?? ''),
      )
      .map((row) => ({
        channel: row.channel,
        campaign: row.campaign,
        acquiredPayingCustomers: row.acquired.size,
        revenue: [...row.revenue.entries()].map(([currency, value]) => ({
          currency,
          ...value,
        })),
        spend: [...row.spend.entries()].map(([currency, amountMinor]) => {
          const revenueMinor = row.revenue.get(currency)?.amountMinor ?? null;
          return {
            currency,
            amountMinor,
            cacMinor:
              row.acquired.size > 0
                ? Math.round(amountMinor / row.acquired.size)
                : null,
            roiPercent:
              revenueMinor !== null && amountMinor > 0
                ? Math.round(
                    ((revenueMinor - amountMinor) / amountMinor) * 10000,
                  ) / 100
                : null,
          };
        }),
      }));

    const channels = new Set([
      ...costByChannel.keys(),
      ...acquiredByChannel.keys(),
      ...revenueByChannel.keys(),
    ]);
    const channelMetrics = [...channels].sort().map((channel) => {
      const currencyCosts =
        costByChannel.get(channel) ?? new Map<string, number>();
      const acquired = acquiredByChannel.get(channel)?.size ?? 0;
      const currencyRevenue =
        revenueByChannel.get(channel) ??
        new Map<string, { amountMinor: number; payments: number }>();
      return {
        channel,
        acquiredPayingCustomers: acquired,
        revenue: [...currencyRevenue.entries()].map(([currency, row]) => ({
          currency,
          amountMinor: row.amountMinor,
          payments: row.payments,
        })),
        spend: [...currencyCosts.entries()].map(([currency, amountMinor]) => {
          const revenueMinor =
            currencyRevenue.get(currency)?.amountMinor ?? null;
          return {
            currency,
            amountMinor,
            cacMinor: acquired > 0 ? Math.round(amountMinor / acquired) : null,
            roiPercent:
              revenueMinor !== null && amountMinor > 0
                ? Math.round(
                    ((revenueMinor - amountMinor) / amountMinor) * 10000,
                  ) / 100
                : null,
          };
        }),
      };
    });

    const leadStages = (leads ?? []).reduce(
      (result, lead) => {
        result[lead.stage] = (result[lead.stage] ?? 0) + 1;
        return result;
      },
      {} as Record<string, number>,
    );

    // CRM stages describe manual sales-pipeline progress, not verified conversions.
    const crmStageOrder = [
      'new',
      'contacted',
      'demo',
      'trial',
      'converted',
      'lost',
    ] as const;
    const crmPipeline = crmStageOrder.map((stage) => ({
      stage,
      leads: leadStages[stage] ?? 0,
      shareOfLeadsPercent:
        (leads ?? []).length > 0
          ? Math.round(
              ((leadStages[stage] ?? 0) / (leads ?? []).length) * 1000,
            ) / 10
          : null,
    }));
    const trialShops = new Set<string>();
    const paidShops = new Set<string>();
    for (const event of events ?? []) {
      if (!event.barbershop_id) continue;
      if (event.event_type === 'trial_started')
        trialShops.add(event.barbershop_id);
      if (event.event_type === 'subscription_started')
        paidShops.add(event.barbershop_id);
    }
    const crmConvertedShops = new Set(
      (leads ?? [])
        .filter(
          (lead) => lead.stage === 'converted' && lead.converted_barbershop_id,
        )
        .map((lead) => lead.converted_barbershop_id as string),
    );
    const verifiedPaidFromCrm = [...crmConvertedShops].filter((shopId) =>
      paidShops.has(shopId),
    ).length;

    const daily = new Map<
      string,
      {
        leads: number;
        payingShops: Set<string>;
        payments: Map<string, { amountMinor: number; count: number }>;
        spend: Map<string, number>;
      }
    >();
    for (
      let cursor = fromDate.getTime();
      cursor <= toDate.getTime();
      cursor += 86400000
    ) {
      const day = new Date(cursor).toISOString().slice(0, 10);
      daily.set(day, {
        leads: 0,
        payingShops: new Set(),
        payments: new Map(),
        spend: new Map(),
      });
    }
    for (const lead of leads ?? []) {
      const day =
        typeof lead.created_at === 'string' ? lead.created_at.slice(0, 10) : '';
      const row = daily.get(day);
      if (row) row.leads += 1;
    }
    for (const event of events ?? []) {
      const day =
        typeof event.occurred_at === 'string'
          ? event.occurred_at.slice(0, 10)
          : '';
      const row = daily.get(day);
      if (!row) continue;
      if (event.event_type === 'subscription_started' && event.barbershop_id) {
        row.payingShops.add(event.barbershop_id);
      }
      if (event.event_type === 'payment_succeeded') {
        const payload =
          event.payload && typeof event.payload === 'object'
            ? (event.payload as Record<string, unknown>)
            : {};
        const amountMinor = Number(payload.amount_minor);
        const currency =
          typeof payload.currency === 'string'
            ? payload.currency.toUpperCase()
            : '';
        if (
          !Number.isSafeInteger(amountMinor) ||
          amountMinor <= 0 ||
          !/^[A-Z]{3}$/.test(currency)
        )
          continue;
        const total = row.payments.get(currency) ?? {
          amountMinor: 0,
          count: 0,
        };
        total.amountMinor += amountMinor;
        total.count += 1;
        row.payments.set(currency, total);
      }
    }
    for (const cost of costs ?? []) {
      const row = daily.get(cost.occurred_on);
      if (!row) continue;
      const currency = cost.currency.trim().toUpperCase();
      row.spend.set(
        currency,
        (row.spend.get(currency) ?? 0) + Number(cost.amount_minor),
      );
    }
    const dailySeries = [...daily.entries()].map(([date, row]) => ({
      date,
      leads: row.leads,
      payingCustomers: row.payingShops.size,
      payments: [...row.payments.entries()].map(([currency, value]) => ({
        currency,
        ...value,
      })),
      spend: [...row.spend.entries()].map(([currency, amountMinor]) => ({
        currency,
        amountMinor,
      })),
    }));

    return NextResponse.json(
      {
        ok: true,
        period: { from, to },
        totals: {
          leads: (leads ?? []).length,
          leadStages,
          payingCustomers: [...acquiredByChannel.values()].reduce(
            (sum, set) => sum + set.size,
            0,
          ),
          payments: [...revenue.values()].reduce(
            (sum, row) => sum + row.payments,
            0,
          ),
          spend: [...spend.entries()].map(([currency, row]) => ({
            currency,
            ...row,
          })),
          revenue: [...revenue.entries()].map(([currency, row]) => ({
            currency,
            ...row,
          })),
        },
        funnel: {
          crmPipeline,
          crmConvertedMarked: leadStages.converted ?? 0,
          trialStartsConfirmed: trialShops.size,
          paidSubscriptionsConfirmed: paidShops.size,
          crmConvertedWithPaidSubscription: verifiedPaidFromCrm,
          interpretation:
            'CRM stages are manual pipeline labels; trial and paid subscription counts come from Stripe lifecycle events.',
        },
        channels: channelMetrics,
        campaigns: campaignMetrics,
        dailySeries,
        dataQuality: {
          roiBasis: 'gross_revenue_minus_marketing_spend',
          eventsLoaded: (events ?? []).length,
          attributionsLoaded: (attributions ?? []).length,
          costsLoaded: (costs ?? []).length,
          leadsLoaded: (leads ?? []).length,
          truncated:
            (events ?? []).length === 5000 ||
            (attributions ?? []).length === 5000 ||
            (costs ?? []).length === 5000 ||
            (leads ?? []).length === 5000,
          ltv: 'unavailable_without_complete_customer_cohorts',
          roi: 'reported_per_channel_and_currency_only_when_both_revenue_and_costs_exist',
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return fail('Not found', 404);
    console.error('[SILENTRA_GROWTH_METRICS_GET_FAILED]', {
      error: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return fail('Não foi possível calcular as métricas de crescimento.', 500);
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/growth/metrics',
  GET__unobserved,
);
