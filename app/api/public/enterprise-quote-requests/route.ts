import { NextResponse } from 'next/server';
import { withApiObservability } from '@/lib/observability/api';
import { readJsonObject } from '@/lib/security/request-validation';
import { consumePublicRateLimit } from '@/lib/security/public-rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/transport';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()0-9 .-]{6,30}$/;
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );

async function POST__unobserved(request: Request) {
  try {
    const ipAllowed = await consumePublicRateLimit(
      request,
      'enterprise_quote_request_ip',
      'all',
      8,
      60 * 60,
      true,
    );
    if (!ipAllowed) {
      return NextResponse.json(
        { error: 'Atingiste o limite de pedidos. Tenta novamente mais tarde.' },
        {
          status: 429,
          headers: { 'Cache-Control': 'no-store', 'Retry-After': '3600' },
        },
      );
    }

    const parsed = await readJsonObject(request, {
      maxBytes: 8 * 1024,
      allowedKeys: [
        'organizationName',
        'contactName',
        'email',
        'phone',
        'locations',
        'professionals',
        'needs',
        'services',
        'website',
      ],
    });
    if (!parsed.ok) return parsed.response;
    const body = parsed.value;
    const website = typeof body.website === 'string' ? body.website.trim() : '';
    if (website)
      return json({ success: true, message: 'Pedido recebido.' }, 202);

    const organizationName =
      typeof body.organizationName === 'string'
        ? body.organizationName.trim()
        : '';
    const contactName =
      typeof body.contactName === 'string' ? body.contactName.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const locations = Number(body.locations);
    const professionals = Number(body.professionals);
    const needs = typeof body.needs === 'string' ? body.needs.trim() : '';
    const allowedServices = new Set([
      'booking',
      'team',
      'multi_location',
      'websites',
      'integrations',
      'reports',
      'support',
      'migration',
      'other',
    ]);
    const services = Array.isArray(body.services)
      ? [
          ...new Set(
            body.services.filter(
              (value): value is string =>
                typeof value === 'string' && allowedServices.has(value),
            ),
          ),
        ]
      : [];

    if (
      organizationName.length < 2 ||
      organizationName.length > 160 ||
      contactName.length < 2 ||
      contactName.length > 120 ||
      !EMAIL.test(email) ||
      email.length > 254 ||
      (phone && !PHONE.test(phone)) ||
      !Number.isSafeInteger(locations) ||
      locations < 1 ||
      locations > 500 ||
      !Number.isSafeInteger(professionals) ||
      professionals < 1 ||
      professionals > 500 ||
      needs.length < 10 ||
      needs.length > 1500 ||
      services.length < 1 ||
      services.length > 9
    ) {
      return json({ error: 'Confirma os campos e os limites indicados.' }, 400);
    }

    const emailAllowed = await consumePublicRateLimit(
      request,
      'enterprise_quote_request_email',
      email,
      3,
      60 * 60,
      false,
    );
    if (!emailAllowed) {
      return NextResponse.json(
        {
          error:
            'Atingiste o limite de pedidos para este email. Tenta novamente mais tarde.',
        },
        {
          status: 429,
          headers: { 'Cache-Control': 'no-store', 'Retry-After': '3600' },
        },
      );
    }

    const admin = createAdminClient();
    const notes = JSON.stringify({
      source: 'enterprise_website_form',
      locations,
      professionals,
      needs,
      services,
    });
    const { error } = await admin.from('growth_leads').insert({
      business_name: organizationName,
      contact_name: contactName,
      email,
      phone: phone || null,
      channel: 'website_enterprise',
      stage: 'new',
      notes,
    });
    if (error) throw error;

    const notificationEmail =
      process.env.SILENTRA_ENTERPRISE_LEAD_NOTIFICATION_EMAIL?.trim() ||
      'silentra.contact@gmail.com';
    const safeOrganization = escapeHtml(organizationName);
    const safeContact = escapeHtml(contactName);
    const safeEmail = escapeHtml(email);
    const safePhone = escapeHtml(phone || 'Não indicado');
    const safeNeeds = escapeHtml(needs);
    const safeServices = escapeHtml(services.join(', '));
    const subject = `Novo pedido Enterprise — ${organizationName}`;
    const htmlContent = [
      '<h2>Novo pedido de proposta Enterprise</h2>',
      `<p><strong>Organização:</strong> ${safeOrganization}</p>`,
      `<p><strong>Contacto:</strong> ${safeContact}</p>`,
      `<p><strong>Email:</strong> ${safeEmail}</p>`,
      `<p><strong>Telefone:</strong> ${safePhone}</p>`,
      `<p><strong>Localizações:</strong> ${locations}</p>`,
      `<p><strong>Profissionais:</strong> ${professionals}</p>`,
      `<p><strong>Serviços:</strong> ${safeServices}</p>`,
      `<p><strong>Necessidades:</strong><br />${safeNeeds.replace(/\n/g, '<br />')}</p>`,
      '<p>O pedido também foi guardado no CRM da Silentra.</p>',
    ].join('');
    const emailResult = await sendEmail({
      to: notificationEmail,
      subject,
      htmlContent,
      templateId: 'enterprise-quote-request',
      templateVariables: {
        ORGANIZATION_NAME: organizationName,
        CONTACT_NAME: contactName,
        CONTACT_EMAIL: email,
        CONTACT_PHONE: phone || 'Não indicado',
        LOCATION_COUNT: String(locations),
        PROFESSIONAL_COUNT: String(professionals),
        REQUESTED_SERVICES: services.join(', '),
        REQUIREMENTS: needs || '—',
        CRM_URL: 'https://barbers.silentra.me/silentra-admin/enterprise',
      },
      textContent: [
        'Novo pedido de proposta Enterprise',
        `Organização: ${organizationName}`,
        `Contacto: ${contactName}`,
        `Email: ${email}`,
        `Telefone: ${phone || 'Não indicado'}`,
        `Localizações: ${locations}`,
        `Profissionais: ${professionals}`,
        `Serviços: ${services.join(', ')}`,
        `Necessidades: ${needs}`,
      ].join('\n'),
      senderPurpose: 'support',
      replyTo: { email, name: contactName },
    });
    if (!emailResult.success) {
      console.error('[ENTERPRISE_LEAD_EMAIL_FAILED]', {
        errorCode: emailResult.errorCode,
      });
    }

    return json(
      {
        success: true,
        emailNotificationSent: emailResult.success,
        message: 'Pedido recebido. A equipa Silentra irá entrar em contacto.',
      },
      201,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'Public rate limiter unavailable.'
    ) {
      return json(
        {
          error:
            'O formulário está temporariamente indisponível. Tenta novamente mais tarde.',
        },
        503,
      );
    }
    return json(
      {
        error: 'Não foi possível enviar o pedido. Tenta novamente mais tarde.',
      },
      500,
    );
  }
}

export const POST = withApiObservability(
  '/api/public/enterprise-quote-requests',
  POST__unobserved,
);
