import { readAppSecret } from "@agent-native/core";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";

import { getDb, schema } from "./db";

const SECRET_SCOPE_ID = "cbdb-certification-portal";

export class ResendKeyUnavailableError extends Error {}
export class ResendDeliveryError extends Error {}

export async function getPaymentMailConfiguration() {
  const [settings] = await getDb()
    .select({ recipientEmail: schema.paymentMailSettings.recipientEmail, senderEmail: schema.paymentMailSettings.senderEmail })
    .from(schema.paymentMailSettings)
    .where(eq(schema.paymentMailSettings.id, "current"))
    .limit(1);
  return settings ?? { recipientEmail: "Janeth.perez@jorgealvarado.net", senderEmail: "" };
}

export async function sendPaymentProofEmail(options: {
  from: string;
  to: string;
  organizationName: string;
  paymentLabel: string;
  amount: string;
  currency: string;
  fileName: string;
  fileContentType: string;
  fileBase64: string;
}) {
  await sendPortalEmail({
    from: `CBDB <${options.from}>`,
    to: [options.to],
    subject: `Comprobante de ${options.paymentLabel} · ${options.organizationName}`,
    text: `La organización ${options.organizationName} envió un comprobante de ${options.paymentLabel} por ${options.amount} ${options.currency}. El pago está pendiente de revisión manual.`,
    html: `<p>La organización <strong>${escapeHtml(options.organizationName)}</strong> envió un comprobante de ${escapeHtml(options.paymentLabel)} por <strong>${escapeHtml(options.amount)} ${escapeHtml(options.currency)}</strong>.</p><p>El pago está pendiente de revisión manual en el portal.</p>`,
    attachments: [{ filename: options.fileName, content: options.fileBase64, content_type: options.fileContentType }],
  });
}

export async function sendAuditRequirementsEmail(options: {
  from: string;
  to: string[];
  requestId: string;
  organizationId: string;
  organizationName: string;
  requirements: { code: string; area: string; title: string; requestedEvidence: string }[];
}) {
  const groups = new Map<string, typeof options.requirements>();
  for (const requirement of options.requirements) {
    const group = groups.get(requirement.area);
    if (group) group.push(requirement);
    else groups.set(requirement.area, [requirement]);
  }
  const portal = new URL("https://entorno-de-control-b-taca.vercel.app/portal");
  portal.search = new URLSearchParams({ empresa: options.organizationId, vista: "expediente" }).toString();
  const count = options.requirements.length;
  const summary = `${count} ${count === 1 ? "requisito solicitado" : "requisitos solicitados"}`;
  const instructions = "Carga las evidencias en la sección Expediente del portal. Si todavía no tienes acceso, pide una invitación al equipo auditor. Por seguridad, no envíes documentos en respuesta a este correo.";
  const textGroups = [...groups].map(([area, requirements]) => `${area}\n${requirements.map(({ code, title, requestedEvidence }) => `• ${code} — ${title}\n  Evidencia solicitada: ${requestedEvidence}`).join("\n\n")}`);
  const htmlGroups = [...groups].map(([area, requirements]) => `
    <h2 style="margin:24px 0 10px;padding-bottom:8px;border-bottom:2px solid #e4eaf0;color:#0e2c55;font-size:18px;line-height:1.4;">${escapeHtml(area)}</h2>
    <ul style="margin:0;padding-left:20px;">
      ${requirements.map(({ code, title, requestedEvidence }) => `<li style="margin:0 0 14px;">
        <strong style="color:#0e2c55;">${escapeHtml(code)} · ${escapeHtml(title)}</strong><br>
        <span style="color:#44546a;">Evidencia solicitada: ${escapeHtml(requestedEvidence).replace(/\r?\n/g, "<br>")}</span>
      </li>`).join("")}
    </ul>`).join("");
  const payload = {
    from: `CBDB <${options.from}>`,
    to: options.to,
    subject: "Lista de requisitos de auditoría · Con B de Bienestar",
    text: ["CON B DE BIENESTAR", `Documentos para la auditoría de ${options.organizationName}`, summary, ...textGroups, instructions, `Abrir expediente: ${portal.href}`].join("\n\n"),
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f0f4f8;color:#24354a;font:15px/1.55 Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f4f8;">
    <tr><td align="center" style="padding:20px 12px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;">
        <tr><td style="padding:28px 24px;background:#0e2c55;border-bottom:4px solid #f8b333;color:#ffffff;">
          <p style="margin:0 0 8px;color:#f8cf76;font-size:12px;font-weight:bold;letter-spacing:1px;">CON B DE BIENESTAR</p>
          <h1 style="margin:0;color:#ffffff;font-size:26px;line-height:1.2;">Documentos para tu auditoría</h1>
          <p style="margin:8px 0 0;color:#ffffff;">${escapeHtml(options.organizationName)}</p>
        </td></tr>
        <tr><td style="padding:24px;overflow-wrap:anywhere;">
          <p style="margin:0 0 8px;"><strong>${summary}</strong> para la revisión de tu expediente. La lista está organizada por área de impacto.</p>
          ${htmlGroups}
          <h2 style="margin:28px 0 8px;color:#0e2c55;font-size:18px;">Siguiente paso</h2>
          <p style="margin:0 0 18px;">${instructions}</p>
          <a href="${escapeHtml(portal.href)}" style="display:inline-block;padding:11px 18px;border-radius:6px;background:#f8b333;color:#0e2c55;font-weight:bold;text-decoration:none;">Abrir expediente</a>
        </td></tr>
        <tr><td style="padding:14px 24px;border-top:1px solid #e4eaf0;color:#44546a;font-size:13px;">Equipo de Auditoría · Con B de Bienestar</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`,
  };
  const idempotencyKey = createHash("sha256").update(JSON.stringify([options.requestId, payload])).digest("hex");
  await sendPortalEmail(payload, `audit-requirements/${idempotencyKey}`);
}

export async function sendDossierInvitationEmail(options: { from: string; to: string; organizationName: string; invitationUrl: string; invitationId: string }) {
  await sendPortalEmail({
    from: `CBDB <${options.from}>`,
    to: [options.to],
    subject: "Invitación al expediente de auditoría de CBDB",
    text: [
      `Te invitaron al expediente de ${options.organizationName}.`,
      "Entra al portal con el correo al que te enviamos este aviso y acepta la invitación desde la campanita de Notificaciones.",
      options.invitationUrl,
      "Si es tu primera vez, crea una cuenta con ese mismo correo y confírmalo antes de iniciar sesión. La invitación está disponible durante 7 días.",
      "Si no esperabas este correo, puedes ignorarlo.",
    ].join("\n\n"),
  }, `dossier-invite/${options.invitationId}`);
}

async function sendPortalEmail(payload: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: string; content_type: string }[];
}, idempotencyKey?: string) {
  const secret = await readAppSecret({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: SECRET_SCOPE_ID });
  if (!secret?.value) throw new ResendKeyUnavailableError("El servicio de correo no tiene una clave de Resend disponible.");

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret.value}`, "Content-Type": "application/json", "User-Agent": "cbdb-certification-portal", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
  } catch {
    throw new ResendDeliveryError("No se recibió respuesta de Resend. Revisa el historial de envíos en Resend antes de reintentar.");
  }
  if (response.ok) return;

  const error = await response.json().catch(() => null);
  const detail = typeof error?.message === "string" ? error.message : "";
  if (response.status === 401 || error?.name === "restricted_api_key" || error?.name === "suspended_api_key" || /\b(?:API key is (?:invalid|not active)|invalid API key)\b/i.test(detail)) {
    throw new ResendDeliveryError("Resend no autorizó el envío con la clave API guardada. Verifica que pertenezca a la cuenta correcta y tenga permiso de envío para el dominio del remitente.");
  }
  if (response.status === 403 && /\bonly send testing emails\b/i.test(detail)) {
    throw new ResendDeliveryError("Resend solo permite enviar correos de prueba a la dirección de la cuenta. Configura un remitente de un dominio verificado para notificar a la empresa.");
  }
  if (response.status === 403 && /\bnot verified\b/i.test(detail)) {
    throw new ResendDeliveryError("El dominio del remitente no está verificado en Resend. Verifícalo en Resend o cambia el remitente en Administración → Pagos manuales.");
  }
  if (response.status === 403) {
    throw new ResendDeliveryError("Resend no permite enviar desde el remitente configurado con esta clave. Revisa el dominio y los permisos de envío en Resend.");
  }
  if (response.status === 429) {
    throw new ResendDeliveryError("Resend alcanzó un límite de envío. Revisa la cuota y los límites de tu cuenta antes de reintentar.");
  }
  if (response.status >= 500 || error?.name === "concurrent_idempotent_requests") {
    throw new ResendDeliveryError("Resend no confirmó el envío. Revisa el historial de envíos en Resend antes de reintentar.");
  }
  throw new ResendDeliveryError(`Resend rechazó la solicitud de envío (HTTP ${response.status}). Revisa el historial de solicitudes en Resend.`);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
