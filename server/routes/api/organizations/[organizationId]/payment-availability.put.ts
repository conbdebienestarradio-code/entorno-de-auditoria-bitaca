import { and, eq } from "drizzle-orm";
import { createError, defineEventHandler, getRouterParam, readBody, setResponseHeader } from "h3";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor, requirePaymentOrganizationAccess } from "../../../../payment-access";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { email, roles } = await requirePaymentActor(event, true);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede habilitar pagos." });
  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });
  await requirePaymentOrganizationAccess(organizationId, email, roles);
  const body = await readBody(event) as { paymentType?: unknown; enabled?: unknown };
  const paymentType = body.paymentType;
  const enabled = body.enabled;
  if ((paymentType !== "application" && paymentType !== "certification") || typeof enabled !== "boolean") throw createError({ statusCode: 400, statusMessage: "La configuración de pago no es válida." });
  const db = getDb();
  const [dossier] = await db.select().from(schema.dossiers).where(eq(schema.dossiers.organizationId, organizationId)).limit(1);
  if (!dossier) throw createError({ statusCode: 409, statusMessage: "El expediente no está disponible." });
  if (paymentType === "certification" && enabled && dossier.applicationPaymentStatus !== "validado") throw createError({ statusCode: 409, statusMessage: "El pago de aplicación debe estar validado antes de habilitar el pago de certificación." });
  const currentStatus = paymentType === "application" ? dossier.applicationPaymentStatus : dossier.certificationPaymentStatus;
  if (!enabled && currentStatus === "validado") throw createError({ statusCode: 409, statusMessage: "Un pago validado no puede deshabilitarse." });
  if (!enabled) {
    const pending = await db.select({ id: schema.paymentProofs.id }).from(schema.paymentProofs).where(and(eq(schema.paymentProofs.dossierId, dossier.id), eq(schema.paymentProofs.paymentType, paymentType), eq(schema.paymentProofs.status, "pendiente_revision"))).limit(1);
    if (pending.length) throw createError({ statusCode: 409, statusMessage: "No se puede deshabilitar mientras hay un comprobante pendiente de revisión." });
  }
  const nextStatus = enabled ? "pendiente_pago" : "no_habilitado";
  await db.update(schema.dossiers).set({ [paymentType === "application" ? "applicationPaymentStatus" : "certificationPaymentStatus"]: nextStatus, updatedAt: new Date().toISOString() }).where(eq(schema.dossiers.id, dossier.id));
  return { paymentType: paymentType, status: nextStatus };
});
