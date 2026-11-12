import { readAppSecret } from "@agent-native/core";
import { eq } from "drizzle-orm";

import { getDb, schema } from "./db";

const SECRET_SCOPE_ID = "cbdb-certification-portal";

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
  const secret = await readAppSecret({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: SECRET_SCOPE_ID });
  if (!secret?.value) throw new Error("El servicio de correo no está configurado.");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret.value}`, "Content-Type": "application/json", "User-Agent": "cbdb-certification-portal" },
    body: JSON.stringify({
      from: `CBDB <${options.from}>`,
      to: [options.to],
      subject: `Comprobante de ${options.paymentLabel} · ${options.organizationName}`,
      text: `La organización ${options.organizationName} envió un comprobante de ${options.paymentLabel} por ${options.amount} ${options.currency}. El pago está pendiente de revisión manual.`,
      html: `<p>La organización <strong>${escapeHtml(options.organizationName)}</strong> envió un comprobante de ${escapeHtml(options.paymentLabel)} por <strong>${escapeHtml(options.amount)} ${escapeHtml(options.currency)}</strong>.</p><p>El pago está pendiente de revisión manual en el portal.</p>`,
      attachments: [{ filename: options.fileName, content: options.fileBase64, content_type: options.fileContentType }],
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Resend no aceptó el correo.");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
