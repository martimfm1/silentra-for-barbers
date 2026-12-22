import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATEGORIES = [
  'base',
  'locations',
  'professionals',
  'websites',
  'integrations',
  'support',
  'implementation',
  'customizations',
];
const INTERVALS = ['month', 'year', 'one_time'];
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const parsed = await readJsonObject(request, {
      maxBytes: 32 * 1024,
      allowedKeys: [
        'action',
        'organizationId',
        'catalogId',
        'versionId',
        'name',
        'component',
        'discount',
        'discountId',
        'ruleKey',
        'ruleValue',
        'componentId',
        'annualDiscountBps',
        'minimumRecurringCents',
        'status',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const action = body.action;
    const organizationId =
      typeof body.organizationId === 'string' ? body.organizationId : '';
    if (!UUID.test(organizationId))
      return json({ error: 'Organização inválida.' }, 400);

    const audit = async (
      catalogId: string | null,
      versionId: string | null,
      event: string,
      details: Record<string, unknown> = {},
    ) => {
      const { error } = await admin
        .from('enterprise_pricing_audit_logs')
        .insert({
          barbershop_id: organizationId,
          catalog_id: catalogId,
          catalog_version_id: versionId,
          actor_id: user.id,
          action: event,
          details: { ...details, source: 'silentra_admin' },
        });
      if (error) throw error;
    };

    if (action === 'create_catalog') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 120)
        return json(
          { error: 'O nome deve ter entre 2 e 120 caracteres.' },
          400,
        );
      const { data: existing, error: existingError } = await admin
        .from('enterprise_pricing_catalogs')
        .select('id')
        .eq('barbershop_id', organizationId)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing)
        return json(
          {
            error:
              'Esta organização já tem um catálogo. Cria uma nova versão do catálogo existente.',
          },
          409,
        );
      const { data: catalog, error } = await admin
        .from('enterprise_pricing_catalogs')
        .insert({
          barbershop_id: organizationId,
          name,
          created_by: user.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      const { data: version, error: versionError } = await admin
        .from('enterprise_pricing_catalog_versions')
        .insert({
          catalog_id: catalog.id,
          barbershop_id: organizationId,
          version_number: 1,
          created_by: user.id,
        })
        .select('*')
        .single();
      if (versionError) throw versionError;
      await audit(catalog.id, version.id, 'catalog.created', { name });
      return json({ catalog, version }, 201);
    }

    const catalogId = typeof body.catalogId === 'string' ? body.catalogId : '';
    if (!UUID.test(catalogId))
      return json({ error: 'Catálogo inválido.' }, 400);
    const { data: catalog, error: catalogError } = await admin
      .from('enterprise_pricing_catalogs')
      .select('*')
      .eq('id', catalogId)
      .eq('barbershop_id', organizationId)
      .maybeSingle();
    if (catalogError) throw catalogError;
    if (!catalog) return json({ error: 'Catálogo não encontrado.' }, 404);

    if (action === 'set_catalog_status') {
      if (body.status === 'active') {
        const { data: otherActive, error: activeError } = await admin
          .from('enterprise_pricing_catalogs')
          .select('id')
          .eq('barbershop_id', organizationId)
          .eq('status', 'active')
          .neq('id', catalogId)
          .limit(1)
          .maybeSingle();
        if (activeError) throw activeError;
        if (otherActive)
          return json(
            {
              error:
                'Esta organização já tem outro catálogo ativo. Desativa-o antes de ativar este.',
            },
            409,
          );
      }
      if (body.status !== 'active' && body.status !== 'inactive')
        return json({ error: 'Estado inválido.' }, 400);
      const { data, error } = await admin
        .from('enterprise_pricing_catalogs')
        .update({
          status: body.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', catalogId)
        .eq('barbershop_id', organizationId)
        .select('*')
        .single();
      if (error) throw error;
      await audit(catalogId, null, 'catalog.status.updated', {
        status: body.status,
      });
      return json({ catalog: data });
    }

    if (action === 'create_version') {
      const { data: latest, error: latestError } = await admin
        .from('enterprise_pricing_catalog_versions')
        .select('*')
        .eq('catalog_id', catalogId)
        .eq('barbershop_id', organizationId)
        .order('version_number', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestError) throw latestError;
      if (!latest)
        return json({ error: 'O catálogo não tem uma versão base.' }, 409);
      if (latest.status === 'draft')
        return json(
          {
            error:
              'Já existe uma versão em rascunho. Edita-a antes de criar outra.',
          },
          409,
        );
      const { data: version, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .insert({
          catalog_id: catalogId,
          barbershop_id: organizationId,
          version_number: latest.version_number + 1,
          annual_discount_bps: latest.annual_discount_bps,
          minimum_recurring_cents: latest.minimum_recurring_cents,
          created_by: user.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      const [components, rules, discounts] = await Promise.all([
        admin
          .from('enterprise_pricing_components')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', organizationId),
        admin
          .from('enterprise_pricing_rules')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', organizationId),
        admin
          .from('enterprise_pricing_discounts')
          .select('*')
          .eq('catalog_version_id', latest.id)
          .eq('barbershop_id', organizationId),
      ]);
      if (components.error || rules.error || discounts.error)
        throw components.error ?? rules.error ?? discounts.error;
      const idMap = new Map<string, string>();
      for (const item of components.data ?? []) {
        const { data: copied, error: copyError } = await admin
          .from('enterprise_pricing_components')
          .insert({
            catalog_version_id: version.id,
            barbershop_id: organizationId,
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
            valid_until:
              item.valid_until &&
              new Date(item.valid_until).getTime() <= Date.now()
                ? null
                : item.valid_until,
          })
          .select('id')
          .single();
        if (copyError) throw copyError;
        idMap.set(item.id, copied.id);
      }
      if ((rules.data ?? []).length) {
        const { error: copyError } = await admin
          .from('enterprise_pricing_rules')
          .insert(
            (rules.data ?? []).map((item) => ({
              catalog_version_id: version.id,
              barbershop_id: organizationId,
              rule_key: item.rule_key,
              rule_value: item.rule_value,
              active: item.active,
            })),
          );
        if (copyError) throw copyError;
      }
      if ((discounts.data ?? []).length) {
        const { error: copyError } = await admin
          .from('enterprise_pricing_discounts')
          .insert(
            (discounts.data ?? []).map((item) => ({
              barbershop_id: organizationId,
              catalog_version_id: version.id,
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
      await audit(catalogId, version.id, 'version.created', {
        versionNumber: version.version_number,
        clonedFrom: latest.id,
      });
      return json({ version }, 201);
    }

    const versionId = typeof body.versionId === 'string' ? body.versionId : '';
    if (!UUID.test(versionId)) return json({ error: 'Versão inválida.' }, 400);
    const { data: version, error: versionError } = await admin
      .from('enterprise_pricing_catalog_versions')
      .select('*')
      .eq('id', versionId)
      .eq('catalog_id', catalogId)
      .eq('barbershop_id', organizationId)
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version) return json({ error: 'Versão não encontrada.' }, 404);
    if (version.status !== 'draft')
      return json(
        { error: 'As versões publicadas são imutáveis. Cria uma nova versão.' },
        409,
      );

    if (action === 'save_version_settings') {
      const annual = body.annualDiscountBps ?? 0;
      const minimum = body.minimumRecurringCents ?? 0;
      if (
        !Number.isInteger(annual) ||
        Number(annual) < 0 ||
        Number(annual) > 10000 ||
        !Number.isSafeInteger(minimum) ||
        Number(minimum) < 0 ||
        Number(minimum) > 100000000
      ) {
        return json({ error: 'Configuração de versão inválida.' }, 400);
      }
      const { data, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .update({
          annual_discount_bps: annual,
          minimum_recurring_cents: minimum,
        })
        .eq('id', versionId)
        .eq('barbershop_id', organizationId)
        .eq('status', 'draft')
        .select('*')
        .single();
      if (error) throw error;
      await audit(catalogId, versionId, 'version.settings.updated', {
        annualDiscountBps: annual,
        minimumRecurringCents: minimum,
      });
      return json({ version: data });
    }

    if (action === 'save_component') {
      const value = body.component as Record<string, unknown> | undefined;
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return json({ error: 'Componente inválido.' }, 400);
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
        !CATEGORIES.includes(String(category)) ||
        !INTERVALS.includes(String(interval)) ||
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
      )
        return json({ error: 'Campos do componente inválidos.' }, 400);
      const payload = {
        catalog_version_id: versionId,
        barbershop_id: organizationId,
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
      await audit(catalogId, versionId, 'component.created', {
        componentKey: key,
        category,
      });
      return json({ component: data });
    }

    if (action === 'set_component_status') {
      const componentId =
        typeof body.componentId === 'string' ? body.componentId : '';
      if (!UUID.test(componentId) || typeof body.status !== 'boolean')
        return json({ error: 'Estado do componente inválido.' }, 400);
      const { data, error } = await admin
        .from('enterprise_pricing_components')
        .update({ active: body.status })
        .eq('id', componentId)
        .eq('catalog_version_id', versionId)
        .eq('barbershop_id', organizationId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!data)
        return json({ error: 'Componente não encontrado nesta versão.' }, 404);
      await audit(catalogId, versionId, 'component.created', {
        componentKey: data.component_key,
        archived: !body.status,
      });
      return json({ component: data });
    }

    if (action === 'save_discount') {
      const value = body.discount as Record<string, unknown> | undefined;
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return json({ error: 'Desconto inválido.' }, 400);
      const name = typeof value.name === 'string' ? value.name.trim() : '';
      const type = value.discount_type;
      const amount = value.value;
      const scope = value.scope ?? 'global';
      const componentId =
        typeof value.component_id === 'string' ? value.component_id : null;
      const code =
        typeof value.code === 'string' && value.code.trim()
          ? value.code.trim().toUpperCase()
          : null;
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
      )
        return json({ error: 'Campos do desconto inválidos.' }, 400);
      if (componentId) {
        const { data: component, error: componentError } = await admin
          .from('enterprise_pricing_components')
          .select('id')
          .eq('id', componentId)
          .eq('catalog_version_id', versionId)
          .eq('barbershop_id', organizationId)
          .maybeSingle();
        if (componentError) throw componentError;
        if (!component)
          return json(
            { error: 'O componente associado não pertence a esta versão.' },
            400,
          );
      }
      const payload = {
        barbershop_id: organizationId,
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
      let data: unknown;
      let error: unknown;
      if (discountId) {
        const updated = await admin
          .from('enterprise_pricing_discounts')
          .update(payload)
          .eq('id', discountId)
          .eq('catalog_version_id', versionId)
          .eq('barbershop_id', organizationId)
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
      await audit(catalogId, versionId, 'discount.created', {
        code,
        scope,
        updated: Boolean(discountId),
      });
      return json({ discount: data }, discountId ? 200 : 201);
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
        return json({ error: 'Regra inválida.' }, 400);
      }
      const { data, error } = await admin
        .from('enterprise_pricing_rules')
        .upsert(
          {
            catalog_version_id: versionId,
            barbershop_id: organizationId,
            rule_key: ruleKey,
            rule_value: ruleValue,
            active: true,
          },
          { onConflict: 'catalog_version_id,rule_key' },
        )
        .select('*')
        .single();
      if (error) throw error;
      await audit(catalogId, versionId, 'rule.created', { ruleKey });
      return json({ rule: data });
    }

    if (action === 'publish_version') {
      const { data: components, error: componentsError } = await admin
        .from('enterprise_pricing_components')
        .select('category')
        .eq('barbershop_id', organizationId)
        .eq('catalog_version_id', versionId)
        .eq('active', true);
      if (componentsError) throw componentsError;
      const categories = new Map<string, number>();
      for (const component of components ?? [])
        categories.set(
          component.category,
          (categories.get(component.category) ?? 0) + 1,
        );
      if (
        !['base', 'locations', 'professionals'].every(
          (category) => categories.get(category) === 1,
        )
      ) {
        return json(
          {
            error:
              'É obrigatório configurar exatamente um componente base, localizações e profissionais.',
          },
          409,
        );
      }
      const { data, error } = await admin
        .from('enterprise_pricing_catalog_versions')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
        })
        .eq('id', versionId)
        .eq('barbershop_id', organizationId)
        .eq('status', 'draft')
        .select('*')
        .single();
      if (error) throw error;
      await audit(catalogId, versionId, 'version.published', {
        versionNumber: data.version_number,
      });
      return json({ version: data });
    }

    return json({ error: 'Ação comercial não suportada.' }, 400);
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    if (error instanceof Error && error.name === 'BillingError')
      return json({ error: 'Invalid request origin' }, 403);
    return json(
      { error: 'Não foi possível guardar a alteração comercial.' },
      500,
    );
  }
}

export const POST = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/catalog',
  POST__unobserved,
);
