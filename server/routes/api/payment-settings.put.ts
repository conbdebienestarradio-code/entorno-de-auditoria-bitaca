import { readAppSecret, writeAppSecret } from "@agent-native/core";
import { createError, defineEventHandler, readBody, setResponseHeader } from "h3";
import { eq } from "drizzle-orm";

import { getDb, schema } from "../../db";
import { requirePaymentActor } from "../../payment-access";

const secretScopeId = "cbdb-certification-portal";
const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede cambiar esta configuración." });
  const body = await readBody(event) as { recipientEmail?: unknown; senderEmail?: unknown; resendApiKey?: unknown };
  const recipientEmail = typeof body.recipientEmail === "string" ? body.recipientEmail.trim() : "";
  const senderEmail = typeof body.senderEmail === "string" ? body.senderEmail.trim() : "";
  const resendApiKey = typeof body.resendApiKey === "string" ? body.resendApiKey.trim() : "";
  if (!emailPattern.test(recipientEmail) || !emailPattern.test(senderEmail)) throw createError({ statusCode: 400, statusMessage: "Indica un remitente y destinatario con formato de correo válido." });
  if (resendApiKey && (!resendApiKey.startsWith("re_") || resendApiKey.length > 512)) throw createError({ statusCode: 400, statusMessage: "La clave de Resend no tiene un formato válido." });
  if (resendApiKey) await writeAppSecret({ key: "CBDB_RESEND_API_KEY", value: resendApiKey, scope: "workspace", scopeId: secretScopeId, description: "Clave de Resend para notificaciones de comprobantes de pago" });

  const updatedAt = new Date().toISOString();
  await getDb().insert(schema.paymentMailSettings).values({ id: "current", recipientEmail, senderEmail, updatedBy: email, updatedAt }).onConflictDoUpdate({ target: schema.paymentMailSettings.id, set: { recipientEmail, senderEmail, updatedBy: email, updatedAt } });
  const keyIsConfigured = Boolean(resendApiKey) || Boolean(await readAppSecret({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: secretScopeId }));
  return { recipientEmail, senderEmail, apiKeyConfigured: keyIsConfigured };
});
