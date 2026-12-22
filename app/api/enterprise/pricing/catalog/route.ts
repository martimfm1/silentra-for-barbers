import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import {
  moduleErrorResponse,
  requireModuleContext,
} from '@/services/modules/authorization';

export const runtime = 'nodejs';
const CATEGORIES = [
  'base',
  'locations',
  'professionals',
  'websites',
  'integrations',
  'support',
  'implementation',
  'customizations',
] as const;
const INTERVALS = ['month', 'year', 'one_time'] as const;

async function GET__unobserved(request: Request) {
  try {
    const { admin, barbershopId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Owner access required' },
        { status: 403 },
      );
    const { data: catalog, error } = await admin
      .from('enterprise_pricing_catalogs')
      .select('*')
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    if (!catalog) return NextResponse.json({ catalog: null, versions: [] });
    const { data: versions, error: versionsError } = await admin
      .from('enterprise_pricing_catalog_versions')
      .select('*')
      .eq('catalog_id', catalog.id)
      .eq('barbershop_id', barbershopId)
      .order('version_number', { ascending: false });
    if (versionsError) throw versionsError;
    const versionIds = (versions ?? []).map((v) => v.id);
    const [components, discounts, rules] = versionIds.length
      ? await Promise.all([
          admin
            .from('enterprise_pricing_components')
            .select('*')
            .eq('barbershop_id', barbershopId)
            .in('catalog_version_id', versionIds),
          admin
            .from('enterprise_pricing_discounts')
            .select('*')
            .eq('barbershop_id', barbershopId)
            .in('catalog_version_id', versionIds),
          admin
            .from('enterprise_pricing_rules')
            .select('*')
            .eq('barbershop_id', barbershopId)
            .in('catalog_version_id', versionIds),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
          { data: [], error: null },
        ];
    if (components.error || discounts.error || rules.error)
      throw components.error ?? discounts.error ?? rules.error;
    return NextResponse.json(
      {
        catalog,
        versions: versions ?? [],
        components: components.data ?? [],
        discounts: discounts.data ?? [],
        rules: rules.data ?? [],
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to load pricing catalog' },
      { status: 500 },
    );
  }
}

async function POST__unobserved(request: Request) {
  try {
    const { admin, barbershopId, userId, role } = await requireModuleContext(
      'multi_location',
      'team',
      request,
    );
    if (role !== 'owner')
      return NextResponse.json(
        { error: 'Only the organization owner can manage pricing' },
        { status: 403 },
      );
    const parsed = await readJsonObject(request, {
      maxBytes: 32 * 1024,
      allowedKeys: [
        'action',
        'catalogId',
        'versionId',
        'name',
        'component',
        'discount',
        'ruleKey',
        'ruleValue',
        'status',
        'annualDiscountBps',
        'minimumRecurringCents',
        'discountId',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const action = body.action;
    const audit = async (
      actionName: string,
      catalogId: string | null,
      versionId: string | null,
      details: Record<string, unknown> = {},
    ) => {
      const { error } = await admin
        .from('enterprise_pricing_audit_logs')
        .insert({
          barbershop_id: barbershopId,
          catalog_id: catalogId,
          catalog_version_id: versionId,
          actor_id: userId,
          action: actionName,
          details,
        });
      if (error) throw error;
    };
    if (action === 'create_catalog') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 120)
        return NextResponse.json(
          { error: 'Invalid catalog name' },
          { status: 400 },
        );
      const { data: catalog, error } = await admin
        .from('enterprise_pricing_catalogs')
        .insert({
          barbershop_id: barbershopId,
          name,
          created_by: userId,
        })
        .select('*')
        .single();
      if (error) throw error;
      const { data: version, error: versionError } = await admin
        .from('enterprise_pricing_catalog_versions')
        .insert({
          catalog_id: catalog.id,
          barbershop_id: barbershopId,
          version_number: 1,
          created_by: userId,
        })
        .select('*')
        .single();
      if (versionError) throw versionError;
      await audit('catalog.created', catalog.id, version.id, { name });
      return NextResponse.json({ catalog, version }, { status: 201 });
    }
    if (action === 'create_version') {
      const requestedCatalogId =
        typeof body.catalogId === 'string' ? body.catalogId : '';
      if (!requestedCatalogId)
        return NextResponse.json(
          { error: 'Catalog is required' },
          { status: 400 },
        );
      const { data: catalog, error: catalogError } = await admin
        .from('enterprise_pricing_catalogs')
        .select('id')
        .eq('id', requestedCatalogId)
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (catalogError) throw catalogError;
      if (!catalog)
        return NextResponse.json(
          { error: 'Pricing catalog not found' },
          { status: 404 },
        );
      const { data: latest, error: latestError } = await admin
        .from('enterprise_pricing_catalog_versions')
        .select('*')
        .eq('catalog_id', requestedCatalogId)
        .eq('barbershop_id', barbershopId)
        .order('version_number', { ascending: false })
        .limit(1)
        .single();
      if (latestError) throw latestError;
      const { data: created, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .insert({
          catalog_id: requestedCatalogId,
          barbershop_id: barbershopId,
          version_number: latest.version_number + 1,
          annual_discount_bps: latest.annual_discount_bps,
          minimum_recurring_cents: latest.minimum_recurring_cents,
          created_by: userId,
        })
        .select('*')
        .single();
      if (error) throw error;
      const [oldComponents, oldRules, oldDiscounts] = await Promise.all([
        admin
          .from('enterprise_pricing_components')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', barbershopId),
        admin
          .from('enterprise_pricing_rules')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', barbershopId),
        admin
          .from('enterprise_pricing_discounts')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', barbershopId),
      ]);
      if (oldComponents.error || oldRules.error || oldDiscounts.error)
        throw oldComponents.error ?? oldRules.error ?? oldDiscounts.error;
      const idMap = new Map<string, string>();
      for (const item of oldComponents.data ?? []) {
        const { data: copy, error: copyError } = await admin
          .from('enterprise_pricing_components')
          .insert({
            catalog_version_id: created.id,
            barbershop_id: barbershopId,
            component_key: item.component_key,
            name: item.name,
            description: item.description,
            category: item.category,
            interval: item.interval,
            unit_amount_cents: item.unit_amount_cents,
            included_quantity: item.included_quantity,
            min_quantity: item.min_quantity,
            max_quantity: item.max_quantity,
            tax_rate_bps: item.tax_rate_bps,
            active: item.active,
            valid_from: new Date().toISOString(),
            valid_until: item.valid_until,
          })
          .select('id')
          .single();
        if (copyError) throw copyError;
        idMap.set(item.id, copy.id);
      }
      if ((oldRules.data ?? []).length) {
        const { error: copyError } = await admin
          .from('enterprise_pricing_rules')
          .insert(
            (oldRules.data ?? []).map((item) => ({
              catalog_version_id: created.id,
              barbershop_id: barbershopId,
              rule_key: item.rule_key,
              rule_value: item.rule_value,
              active: item.active,
            })),
          );
        if (copyError) throw copyError;
      }
      if ((oldDiscounts.data ?? []).length) {
        const { error: copyError } = await admin
          .from('enterprise_pricing_discounts')
          .insert(
            (oldDiscounts.data ?? []).map((item) => ({
              barbershop_id: barbershopId,
              catalog_version_id: created.id,
              code: item.code,
              name: item.name,
              discount_type: item.discount_type,
              value: item.value,
              scope: item.scope,
              component_id: item.component_id
                ? (idMap.get(item.component_id) ?? null)
                : null,
              priority: item.priority,
              combinable: item.combinable,
              max_discount_cents: item.max_discount_cents,
              minimum_subtotal_cents: item.minimum_subtotal_cents,
              valid_from: item.valid_from,
              valid_until: item.valid_until,
              active: item.active,
            })),
          );
        if (copyError) throw copyError;
      }
      await audit('version.created', requestedCatalogId, created.id, {
        versionNumber: created.version_number,
        clonedFrom: latest.id,
      });
      return NextResponse.json({ version: created }, { status: 201 });
    }
    if (action === 'set_catalog_status') {
      const requestedCatalogId =
        typeof body.catalogId === 'string' ? body.catalogId : '';
      if (
        !requestedCatalogId ||
        (body.status !== 'active' && body.status !== 'inactive')
      )
        return NextResponse.json(
          { error: 'Invalid catalog status request' },
          { status: 400 },
        );
      const { data, error } = await admin
        .from('enterprise_pricing_catalogs')
        .update({ status: body.status, updated_at: new Date().toISOString() })
        .eq('id', requestedCatalogId)
        .eq('barbershop_id', barbershopId)
        .select('*')
        .single();
      if (error) throw error;
      await audit('catalog.status.updated', requestedCatalogId, null, {
        status: body.status,
      });
      return NextResponse.json({ catalog: data });
    }
    const versionId = typeof body.versionId === 'string' ? body.versionId : '';
    if (!versionId)
      return NextResponse.json(
        { error: 'Version is required' },
        { status: 400 },
      );
    const { data: version, error: versionError } = await admin
      .from('enterprise_pricing_catalog_versions')
      .select('*')
      .eq('id', versionId)
      .eq('barbershop_id', barbershopId)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version)
      return NextResponse.json(
        { error: 'Pricing version not found' },
        { status: 404 },
      );
    if (version.status !== 'draft')
      return NextResponse.json(
        {
          error:
            'Published pricing versions are immutable. Create a new draft version.',
        },
        { status: 409 },
      );
    const catalogId = version.catalog_id as string;
    if (action === 'save_version_settings') {
      const annualDiscountBps = body.annualDiscountBps ?? 0;
      const minimumRecurringCents = body.minimumRecurringCents ?? 0;
      if (
        !Number.isInteger(annualDiscountBps) ||
        Number(annualDiscountBps) < 0 ||
        Number(annualDiscountBps) > 10000 ||
        !Number.isSafeInteger(minimumRecurringCents) ||
        Number(minimumRecurringCents) < 0 ||
        Number(minimumRecurringCents) > 100000000
      ) {
        return NextResponse.json(
          { error: 'Invalid pricing version settings' },
          { status: 400 },
        );
      }
      const { data: updated, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .update({
          annual_discount_bps: annualDiscountBps,
          minimum_recurring_cents: minimumRecurringCents,
        })
        .eq('id', versionId)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'draft')
        .select('*')
        .single();
      if (error) throw error;
      await audit('version.settings.updated', catalogId, versionId, {
        annualDiscountBps,
        minimumRecurringCents,
      });
      return NextResponse.json({ version: updated });
    }
    if (action === 'save_component') {
      const value = body.component as Record<string, unknown> | undefined;
      if (!value || typeof value !== 'object')
        return NextResponse.json(
          { error: 'Component is required' },
          { status: 400 },
        );
      const key =
        typeof value.component_key === 'string'
          ? value.component_key.trim()
          : '';
      const name = typeof value.name === 'string' ? value.name.trim() : '';
      const category = value.category;
      const interval = value.interval;
      const amount = value.unit_amount_cents;
      const included = value.included_quantity ?? 0;
      const minimum = value.min_quantity ?? 0;
      const maximum = value.max_quantity ?? null;
      const tax = value.tax_rate_bps ?? 0;
      if (
        !/^[a-z][a-z0-9_]{1,63}$/.test(key) ||
        name.length < 2 ||
        name.length > 120 ||
        !CATEGORIES.includes(category as never) ||
        !INTERVALS.includes(interval as never) ||
        !Number.isSafeInteger(amount) ||
        Number(amount) < 0 ||
        Number(amount) > 100000000 ||
        !Number.isInteger(included) ||
        Number(included) < 0 ||
        Number(included) > 500 ||
        !Number.isInteger(minimum) ||
        Number(minimum) < 0 ||
        Number(minimum) > 500 ||
        (maximum !== null &&
          (!Number.isInteger(maximum) ||
            Number(maximum) < Number(minimum) ||
            Number(maximum) > 500)) ||
        !Number.isInteger(tax) ||
        Number(tax) < 0 ||
        Number(tax) > 100000
      ) {
        return NextResponse.json(
          { error: 'Invalid pricing component fields' },
          { status: 400 },
        );
      }
      const payload = {
        catalog_version_id: versionId,
        barbershop_id: barbershopId,
        component_key: key,
        name,
        description:
          typeof value.description === 'string'
            ? value.description.slice(0, 1000)
            : null,
        category,
        interval,
        unit_amount_cents: amount,
        included_quantity: included,
        min_quantity: minimum,
        max_quantity: maximum,
        tax_rate_bps: tax,
        active: value.active !== false,
        valid_from:
          typeof value.valid_from === 'string'
            ? value.valid_from
            : new Date().toISOString(),
        valid_until:
          typeof value.valid_until === 'string' ? value.valid_until : null,
      };
      const { data, error } = await admin
        .from('enterprise_pricing_components')
        .upsert(payload, { onConflict: 'catalog_version_id,component_key' })
        .select('*')
        .single();
      if (error) throw error;
      await audit('component.created', catalogId, versionId, {
        componentKey: key,
        category,
      });
      return NextResponse.json({ component: data }, { status: 201 });
    }
    if (action === 'save_discount') {
      const value = body.discount as Record<string, unknown> | undefined;
      if (!value || typeof value !== 'object')
        return NextResponse.json(
          { error: 'Discount is required' },
          { status: 400 },
        );
      const name = typeof value.name === 'string' ? value.name.trim() : '';
      const type = value.discount_type;
      const amount = value.value;
      const scope = value.scope ?? 'global';
      const componentId =
        typeof value.component_id === 'string' ? value.component_id : null;
      const code =
        typeof value.code === 'string' ? value.code.trim().toUpperCase() : null;
      if (
        name.length < 2 ||
        name.length > 120 ||
        (type !== 'percentage' && type !== 'fixed') ||
        !Number.isSafeInteger(amount) ||
        Number(amount) < 0 ||
        (type === 'percentage' && Number(amount) > 10000) ||
        (scope !== 'global' && scope !== 'component') ||
        (scope === 'component' && !componentId) ||
        (code !== null && !/^[A-Z0-9_-]{2,40}$/.test(code))
      ) {
        return NextResponse.json(
          { error: 'Invalid discount fields' },
          { status: 400 },
        );
      }
      const payload = {
        barbershop_id: barbershopId,
        catalog_version_id: versionId,
        code,
        name,
        discount_type: type,
        value: amount,
        scope,
        component_id: componentId,
        priority: Number.isInteger(value.priority) ? value.priority : 100,
        combinable: value.combinable === true,
        max_discount_cents: Number.isSafeInteger(value.max_discount_cents)
          ? value.max_discount_cents
          : null,
        minimum_subtotal_cents: Number.isSafeInteger(
          value.minimum_subtotal_cents,
        )
          ? value.minimum_subtotal_cents
          : 0,
        valid_from:
          typeof value.valid_from === 'string' ? value.valid_from : null,
        valid_until:
          typeof value.valid_until === 'string' ? value.valid_until : null,
        active: value.active !== false,
      };
      const discountId =
        typeof body.discountId === 'string' ? body.discountId : '';
      let data;
      let error;
      if (discountId) {
        const updated = await admin
          .from('enterprise_pricing_discounts')
          .update(payload)
          .eq('id', discountId)
          .eq('barbershop_id', barbershopId)
          .eq('catalog_version_id', versionId)
          .select('*')
          .single();
        data = updated.data;
        error = updated.error;
      } else {
        const inserted = await admin
          .from('enterprise_pricing_discounts')
          .insert(payload)
          .select('*')
          .single();
        data = inserted.data;
        error = inserted.error;
      }
      if (error) throw error;
      await audit('discount.created', catalogId, versionId, {
        code,
        scope,
        updated: Boolean(discountId),
      });
      return NextResponse.json(
        { discount: data },
        { status: discountId ? 200 : 201 },
      );
    }
    if (action === 'save_rule') {
      const ruleKey =
        typeof body.ruleKey === 'string' ? body.ruleKey.trim() : '';
      const ruleValue = body.ruleValue;
      if (
        !/^[a-z][a-z0-9_]{1,63}$/.test(ruleKey) ||
        !ruleValue ||
        typeof ruleValue !== 'object' ||
        Array.isArray(ruleValue)
      ) {
        return NextResponse.json(
          { error: 'Invalid pricing rule' },
          { status: 400 },
        );
      }
      const { data, error } = await admin
        .from('enterprise_pricing_rules')
        .upsert(
          {
            catalog_version_id: versionId,
            barbershop_id: barbershopId,
            rule_key: ruleKey,
            rule_value: ruleValue,
            active: true,
          },
          { onConflict: 'catalog_version_id,rule_key' },
        )
        .select('*')
        .single();
      if (error) throw error;
      await audit('rule.created', catalogId, versionId, { ruleKey });
      return NextResponse.json({ rule: data }, { status: 200 });
    }
    if (action === 'publish_version') {
      const { data: components, error: componentsError } = await admin
        .from('enterprise_pricing_components')
        .select('category,min_quantity,max_quantity,included_quantity')
        .eq('barbershop_id', barbershopId)
        .eq('catalog_version_id', versionId)
        .eq('active', true);
      if (componentsError) throw componentsError;
      const requiredCategories = ['base', 'locations', 'professionals'];
      const categories = new Map<string, number>();
      for (const component of components ?? [])
        categories.set(
          component.category,
          (categories.get(component.category) ?? 0) + 1,
        );
      if (
        !requiredCategories.every((category) => categories.get(category) === 1)
      ) {
        return NextResponse.json(
          {
            error:
              'A base, location and professional component are required before publishing',
          },
          { status: 409 },
        );
      }
      const { data: published, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
        })
        .eq('id', versionId)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'draft')
        .select('*')
        .single();
      if (error) throw error;
      await audit('version.published', catalogId, versionId, {
        versionNumber: published.version_number,
      });
      return NextResponse.json({ version: published });
    }
    return NextResponse.json(
      { error: 'Unsupported pricing catalog action' },
      { status: 400 },
    );
  } catch (error) {
    const response = moduleErrorResponse(error);
    if (response) return response;
    return NextResponse.json(
      { error: 'Unable to update Enterprise pricing catalog' },
      { status: 500 },
    );
  }
}
export const GET = withApiObservability(
  '/api/enterprise/pricing/catalog',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/enterprise/pricing/catalog',
  POST__unobserved,
);
