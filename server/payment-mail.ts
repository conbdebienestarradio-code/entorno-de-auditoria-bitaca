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
  to: string;
  dossierId: string;
  organizationName: string;
  requirements: { code: string; title: string; requestedEvidence: string }[];
}) {
  const documents = options.requirements.map(({ code, title, requestedEvidence }) => `• ${code} — ${title}\n  Evidencia solicitada: ${requestedEvidence}`);
  const payload = {
    from: `CBDB <${options.from}>`,
    to: [options.to],
    subject: "Documentos solicitados para tu auditoría de certificación",
    text: [
      `Auditoría de ${options.organizationName}`,
      "Prepara la siguiente documentación para la revisión de tu expediente:",
      documents.join("\n\n"),
      "Consulta los requisitos y carga los archivos para revisión en la sección Expediente del portal de certificación. Si no tienes acceso, pide una invitación al equipo auditor. Por seguridad, no envíes documentos como respuesta a este correo.",
    ].join("\n\n"),
  };
  const idempotencyKey = createHash("sha256").update(JSON.stringify([options.dossierId, payload])).digest("hex");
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
