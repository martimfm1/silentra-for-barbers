import { sendEmail } from '@/lib/email/transport';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class CustomerPortalEmailError extends Error {
  readonly provider: 'resend';
  readonly status: number | null;

  constructor(
    status: number | null,
    message = 'Customer portal email delivery failed.',
  ) {
    super(message);
    this.name = 'CustomerPortalEmailError';
    this.provider = 'resend';
    this.status = status;
  }
}

export async function sendCustomerPortalCodeEmail(email: string, code: string) {
  const safeCode = escapeHtml(code);
  const htmlContent = `
    <div style="font-family:Arial,sans-serif;background:#0c0c0e;color:#f4f4f5;padding:32px 16px;">
      <div style="max-width:480px;margin:0 auto;background:#141417;border:1px solid #27272a;border-radius:12px;padding:28px;">
        <h1 style="font-size:20px;margin:0 0 10px;">As tuas marcações</h1>
        <p style="color:#a1a1aa;line-height:1.5;margin:0 0 24px;">Usa o código abaixo para confirmar o teu email e aceder às marcações associadas a este endereço.</p>
        <div style="text-align:center;background:#09090b;border:1px solid #3f3f46;border-radius:12px;padding:20px;margin-bottom:20px;">
          <div style="font-size:32px;font-weight:800;letter-spacing:10px;color:#fff;">${safeCode}</div>
        </div>
        <p style="font-size:12px;color:#71717a;margin:0;">O código só pode ser utilizado uma vez. Introduz-o assim que receberes este email; se já não funcionar, pede um novo. Se não pediste este código, podes ignorar este email.</p>
      </div>
    </div>`;

  const result = await sendEmail({
    to: email,
    subject: 'Código para aceder às tuas marcações — Silentra',
    htmlContent,
    templateId: 'customer-portal-code',
    templateVariables: { ACCESS_CODE: code },
    senderPurpose: 'security',
    senderName: 'Silentra',
  });
  if (!result.success) {
    const status = /^RESEND_HTTP_(\d+)$/.exec(result.errorCode)?.[1];
    throw new CustomerPortalEmailError(
      status ? Number(status) : null,
      result.error,
    );
  }

  return { messageId: result.messageId ?? null };
}
