import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { calculateEnterprisePrice } from '@/lib/billing/enterprise-pricing-engine';
import { sendEmail } from '@/lib/notifications';
import { assertSameOrigin } from '@/services/billing/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });

async function GET__unobserved(
  _request: Request,
  { params }: { params: Promise<{ quoteId: string }> },
) {
  try {
    const { admin } = await requirePlatformAdmin();
    const { quoteId } = await params;
    if (!UUID.test(quoteId)) return json({ error: 'Proposta inválida.' }, 400);
    const { data: quote, error } = await admin
      .from('enterprise_quotes')
      .select(
        'id,barbershop_id,catalog_id,status,recipient_name,recipient_email,valid_until,contract_duration_months,internal_notes,customer_terms,created_by,created_at,updated_at,current_version_id,accepted_version_id,accepted_at,accepted_by_name,accepted_by_email,public_token_expires_at,public_token_revoked_at,last_viewed_at',
      )
      .eq('id', quoteId)
      .maybeSingle();
    if (error) throw error;
    if (!quote) return json({ error: 'Proposta não encontrada.' }, 404);
    const [organization, versions, events, approvals, conversion] =
      await Promise.all([
        admin
          .from('barbershops')
          .select('id,name,slug')
          .eq('id', quote.barbershop_id)
          .maybeSingle(),
        admin
          .from('enterprise_quote_versions')
          .select('*')
          .eq('quote_id', quoteId)
          .eq('barbershop_id', quote.barbershop_id)
          .order('version_number', { ascending: false }),
        admin
          .from('enterprise_quote_events')
          .select('*')
          .eq('quote_id', quoteId)
          .eq('barbershop_id', quote.barbershop_id)
          .order('created_at', { ascending: false })
          .limit(100),
        admin
          .from('enterprise_quote_approvals')
          .select('*')
          .eq('quote_id', quoteId)
          .eq('barbershop_id', quote.barbershop_id)
          .order('created_at', { ascending: false }),
        admin
          .from('enterprise_quote_conversion_intents')
          .select('*')
          .eq('quote_id', quoteId)
          .maybeSingle(),
      ]);
    const failed = [organization, versions, events, approvals, conversion].find(
      (item) => item.error,
    );
    if (failed?.error) throw failed.error;
    return json({
      quote,
      organization: organization.data,
      versions: versions.data ?? [],
      events: events.data ?? [],
      approvals: approvals.data ?? [],
      conversion: conversion.data,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    if (error instanceof Error && error.name === 'BillingError')
      return json({ error: 'Invalid request origin' }, 403);
    if (
      error instanceof Error &&
      [
        'REVISION_EXTRA_COMPONENT_UNAVAILABLE',
        'REVISION_CUSTOM_COMPONENT_UNAVAILABLE',
      ].includes(error.message)
    )
      return json(
        {
          error:
            'Um extra ou preço personalizado já não existe na versão publicada. Remove-o ou atualiza a proposta manualmente.',
        },
        409,
      );
    return json(
      { error: 'Não foi possível carregar os detalhes da proposta.' },
      500,
    );
  }
}

async function POST__unobserved(
  request: Request,
  { params }: { params: Promise<{ quoteId: string }> },
) {
  try {
    assertSameOrigin(request);
    const { admin, user } = await requirePlatformAdmin();
    const { quoteId } = await params;
    if (!UUID.test(quoteId)) return json({ error: 'Proposta inválida.' }, 400);
    const parsed = await readJsonObject(request, {
      maxBytes: 4096,
      allowedKeys: [
        'action',
        'approvalId',
        'note',
        'locations',
        'professionals',
        'interval',
        'extras',
        'discountCodes',
        'customPrices',
        'customerTerms',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const action = parsed.value.action;
    const note =
      typeof parsed.value.note === 'string'
        ? parsed.value.note.trim().slice(0, 1000)
        : '';
    const { data: quote, error: quoteError } = await admin
      .from('enterprise_quotes')
      .select('*')
      .eq('id', quoteId)
      .maybeSingle();
    if (quoteError) throw quoteError;
    if (!quote) return json({ error: 'Proposta não encontrada.' }, 404);

    if (action === 'approve' || action === 'reject') {
      const approvalId =
        typeof parsed.value.approvalId === 'string'
          ? parsed.value.approvalId
          : '';
      if (!UUID.test(approvalId))
        return json({ error: 'Aprovação inválida.' }, 400);
      const status = action === 'approve' ? 'approved' : 'rejected';
      const { data: approval, error } = await admin
        .from('enterprise_quote_approvals')
        .update({
          status,
          decided_by: user.id,
          decision_note: note,
          decided_at: new Date().toISOString(),
        })
        .eq('id', approvalId)
        .eq('quote_id', quoteId)
        .eq('barbershop_id', quote.barbershop_id)
        .eq('status', 'pending')
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!approval)
        return json(
          {
            error: 'Esta aprovação já foi decidida ou não pertence à proposta.',
          },
          409,
        );
      const { data: allApprovals, error: approvalsError } = await admin
        .from('enterprise_quote_approvals')
        .select('status')
        .eq('quote_id', quoteId)
        .eq('version_id', approval.version_id)
        .eq('barbershop_id', quote.barbershop_id);
      if (approvalsError) throw approvalsError;
      const rejected = (allApprovals ?? []).some(
        (item) => item.status === 'rejected',
      );
      const pending = (allApprovals ?? []).some(
        (item) => item.status === 'pending',
      );
      if (rejected || !pending) {
        const { error: updateError } = await admin
          .from('enterprise_quotes')
          .update({
            status: 'draft',
            updated_at: new Date().toISOString(),
          })
          .eq('id', quoteId)
          .eq('barbershop_id', quote.barbershop_id)
          .eq('status', 'pending_approval');
        if (updateError) throw updateError;
      }
      const eventType = action === 'approve' ? 'approved' : 'approval_rejected';
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quoteId,
          barbershop_id: quote.barbershop_id,
          version_id: approval.version_id,
          actor_type: 'seller',
          actor_id: user.id,
          event_type: eventType,
          message: note || null,
          metadata: {
            approvalId,
            ruleKey: approval.rule_key,
            decision: status,
            source: 'silentra_admin',
          },
        });
      if (eventError) throw eventError;
      return json({
        success: true,
        approval,
        status: rejected || !pending ? 'draft' : quote.status,
      });
    }

    if (action === 'create_version') {
      if (
        ['accepted', 'rejected', 'expired', 'cancelled', 'converted'].includes(
          quote.status,
        )
      )
        return json(
          { error: 'Esta proposta está bloqueada e não aceita novas versões.' },
          409,
        );
      const { data: current, error: currentError } = await admin
        .from('enterprise_quote_versions')
        .select('*')
        .eq('id', quote.current_version_id)
        .eq('quote_id', quoteId)
        .eq('barbershop_id', quote.barbershop_id)
        .maybeSingle();
      if (currentError) throw currentError;
      if (!current) return json({ error: 'Versão atual não encontrada.' }, 409);
      const previous = current.snapshot as Record<string, unknown>;
      const locations =
        parsed.value.locations === undefined
          ? Number(previous.locations)
          : Number(parsed.value.locations);
      const professionals =
        parsed.value.professionals === undefined
          ? Number(previous.professionals)
          : Number(parsed.value.professionals);
      const interval =
        parsed.value.interval === undefined
          ? String(previous.interval)
          : String(parsed.value.interval);
      const extras =
        parsed.value.extras === undefined
          ? (previous.extras ?? [])
          : parsed.value.extras;
      const discountCodes =
        parsed.value.discountCodes === undefined
          ? (previous.discountCodes ?? [])
          : parsed.value.discountCodes;
      const customPrices =
        parsed.value.customPrices === undefined
          ? (previous.customPrices ?? [])
          : parsed.value.customPrices;
      const customerTerms =
        typeof parsed.value.customerTerms === 'string'
          ? parsed.value.customerTerms.trim().slice(0, 10000)
          : String(previous.customerTerms ?? '');
      if (
        !Number.isInteger(locations) ||
        locations < 1 ||
        locations > 500 ||
        !Number.isInteger(professionals) ||
        professionals < 1 ||
        professionals > 500 ||
        !['month', 'year'].includes(interval) ||
        !Array.isArray(extras) ||
        extras.length > 50 ||
        !Array.isArray(discountCodes) ||
        discountCodes.length > 20 ||
        discountCodes.some(
          (code) => typeof code !== 'string' || code.length > 40,
        ) ||
        !Array.isArray(customPrices) ||
        customPrices.length > 50
      )
        return json({ error: 'Os dados da nova versão são inválidos.' }, 400);
      if (
        (extras as unknown[]).some(
          (item) =>
            !item ||
            typeof item !== 'object' ||
            typeof (item as Record<string, unknown>).componentId !== 'string' ||
            !Number.isInteger((item as Record<string, unknown>).quantity) ||
            Number((item as Record<string, unknown>).quantity) < 1 ||
            Number((item as Record<string, unknown>).quantity) > 500,
        ) ||
        (customPrices as unknown[]).some(
          (item) =>
            !item ||
            typeof item !== 'object' ||
            typeof (item as Record<string, unknown>).componentId !== 'string' ||
            !Number.isSafeInteger(
              (item as Record<string, unknown>).unitAmountCents,
            ) ||
            Number((item as Record<string, unknown>).unitAmountCents) < 0 ||
            Number((item as Record<string, unknown>).unitAmountCents) >
              100000000,
        )
      ) {
        return json(
          {
            error:
              'Os extras ou preços personalizados da nova versão são inválidos.',
          },
          400,
        );
      }
      const now = new Date().toISOString();
      const { data: catalog, error: catalogError } = await admin
        .from('enterprise_pricing_catalogs')
        .select('id')
        .eq('barbershop_id', quote.barbershop_id)
        .eq('status', 'active')
        .maybeSingle();
      if (catalogError) throw catalogError;
      if (!catalog)
        return json({ error: 'A organização não tem catálogo ativo.' }, 409);
      const { data: catalogVersion, error: catalogVersionError } = await admin
        .from('enterprise_pricing_catalog_versions')
        .select('id,annual_discount_bps,minimum_recurring_cents')
        .eq('catalog_id', catalog.id)
        .eq('barbershop_id', quote.barbershop_id)
        .eq('status', 'published')
        .lte('valid_from', now)
        .or('valid_until.is.null,valid_until.gt.' + now)
        .order('version_number', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (catalogVersionError) throw catalogVersionError;
      if (!catalogVersion)
        return json(
          { error: 'Não existe uma versão de preços publicada e válida.' },
          409,
        );
      const [componentResult, discountResult, ruleResult] = await Promise.all([
        admin
          .from('enterprise_pricing_components')
          .select('*')
          .eq('catalog_version_id', catalogVersion.id)
          .eq('barbershop_id', quote.barbershop_id)
          .eq('active', true)
          .lte('valid_from', now)
          .or('valid_until.is.null,valid_until.gt.' + now),
        admin
          .from('enterprise_pricing_discounts')
          .select('*')
          .eq('catalog_version_id', catalogVersion.id)
          .eq('barbershop_id', quote.barbershop_id)
          .eq('active', true),
        admin
          .from('enterprise_quote_approval_rules')
          .select('*')
          .eq('barbershop_id', quote.barbershop_id)
          .eq('active', true),
      ]);
      if (componentResult.error || discountResult.error || ruleResult.error)
        throw componentResult.error ?? discountResult.error ?? ruleResult.error;
      const previousCatalogVersionId =
        typeof previous.catalogVersionId === 'string'
          ? previous.catalogVersionId
          : '';
      const { data: previousComponents, error: previousComponentsError } =
        await admin
          .from('enterprise_pricing_components')
          .select('id,component_key')
          .eq('catalog_version_id', previousCatalogVersionId)
          .eq('barbershop_id', quote.barbershop_id);
      if (previousComponentsError) throw previousComponentsError;
      const previousKeyById = new Map<string, string>(
        (previousComponents ?? []).map((item): [string, string] => [
          item.id,
          item.component_key,
        ]),
      );
      const newIdByKey = new Map<string, string>(
        (componentResult.data ?? []).map((item): [string, string] => [
          item.component_key,
          item.id,
        ]),
      );
      const mappedExtras = (
        extras as Array<{ componentId: string; quantity: number }>
      ).map((item) => {
        const key = previousKeyById.get(item.componentId);
        const componentId = newIdByKey.has(item.componentId)
          ? item.componentId
          : key
            ? newIdByKey.get(key)
            : undefined;
        if (!componentId)
          throw new Error('REVISION_EXTRA_COMPONENT_UNAVAILABLE');
        return { ...item, componentId };
      });
      const mappedCustomPrices = (
        customPrices as Array<{ componentId: string; unitAmountCents: number }>
      ).map((item) => {
        const key = previousKeyById.get(item.componentId);
        const componentId = key ? newIdByKey.get(key) : undefined;
        if (!componentId)
          throw new Error('REVISION_CUSTOM_COMPONENT_UNAVAILABLE');
        return { ...item, componentId };
      });
      const overrides = new Map<string, number>();
      for (const item of mappedCustomPrices) {
        if (
          !item ||
          typeof item.componentId !== 'string' ||
          !Number.isSafeInteger(item.unitAmountCents) ||
          item.unitAmountCents < 0 ||
          item.unitAmountCents > 100000000 ||
          overrides.has(item.componentId)
        )
          return json({ error: 'Preço personalizado inválido.' }, 400);
        if (
          !(componentResult.data ?? []).some(
            (component) => component.id === item.componentId,
          )
        )
          return json({ error: 'Componente personalizado inválido.' }, 400);
        overrides.set(item.componentId, item.unitAmountCents);
      }
      const pricing = calculateEnterprisePrice({
        catalogVersionId: catalogVersion.id,
        components: (componentResult.data ?? []).map((component) =>
          overrides.has(component.id)
            ? { ...component, unit_amount_cents: overrides.get(component.id) }
            : component,
        ) as never,
        discounts: (discountResult.data ?? []) as never,
        input: {
          locations,
          professionals,
          interval: interval as 'month' | 'year',
          extras: mappedExtras as never,
          discountCodes: discountCodes as never,
        },
        annualDiscountBps: catalogVersion.annual_discount_bps,
        minimumRecurringCents: Number(catalogVersion.minimum_recurring_cents),
      });
      const subtotal = pricing.subtotalCents;
      const discountBps =
        subtotal > 0
          ? Math.round((pricing.discountCents * 10000) / subtotal)
          : 0;
      const approvals: Array<{
        rule_key: string;
        threshold: number;
        actual_value: number;
      }> = [];
      for (const rule of ruleResult.data ?? []) {
        let actual = 0;
        if (rule.rule_key === 'discount_bps') actual = discountBps;
        else if (rule.rule_key === 'minimum_recurring_cents')
          actual = pricing.monthlyRecurringCents;
        else if (rule.rule_key === 'special_terms')
          actual = customerTerms.length > 0 ? 1 : 0;
        else if (rule.rule_key === 'custom_component')
          actual = overrides.size > 0 ? 1 : 0;
        if (
          (rule.rule_key === 'minimum_recurring_cents' &&
            actual < Number(rule.threshold)) ||
          (rule.rule_key !== 'minimum_recurring_cents' &&
            actual > Number(rule.threshold))
        )
          approvals.push({
            rule_key: rule.rule_key,
            threshold: Number(rule.threshold),
            actual_value: actual,
          });
      }
      const snapshot = {
        ...previous,
        catalogVersionId: catalogVersion.id,
        locations,
        professionals,
        interval,
        extras: mappedExtras,
        discountCodes,
        customPrices: mappedCustomPrices,
        components: pricing.lines,
        discounts: pricing.discounts,
        customerTerms,
      };
      const { data, error } = await admin.rpc(
        'create_enterprise_quote_version_atomic',
        {
          p_quote_id: quoteId,
          p_barbershop_id: quote.barbershop_id,
          p_expected_current_version_id: quote.current_version_id,
          p_user_id: user.id,
          p_source: 'seller',
          p_snapshot: snapshot,
          p_pricing_result: pricing,
          p_conditions: customerTerms,
          p_approvals: approvals,
        },
      );
      if (error) throw error;
      if (!data?.ok)
        return json(
          { error: data?.code ?? 'Não foi possível criar a nova versão.' },
          409,
        );
      return json({ success: true, version: data, pricing }, 201);
    }

    if (action === 'send') {
      const expiredLink =
        !quote.public_token_hash ||
        Boolean(quote.public_token_revoked_at) ||
        !quote.public_token_expires_at ||
        new Date(quote.public_token_expires_at).getTime() <= Date.now();
      const canResend =
        ['sent', 'viewed'].includes(quote.status) && expiredLink;
      if (!['draft', 'negotiating'].includes(quote.status) && !canResend)
        return json(
          {
            error:
              'A proposta não pode ser enviada no estado atual ou já tem um link ativo.',
          },
          409,
        );
      if (
        !quote.current_version_id ||
        new Date(quote.valid_until).getTime() <= Date.now()
      )
        return json(
          { error: 'A proposta expirou ou não tem uma versão.' },
          409,
        );
      const { data: approvals, error: approvalError } = await admin
        .from('enterprise_quote_approvals')
        .select('id,status')
        .eq('quote_id', quoteId)
        .eq('version_id', quote.current_version_id)
        .eq('barbershop_id', quote.barbershop_id);
      if (approvalError) throw approvalError;
      if ((approvals ?? []).some((item) => item.status !== 'approved'))
        return json(
          { error: 'A proposta precisa de aprovação antes do envio.' },
          409,
        );
      const token = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(
        Math.min(
          Date.now() + 14 * 24 * 60 * 60 * 1000,
          new Date(quote.valid_until).getTime(),
        ),
      ).toISOString();
      const { data: updated, error: updateError } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'sent',
          public_token_hash: tokenHash,
          public_token_expires_at: expiresAt,
          public_token_revoked_at: null,
          last_viewed_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', quoteId)
        .eq('barbershop_id', quote.barbershop_id)
        .in('status', ['draft', 'negotiating', 'sent', 'viewed'])
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated)
        return json({ error: 'A proposta foi alterada entretanto.' }, 409);
      const publicUrl = new URL(
        '/enterprise/quote/' + token,
        request.url,
      ).toString();
      const { data: event, error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quoteId,
          barbershop_id: quote.barbershop_id,
          version_id: quote.current_version_id,
          actor_type: 'seller',
          actor_id: user.id,
          event_type: 'sent',
          metadata: {
            tokenExpiresAt: expiresAt,
            emailSent: false,
            emailPending: true,
            source: 'silentra_admin',
          },
        })
        .select('id')
        .single();
      if (eventError) throw eventError;
      let emailSent = false;
      let emailError: string | null = null;
      try {
        const delivery = await sendEmail(
          { email: quote.recipient_email },
          {
            subject: 'Proposta comercial Enterprise — Silentra for Barbers',
            body:
              'Foi preparada uma proposta comercial Enterprise para si. Consulte os preços e condições através deste link seguro: ' +
              publicUrl +
              '\n\nO link é pessoal e tem validade limitada.\nSilentra for Barbers',
            html:
              '<div style="font-family:Arial,sans-serif;background:#090b0a;color:#f4f4f5;padding:32px"><div style="max-width:560px;margin:auto;background:#111713;border:1px solid #26352d;border-radius:20px;padding:32px"><p style="color:#6ee7b7;font-weight:bold;letter-spacing:3px">SILENTRA FOR BARBERS</p><h1 style="font-size:24px">A sua proposta Enterprise está pronta</h1><p style="color:#a1a1aa;line-height:1.6">Consulte a composição, os preços e as condições comerciais da proposta através do botão abaixo.</p><p style="margin:28px 0"><a href="' +
              publicUrl +
              '" style="background:#6ee7b7;color:#052e24;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Consultar proposta</a></p><p style="font-size:12px;color:#71717a">Este link é pessoal, seguro e tem validade limitada.</p></div></div>',
            senderName: 'Silentra for Barbers',
            senderPurpose: 'transactional',
          },
        );
        emailSent = delivery.success;
        if (!delivery.success) emailError = delivery.error;
      } catch (failure) {
        emailError =
          failure instanceof Error ? failure.message : 'Email delivery failed';
      }
      const { error: eventUpdateError } = await admin
        .from('enterprise_quote_events')
        .update({
          metadata: {
            tokenExpiresAt: expiresAt,
            emailSent,
            emailPending: false,
            emailError,
            source: 'silentra_admin',
          },
        })
        .eq('id', event.id);
      if (eventUpdateError)
        console.error(
          '[SILENTRA_ADMIN_QUOTE_EMAIL_AUDIT]',
          eventUpdateError.code ?? 'UNKNOWN',
        );
      return json({
        success: true,
        url: publicUrl,
        expiresAt,
        recipientEmail: quote.recipient_email,
        emailSent,
        emailError,
      });
    }

    if (action === 'set_negotiating') {
      const { data, error } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'negotiating',
          updated_at: new Date().toISOString(),
        })
        .eq('id', quoteId)
        .eq('barbershop_id', quote.barbershop_id)
        .in('status', ['sent', 'viewed'])
        .select('id,current_version_id')
        .maybeSingle();
      if (error) throw error;
      if (!data)
        return json(
          {
            error:
              'Só é possível iniciar negociação numa proposta enviada ou consultada.',
          },
          409,
        );
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quoteId,
          barbershop_id: quote.barbershop_id,
          version_id: data.current_version_id,
          actor_type: 'seller',
          actor_id: user.id,
          event_type: 'counterproposal_requested',
          message: note || null,
          metadata: { source: 'silentra_admin' },
        });
      if (eventError) throw eventError;
      return json({ success: true, status: 'negotiating' });
    }

    if (action === 'cancel') {
      const { data, error } = await admin
        .from('enterprise_quotes')
        .update({
          status: 'cancelled',
          public_token_hash: null,
          public_token_revoked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', quoteId)
        .eq('barbershop_id', quote.barbershop_id)
        .in('status', [
          'draft',
          'pending_approval',
          'sent',
          'viewed',
          'negotiating',
        ])
        .select('id,current_version_id')
        .maybeSingle();
      if (error) throw error;
      if (!data)
        return json({ error: 'A proposta já não pode ser cancelada.' }, 409);
      const { error: eventError } = await admin
        .from('enterprise_quote_events')
        .insert({
          quote_id: quoteId,
          barbershop_id: quote.barbershop_id,
          version_id: data.current_version_id,
          actor_type: 'seller',
          actor_id: user.id,
          event_type: 'cancelled',
          message: note || null,
          metadata: { source: 'silentra_admin' },
        });
      if (eventError) throw eventError;
      return json({ success: true, status: 'cancelled' });
    }

    if (action === 'prepare_conversion') {
      const { data, error } = await admin.rpc(
        'prepare_enterprise_quote_conversion',
        {
          p_quote_id: quoteId,
          p_barbershop_id: quote.barbershop_id,
          p_user_id: user.id,
        },
      );
      if (error) throw error;
      if (!data?.ok)
        return json(
          {
            error:
              data?.code === 'QUOTE_NOT_ACCEPTED'
                ? 'Só é possível preparar a conversão de uma proposta aceite.'
                : 'Não foi possível preparar a conversão.',
          },
          409,
        );
      return json({
        success: true,
        conversion: data.intent,
        created: data.created,
      });
    }

    return json({ error: 'Ação não suportada.' }, 400);
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError')
      return json({ error: 'Not found' }, 404);
    if (error instanceof Error && error.name === 'BillingError')
      return json({ error: 'Invalid request origin' }, 403);
    if (
      error instanceof Error &&
      [
        'REVISION_EXTRA_COMPONENT_UNAVAILABLE',
        'REVISION_CUSTOM_COMPONENT_UNAVAILABLE',
      ].includes(error.message)
    )
      return json(
        {
          error:
            'Um extra ou preço personalizado já não existe na versão publicada. Atualiza a proposta antes de a rever.',
        },
        409,
      );
    const message = error instanceof Error ? error.message : '';
    if (
      [
        'INVALID_LOCATIONS_QUANTITY',
        'INVALID_PROFESSIONALS_QUANTITY',
        'AT_LEAST_ONE_LOCATION_REQUIRED',
        'AT_LEAST_ONE_PROFESSIONAL_REQUIRED',
        'INVALID_INTERVAL',
        'BASE_COMPONENT_NOT_CONFIGURED',
        'LOCATION_COMPONENT_NOT_CONFIGURED',
        'PROFESSIONAL_COMPONENT_NOT_CONFIGURED',
        'INVALID_EXTRA_COMPONENT',
        'DUPLICATE_EXTRA_COMPONENT',
        'COMPONENT_QUANTITY_OUT_OF_RANGE',
        'INVALID_UNIT_AMOUNT',
        'INVALID_LINE_AMOUNT',
        'INVALID_TAX_RATE',
        'INVALID_OR_EXPIRED_DISCOUNT',
        'INVALID_DISCOUNT_VALUE',
        'DISCOUNTS_NOT_COMPATIBLE',
        'DISCOUNT_MINIMUM_NOT_MET',
        'MINIMUM_CONTRACT_VALUE_NOT_MET',
      ].includes(message)
    )
      return json(
        { error: 'A nova versão não cumpre as regras de preço: ' + message },
        400,
      );
    return json(
      { error: 'Não foi possível executar a operação na proposta.' },
      500,
    );
  }
}

export const GET = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/quotes/[quoteId]',
  GET__unobserved,
);
export const POST = withApiObservability(
  '/api/silentra-admin/enterprise-pricing/quotes/[quoteId]',
  POST__unobserved,
);
